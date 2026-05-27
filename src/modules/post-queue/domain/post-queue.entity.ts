import { KeywordPriority } from "../../seo-profiles/domain/seo-keyword.entity";

export enum QueueStatus {
    PENDING = "PENDING",
    PROCESSING = "PROCESSING",
    COMPLETED = "COMPLETED",
    FAILED = "FAILED",
    CANCELLED = "CANCELLED",
}

export interface PostQueueKeywordSummary {
    id: string;
    keyword: string;
    priority: KeywordPriority;
}

export class PostQueueEntity {
    id: string;
    seoProfileId: string;
    keywordId: string | null;
    scheduledDate: Date;
    status: QueueStatus;
    attemptCount: number;
    errorLog: string | null;
    articleId: string | null;
    createdAt: Date;
    updatedAt: Date;
    keyword?: PostQueueKeywordSummary | null;
}
