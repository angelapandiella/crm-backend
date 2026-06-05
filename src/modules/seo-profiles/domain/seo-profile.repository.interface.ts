import { SeoProfileEntity } from "./seo-profile.entity";
import { SeoKeywordEntity, KeywordPriority } from "./seo-keyword.entity";
import type { PageResult, PaginationParams } from "@shared/pagination";

export const SEO_PROFILE_REPOSITORY = Symbol("SEO_PROFILE_REPOSITORY");

export interface CreateSeoProfileData {
    clientId: string;
    blogContext: string;
    editorialTone: string;
    articlesPerMonth: number;
    publicationDay: number;
    publicationHour: number;
    publicationMin: number;
    timezone: string;
    queueStartDate?: Date | null;
}

export interface UpdateSeoProfileData {
    blogContext?: string;
    editorialTone?: string;
    articlesPerMonth?: number;
    publicationDay?: number;
    publicationHour?: number;
    publicationMin?: number;
    timezone?: string;
    queueStartDate?: Date | null;
}

export interface CreateKeywordData {
    profileId: string;
    keyword: string;
    priority?: KeywordPriority;
}

export interface UpdateKeywordData {
    keyword?: string;
    priority?: KeywordPriority;
}

export interface FindKeywordsFilters {
    active?: boolean;
    priority?: KeywordPriority;
    q?: string;
}

export interface ISeoProfileRepository {
    findByClientId(clientId: string): Promise<SeoProfileEntity | null>;
    create(data: CreateSeoProfileData): Promise<SeoProfileEntity>;
    update(
        clientId: string,
        data: UpdateSeoProfileData,
    ): Promise<SeoProfileEntity>;
    touchLastQueueRegeneration(profileId: string, at: Date): Promise<void>;
    clearQueueStartDate(profileId: string): Promise<void>;
    findKeywordById(id: string): Promise<SeoKeywordEntity | null>;
    findKeywordsByProfileId(profileId: string): Promise<SeoKeywordEntity[]>;
    findKeywordsByProfileIdPaginated(
        profileId: string,
        pagination: PaginationParams,
        filters?: FindKeywordsFilters,
    ): Promise<PageResult<SeoKeywordEntity>>;
    findKeywordByText(
        profileId: string,
        keyword: string,
    ): Promise<SeoKeywordEntity | null>;
    createKeyword(data: CreateKeywordData): Promise<SeoKeywordEntity>;
    updateKeyword(
        id: string,
        data: UpdateKeywordData,
    ): Promise<SeoKeywordEntity>;
    setKeywordActive(id: string, isActive: boolean): Promise<void>;
}
