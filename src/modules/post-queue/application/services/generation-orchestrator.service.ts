import type { IArticleRepository } from "../../../articles/domain/article.repository.interface";
import type { IPostQueueRepository } from "../../domain/post-queue.repository.interface";
import type { IClientRepository } from "../../../clients/domain/client.repository.interface";
import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { Inject } from "@nestjs/common";
import { POST_QUEUE_REPOSITORY } from "../../domain/post-queue.repository.interface";
import { ARTICLE_REPOSITORY } from "../../../articles/domain/article.repository.interface";
import { CLIENT_REPOSITORY } from "../../../clients/domain/client.repository.interface";
import { GeminiService } from "../../../articles/infrastructure/gemini.service";
import { PromptBuilderService } from "../../../articles/application/services/prompt-builder.service";
import { WordPressApiService } from "../../../wordpress/infrastructure/wordpress-api.service";
import { RoundRobinKeywordService } from "./round-robin-keyword.service";
import { QueueEventsService } from "./queue-events.service";
import { QueueStatus, PostQueueEntity } from "../../domain/post-queue.entity";
import { ArticleStatus } from "../../../articles/domain/article.entity";
import { PrismaService } from "../../../../shared/prisma/prisma.service";

const MAX_ATTEMPTS = 3;

@Injectable()
export class GenerationOrchestratorService {
    private readonly logger = new Logger(GenerationOrchestratorService.name);
    private isRunning = false;

    constructor(
        @Inject(POST_QUEUE_REPOSITORY)
        private readonly postQueueRepository: IPostQueueRepository,
        @Inject(ARTICLE_REPOSITORY)
        private readonly articleRepository: IArticleRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
        private readonly prisma: PrismaService,
        private readonly geminiService: GeminiService,
        private readonly promptBuilder: PromptBuilderService,
        private readonly wordpressService: WordPressApiService,
        private readonly roundRobin: RoundRobinKeywordService,
        private readonly queueEvents: QueueEventsService,
    ) {}

    // ── Cron: runs every minute ──────────────────────────────────────────────────

    @Cron("* * * * *")
    async processDueSlots(): Promise<void> {
        if (this.isRunning) {
            this.logger.warn(
                "Orchestrator already running — skipping this tick",
            );
            return;
        }

        this.isRunning = true;
        try {
            const dueSlots = await this.postQueueRepository.findDueSlots();

            if (dueSlots.length === 0) return;

            this.logger.log(`Processing ${dueSlots.length} due slot(s)`);

            const chunks = this.chunk(dueSlots, 3);
            for (const chunk of chunks) {
                await Promise.allSettled(
                    chunk.map((slot) => this.processSlot(slot)),
                );
            }
        } finally {
            this.isRunning = false;
        }
    }

    // ── Slot processing ──────────────────────────────────────────────────────────

    async processSlot(slot: PostQueueEntity): Promise<void> {
        this.logger.log(`Processing slot ${slot.id}`);

        // Resolve clientId up-front so we can emit SSE events even on early
        // failures (the slot's profile may be missing, in which case the
        // catch below has no clientId in scope from the main resolution).
        const clientId = await this.postQueueRepository.findClientIdById(
            slot.id,
        );

        await this.postQueueRepository.updateStatus(
            slot.id,
            QueueStatus.PROCESSING,
        );
        if (clientId) this.queueEvents.emitChanged(clientId, "slot.processing");

        // A slot owns at most one article. On a retry the slot already carries
        // the article linked by the previous (failed) attempt — reuse it instead
        // of creating a new row, otherwise every retry leaves an orphan
        // "GENERATING" article behind and the successful attempt adds yet another.
        let articleId = slot.articleId;

        try {
            const [profile, primaryKeyword] = await Promise.all([
                this.prisma.seoProfile.findUnique({
                    where: { id: slot.seoProfileId },
                    include: { client: true },
                }),
                slot.keywordId
                    ? this.prisma.seoKeyword.findUnique({
                          where: { id: slot.keywordId },
                      })
                    : null,
            ]);

            if (!profile?.client) {
                throw new Error(
                    `Client not found for profile ${slot.seoProfileId}`,
                );
            }

            if (!primaryKeyword) {
                throw new Error(`Keyword not found for slot ${slot.id}`);
            }

            const allActiveKeywords = await this.prisma.seoKeyword.findMany({
                where: { profileId: slot.seoProfileId, isActive: true },
            });

            const secondaryKeywords = this.roundRobin
                .getSecondaryKeywords(allActiveKeywords, primaryKeyword.id)
                .map((k) => k.keyword);

            const prompt = this.promptBuilder.build({
                blogContext: profile.blogContext,
                editorialTone: profile.editorialTone,
                keyword: primaryKeyword.keyword,
                secondaryKeywords,
            });

            if (articleId) {
                // Reuse the existing row: reset it to GENERATING with the fresh
                // prompt for this attempt.
                await this.articleRepository.update(articleId, {
                    title: `Generating: ${primaryKeyword.keyword}`,
                    generationPrompt: prompt,
                    status: ArticleStatus.GENERATING,
                });
            } else {
                const article = await this.articleRepository.create({
                    clientId: profile.client.id,
                    createdByUserId: profile.client.createdByUserId,
                    title: `Generating: ${primaryKeyword.keyword}`,
                    generationPrompt: prompt,
                    status: ArticleStatus.GENERATING,
                });
                articleId = article.id;
                await this.postQueueRepository.linkArticle(slot.id, articleId);
            }

            const generated = await this.geminiService.generateArticle(prompt);

            await this.articleRepository.update(articleId, {
                title: generated.title,
                content: generated.content,
                metaDescription: generated.metaDescription,
                status: ArticleStatus.REVIEW_PENDING,
            });

            // Post to WordPress as draft so editors can review directly in WP
            const wpResult = await this.wordpressService.createDraft(
                {
                    wpUrl: profile.client.wpUrl,
                    wpUser: profile.client.wpUser,
                    wpAppPassword: profile.client.wpAppPassword,
                },
                {
                    title: generated.title,
                    content: generated.content,
                    excerpt: generated.metaDescription ?? "",
                },
            );

            await this.articleRepository.update(articleId, {
                wpPostId: wpResult.wpPostId,
            });

            await this.postQueueRepository.updateStatus(
                slot.id,
                QueueStatus.COMPLETED,
            );
            this.queueEvents.emitChanged(profile.client.id, "slot.completed");

            this.logger.log(
                `Slot ${slot.id} completed — article ${articleId} posted to WP draft (post ID ${wpResult.wpPostId})`,
            );
        } catch (err) {
            await this.handleFailure(slot, err, clientId, articleId);
        }
    }

    // ── Failure handling with retry ──────────────────────────────────────────────

    private async handleFailure(
        slot: PostQueueEntity,
        err: unknown,
        clientId: string | null,
        articleId: string | null,
    ): Promise<void> {
        const errorMessage = err instanceof Error ? err.message : String(err);
        this.logger.error(
            `Slot ${slot.id} failed (attempt ${slot.attemptCount + 1}): ${errorMessage}`,
        );

        const updated = await this.postQueueRepository.incrementAttempt(
            slot.id,
        );

        if (updated.attemptCount >= MAX_ATTEMPTS) {
            await this.postQueueRepository.updateStatus(
                slot.id,
                QueueStatus.FAILED,
                errorMessage,
            );

            // `articleId` is tracked through processSlot, so it covers an article
            // created during *this* attempt too (slot.articleId would still be
            // null in that case and leave the row stuck at GENERATING).
            if (articleId) {
                await this.articleRepository.update(articleId, {
                    status: ArticleStatus.FAILED,
                });
            }

            this.logger.error(
                `Slot ${slot.id} permanently failed after ${MAX_ATTEMPTS} attempts`,
            );
        } else {
            // Reset scheduledDate to now so the next cron tick picks the slot up
            // regardless of the original schedule. This matters when a manual
            // "Process now" on a future-dated slot fails — without this, the
            // retry would wait until the original (future) scheduledDate.
            await this.postQueueRepository.requeueForRetry(
                slot.id,
                errorMessage,
            );
            this.logger.warn(
                `Slot ${slot.id} will be retried (attempt ${updated.attemptCount}/${MAX_ATTEMPTS})`,
            );
        }

        if (clientId) this.queueEvents.emitChanged(clientId, "slot.failed");
    }

    private chunk<T>(arr: T[], size: number): T[][] {
        return Array.from({ length: Math.ceil(arr.length / size) }, (_, i) =>
            arr.slice(i * size, i * size + size),
        );
    }
}
