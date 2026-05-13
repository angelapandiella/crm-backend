import { Module }                    from '@nestjs/common';
import { POST_QUEUE_REPOSITORY }     from '../domain/post-queue.repository.interface';
import { PrismaPostQueueRepository } from './prisma-post-queue.repository';
import { ClientsModule }             from '../../clients/infrastructure/clients.module';
import { ArticlesModule }            from '../../articles/infrastructure/articles.module';
import { RoundRobinKeywordService }  from '../application/services/round-robin-keyword.service';
import { SlotDateGeneratorService }  from '../application/services/slot-date-generator.service';
import { GenerationOrchestratorService } from '../application/services/generation-orchestrator.service';
import { GenerateQueueSlotsUseCase } from '../application/use-cases/generate-queue-slots.use-case';
import { FindQueueSlotsUseCase }     from '../application/use-cases/find-queue-slots.use-case';
import { RetrySlotUseCase }          from '../application/use-cases/retry-slot.use-case';
import { PostQueueController }       from '../interface/post-queue.controller';

@Module({
  imports: [
    ClientsModule,  // for CLIENT_REPOSITORY (permission checks)
    ArticlesModule, // for ARTICLE_REPOSITORY, GeminiService, PromptBuilderService, WordPressApiService
  ],
  controllers: [PostQueueController],
  providers: [
    { provide: POST_QUEUE_REPOSITORY, useClass: PrismaPostQueueRepository },
    RoundRobinKeywordService,
    SlotDateGeneratorService,
    GenerationOrchestratorService,
    GenerateQueueSlotsUseCase,
    FindQueueSlotsUseCase,
    RetrySlotUseCase,
  ],
  exports: [POST_QUEUE_REPOSITORY, GenerateQueueSlotsUseCase],
})
export class PostQueueModule {}
