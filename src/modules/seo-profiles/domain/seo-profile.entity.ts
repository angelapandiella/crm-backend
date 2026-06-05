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
    /**
     * Optional one-shot anchor for the first queue generation. When set, the
     * generator uses this date's month/day as the starting point instead of the
     * current month + publicationDay. Cleared once slots are actually created.
     */
    queueStartDate: Date | null;
    createdAt: Date;
    updatedAt: Date;
}
