import { Inject, Injectable, Logger } from "@nestjs/common";
import { POST_QUEUE_REPOSITORY } from "../../domain/post-queue.repository.interface";
import type {
    IPostQueueRepository,
    CreatePostQueueSlotData,
} from "../../domain/post-queue.repository.interface";
import {
    RoundRobinKeywordService,
    KeywordOption,
} from "../services/round-robin-keyword.service";
import { SlotDateGeneratorService } from "../services/slot-date-generator.service";

export interface GenerateQueueSlotsInput {
    profileId: string;
    articlesPerMonth: number;
    publicationDay: number;
    publicationHour: number;
    publicationMin: number;
    timezone: string;
    keywords: KeywordOption[];
    /**
     * Optional one-shot anchor. When provided, the first batch is anchored to
     * this date's month/day instead of the current month + publicationDay.
     * Past slots are still filtered out by the `date > now` guard below.
     */
    startDate?: Date | null;
}

export interface GenerateQueueSlotsResult {
    created: number;
    skipped: number;
}

@Injectable()
export class GenerateQueueSlotsUseCase {
    private readonly logger = new Logger(GenerateQueueSlotsUseCase.name);

    constructor(
        @Inject(POST_QUEUE_REPOSITORY)
        private readonly postQueueRepository: IPostQueueRepository,
        private readonly roundRobin: RoundRobinKeywordService,
        private readonly dateGenerator: SlotDateGeneratorService,
    ) {}

    async execute(
        input: GenerateQueueSlotsInput,
    ): Promise<GenerateQueueSlotsResult> {
        const {
            profileId,
            articlesPerMonth,
            publicationDay,
            publicationHour,
            publicationMin,
            timezone,
            keywords,
            startDate,
        } = input;

        if (keywords.length === 0) {
            this.logger.warn(
                `No active keywords for profile ${profileId} — skipping queue generation`,
            );
            return { created: 0, skipped: 0 };
        }

        const now = new Date();

        // Anchor the first batch. By default we anchor to the current month at
        // the profile's publicationDay. A one-shot startDate overrides both the
        // starting month/year and the day-of-month for this generation only.
        const anchorYear = startDate?.getUTCFullYear() ?? now.getUTCFullYear();
        const anchorMonth = startDate
            ? startDate.getUTCMonth() + 1
            : now.getUTCMonth() + 1;
        const anchorDay = startDate ? startDate.getUTCDate() : publicationDay;
        const nextMonth = anchorMonth === 12 ? 1 : anchorMonth + 1;
        const nextYear = anchorMonth === 12 ? anchorYear + 1 : anchorYear;

        // Generate candidate dates for current + next month
        const candidateDates = [
            ...this.dateGenerator.generateForMonth(
                anchorYear,
                anchorMonth,
                articlesPerMonth,
                anchorDay,
                publicationHour,
                publicationMin,
                timezone,
            ),
            ...this.dateGenerator.generateForMonth(
                nextYear,
                nextMonth,
                articlesPerMonth,
                anchorDay,
                publicationHour,
                publicationMin,
                timezone,
            ),
        ].filter((date) => date > now); // only future dates

        if (candidateDates.length === 0) {
            this.logger.log(
                `No future slots to generate for profile ${profileId}`,
            );
            return { created: 0, skipped: 0 };
        }

        // Skip dates that already have a slot (idempotent)
        const existingDates =
            await this.postQueueRepository.findExistingSlotDates(profileId);
        const existingTimes = new Set(existingDates.map((d) => d.getTime()));
        const newDates = candidateDates.filter(
            (d) => !existingTimes.has(d.getTime()),
        );
        const skipped = candidateDates.length - newDates.length;

        if (newDates.length === 0) {
            this.logger.log(`All slots already exist for profile ${profileId}`);
            return { created: 0, skipped };
        }

        // Round-robin keyword assignment for the whole batch
        const lastKeywordId =
            await this.postQueueRepository.findLastSlotKeywordId(profileId);
        const keywordIds = this.roundRobin.assignKeywordsForBatch(
            keywords,
            newDates.length,
            lastKeywordId,
        );

        const slots: CreatePostQueueSlotData[] = newDates.map((date, i) => ({
            seoProfileId: profileId,
            keywordId: keywordIds[i] ?? null,
            scheduledDate: date,
        }));

        const created = await this.postQueueRepository.createMany(slots);
        this.logger.log(
            `Generated ${created} queue slots for profile ${profileId} (skipped ${skipped})`,
        );
        return { created, skipped };
    }
}
