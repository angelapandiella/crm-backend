import { PostQueueEntity, QueueStatus } from "./post-queue.entity";
import type { PageResult, PaginationParams } from "@shared/pagination";

export const POST_QUEUE_REPOSITORY = Symbol("POST_QUEUE_REPOSITORY");

export interface CreatePostQueueSlotData {
    seoProfileId: string;
    keywordId: string | null;
    scheduledDate: Date;
}

export interface FindQueueSlotsFilters {
    statuses?: QueueStatus[];
    q?: string;
}

export interface IPostQueueRepository {
    findById(id: string): Promise<PostQueueEntity | null>;
    findClientIdById(id: string): Promise<string | null>;
    findByProfileId(seoProfileId: string): Promise<PostQueueEntity[]>;
    findByClientId(
        clientId: string,
        pagination: PaginationParams,
        filters?: FindQueueSlotsFilters,
    ): Promise<PageResult<PostQueueEntity>>;
    findDueSlots(): Promise<PostQueueEntity[]>;
    findExistingSlotDates(seoProfileId: string): Promise<Date[]>;
    findLastSlotKeywordId(seoProfileId: string): Promise<string | null>;
    create(data: CreatePostQueueSlotData): Promise<PostQueueEntity>;
    createMany(data: CreatePostQueueSlotData[]): Promise<number>;
    updateStatus(
        id: string,
        status: QueueStatus,
        errorLog?: string,
    ): Promise<void>;
    // Re-queue a slot after a transient failure: status → PENDING,
    // scheduledDate → now() so the cron picks it up on the next tick
    // regardless of the original (possibly future) schedule. attemptCount is
    // preserved so the 3-attempt budget keeps ticking down.
    requeueForRetry(id: string, errorLog: string): Promise<void>;
    // Manual retry of a FAILED slot: fresh start. status → PENDING,
    // attemptCount → 0, scheduledDate → now(), errorLog cleared.
    resetForManualRetry(id: string): Promise<void>;
    linkArticle(id: string, articleId: string): Promise<void>;
    incrementAttempt(id: string): Promise<PostQueueEntity>;
    deleteByClientIdAndStatuses(
        clientId: string,
        statuses: QueueStatus[],
    ): Promise<number>;
}
