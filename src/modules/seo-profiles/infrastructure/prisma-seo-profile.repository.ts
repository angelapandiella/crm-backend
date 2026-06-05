import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../shared/prisma/prisma.service";
import { SEO_PROFILE_REPOSITORY } from "../domain/seo-profile.repository.interface";
import type {
    ISeoProfileRepository,
    CreateSeoProfileData,
    UpdateSeoProfileData,
    CreateKeywordData,
    UpdateKeywordData,
    FindKeywordsFilters,
} from "../domain/seo-profile.repository.interface";
import { SeoProfileEntity } from "../domain/seo-profile.entity";
import {
    SeoKeywordEntity,
    KeywordPriority,
} from "../domain/seo-keyword.entity";
import type { Prisma, SeoProfile, SeoKeyword } from "@prisma/client";
import type { PageResult, PaginationParams } from "@shared/pagination";

@Injectable()
export class PrismaSeoProfileRepository implements ISeoProfileRepository {
    constructor(private readonly prisma: PrismaService) {}

    // ── Mappers ──────────────────────────────────────────────────────────────────

    private toProfileEntity(r: SeoProfile): SeoProfileEntity {
        const e = new SeoProfileEntity();
        e.id = r.id;
        e.clientId = r.clientId;
        e.blogContext = r.blogContext;
        e.editorialTone = r.editorialTone;
        e.articlesPerMonth = r.articlesPerMonth;
        e.publicationDay = r.publicationDay;
        e.publicationHour = r.publicationHour;
        e.publicationMin = r.publicationMin;
        e.timezone = r.timezone;
        e.lastQueueRegenerationAt = r.lastQueueRegenerationAt;
        e.queueStartDate = r.queueStartDate;
        e.createdAt = r.createdAt;
        e.updatedAt = r.updatedAt;
        return e;
    }

    private toKeywordEntity(r: SeoKeyword): SeoKeywordEntity {
        const e = new SeoKeywordEntity();
        e.id = r.id;
        e.profileId = r.profileId;
        e.keyword = r.keyword;
        e.priority = r.priority as KeywordPriority;
        e.isActive = r.isActive;
        e.createdAt = r.createdAt;
        return e;
    }

    // ── SeoProfile ───────────────────────────────────────────────────────────────

    async findByClientId(clientId: string): Promise<SeoProfileEntity | null> {
        const r = await this.prisma.seoProfile.findUnique({
            where: { clientId },
        });
        return r ? this.toProfileEntity(r) : null;
    }

    async create(data: CreateSeoProfileData): Promise<SeoProfileEntity> {
        const r = await this.prisma.seoProfile.create({ data });
        return this.toProfileEntity(r);
    }

    async update(
        clientId: string,
        data: UpdateSeoProfileData,
    ): Promise<SeoProfileEntity> {
        const r = await this.prisma.seoProfile.update({
            where: { clientId },
            data,
        });
        return this.toProfileEntity(r);
    }

    async touchLastQueueRegeneration(
        profileId: string,
        at: Date,
    ): Promise<void> {
        await this.prisma.seoProfile.update({
            where: { id: profileId },
            data: { lastQueueRegenerationAt: at },
        });
    }

    async clearQueueStartDate(profileId: string): Promise<void> {
        await this.prisma.seoProfile.update({
            where: { id: profileId },
            data: { queueStartDate: null },
        });
    }

    // ── SeoKeyword ───────────────────────────────────────────────────────────────

    async findKeywordById(id: string): Promise<SeoKeywordEntity | null> {
        const r = await this.prisma.seoKeyword.findUnique({ where: { id } });
        return r ? this.toKeywordEntity(r) : null;
    }

    async findKeywordsByProfileId(
        profileId: string,
    ): Promise<SeoKeywordEntity[]> {
        const records = await this.prisma.seoKeyword.findMany({
            where: { profileId },
            orderBy: { createdAt: "asc" },
        });
        return records.map(this.toKeywordEntity.bind(this));
    }

    async findKeywordsByProfileIdPaginated(
        profileId: string,
        pagination: PaginationParams,
        filters?: FindKeywordsFilters,
    ): Promise<PageResult<SeoKeywordEntity>> {
        const where: Prisma.SeoKeywordWhereInput = {
            profileId,
            ...(filters?.active !== undefined && { isActive: filters.active }),
            ...(filters?.priority && { priority: filters.priority }),
            ...(filters?.q && {
                keyword: { contains: filters.q, mode: "insensitive" },
            }),
        };
        const [records, total] = await this.prisma.$transaction([
            this.prisma.seoKeyword.findMany({
                where,
                orderBy: { createdAt: "asc" },
                skip: pagination.skip,
                take: pagination.take,
            }),
            this.prisma.seoKeyword.count({ where }),
        ]);
        return {
            items: records.map(this.toKeywordEntity.bind(this)),
            total,
        };
    }

    async findKeywordByText(
        profileId: string,
        keyword: string,
    ): Promise<SeoKeywordEntity | null> {
        const r = await this.prisma.seoKeyword.findUnique({
            where: { profileId_keyword: { profileId, keyword } },
        });
        return r ? this.toKeywordEntity(r) : null;
    }

    async createKeyword(data: CreateKeywordData): Promise<SeoKeywordEntity> {
        const r = await this.prisma.seoKeyword.create({
            data: {
                profileId: data.profileId,
                keyword: data.keyword,
                priority: data.priority ?? "LOW",
            },
        });
        return this.toKeywordEntity(r);
    }

    async updateKeyword(
        id: string,
        data: UpdateKeywordData,
    ): Promise<SeoKeywordEntity> {
        const r = await this.prisma.seoKeyword.update({ where: { id }, data });
        return this.toKeywordEntity(r);
    }

    async setKeywordActive(id: string, isActive: boolean): Promise<void> {
        await this.prisma.seoKeyword.update({
            where: { id },
            data: { isActive },
        });
    }
}
