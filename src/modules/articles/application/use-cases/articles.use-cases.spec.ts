import {
    BadRequestException,
    ForbiddenException,
    NotFoundException,
} from "@nestjs/common";
import { ApproveArticleUseCase } from "./approve-article.use-case";
import { FindArticleUseCase } from "./find-article.use-case";
import { PublishArticleUseCase } from "./publish-article.use-case";
import { RejectArticleUseCase } from "./reject-article.use-case";
import {
    BatchApproveArticlesUseCase,
    BatchPublishArticlesUseCase,
    BatchRejectArticlesUseCase,
} from "./batch-articles.use-case";
import { PromptBuilderService } from "./../services/prompt-builder.service";
import { ArticleStatus } from "../../domain/article.entity";
import { ClientPermission } from "../../../clients/domain/user-client.entity";

// ─── shared mocks ─────────────────────────────────────────────────────────────

const mockArticleRepo = {
    findById: jest.fn(),
    findByClientId: jest.fn(),
    update: jest.fn(),
};

const mockClientRepo = {
    findById: jest.fn(),
    findUserClient: jest.fn(),
};

const mockWordpress = {
    createDraft: jest.fn(),
    createPublished: jest.fn(),
    publishExisting: jest.fn(),
    deletePost: jest.fn(),
};

const adminUser = { id: "admin-1", role: "ADMIN" };
const editorUser = { id: "editor-1", role: "EDITOR" };
const ownerMembership = { permission: ClientPermission.OWNER };
const editorMembership = { permission: ClientPermission.EDITOR };

const baseArticle = {
    id: "article-1",
    clientId: "client-1",
    createdByUserId: "admin-1",
    title: "Test Article",
    content: "<p>Hello</p>",
    metaDescription: "A test article",
    status: ArticleStatus.REVIEW_PENDING,
    wpPostId: null,
    publishedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
};

const baseClient = {
    id: "client-1",
    wpUrl: "https://acme.com",
    wpUser: "admin",
    wpAppPassword: "enc:password",
};

beforeEach(() => jest.clearAllMocks());

// ─── ApproveArticleUseCase ────────────────────────────────────────────────────

describe("ApproveArticleUseCase", () => {
    function make() {
        return new ApproveArticleUseCase(
            mockArticleRepo as any,
            mockClientRepo as any,
        );
    }

    it("transitions REVIEW_PENDING to APPROVED without touching WordPress", async () => {
        mockArticleRepo.findById.mockResolvedValue(baseArticle);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockArticleRepo.update.mockResolvedValue({
            ...baseArticle,
            status: ArticleStatus.APPROVED,
        });

        const result = await make().execute("article-1", adminUser);

        expect(result.status).toBe(ArticleStatus.APPROVED);
        expect(mockArticleRepo.update).toHaveBeenCalledWith("article-1", {
            status: ArticleStatus.APPROVED,
        });
        expect(mockWordpress.publishExisting).not.toHaveBeenCalled();
        expect(mockWordpress.createPublished).not.toHaveBeenCalled();
    });

    it("is idempotent on an already APPROVED article", async () => {
        mockArticleRepo.findById.mockResolvedValue({
            ...baseArticle,
            status: ArticleStatus.APPROVED,
        });
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockArticleRepo.update.mockResolvedValue({
            ...baseArticle,
            status: ArticleStatus.APPROVED,
        });

        const result = await make().execute("article-1", adminUser);
        expect(result.status).toBe(ArticleStatus.APPROVED);
    });

    it("throws NotFoundException when article not found", async () => {
        mockArticleRepo.findById.mockResolvedValue(null);
        await expect(
            make().execute("missing", adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("throws BadRequestException for non-approvable statuses", async () => {
        for (const status of [
            ArticleStatus.GENERATING,
            ArticleStatus.POSTED,
            ArticleStatus.FAILED,
            ArticleStatus.REJECTED,
        ]) {
            mockArticleRepo.findById.mockResolvedValue({
                ...baseArticle,
                status,
            });
            await expect(
                make().execute("article-1", adminUser),
            ).rejects.toBeInstanceOf(BadRequestException);
        }
    });

    it("throws ForbiddenException for editor without manage permission", async () => {
        mockArticleRepo.findById.mockResolvedValue(baseArticle);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(editorMembership);
        await expect(
            make().execute("article-1", editorUser),
        ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("owner can approve an article", async () => {
        mockArticleRepo.findById.mockResolvedValue(baseArticle);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(ownerMembership);
        mockArticleRepo.update.mockResolvedValue({
            ...baseArticle,
            status: ArticleStatus.APPROVED,
        });

        const result = await make().execute("article-1", editorUser);
        expect(result.status).toBe(ArticleStatus.APPROVED);
    });
});

// ─── PublishArticleUseCase ────────────────────────────────────────────────────

describe("PublishArticleUseCase", () => {
    function make() {
        return new PublishArticleUseCase(
            mockArticleRepo as any,
            mockClientRepo as any,
            mockWordpress as any,
        );
    }

    const approvedArticle = {
        ...baseArticle,
        status: ArticleStatus.APPROVED,
    };

    it("publishes the existing WP draft when wpPostId is set", async () => {
        const withDraft = { ...approvedArticle, wpPostId: 42 };
        mockArticleRepo.findById.mockResolvedValue(withDraft);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockWordpress.publishExisting.mockResolvedValue({
            wpPostId: 42,
            link: "https://acme.com/p/42",
        });
        mockArticleRepo.update.mockResolvedValue({
            ...withDraft,
            status: ArticleStatus.POSTED,
        });

        const result = await make().execute("article-1", adminUser);

        expect(mockWordpress.publishExisting).toHaveBeenCalledWith(
            expect.objectContaining({ wpUrl: baseClient.wpUrl }),
            42,
        );
        expect(mockWordpress.createPublished).not.toHaveBeenCalled();
        expect(result.status).toBe(ArticleStatus.POSTED);
    });

    it("creates a published WP post when wpPostId is null", async () => {
        mockArticleRepo.findById.mockResolvedValue(approvedArticle);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockWordpress.createPublished.mockResolvedValue({
            wpPostId: 7,
            link: "https://acme.com/p/7",
        });
        mockArticleRepo.update.mockResolvedValue({
            ...approvedArticle,
            status: ArticleStatus.POSTED,
            wpPostId: 7,
        });

        const result = await make().execute("article-1", adminUser);

        expect(mockWordpress.createPublished).toHaveBeenCalled();
        expect(mockWordpress.publishExisting).not.toHaveBeenCalled();
        expect(result.status).toBe(ArticleStatus.POSTED);
        expect(result.wpPostId).toBe(7);
    });

    it("is idempotent on already POSTED articles (no WP call)", async () => {
        mockArticleRepo.findById.mockResolvedValue({
            ...baseArticle,
            status: ArticleStatus.POSTED,
            wpPostId: 99,
        });
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);

        const result = await make().execute("article-1", adminUser);

        expect(result.status).toBe(ArticleStatus.POSTED);
        expect(mockWordpress.publishExisting).not.toHaveBeenCalled();
        expect(mockWordpress.createPublished).not.toHaveBeenCalled();
        expect(mockArticleRepo.update).not.toHaveBeenCalled();
    });

    it("throws BadRequestException for non-publishable statuses", async () => {
        for (const status of [
            ArticleStatus.REVIEW_PENDING,
            ArticleStatus.GENERATING,
            ArticleStatus.FAILED,
            ArticleStatus.REJECTED,
        ]) {
            mockArticleRepo.findById.mockResolvedValue({
                ...baseArticle,
                status,
            });
            await expect(
                make().execute("article-1", adminUser),
            ).rejects.toBeInstanceOf(BadRequestException);
        }
    });

    it("throws ForbiddenException for editor without manage permission", async () => {
        mockArticleRepo.findById.mockResolvedValue(approvedArticle);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(editorMembership);
        await expect(
            make().execute("article-1", editorUser),
        ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("owner can publish an article", async () => {
        mockArticleRepo.findById.mockResolvedValue(approvedArticle);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(ownerMembership);
        mockWordpress.createPublished.mockResolvedValue({
            wpPostId: 5,
            link: "https://acme.com/p/5",
        });
        mockArticleRepo.update.mockResolvedValue({
            ...approvedArticle,
            status: ArticleStatus.POSTED,
            wpPostId: 5,
        });

        const result = await make().execute("article-1", editorUser);
        expect(result.status).toBe(ArticleStatus.POSTED);
    });
});

// ─── RejectArticleUseCase ─────────────────────────────────────────────────────

describe("RejectArticleUseCase", () => {
    function make() {
        return new RejectArticleUseCase(
            mockArticleRepo as any,
            mockClientRepo as any,
            mockWordpress as any,
        );
    }

    it("rejects a REVIEW_PENDING article", async () => {
        mockArticleRepo.findById.mockResolvedValue(baseArticle);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockArticleRepo.update.mockResolvedValue({
            ...baseArticle,
            status: ArticleStatus.REJECTED,
        });

        const result = await make().execute("article-1", adminUser);
        expect(result.status).toBe(ArticleStatus.REJECTED);
        expect(mockArticleRepo.update).toHaveBeenCalledWith("article-1", {
            status: ArticleStatus.REJECTED,
        });
    });

    it("can reject an APPROVED article", async () => {
        mockArticleRepo.findById.mockResolvedValue({
            ...baseArticle,
            status: ArticleStatus.APPROVED,
        });
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockArticleRepo.update.mockResolvedValue({
            ...baseArticle,
            status: ArticleStatus.REJECTED,
        });

        const result = await make().execute("article-1", adminUser);
        expect(result.status).toBe(ArticleStatus.REJECTED);
    });

    it("throws NotFoundException when article not found", async () => {
        mockArticleRepo.findById.mockResolvedValue(null);
        await expect(
            make().execute("missing", adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("throws BadRequestException for non-rejectable statuses", async () => {
        for (const status of [
            ArticleStatus.GENERATING,
            ArticleStatus.POSTED,
            ArticleStatus.FAILED,
            ArticleStatus.REJECTED,
        ]) {
            mockArticleRepo.findById.mockResolvedValue({
                ...baseArticle,
                status,
            });
            await expect(
                make().execute("article-1", adminUser),
            ).rejects.toBeInstanceOf(BadRequestException);
        }
    });

    it("throws ForbiddenException for editor without manage permission", async () => {
        mockArticleRepo.findById.mockResolvedValue(baseArticle);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(editorMembership);
        await expect(
            make().execute("article-1", editorUser),
        ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("owner can reject an article", async () => {
        mockArticleRepo.findById.mockResolvedValue(baseArticle);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(ownerMembership);
        mockArticleRepo.update.mockResolvedValue({
            ...baseArticle,
            status: ArticleStatus.REJECTED,
        });

        const result = await make().execute("article-1", editorUser);
        expect(result.status).toBe(ArticleStatus.REJECTED);
    });

    it("throws NotFoundException when associated client not found", async () => {
        mockArticleRepo.findById.mockResolvedValue(baseArticle);
        mockClientRepo.findById.mockResolvedValue(null);
        await expect(
            make().execute("article-1", adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("deletes the WP draft when wpPostId is set", async () => {
        const withDraft = { ...baseArticle, wpPostId: 99 };
        mockArticleRepo.findById.mockResolvedValue(withDraft);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockArticleRepo.update.mockResolvedValue({
            ...withDraft,
            status: ArticleStatus.REJECTED,
        });
        mockWordpress.deletePost.mockResolvedValue(undefined);

        await make().execute("article-1", adminUser);

        expect(mockWordpress.deletePost).toHaveBeenCalledWith(
            expect.objectContaining({ wpUrl: baseClient.wpUrl }),
            99,
        );
    });

    it("does not touch WordPress when wpPostId is null", async () => {
        mockArticleRepo.findById.mockResolvedValue(baseArticle);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockArticleRepo.update.mockResolvedValue({
            ...baseArticle,
            status: ArticleStatus.REJECTED,
        });

        await make().execute("article-1", adminUser);

        expect(mockWordpress.deletePost).not.toHaveBeenCalled();
    });

    it("swallows WP delete errors so the rejection still succeeds", async () => {
        const withDraft = { ...baseArticle, wpPostId: 99 };
        mockArticleRepo.findById.mockResolvedValue(withDraft);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockArticleRepo.update.mockResolvedValue({
            ...withDraft,
            status: ArticleStatus.REJECTED,
        });
        mockWordpress.deletePost.mockRejectedValue(new Error("WP down"));

        const result = await make().execute("article-1", adminUser);

        expect(result.status).toBe(ArticleStatus.REJECTED);
        expect(mockWordpress.deletePost).toHaveBeenCalled();
    });
});

// ─── FindArticleUseCase ───────────────────────────────────────────────────────

describe("FindArticleUseCase.byClientId", () => {
    function make() {
        return new FindArticleUseCase(
            mockArticleRepo as any,
            mockClientRepo as any,
        );
    }

    const pagination = { page: 1, pageSize: 50, skip: 0, take: 50 };
    const emptyPage = { items: [], total: 0 };

    it("forwards statuses to the repository when provided", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockArticleRepo.findByClientId.mockResolvedValue(emptyPage);
        await make().byClientId("client-1", adminUser, pagination, {
            statuses: [ArticleStatus.REVIEW_PENDING, ArticleStatus.APPROVED],
        });
        expect(mockArticleRepo.findByClientId).toHaveBeenCalledWith(
            "client-1",
            pagination,
            {
                statuses: [
                    ArticleStatus.REVIEW_PENDING,
                    ArticleStatus.APPROVED,
                ],
            },
        );
    });

    it("forwards undefined filters when not provided", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockArticleRepo.findByClientId.mockResolvedValue(emptyPage);
        await make().byClientId("client-1", adminUser, pagination);
        expect(mockArticleRepo.findByClientId).toHaveBeenCalledWith(
            "client-1",
            pagination,
            undefined,
        );
    });

    it("throws NotFoundException when client does not exist", async () => {
        mockClientRepo.findById.mockResolvedValue(null);
        await expect(
            make().byClientId("missing", adminUser, pagination),
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("throws ForbiddenException for editor without membership", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        await expect(
            make().byClientId("client-1", editorUser, pagination),
        ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("allows editor with any membership (read-only) to list", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(editorMembership);
        mockArticleRepo.findByClientId.mockResolvedValue(emptyPage);
        await expect(
            make().byClientId("client-1", editorUser, pagination),
        ).resolves.toEqual(emptyPage);
    });
});

// ─── PromptBuilderService ─────────────────────────────────────────────────────

describe("PromptBuilderService", () => {
    let service: PromptBuilderService;
    beforeEach(() => {
        service = new PromptBuilderService();
    });

    it("includes blog context and editorial tone in the prompt", () => {
        const prompt = service.build({
            blogContext: "Tech blog",
            editorialTone: "Casual",
            keyword: "SEO",
        });
        expect(prompt).toContain("Tech blog");
        expect(prompt).toContain("Casual");
    });

    it("includes primary keyword in the prompt", () => {
        const prompt = service.build({
            blogContext: "B",
            editorialTone: "T",
            keyword: "my-keyword",
        });
        expect(prompt).toContain("my-keyword");
    });

    it("includes secondary keywords when provided", () => {
        const prompt = service.build({
            blogContext: "B",
            editorialTone: "T",
            keyword: "primary",
            secondaryKeywords: ["secondary-1", "secondary-2"],
        });
        expect(prompt).toContain("secondary-1");
        expect(prompt).toContain("secondary-2");
        expect(prompt).toContain("SECONDARY KEYWORDS");
    });

    it("omits secondary keyword block when empty", () => {
        const prompt = service.build({
            blogContext: "B",
            editorialTone: "T",
            keyword: "kw",
            secondaryKeywords: [],
        });
        expect(prompt).not.toContain("SECONDARY KEYWORDS");
    });

    it("omits secondary keyword block when not provided", () => {
        const prompt = service.build({
            blogContext: "B",
            editorialTone: "T",
            keyword: "kw",
        });
        expect(prompt).not.toContain("SECONDARY KEYWORDS");
    });

    it("requests JSON-only response format", () => {
        const prompt = service.build({
            blogContext: "B",
            editorialTone: "T",
            keyword: "kw",
        });
        expect(prompt).toContain("valid JSON object");
    });

    it("enforces minimum 800 words instruction", () => {
        const prompt = service.build({
            blogContext: "B",
            editorialTone: "T",
            keyword: "kw",
        });
        expect(prompt).toContain("800 words");
    });

    it("returns a non-empty trimmed string", () => {
        const prompt = service.build({
            blogContext: "B",
            editorialTone: "T",
            keyword: "kw",
        });
        expect(prompt.trim()).toBe(prompt);
        expect(prompt.length).toBeGreaterThan(100);
    });
});

// ─── Batch use cases ──────────────────────────────────────────────────────────

describe("BatchApproveArticlesUseCase", () => {
    const approve = { execute: jest.fn() };
    const make = () => new BatchApproveArticlesUseCase(approve as any);

    beforeEach(() => jest.clearAllMocks());

    it("collects successes and per-id failures", async () => {
        approve.execute
            .mockResolvedValueOnce({ id: "a", status: ArticleStatus.APPROVED })
            .mockRejectedValueOnce(new BadRequestException("bad transition"))
            .mockResolvedValueOnce({ id: "c", status: ArticleStatus.APPROVED });

        const result = await make().execute(["a", "b", "c"], adminUser);

        expect(result.succeeded).toHaveLength(2);
        expect(result.failed).toEqual([
            expect.objectContaining({
                id: "b",
                statusCode: 400,
                reason: expect.stringContaining("bad transition"),
            }),
        ]);
    });

    it("maps NotFoundException to statusCode 404 and ForbiddenException to 403", async () => {
        approve.execute
            .mockRejectedValueOnce(new NotFoundException("missing"))
            .mockRejectedValueOnce(new ForbiddenException("nope"));

        const result = await make().execute(["a", "b"], adminUser);

        expect(result.succeeded).toHaveLength(0);
        expect(result.failed.map((f) => f.statusCode)).toEqual([404, 403]);
    });

    it("processes ids sequentially in the order received", async () => {
        const order: string[] = [];
        approve.execute.mockImplementation(async (id: string) => {
            order.push(id);
            return { id, status: ArticleStatus.APPROVED };
        });

        await make().execute(["x", "y", "z"], adminUser);

        expect(order).toEqual(["x", "y", "z"]);
    });
});

describe("BatchPublishArticlesUseCase", () => {
    const publish = { execute: jest.fn() };
    const make = () => new BatchPublishArticlesUseCase(publish as any);

    beforeEach(() => jest.clearAllMocks());

    it("delegates each id to PublishArticleUseCase", async () => {
        publish.execute.mockResolvedValue({
            id: "a",
            status: ArticleStatus.POSTED,
        });

        await make().execute(["a", "b"], adminUser);

        expect(publish.execute).toHaveBeenCalledTimes(2);
        expect(publish.execute).toHaveBeenNthCalledWith(1, "a", adminUser);
        expect(publish.execute).toHaveBeenNthCalledWith(2, "b", adminUser);
    });
});

describe("BatchRejectArticlesUseCase", () => {
    const reject = { execute: jest.fn() };
    const make = () => new BatchRejectArticlesUseCase(reject as any);

    beforeEach(() => jest.clearAllMocks());

    it("returns succeeded list when all rejections pass", async () => {
        reject.execute.mockResolvedValue({
            id: "a",
            status: ArticleStatus.REJECTED,
        });

        const result = await make().execute(["a", "b", "c"], adminUser);

        expect(result.succeeded).toHaveLength(3);
        expect(result.failed).toHaveLength(0);
    });
});
