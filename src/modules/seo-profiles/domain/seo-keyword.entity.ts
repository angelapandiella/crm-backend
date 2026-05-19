export enum KeywordPriority {
    LOW = "LOW",
    MEDIUM = "MEDIUM",
    HIGH = "HIGH",
}

export class SeoKeywordEntity {
    id: string;
    profileId: string;
    keyword: string;
    priority: KeywordPriority;
    isActive: boolean;
    createdAt: Date;
}
