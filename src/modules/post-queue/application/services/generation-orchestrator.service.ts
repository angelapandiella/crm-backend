import { Injectable, Logger } from '@nestjs/common';
import { Cron }                from '@nestjs/schedule';
import { Inject }              from '@nestjs/common';
import { POST_QUEUE_REPOSITORY } from '../../domain/post-queue.repository.interface';
import type { IPostQueueRepository } from '../../domain/post-queue.repository.interface';
import { ARTICLE_REPOSITORY }  from '../../../articles/domain/article.repository.interface';
import type { IArticleRepository } from '../../../articles/domain/article.repository.interface';
import { CLIENT_REPOSITORY }   from '../../../clients/domain/client.repository.interface';
import type { IClientRepository } from '../../../clients/domain/client.repository.interface';
import { GeminiService }       from '../../../articles/infrastructure/gemini.service';
import { PromptBuilderService } from '../../../articles/application/services/prompt-builder.service';
import { WordPressApiService }  from '../../../articles/infrastructure/wordpress-api.service';
import { QueueStatus, PostQueueEntity } from '../../domain/post-queue.entity';
import { ArticleStatus }       from '../../../articles/domain/article.entity';
import { PrismaService }       from '../../../../shared/prisma/prisma.service';

const MAX_ATTEMPTS = 3;

@Injectable()
export class GenerationOrchestratorService {
  private readonly logger  = new Logger(GenerationOrchestratorService.name);
  private isRunning        = false; // prevent overlapping cron ticks

  constructor(
    @Inject(POST_QUEUE_REPOSITORY)
    private readonly postQueueRepository: IPostQueueRepository,
    @Inject(ARTICLE_REPOSITORY)
    private readonly articleRepository: IArticleRepository,
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: IClientRepository,
    private readonly prisma:           PrismaService,
    private readonly geminiService:    GeminiService,
    private readonly promptBuilder:    PromptBuilderService,
    private readonly wordpressService: WordPressApiService,
  ) {}

  // ── Cron: runs every minute ──────────────────────────────────────────────────

  @Cron('* * * * *')
  async processDueSlots(): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('Orchestrator already running — skipping this tick');
      return;
    }

    this.isRunning = true;
    try {
      const dueSlots = await this.postQueueRepository.findDueSlots();

      if (dueSlots.length === 0) return;

      this.logger.log(`Processing ${dueSlots.length} due slot(s)`);

      // Process concurrently but cap at 3 simultaneous to avoid rate limits
      const chunks = this.chunk(dueSlots, 3);
      for (const chunk of chunks) {
        await Promise.allSettled(chunk.map(slot => this.processSlot(slot)));
      }
    } finally {
      this.isRunning = false;
    }
  }

  // ── Slot processing ──────────────────────────────────────────────────────────

  async processSlot(slot: PostQueueEntity): Promise<void> {
    this.logger.log(`Processing slot ${slot.id}`);

    // Mark as PROCESSING immediately to prevent double-processing
    await this.postQueueRepository.updateStatus(slot.id, QueueStatus.PROCESSING);

    try {
      // Fetch all required context in parallel
      const [profile, keyword] = await Promise.all([
        this.prisma.seoProfile.findUnique({
          where:   { id: slot.seoProfileId },
          include: { client: true },
        }),
        slot.keywordId
          ? this.prisma.seoKeyword.findUnique({ where: { id: slot.keywordId } })
          : null,
      ]);

      if (!profile?.client) {
        throw new Error(`Client not found for profile ${slot.seoProfileId}`);
      }

      if (!keyword) {
        throw new Error(`Keyword not found for slot ${slot.id}`);
      }

      // Build prompt
      const prompt = this.promptBuilder.build({
        blogContext:   profile.blogContext,
        editorialTone: profile.editorialTone,
        keyword:       keyword.keyword,
      });

      // Create Article record in GENERATING state
      const article = await this.articleRepository.create({
        clientId:         profile.client.id,
        createdByUserId:  profile.client.createdByUserId,
        title:            `Generating: ${keyword.keyword}`,
        generationPrompt: prompt,
        status:           ArticleStatus.GENERATING,
      });

      // Link article to queue slot immediately
      await this.postQueueRepository.linkArticle(slot.id, article.id);

      // Call Gemini
      const generated = await this.geminiService.generateArticle(prompt);

      // Update article with generated content
      await this.articleRepository.update(article.id, {
        title:           generated.title,
        content:         generated.content,
        metaDescription: generated.metaDescription,
        status:          ArticleStatus.REVIEW_PENDING,
      });

      // Mark slot as COMPLETED
      await this.postQueueRepository.updateStatus(slot.id, QueueStatus.COMPLETED);

      this.logger.log(`Slot ${slot.id} completed — article ${article.id} ready for review`);
    } catch (err) {
      await this.handleFailure(slot, err);
    }
  }

  // ── Failure handling with retry ──────────────────────────────────────────────

  private async handleFailure(slot: PostQueueEntity, err: unknown): Promise<void> {
    const errorMessage = err instanceof Error ? err.message : String(err);
    this.logger.error(`Slot ${slot.id} failed (attempt ${slot.attemptCount + 1}): ${errorMessage}`);

    const updated = await this.postQueueRepository.incrementAttempt(slot.id);

    if (updated.attemptCount >= MAX_ATTEMPTS) {
      // Exhausted retries — mark slot and any linked article as FAILED
      await this.postQueueRepository.updateStatus(slot.id, QueueStatus.FAILED, errorMessage);

      if (slot.articleId) {
        await this.articleRepository.update(slot.articleId, { status: ArticleStatus.FAILED });
      }

      this.logger.error(`Slot ${slot.id} permanently failed after ${MAX_ATTEMPTS} attempts`);
    } else {
      // Return to PENDING — next cron tick will retry
      await this.postQueueRepository.updateStatus(slot.id, QueueStatus.PENDING, errorMessage);
      this.logger.warn(`Slot ${slot.id} will be retried (attempt ${updated.attemptCount}/${MAX_ATTEMPTS})`);
    }
  }

  private chunk<T>(arr: T[], size: number): T[][] {
    return Array.from({ length: Math.ceil(arr.length / size) }, (_, i) =>
      arr.slice(i * size, i * size + size),
    );
  }
}
