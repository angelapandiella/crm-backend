import { PostQueueEntity, QueueStatus } from "./post-queue.entity";
import type { PageResult, PaginationParams } from "@shared/pagination";

export const POST_QUEUE_REPOSITORY = Symbol("POST_QUEUE_REPOSITORY");

export interface CreatePostQueueSlotData {
    seoProfileId: string;
    keywordId: string | null;
    scheduledDate: Date;
}

export interface IPostQueueRepository {
    findById(id: string): Promise<PostQueueEntity | null>;
    findClientIdById(id: string): Promise<string | null>;
    findByProfileId(seoProfileId: string): Promise<PostQueueEntity[]>;
    findByClientId(
        clientId: string,
        pagination: PaginationParams,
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
    linkArticle(id: string, articleId: string): Promise<void>;
    incrementAttempt(id: string): Promise<PostQueueEntity>;
    deleteByClientIdAndStatuses(
        clientId: string,
        statuses: QueueStatus[],
    ): Promise<number>;
}
