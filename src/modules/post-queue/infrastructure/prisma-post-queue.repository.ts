import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../shared/prisma/prisma.service";
import { POST_QUEUE_REPOSITORY } from "../domain/post-queue.repository.interface";
import type {
    IPostQueueRepository,
    CreatePostQueueSlotData,
    FindQueueSlotsFilters,
} from "../domain/post-queue.repository.interface";
import { PostQueueEntity, QueueStatus } from "../domain/post-queue.entity";
import { KeywordPriority } from "../../seo-profiles/domain/seo-keyword.entity";
import type { Prisma, PostQueue, SeoKeyword } from "@prisma/client";
import type { PageResult, PaginationParams } from "@shared/pagination";

type PostQueueWithKeyword = PostQueue & { keyword?: SeoKeyword | null };

@Injectable()
export class PrismaPostQueueRepository implements IPostQueueRepository {
    constructor(private readonly prisma: PrismaService) {}

    private toEntity(r: PostQueueWithKeyword): PostQueueEntity {
        const e = new PostQueueEntity();
        e.id = r.id;
        e.seoProfileId = r.seoProfileId;
        e.keywordId = r.keywordId;
        e.scheduledDate = r.scheduledDate;
        e.status = r.status as QueueStatus;
        e.attemptCount = r.attemptCount;
        e.errorLog = r.errorLog;
        e.articleId = r.articleId;
        e.createdAt = r.createdAt;
        e.updatedAt = r.updatedAt;
        if (r.keyword !== undefined) {
            e.keyword = r.keyword
                ? {
                      id: r.keyword.id,
                      keyword: r.keyword.keyword,
                      priority: r.keyword.priority as KeywordPriority,
                  }
                : null;
        }
        return e;
    }

    async findById(id: string): Promise<PostQueueEntity | null> {
        const r = await this.prisma.postQueue.findUnique({
            where: { id },
            include: { keyword: true },
        });
        return r ? this.toEntity(r) : null;
    }

    async findClientIdById(id: string): Promise<string | null> {
        const r = await this.prisma.postQueue.findUnique({
            where: { id },
            select: { seoProfile: { select: { clientId: true } } },
        });
        return r?.seoProfile?.clientId ?? null;
    }

    async findByProfileId(seoProfileId: string): Promise<PostQueueEntity[]> {
        const records = await this.prisma.postQueue.findMany({
            where: { seoProfileId },
            orderBy: { scheduledDate: "asc" },
        });
        return records.map(this.toEntity.bind(this));
    }

    async findByClientId(
        clientId: string,
        pagination: PaginationParams,
        filters?: FindQueueSlotsFilters,
    ): Promise<PageResult<PostQueueEntity>> {
        // `q` matches the slot's primary keyword text; slots with no keyword
        // (keywordId null) naturally fall out of a text search.
        const where: Prisma.PostQueueWhereInput = {
            seoProfile: { clientId },
            ...(filters?.statuses &&
                filters.statuses.length > 0 && {
                    status: { in: filters.statuses },
                }),
            ...(filters?.q && {
                keyword: {
                    keyword: { contains: filters.q, mode: "insensitive" },
                },
            }),
        };
        const [records, total] = await this.prisma.$transaction([
            this.prisma.postQueue.findMany({
                where,
                orderBy: { scheduledDate: "asc" },
                skip: pagination.skip,
                take: pagination.take,
                include: { keyword: true },
            }),
            this.prisma.postQueue.count({ where }),
        ]);
        return {
            items: records.map(this.toEntity.bind(this)),
            total,
        };
    }

    async findDueSlots(): Promise<PostQueueEntity[]> {
        const records = await this.prisma.postQueue.findMany({
            where: {
                status: QueueStatus.PENDING,
                scheduledDate: { lte: new Date() },
            },
            orderBy: { scheduledDate: "asc" },
        });
        return records.map(this.toEntity.bind(this));
    }

    async findExistingSlotDates(seoProfileId: string): Promise<Date[]> {
        const records = await this.prisma.postQueue.findMany({
            where: { seoProfileId },
            select: { scheduledDate: true },
        });
        return records.map((r) => r.scheduledDate);
    }

    async findLastSlotKeywordId(seoProfileId: string): Promise<string | null> {
        const record = await this.prisma.postQueue.findFirst({
            where: { seoProfileId, keywordId: { not: null } },
            orderBy: { scheduledDate: "desc" },
            select: { keywordId: true },
        });
        return record?.keywordId ?? null;
    }

    async create(data: CreatePostQueueSlotData): Promise<PostQueueEntity> {
        const r = await this.prisma.postQueue.create({ data });
        return this.toEntity(r);
    }

    async createMany(data: CreatePostQueueSlotData[]): Promise<number> {
        const result = await this.prisma.postQueue.createMany({
            data,
            skipDuplicates: true,
        });
        return result.count;
    }

    async updateStatus(
        id: string,
        status: QueueStatus,
        errorLog?: string,
    ): Promise<void> {
        await this.prisma.postQueue.update({
            where: { id },
            data: { status, ...(errorLog !== undefined && { errorLog }) },
        });
    }

    async requeueForRetry(id: string, errorLog: string): Promise<void> {
        await this.prisma.postQueue.update({
            where: { id },
            data: {
                status: QueueStatus.PENDING,
                scheduledDate: new Date(),
                errorLog,
            },
        });
    }

    async resetForManualRetry(id: string): Promise<void> {
        await this.prisma.postQueue.update({
            where: { id },
            data: {
                status: QueueStatus.PENDING,
                scheduledDate: new Date(),
                attemptCount: 0,
                errorLog: null,
            },
        });
    }

    async linkArticle(id: string, articleId: string): Promise<void> {
        await this.prisma.postQueue.update({
            where: { id },
            data: { articleId },
        });
    }

    async incrementAttempt(id: string): Promise<PostQueueEntity> {
        const r = await this.prisma.postQueue.update({
            where: { id },
            data: { attemptCount: { increment: 1 } },
        });
        return this.toEntity(r);
    }

    async deleteByClientIdAndStatuses(
        clientId: string,
        statuses: QueueStatus[],
    ): Promise<number> {
        const result = await this.prisma.postQueue.deleteMany({
            where: {
                seoProfile: { clientId },
                status: { in: statuses },
            },
        });
        return result.count;
    }
}
