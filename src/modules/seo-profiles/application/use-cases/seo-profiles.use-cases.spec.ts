import {
    ConflictException,
    ForbiddenException,
    NotFoundException,
} from "@nestjs/common";
import { CreateSeoProfileUseCase } from "./create-seo-profile.use-case";
import { FindSeoProfileUseCase } from "./find-seo-profile.use-case";
import { UpdateSeoProfileUseCase } from "./update-seo-profile.use-case";
import { CreateKeywordUseCase } from "./create-keyword.use-case";
import { UpdateKeywordUseCase } from "./update-keyword.use-case";
import { ToggleKeywordUseCase } from "./toggle-keyword.use-case";
import { KeywordPriority } from "../../domain/seo-keyword.entity";
import { ClientPermission } from "../../../clients/domain/user-client.entity";

const mockSeoRepo = {
    findByClientId: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    touchLastQueueRegeneration: jest.fn(),
    clearQueueStartDate: jest.fn(),
    findKeywordsByProfileId: jest.fn(),
    findKeywordsByProfileIdPaginated: jest.fn(),
    findKeywordByText: jest.fn(),
    findKeywordById: jest.fn(),
    createKeyword: jest.fn(),
    updateKeyword: jest.fn(),
    setKeywordActive: jest.fn(),
};

const mockClientRepo = {
    findById: jest.fn(),
    findUserClient: jest.fn(),
};

const adminUser = { id: "admin-1", role: "ADMIN" };
const editorUser = { id: "editor-1", role: "EDITOR" };
const ownerMembership = { permission: ClientPermission.OWNER };
const editorMembership = { permission: ClientPermission.EDITOR };

const baseClient = { id: "client-1", isActive: true };
const baseProfile = {
    id: "profile-1",
    clientId: "client-1",
    articlesPerMonth: 4,
    publicationDay: 1,
    publicationHour: 9,
    publicationMin: 0,
    timezone: "UTC",
    blogContext: "Tech blog",
    editorialTone: "Professional",
};
const baseKeyword = {
    id: "kw-1",
    profileId: "profile-1",
    keyword: "seo",
    priority: KeywordPriority.HIGH,
    isActive: true,
};

beforeEach(() => jest.clearAllMocks());

// ─── CreateSeoProfileUseCase ──────────────────────────────────────────────────

describe("CreateSeoProfileUseCase", () => {
    function make() {
        return new CreateSeoProfileUseCase(mockSeoRepo, mockClientRepo as any);
    }

    it("admin can create a seo profile", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockSeoRepo.findByClientId.mockResolvedValue(null);
        mockSeoRepo.create.mockResolvedValue(baseProfile);

        const result = await make().execute(
            {
                clientId: "client-1",
                blogContext: "Tech",
                editorialTone: "Pro",
                articlesPerMonth: 4,
                publicationDay: 1,
                publicationHour: 9,
                publicationMin: 0,
                timezone: "UTC",
            },
            adminUser,
        );

        expect(result).toEqual(baseProfile);
    });

    it("throws ConflictException if profile already exists", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockSeoRepo.findByClientId.mockResolvedValue(baseProfile);

        await expect(
            make().execute(
                {
                    clientId: "client-1",
                    blogContext: "X",
                    editorialTone: "Y",
                    articlesPerMonth: 1,
                    publicationDay: 1,
                    publicationHour: 9,
                    publicationMin: 0,
                    timezone: "UTC",
                },
                adminUser,
            ),
        ).rejects.toBeInstanceOf(ConflictException);
    });

    it("editor without manage permission cannot create profile", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(editorMembership);
        await expect(
            make().execute(
                {
                    clientId: "client-1",
                    blogContext: "X",
                    editorialTone: "Y",
                    articlesPerMonth: 1,
                    publicationDay: 1,
                    publicationHour: 9,
                    publicationMin: 0,
                    timezone: "UTC",
                },
                editorUser,
            ),
        ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("throws NotFoundException when client does not exist", async () => {
        mockClientRepo.findById.mockResolvedValue(null);
        await expect(
            make().execute(
                {
                    clientId: "missing",
                    blogContext: "X",
                    editorialTone: "Y",
                    articlesPerMonth: 1,
                    publicationDay: 1,
                    publicationHour: 9,
                    publicationMin: 0,
                    timezone: "UTC",
                },
                adminUser,
            ),
        ).rejects.toBeInstanceOf(NotFoundException);
    });
});

// ─── FindSeoProfileUseCase ────────────────────────────────────────────────────

describe("FindSeoProfileUseCase", () => {
    function make() {
        return new FindSeoProfileUseCase(mockSeoRepo, mockClientRepo as any);
    }

    it("returns profile for admin", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockSeoRepo.findByClientId.mockResolvedValue(baseProfile);
        expect(await make().byClientId("client-1", adminUser)).toEqual(
            baseProfile,
        );
    });

    it("returns profile for assigned editor", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(editorMembership);
        mockSeoRepo.findByClientId.mockResolvedValue(baseProfile);
        expect(await make().byClientId("client-1", editorUser)).toEqual(
            baseProfile,
        );
    });

    it("throws ForbiddenException for unassigned editor", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        await expect(
            make().byClientId("client-1", editorUser),
        ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("throws NotFoundException when profile does not exist", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockSeoRepo.findByClientId.mockResolvedValue(null);
        await expect(
            make().byClientId("client-1", adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("returns paginated keywords for a profile", async () => {
        const pagination = { page: 1, pageSize: 50, skip: 0, take: 50 };
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockSeoRepo.findByClientId.mockResolvedValue(baseProfile);
        mockSeoRepo.findKeywordsByProfileIdPaginated.mockResolvedValue({
            items: [baseKeyword],
            total: 1,
        });
        const result = await make().keywordsByClientId(
            "client-1",
            adminUser,
            pagination,
        );
        expect(result).toEqual({ items: [baseKeyword], total: 1 });
    });

    it("forwards active + priority + q filters to the repository", async () => {
        const pagination = { page: 1, pageSize: 50, skip: 0, take: 50 };
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockSeoRepo.findByClientId.mockResolvedValue(baseProfile);
        mockSeoRepo.findKeywordsByProfileIdPaginated.mockResolvedValue({
            items: [],
            total: 0,
        });
        await make().keywordsByClientId("client-1", adminUser, pagination, {
            active: true,
            priority: KeywordPriority.HIGH,
            q: "seo",
        });
        expect(
            mockSeoRepo.findKeywordsByProfileIdPaginated,
        ).toHaveBeenCalledWith(baseProfile.id, pagination, {
            active: true,
            priority: KeywordPriority.HIGH,
            q: "seo",
        });
    });
});

// ─── UpdateSeoProfileUseCase ──────────────────────────────────────────────────

describe("UpdateSeoProfileUseCase", () => {
    function make() {
        return new UpdateSeoProfileUseCase(mockSeoRepo, mockClientRepo as any);
    }

    it("admin can update any field", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockSeoRepo.findByClientId.mockResolvedValue(baseProfile);
        mockSeoRepo.update.mockResolvedValue({
            ...baseProfile,
            editorialTone: "Casual",
        });

        const result = await make().execute(
            "client-1",
            { editorialTone: "Casual" },
            adminUser,
        );
        expect(result.editorialTone).toBe("Casual");
    });

    it("throws NotFoundException when profile does not exist", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockSeoRepo.findByClientId.mockResolvedValue(null);
        await expect(
            make().execute("client-1", {}, adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
    });
});

// ─── CreateKeywordUseCase ─────────────────────────────────────────────────────

describe("CreateKeywordUseCase", () => {
    function make() {
        return new CreateKeywordUseCase(mockSeoRepo, mockClientRepo as any);
    }

    it("creates a keyword (normalised to lowercase)", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockSeoRepo.findByClientId.mockResolvedValue(baseProfile);
        mockSeoRepo.findKeywordByText.mockResolvedValue(null);
        mockSeoRepo.createKeyword.mockResolvedValue(baseKeyword);

        const result = await make().execute(
            {
                clientId: "client-1",
                keyword: "SEO",
                priority: KeywordPriority.HIGH,
            },
            adminUser,
        );
        expect(mockSeoRepo.createKeyword).toHaveBeenCalledWith(
            expect.objectContaining({ keyword: "seo" }),
        );
        expect(result).toEqual(baseKeyword);
    });

    it("throws ConflictException when keyword already exists", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockSeoRepo.findByClientId.mockResolvedValue(baseProfile);
        mockSeoRepo.findKeywordByText.mockResolvedValue(baseKeyword);

        await expect(
            make().execute({ clientId: "client-1", keyword: "seo" }, adminUser),
        ).rejects.toBeInstanceOf(ConflictException);
    });

    it("throws NotFoundException when profile does not exist", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockSeoRepo.findByClientId.mockResolvedValue(null);

        await expect(
            make().execute({ clientId: "client-1", keyword: "x" }, adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
    });
});

// ─── UpdateKeywordUseCase ─────────────────────────────────────────────────────

describe("UpdateKeywordUseCase", () => {
    function make() {
        return new UpdateKeywordUseCase(mockSeoRepo, mockClientRepo as any);
    }

    it("updates keyword text and normalises it", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockSeoRepo.findByClientId.mockResolvedValue(baseProfile);
        mockSeoRepo.findKeywordById.mockResolvedValue(baseKeyword);
        mockSeoRepo.findKeywordByText.mockResolvedValue(null);
        mockSeoRepo.updateKeyword.mockResolvedValue({
            ...baseKeyword,
            keyword: "updated seo",
        });

        const result = await make().execute(
            "client-1",
            "kw-1",
            { keyword: "Updated SEO" },
            adminUser,
        );
        expect(mockSeoRepo.updateKeyword).toHaveBeenCalledWith(
            "kw-1",
            expect.objectContaining({ keyword: "updated seo" }),
        );
    });

    it("throws ConflictException when renamed keyword already exists", async () => {
        const otherKw = { ...baseKeyword, id: "kw-2", keyword: "duplicate" };
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockSeoRepo.findByClientId.mockResolvedValue(baseProfile);
        mockSeoRepo.findKeywordById.mockResolvedValue(baseKeyword);
        mockSeoRepo.findKeywordByText.mockResolvedValue(otherKw);

        await expect(
            make().execute(
                "client-1",
                "kw-1",
                { keyword: "duplicate" },
                adminUser,
            ),
        ).rejects.toBeInstanceOf(ConflictException);
    });

    it("throws NotFoundException when keyword belongs to another profile", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockSeoRepo.findByClientId.mockResolvedValue(baseProfile);
        mockSeoRepo.findKeywordById.mockResolvedValue({
            ...baseKeyword,
            profileId: "other-profile",
        });

        await expect(
            make().execute("client-1", "kw-1", { keyword: "x" }, adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
    });
});

// ─── ToggleKeywordUseCase ─────────────────────────────────────────────────────

describe("ToggleKeywordUseCase", () => {
    function make() {
        return new ToggleKeywordUseCase(mockSeoRepo, mockClientRepo as any);
    }

    beforeEach(() => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockSeoRepo.findByClientId.mockResolvedValue(baseProfile);
        mockSeoRepo.findKeywordById.mockResolvedValue(baseKeyword);
        mockSeoRepo.setKeywordActive.mockResolvedValue(undefined);
    });

    it("deactivate sets keyword to inactive", async () => {
        await make().deactivate("client-1", "kw-1", adminUser);
        expect(mockSeoRepo.setKeywordActive).toHaveBeenCalledWith(
            "kw-1",
            false,
        );
    });

    it("reactivate sets keyword to active", async () => {
        await make().reactivate("client-1", "kw-1", adminUser);
        expect(mockSeoRepo.setKeywordActive).toHaveBeenCalledWith("kw-1", true);
    });

    it("throws NotFoundException when keyword belongs to another profile", async () => {
        mockSeoRepo.findKeywordById.mockResolvedValue({
            ...baseKeyword,
            profileId: "other",
        });
        await expect(
            make().deactivate("client-1", "kw-1", adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("throws NotFoundException when keyword not found", async () => {
        mockSeoRepo.findKeywordById.mockResolvedValue(null);
        await expect(
            make().deactivate("client-1", "kw-1", adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
    });
});
