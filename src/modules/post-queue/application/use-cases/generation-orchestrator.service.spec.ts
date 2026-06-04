import { GenerationOrchestratorService } from "../services/generation-orchestrator.service";
import { QueueStatus, PostQueueEntity } from "../../domain/post-queue.entity";
import { ArticleStatus } from "../../../articles/domain/article.entity";

const mockPostQueueRepo = {
    findDueSlots: jest.fn(),
    findClientIdById: jest.fn().mockResolvedValue("client-1"),
    updateStatus: jest.fn(),
    requeueForRetry: jest.fn(),
    linkArticle: jest.fn(),
    incrementAttempt: jest.fn(),
};

const mockArticleRepo = {
    create: jest.fn(),
    update: jest.fn(),
};

const mockClientRepo = {};

const mockPrisma = {
    seoProfile: { findUnique: jest.fn() },
    seoKeyword: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
    },
};

const mockGemini = { generateArticle: jest.fn() };
const mockPromptBuilder = { build: jest.fn().mockReturnValue("prompt text") };
const mockWordpress = { createDraft: jest.fn() };
const mockRoundRobin = { getSecondaryKeywords: jest.fn().mockReturnValue([]) };
const mockQueueEvents = { emitChanged: jest.fn() };

function make() {
    return new GenerationOrchestratorService(
        mockPostQueueRepo as any,
        mockArticleRepo as any,
        mockClientRepo as any,
        mockPrisma as any,
        mockGemini as any,
        mockPromptBuilder,
        mockWordpress as any,
        mockRoundRobin as any,
        mockQueueEvents as any,
    );
}

const baseSlot: PostQueueEntity = {
    id: "slot-1",
    seoProfileId: "profile-1",
    keywordId: "kw-1",
    scheduledDate: new Date(),
    status: QueueStatus.PENDING,
    attemptCount: 0,
    errorLog: null,
    articleId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
};

const profileWithClient = {
    id: "profile-1",
    blogContext: "Tech blog",
    editorialTone: "Pro",
    client: {
        id: "client-1",
        wpUrl: "https://acme.com",
        wpUser: "admin",
        wpAppPassword: "enc:pass",
        createdByUserId: "admin-1",
    },
};

const keyword = { id: "kw-1", keyword: "seo tips" };
const article = { id: "article-1", status: ArticleStatus.GENERATING };
const generated = {
    title: "SEO Tips",
    content: "<p>Content</p>",
    metaDescription: "Meta",
};

beforeEach(() => {
    jest.clearAllMocks();
    mockPostQueueRepo.updateStatus.mockResolvedValue(undefined);
    mockPostQueueRepo.linkArticle.mockResolvedValue(undefined);
    mockPrisma.seoProfile.findUnique.mockResolvedValue(profileWithClient);
    mockPrisma.seoKeyword.findUnique.mockResolvedValue(keyword);
    mockPrisma.seoKeyword.findMany.mockResolvedValue([keyword]);
    mockArticleRepo.create.mockResolvedValue(article);
    mockArticleRepo.update.mockResolvedValue(article);
    mockGemini.generateArticle.mockResolvedValue(generated);
    mockWordpress.createDraft.mockResolvedValue({ wpPostId: 123 });
});

describe("GenerationOrchestratorService", () => {
    describe("processDueSlots", () => {
        it("does nothing when no due slots", async () => {
            mockPostQueueRepo.findDueSlots.mockResolvedValue([]);
            await make().processDueSlots();
            expect(mockPostQueueRepo.updateStatus).not.toHaveBeenCalled();
        });

        it("skips execution if already running (lock guard)", async () => {
            mockPostQueueRepo.findDueSlots.mockResolvedValue([baseSlot]);
            const service = make();
            // Simulate already running
            (service as any).isRunning = true;
            await service.processDueSlots();
            expect(mockPostQueueRepo.findDueSlots).not.toHaveBeenCalled();
        });

        it("processes slots in chunks of 3", async () => {
            const slots = Array.from({ length: 4 }, (_, i) => ({
                ...baseSlot,
                id: `slot-${i}`,
            }));
            mockPostQueueRepo.findDueSlots.mockResolvedValue(slots);
            const service = make();
            const processSlotSpy = jest
                .spyOn(service, "processSlot")
                .mockResolvedValue(undefined);
            await service.processDueSlots();
            expect(processSlotSpy).toHaveBeenCalledTimes(4);
        });

        it("releases the lock after processing (even on error)", async () => {
            mockPostQueueRepo.findDueSlots.mockRejectedValue(
                new Error("DB error"),
            );
            const service = make();
            try {
                await service.processDueSlots();
            } catch {
                /* expected */
            }
            expect((service as any).isRunning).toBe(false);
        });
    });

    describe("processSlot", () => {
        it("full happy path: marks PROCESSING → creates article → generates → posts → COMPLETED", async () => {
            await make().processSlot(baseSlot);

            expect(mockPostQueueRepo.updateStatus).toHaveBeenCalledWith(
                "slot-1",
                QueueStatus.PROCESSING,
            );
            expect(mockArticleRepo.create).toHaveBeenCalledWith(
                expect.objectContaining({ status: ArticleStatus.GENERATING }),
            );
            expect(mockGemini.generateArticle).toHaveBeenCalledWith(
                "prompt text",
            );
            expect(mockWordpress.createDraft).toHaveBeenCalled();
            expect(mockPostQueueRepo.updateStatus).toHaveBeenCalledWith(
                "slot-1",
                QueueStatus.COMPLETED,
            );
        });

        it("links generated article to slot", async () => {
            await make().processSlot(baseSlot);
            expect(mockPostQueueRepo.linkArticle).toHaveBeenCalledWith(
                "slot-1",
                "article-1",
            );
        });

        it("saves WP post id to article", async () => {
            await make().processSlot(baseSlot);
            expect(mockArticleRepo.update).toHaveBeenCalledWith(
                "article-1",
                expect.objectContaining({ wpPostId: 123 }),
            );
        });

        it("increments attempt and re-queues with scheduledDate=now on first failure", async () => {
            mockGemini.generateArticle.mockRejectedValue(
                new Error("LLM error"),
            );
            mockPostQueueRepo.incrementAttempt.mockResolvedValue({
                ...baseSlot,
                attemptCount: 1,
            });

            await make().processSlot(baseSlot);

            expect(mockPostQueueRepo.incrementAttempt).toHaveBeenCalledWith(
                "slot-1",
            );
            // requeueForRetry resets scheduledDate to now() so the cron can pick
            // the slot up on the next tick regardless of its original schedule.
            expect(mockPostQueueRepo.requeueForRetry).toHaveBeenCalledWith(
                "slot-1",
                expect.any(String),
            );
        });

        it("marks slot as FAILED after 3 attempts", async () => {
            const slot3 = { ...baseSlot, attemptCount: 2 };
            mockGemini.generateArticle.mockRejectedValue(
                new Error("Still failing"),
            );
            mockPostQueueRepo.incrementAttempt.mockResolvedValue({
                ...slot3,
                attemptCount: 3,
            });

            await make().processSlot(slot3);

            expect(mockPostQueueRepo.updateStatus).toHaveBeenCalledWith(
                "slot-1",
                QueueStatus.FAILED,
                expect.any(String),
            );
        });

        it("marks linked article as FAILED when slot permanently fails", async () => {
            const slotWithArticle = {
                ...baseSlot,
                attemptCount: 2,
                articleId: "article-existing",
            };
            mockGemini.generateArticle.mockRejectedValue(new Error("Fail"));
            mockPostQueueRepo.incrementAttempt.mockResolvedValue({
                ...slotWithArticle,
                attemptCount: 3,
            });

            await make().processSlot(slotWithArticle);

            expect(mockArticleRepo.update).toHaveBeenCalledWith(
                "article-existing",
                { status: ArticleStatus.FAILED },
            );
        });

        it("throws and handles error when profile/client not found", async () => {
            mockPrisma.seoProfile.findUnique.mockResolvedValue(null);
            mockPostQueueRepo.incrementAttempt.mockResolvedValue({
                ...baseSlot,
                attemptCount: 1,
            });

            await make().processSlot(baseSlot);
            // Should handle failure gracefully (increment attempt)
            expect(mockPostQueueRepo.incrementAttempt).toHaveBeenCalled();
        });

        it("handles missing keyword gracefully", async () => {
            mockPrisma.seoKeyword.findUnique.mockResolvedValue(null);
            mockPostQueueRepo.incrementAttempt.mockResolvedValue({
                ...baseSlot,
                attemptCount: 1,
            });

            await make().processSlot(baseSlot);
            expect(mockPostQueueRepo.incrementAttempt).toHaveBeenCalled();
        });

        it("uses secondary keywords from round-robin service in prompt", async () => {
            mockRoundRobin.getSecondaryKeywords.mockReturnValue([
                { id: "kw-2", keyword: "secondary", priority: "LOW" },
            ]);
            await make().processSlot(baseSlot);
            expect(mockPromptBuilder.build).toHaveBeenCalledWith(
                expect.objectContaining({ secondaryKeywords: ["secondary"] }),
            );
        });

        it("reuses the article already linked to the slot on a retry", async () => {
            // Slot requeued after a prior failed attempt: it already carries an
            // article. We must reset that row, not create a second one.
            const retried = {
                ...baseSlot,
                articleId: "article-1",
                attemptCount: 1,
            };
            await make().processSlot(retried);

            expect(mockArticleRepo.create).not.toHaveBeenCalled();
            expect(mockPostQueueRepo.linkArticle).not.toHaveBeenCalled();
            expect(mockArticleRepo.update).toHaveBeenCalledWith(
                "article-1",
                expect.objectContaining({ status: ArticleStatus.GENERATING }),
            );
        });

        it("fails the article created during the same failing final attempt", async () => {
            // First-ever attempt that exhausts the budget: the article is created
            // in *this* attempt (slot.articleId starts null) and must still be
            // marked FAILED rather than left stuck at GENERATING.
            const lastTry = { ...baseSlot, attemptCount: 2, articleId: null };
            mockGemini.generateArticle.mockRejectedValue(new Error("LLM down"));
            mockPostQueueRepo.incrementAttempt.mockResolvedValue({
                ...lastTry,
                attemptCount: 3,
            });

            await make().processSlot(lastTry);

            expect(mockArticleRepo.create).toHaveBeenCalled();
            expect(mockArticleRepo.update).toHaveBeenCalledWith("article-1", {
                status: ArticleStatus.FAILED,
            });
        });
    });
});
