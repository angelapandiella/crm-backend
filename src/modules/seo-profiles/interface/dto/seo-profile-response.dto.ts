import { SeoProfileEntity } from "../../domain/seo-profile.entity";
import {
    SeoKeywordEntity,
    KeywordPriority,
} from "../../domain/seo-keyword.entity";

export class SeoKeywordResponseDto {
    id: string;
    profileId: string;
    keyword: string;
    priority: KeywordPriority;
    isActive: boolean;
    createdAt: Date;

    static fromEntity(e: SeoKeywordEntity): SeoKeywordResponseDto {
        const dto = new SeoKeywordResponseDto();
        dto.id = e.id;
        dto.profileId = e.profileId;
        dto.keyword = e.keyword;
        dto.priority = e.priority;
        dto.isActive = e.isActive;
        dto.createdAt = e.createdAt;
        return dto;
    }
}

export class SeoProfileResponseDto {
    id: string;
    clientId: string;
    blogContext: string;
    editorialTone: string;
    articlesPerMonth: number;
    publicationDay: number;
    publicationHour: number;
    publicationMin: number;
    timezone: string;
    lastQueueRegenerationAt: Date | null;
    queueStartDate: Date | null;
    createdAt: Date;
    updatedAt: Date;

    static fromEntity(e: SeoProfileEntity): SeoProfileResponseDto {
        const dto = new SeoProfileResponseDto();
        dto.id = e.id;
        dto.clientId = e.clientId;
        dto.blogContext = e.blogContext;
        dto.editorialTone = e.editorialTone;
        dto.articlesPerMonth = e.articlesPerMonth;
        dto.publicationDay = e.publicationDay;
        dto.publicationHour = e.publicationHour;
        dto.publicationMin = e.publicationMin;
        dto.timezone = e.timezone;
        dto.lastQueueRegenerationAt = e.lastQueueRegenerationAt;
        dto.queueStartDate = e.queueStartDate;
        dto.createdAt = e.createdAt;
        dto.updatedAt = e.updatedAt;
        return dto;
    }
}
