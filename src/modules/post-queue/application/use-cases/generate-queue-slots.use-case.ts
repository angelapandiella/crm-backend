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
        } = input;

        if (keywords.length === 0) {
            this.logger.warn(
                `No active keywords for profile ${profileId} — skipping queue generation`,
            );
            return { created: 0, skipped: 0 };
        }

        const now = new Date();
        const thisYear = now.getUTCFullYear();
        const thisMonth = now.getUTCMonth() + 1;
        const nextMonth = thisMonth === 12 ? 1 : thisMonth + 1;
        const nextYear = thisMonth === 12 ? thisYear + 1 : thisYear;

        // Generate candidate dates for current + next month
        const candidateDates = [
            ...this.dateGenerator.generateForMonth(
                thisYear,
                thisMonth,
                articlesPerMonth,
                publicationDay,
                publicationHour,
                publicationMin,
                timezone,
            ),
            ...this.dateGenerator.generateForMonth(
                nextYear,
                nextMonth,
                articlesPerMonth,
                publicationDay,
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
