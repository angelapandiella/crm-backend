import {
    BadRequestException,
    ForbiddenException,
    NotFoundException,
} from "@nestjs/common";
import {
    RoundRobinKeywordService,
    KeywordOption,
} from "../services/round-robin-keyword.service";
import { SlotDateGeneratorService } from "../services/slot-date-generator.service";
import { GenerateQueueSlotsUseCase } from "./generate-queue-slots.use-case";
import { FindQueueSlotsUseCase } from "./find-queue-slots.use-case";
import { RetrySlotUseCase } from "./retry-slot.use-case";
import { QueueStatus } from "../../domain/post-queue.entity";
import { ClientPermission } from "../../../clients/domain/user-client.entity";

// ─── RoundRobinKeywordService ─────────────────────────────────────────────────

describe("RoundRobinKeywordService", () => {
    let service: RoundRobinKeywordService;

    const kws: KeywordOption[] = [
        { id: "kw-high", keyword: "high-kw", priority: "HIGH" },
        { id: "kw-med", keyword: "med-kw", priority: "MEDIUM" },
        { id: "kw-low", keyword: "low-kw", priority: "LOW" },
    ];

    beforeEach(() => {
        service = new RoundRobinKeywordService();
    });

    it("getNextKeyword: returns first (highest priority) when no lastKeywordId", () => {
        const next = service.getNextKeyword(kws, null);
        expect(next.id).toBe("kw-high");
    });

    it("getNextKeyword: advances to next in priority-sorted order", () => {
        const next = service.getNextKeyword(kws, "kw-high");
        expect(next.id).toBe("kw-med");
    });

    it("getNextKeyword: wraps around to start after last keyword", () => {
        const next = service.getNextKeyword(kws, "kw-low");
        expect(next.id).toBe("kw-high");
    });

    it("getNextKeyword: returns first when lastKeywordId not in list", () => {
        const next = service.getNextKeyword(kws, "unknown");
        expect(next.id).toBe("kw-high");
    });

    it("getSecondaryKeywords: excludes primary and limits to 2", () => {
        const extra: KeywordOption[] = [
            ...kws,
            { id: "kw-4", keyword: "extra", priority: "LOW" },
        ];
        const secondaries = service.getSecondaryKeywords(extra, "kw-high");
        expect(secondaries).toHaveLength(2);
        expect(secondaries.map((k) => k.id)).not.toContain("kw-high");
    });

    it("getSecondaryKeywords: returns all when fewer than 2 remain", () => {
        const two = [kws[0], kws[1]];
        expect(service.getSecondaryKeywords(two, "kw-high")).toHaveLength(1);
    });

    it("assignKeywordsForBatch: assigns correct count of keyword ids", () => {
        const ids = service.assignKeywordsForBatch(kws, 5, null);
        expect(ids).toHaveLength(5);
        expect(ids.every((id) => typeof id === "string")).toBe(true);
    });

    it("assignKeywordsForBatch: rotates through keywords in round-robin", () => {
        const ids = service.assignKeywordsForBatch(kws, 6, null);
        // HIGH, MEDIUM, LOW, HIGH, MEDIUM, LOW
        expect(ids[0]).toBe("kw-high");
        expect(ids[3]).toBe("kw-high");
    });

    it("assignKeywordsForBatch: returns null-filled array when no keywords", () => {
        const ids = service.assignKeywordsForBatch([], 3, null);
        expect(ids).toEqual([null, null, null]);
    });

    it("sorts by priority HIGH > MEDIUM > LOW", () => {
        const shuffled: KeywordOption[] = [
            { id: "l", keyword: "l", priority: "LOW" },
            { id: "h", keyword: "h", priority: "HIGH" },
            { id: "m", keyword: "m", priority: "MEDIUM" },
        ];
        const ids = service.assignKeywordsForBatch(shuffled, 3, null);
        expect(ids).toEqual(["h", "m", "l"]);
    });
});

// ─── SlotDateGeneratorService ─────────────────────────────────────────────────

describe("SlotDateGeneratorService", () => {
    let service: SlotDateGeneratorService;
    beforeEach(() => {
        service = new SlotDateGeneratorService();
    });

    it("generateForMonth: returns correct number of dates", () => {
        const dates = service.generateForMonth(2026, 6, 4, 1, 9, 0, "UTC");
        expect(dates).toHaveLength(4);
    });

    it("generateForMonth: dates are in ascending order", () => {
        const dates = service.generateForMonth(2026, 6, 4, 1, 9, 0, "UTC");
        for (let i = 1; i < dates.length; i++) {
            expect(dates[i].getTime()).toBeGreaterThan(dates[i - 1].getTime());
        }
    });

    it("generateForMonth: all dates fall within the target month (UTC)", () => {
        const dates = service.generateForMonth(2026, 3, 3, 1, 9, 0, "UTC");
        dates.forEach((d) => {
            expect(d.getUTCMonth() + 1).toBe(3);
            expect(d.getUTCFullYear()).toBe(2026);
        });
    });

    it("generateForMonth: clamps day to last day of month", () => {
        // 31 articles in Feb (28 days) — last slots clamp to day 28
        const dates = service.generateForMonth(2026, 2, 5, 25, 9, 0, "UTC");
        dates.forEach((d) => {
            expect(d.getUTCDate()).toBeLessThanOrEqual(28);
        });
    });

    it("toUtc: correctly converts Europe/Madrid UTC+2 in summer", () => {
        // 9:00 CEST = 07:00 UTC
        const utc = service.toUtc(2026, 7, 15, 9, 0, "Europe/Madrid");
        expect(utc).not.toBeNull();
        expect(utc!.getUTCHours()).toBe(7);
    });

    it("toUtc: correctly converts America/New_York UTC-4 in summer", () => {
        // 9:00 EDT = 13:00 UTC
        const utc = service.toUtc(2026, 7, 15, 9, 0, "America/New_York");
        expect(utc).not.toBeNull();
        expect(utc!.getUTCHours()).toBe(13);
    });

    it("toUtc: returns null for invalid timezone", () => {
        const result = service.toUtc(2026, 1, 1, 9, 0, "Invalid/Timezone");
        expect(result).toBeNull();
    });

    it("toUtc: UTC timezone returns same hour", () => {
        const utc = service.toUtc(2026, 6, 1, 10, 30, "UTC");
        expect(utc!.getUTCHours()).toBe(10);
        expect(utc!.getUTCMinutes()).toBe(30);
    });
});

// ─── GenerateQueueSlotsUseCase ────────────────────────────────────────────────

describe("GenerateQueueSlotsUseCase", () => {
    const mockPostQueueRepo = {
        findExistingSlotDates: jest.fn(),
        findLastSlotKeywordId: jest.fn(),
        createMany: jest.fn(),
    };

    const mockRoundRobin = { assignKeywordsForBatch: jest.fn() };
    const mockDateGen = { generateForMonth: jest.fn() };

    function make() {
        return new GenerateQueueSlotsUseCase(
            mockPostQueueRepo as any,
            mockRoundRobin as any,
            mockDateGen as any,
        );
    }

    const input = {
        profileId: "profile-1",
        articlesPerMonth: 2,
        publicationDay: 1,
        publicationHour: 9,
        publicationMin: 0,
        timezone: "UTC",
        keywords: [{ id: "kw-1", keyword: "seo", priority: "HIGH" }],
    };

    beforeEach(() => jest.clearAllMocks());

    it("returns zero counts and skips when no keywords", async () => {
        const result = await make().execute({ ...input, keywords: [] });
        expect(result).toEqual({ created: 0, skipped: 0 });
        expect(mockPostQueueRepo.createMany).not.toHaveBeenCalled();
    });

    it("creates only future slots (filters past dates)", async () => {
        const futureDate = new Date(Date.now() + 86400 * 1000 * 30);
        mockDateGen.generateForMonth.mockReturnValue([futureDate]);
        mockPostQueueRepo.findExistingSlotDates.mockResolvedValue([]);
        mockPostQueueRepo.findLastSlotKeywordId.mockResolvedValue(null);
        mockRoundRobin.assignKeywordsForBatch.mockReturnValue(["kw-1"]);
        mockPostQueueRepo.createMany.mockResolvedValue(1);

        const result = await make().execute(input);
        expect(result).toEqual({ created: 1, skipped: 0 });
        expect(mockPostQueueRepo.createMany).toHaveBeenCalledWith(
            expect.arrayContaining([
                expect.objectContaining({ seoProfileId: "profile-1" }),
            ]),
        );
    });

    it("is idempotent — counts existing dates as skipped", async () => {
        const futureDate = new Date(Date.now() + 86400 * 1000 * 10);
        mockDateGen.generateForMonth.mockReturnValue([futureDate]);
        mockPostQueueRepo.findExistingSlotDates.mockResolvedValue([futureDate]);
        mockPostQueueRepo.createMany.mockResolvedValue(0);

        const result = await make().execute(input);
        // Both months emit the same future date → 2 candidates, both pre-existing.
        expect(result).toEqual({ created: 0, skipped: 2 });
        expect(mockPostQueueRepo.createMany).not.toHaveBeenCalled();
    });

    it("returns zero counts when all candidate dates are in the past", async () => {
        const pastDate = new Date(Date.now() - 86400 * 1000);
        mockDateGen.generateForMonth.mockReturnValue([pastDate]);
        const result = await make().execute(input);
        expect(result).toEqual({ created: 0, skipped: 0 });
    });

    it("anchors the first batch to startDate's month/day when provided", async () => {
        mockDateGen.generateForMonth.mockReturnValue([]);
        // 2099-09-14 → start month Sep, day 14, then roll to Oct
        await make().execute({
            ...input,
            startDate: new Date("2099-09-14T00:00:00.000Z"),
        });
        // First call: anchor month/year/day from startDate (not publicationDay=1)
        expect(mockDateGen.generateForMonth).toHaveBeenNthCalledWith(
            1,
            2099,
            9,
            input.articlesPerMonth,
            14,
            input.publicationHour,
            input.publicationMin,
            input.timezone,
        );
        // Second call: the following month, same anchored day
        expect(mockDateGen.generateForMonth).toHaveBeenNthCalledWith(
            2,
            2099,
            10,
            input.articlesPerMonth,
            14,
            input.publicationHour,
            input.publicationMin,
            input.timezone,
        );
    });
});

// ─── FindQueueSlotsUseCase ────────────────────────────────────────────────────

describe("FindQueueSlotsUseCase", () => {
    const mockPostQueueRepo = {
        findByClientId: jest.fn(),
        findById: jest.fn(),
        findClientIdById: jest.fn(),
    };

    const mockClientRepo = {
        findById: jest.fn(),
        findUserClient: jest.fn(),
    };

    function make() {
        return new FindQueueSlotsUseCase(
            mockPostQueueRepo as any,
            mockClientRepo as any,
        );
    }

    const adminUser = { id: "admin-1", role: "ADMIN" };
    const editorUser = { id: "editor-1", role: "EDITOR" };
    const slot = {
        id: "slot-1",
        seoProfileId: "p-1",
        status: QueueStatus.PENDING,
    };

    beforeEach(() => jest.clearAllMocks());

    const pagination = { page: 1, pageSize: 50, skip: 0, take: 50 };

    it("admin can list all slots for a client", async () => {
        mockClientRepo.findById.mockResolvedValue({ id: "client-1" });
        mockPostQueueRepo.findByClientId.mockResolvedValue({
            items: [slot],
            total: 1,
        });
        const result = await make().byClientId(
            "client-1",
            adminUser,
            pagination,
        );
        expect(result).toEqual({ items: [slot], total: 1 });
    });

    it("editor without membership gets ForbiddenException", async () => {
        mockClientRepo.findById.mockResolvedValue({ id: "client-1" });
        mockClientRepo.findUserClient.mockResolvedValue(null);
        await expect(
            make().byClientId("client-1", editorUser, pagination),
        ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("forwards status + q filters to the repository", async () => {
        mockClientRepo.findById.mockResolvedValue({ id: "client-1" });
        mockPostQueueRepo.findByClientId.mockResolvedValue({
            items: [],
            total: 0,
        });
        await make().byClientId("client-1", adminUser, pagination, {
            statuses: [QueueStatus.FAILED],
            q: "seo",
        });
        expect(mockPostQueueRepo.findByClientId).toHaveBeenCalledWith(
            "client-1",
            pagination,
            { statuses: [QueueStatus.FAILED], q: "seo" },
        );
    });

    it("throws NotFoundException when client not found", async () => {
        mockClientRepo.findById.mockResolvedValue(null);
        await expect(
            make().byClientId("missing", adminUser, pagination),
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("admin can fetch any slot by id (no membership check)", async () => {
        mockPostQueueRepo.findById.mockResolvedValue(slot);
        expect(await make().byId("slot-1", adminUser)).toEqual(slot);
        expect(mockClientRepo.findUserClient).not.toHaveBeenCalled();
    });

    it("editor with membership can fetch slot by id", async () => {
        mockPostQueueRepo.findById.mockResolvedValue(slot);
        mockPostQueueRepo.findClientIdById.mockResolvedValue("client-1");
        mockClientRepo.findUserClient.mockResolvedValue({
            permission: ClientPermission.EDITOR,
        });
        expect(await make().byId("slot-1", editorUser)).toEqual(slot);
    });

    it("editor without membership cannot fetch slot by id", async () => {
        mockPostQueueRepo.findById.mockResolvedValue(slot);
        mockPostQueueRepo.findClientIdById.mockResolvedValue("client-1");
        mockClientRepo.findUserClient.mockResolvedValue(null);
        await expect(make().byId("slot-1", editorUser)).rejects.toBeInstanceOf(
            ForbiddenException,
        );
    });

    it("throws NotFoundException when slot not found by id", async () => {
        mockPostQueueRepo.findById.mockResolvedValue(null);
        await expect(make().byId("missing", adminUser)).rejects.toBeInstanceOf(
            NotFoundException,
        );
    });
});

// ─── RetrySlotUseCase ─────────────────────────────────────────────────────────

describe("RetrySlotUseCase", () => {
    const mockPostQueueRepo = {
        findById: jest.fn(),
        findClientIdById: jest.fn(),
        updateStatus: jest.fn(),
        resetForManualRetry: jest.fn(),
    };
    const mockClientRepo = {
        findUserClient: jest.fn(),
    };
    const mockQueueEvents = { emitChanged: jest.fn() };

    function make() {
        return new RetrySlotUseCase(
            mockPostQueueRepo as any,
            mockClientRepo as any,
            mockQueueEvents as any,
        );
    }

    const admin = { id: "admin-1", role: "ADMIN" } as const;
    const editorOwner = { id: "editor-1", role: "EDITOR" } as const;
    const editorOther = { id: "editor-2", role: "EDITOR" } as const;
    const failedSlot = { id: "slot-1", status: QueueStatus.FAILED };

    beforeEach(() => {
        jest.clearAllMocks();
        mockPostQueueRepo.findClientIdById.mockResolvedValue("client-1");
        mockClientRepo.findUserClient.mockResolvedValue(null);
    });

    it("resets a FAILED slot to PENDING (ADMIN)", async () => {
        mockPostQueueRepo.findById.mockResolvedValue(failedSlot);
        mockPostQueueRepo.resetForManualRetry.mockResolvedValue(undefined);
        await make().execute("slot-1", admin);
        expect(mockPostQueueRepo.resetForManualRetry).toHaveBeenCalledWith(
            "slot-1",
        );
    });

    it("resets a FAILED slot to PENDING (OWNER)", async () => {
        mockPostQueueRepo.findById.mockResolvedValue(failedSlot);
        mockClientRepo.findUserClient.mockResolvedValue({
            permission: ClientPermission.OWNER,
        });
        await make().execute("slot-1", editorOwner);
        expect(mockPostQueueRepo.resetForManualRetry).toHaveBeenCalled();
    });

    it("throws ForbiddenException when EDITOR without OWNER", async () => {
        mockPostQueueRepo.findById.mockResolvedValue(failedSlot);
        mockClientRepo.findUserClient.mockResolvedValue({
            permission: ClientPermission.EDITOR,
        });
        await expect(
            make().execute("slot-1", editorOther),
        ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("throws ForbiddenException when EDITOR without membership", async () => {
        mockPostQueueRepo.findById.mockResolvedValue(failedSlot);
        await expect(
            make().execute("slot-1", editorOther),
        ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("throws NotFoundException when slot not found", async () => {
        mockPostQueueRepo.findById.mockResolvedValue(null);
        await expect(make().execute("missing", admin)).rejects.toBeInstanceOf(
            NotFoundException,
        );
    });

    it("throws BadRequestException when slot is not FAILED", async () => {
        mockPostQueueRepo.findById.mockResolvedValue({
            id: "slot-1",
            status: QueueStatus.COMPLETED,
        });
        await expect(make().execute("slot-1", admin)).rejects.toBeInstanceOf(
            BadRequestException,
        );
    });

    it.each([
        QueueStatus.PENDING,
        QueueStatus.PROCESSING,
        QueueStatus.COMPLETED,
        QueueStatus.CANCELLED,
    ])("throws BadRequestException for status %s", async (status) => {
        mockPostQueueRepo.findById.mockResolvedValue({ id: "slot-1", status });
        await expect(make().execute("slot-1", admin)).rejects.toBeInstanceOf(
            BadRequestException,
        );
    });
});
