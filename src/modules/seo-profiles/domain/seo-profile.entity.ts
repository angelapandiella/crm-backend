export class SeoProfileEntity {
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
    createdAt: Date;
    updatedAt: Date;
}
