import {
    BadRequestException,
    ForbiddenException,
    NotFoundException,
} from "@nestjs/common";
import { ApproveArticleUseCase } from "./approve-article.use-case";
import { FindArticleUseCase } from "./find-article.use-case";
import { RejectArticleUseCase } from "./reject-article.use-case";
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
            mockWordpress as any,
        );
    }

    it("publishes the existing WP draft when wpPostId is set", async () => {
        const withDraft = { ...baseArticle, wpPostId: 42 };
        mockArticleRepo.findById.mockResolvedValue(withDraft);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null); // admin
        mockWordpress.publishExisting.mockResolvedValue({
            wpPostId: 42,
            link: "https://acme.com/p/42",
        });
        mockArticleRepo.update
            .mockResolvedValueOnce({
                ...withDraft,
                status: ArticleStatus.APPROVED,
            })
            .mockResolvedValueOnce({
                ...withDraft,
                status: ArticleStatus.POSTED,
            });

        const result = await make().execute("article-1", adminUser);

        expect(mockWordpress.publishExisting).toHaveBeenCalledWith(
            expect.any(Object),
            42,
        );
        expect(mockWordpress.createPublished).not.toHaveBeenCalled();
        expect(result.status).toBe(ArticleStatus.POSTED);
        expect(result.wpPostId).toBe(42);
    });

    it("creates a published WP post when wpPostId is null", async () => {
        mockArticleRepo.findById.mockResolvedValue(baseArticle); // wpPostId: null
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockWordpress.createPublished.mockResolvedValue({
            wpPostId: 7,
            link: "https://acme.com/p/7",
        });
        mockArticleRepo.update
            .mockResolvedValueOnce({
                ...baseArticle,
                status: ArticleStatus.APPROVED,
            })
            .mockResolvedValueOnce({
                ...baseArticle,
                status: ArticleStatus.POSTED,
                wpPostId: 7,
            });

        const result = await make().execute("article-1", adminUser);

        expect(mockWordpress.createPublished).toHaveBeenCalled();
        expect(mockWordpress.publishExisting).not.toHaveBeenCalled();
        expect(result.status).toBe(ArticleStatus.POSTED);
        expect(result.wpPostId).toBe(7);
    });

    it("can approve an already APPROVED article (idempotent re-publish)", async () => {
        const approvedArticle = {
            ...baseArticle,
            status: ArticleStatus.APPROVED,
            wpPostId: 99,
        };
        mockArticleRepo.findById.mockResolvedValue(approvedArticle);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockWordpress.publishExisting.mockResolvedValue({
            wpPostId: 99,
            link: "https://acme.com/p/99",
        });
        mockArticleRepo.update
            .mockResolvedValueOnce(approvedArticle)
            .mockResolvedValueOnce({
                ...approvedArticle,
                status: ArticleStatus.POSTED,
            });

        const result = await make().execute("article-1", adminUser);
        expect(result.status).toBe(ArticleStatus.POSTED);
    });

    it("throws NotFoundException when article not found", async () => {
        mockArticleRepo.findById.mockResolvedValue(null);
        await expect(
            make().execute("missing", adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("throws BadRequestException for non-approvable statuses", async () => {
        for (const status of [
            ArticleStatus.DRAFT,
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

    it("throws NotFoundException when associated client not found", async () => {
        mockArticleRepo.findById.mockResolvedValue(baseArticle);
        mockClientRepo.findById.mockResolvedValue(null);
        await expect(
            make().execute("article-1", adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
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
        mockWordpress.createPublished.mockResolvedValue({
            wpPostId: 7,
            link: "https://acme.com/p/7",
        });
        mockArticleRepo.update
            .mockResolvedValueOnce({
                ...baseArticle,
                status: ArticleStatus.APPROVED,
            })
            .mockResolvedValueOnce({
                ...baseArticle,
                status: ArticleStatus.POSTED,
                wpPostId: 7,
            });

        const result = await make().execute("article-1", editorUser);
        expect(result.status).toBe(ArticleStatus.POSTED);
    });

    it("calls WordPress with the client credentials", async () => {
        mockArticleRepo.findById.mockResolvedValue(baseArticle);
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockWordpress.createPublished.mockResolvedValue({
            wpPostId: 1,
            link: "https://acme.com/p/1",
        });
        mockArticleRepo.update.mockResolvedValue({
            ...baseArticle,
            status: ArticleStatus.POSTED,
        });

        await make().execute("article-1", adminUser);

        expect(mockWordpress.createPublished).toHaveBeenCalledWith(
            {
                wpUrl: "https://acme.com",
                wpUser: "admin",
                wpAppPassword: "enc:password",
            },
            expect.any(Object),
        );
    });
});

// ─── RejectArticleUseCase ─────────────────────────────────────────────────────

describe("RejectArticleUseCase", () => {
    function make() {
        return new RejectArticleUseCase(
            mockArticleRepo as any,
            mockClientRepo as any,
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
            ArticleStatus.DRAFT,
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
