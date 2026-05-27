import { Module } from "@nestjs/common";
import { POST_QUEUE_REPOSITORY } from "../domain/post-queue.repository.interface";
import { PrismaPostQueueRepository } from "./prisma-post-queue.repository";
import { ClientsModule } from "../../clients/infrastructure/clients.module";
import { ArticlesModule } from "../../articles/infrastructure/articles.module";
import { SeoProfilesModule } from "../../seo-profiles/infrastructure/seo-profiles.module";
import { RoundRobinKeywordService } from "../application/services/round-robin-keyword.service";
import { SlotDateGeneratorService } from "../application/services/slot-date-generator.service";
import { GenerationOrchestratorService } from "../application/services/generation-orchestrator.service";
import { QueueEventsService } from "../application/services/queue-events.service";
import { GenerateQueueSlotsUseCase } from "../application/use-cases/generate-queue-slots.use-case";
import { GenerateQueueForClientUseCase } from "../application/use-cases/generate-queue-for-client.use-case";
import { FindQueueSlotsUseCase } from "../application/use-cases/find-queue-slots.use-case";
import { RetrySlotUseCase } from "../application/use-cases/retry-slot.use-case";
import { ClearQueueSlotsUseCase } from "../application/use-cases/clear-queue-slots.use-case";
import { ProcessSlotManuallyUseCase } from "../application/use-cases/process-slot-manually.use-case";
import { PostQueueController } from "../interface/post-queue.controller";

@Module({
    imports: [
        ClientsModule, // CLIENT_REPOSITORY (permission checks)
        ArticlesModule, // ARTICLE_REPOSITORY, GeminiService, PromptBuilderService, WordPressApiService
        SeoProfilesModule, // SEO_PROFILE_REPOSITORY (manual queue generation)
    ],
    controllers: [PostQueueController],
    providers: [
        { provide: POST_QUEUE_REPOSITORY, useClass: PrismaPostQueueRepository },
        RoundRobinKeywordService,
        SlotDateGeneratorService,
        GenerationOrchestratorService,
        QueueEventsService,
        GenerateQueueSlotsUseCase,
        GenerateQueueForClientUseCase,
        FindQueueSlotsUseCase,
        RetrySlotUseCase,
        ClearQueueSlotsUseCase,
        ProcessSlotManuallyUseCase,
    ],
    exports: [POST_QUEUE_REPOSITORY],
})
export class PostQueueModule {}
