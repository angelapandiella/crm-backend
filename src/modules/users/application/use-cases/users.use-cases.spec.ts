import {
    ConflictException,
    ForbiddenException,
    NotFoundException,
} from "@nestjs/common";
import * as bcrypt from "bcrypt";
import { CreateUserUseCase } from "./create-user.use-case";
import { FindUserUseCase } from "./find-user.use-case";
import { FindSearchableUsersUseCase } from "./find-searchable-users.use-case";
import { UpdateUserUseCase } from "./update-user.use-case";
import { DeactivateUserUseCase } from "./deactivate-user.use-case";
import { ReactivateUserUseCase } from "./reactivate-user.use-case";
import { UserRole } from "../../domain/user.entity";

jest.mock("bcrypt");

const mockRepo = {
    findByEmail: jest.fn(),
    findById: jest.fn(),
    findAll: jest.fn(),
    findAllActive: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
};

const mockClientRepo = {
    userHasAnyOwnerMembership: jest.fn(),
};

const baseUser = {
    id: "user-1",
    email: "test@test.com",
    passwordHash: "hash",
    fullName: "Test User",
    role: UserRole.EDITOR,
    isActive: true,
    lastLogin: null,
    refreshTokenHash: null,
    createdAt: new Date(),
};

beforeEach(() => {
    jest.clearAllMocks();
    (bcrypt.hash as jest.Mock).mockResolvedValue("hashed-pw");
});

// ── CreateUserUseCase ─────────────────────────────────────────────────────────

describe("CreateUserUseCase", () => {
    function make() {
        return new CreateUserUseCase(mockRepo as any);
    }

    it("creates a new user and returns it", async () => {
        mockRepo.findByEmail.mockResolvedValue(null);
        mockRepo.create.mockResolvedValue(baseUser);
        const result = await make().execute({
            email: "test@test.com",
            password: "pw",
            fullName: "Test User",
        });
        expect(result).toEqual(baseUser);
        expect(mockRepo.create).toHaveBeenCalledWith(
            expect.objectContaining({
                email: "test@test.com",
                passwordHash: "hashed-pw",
                role: UserRole.EDITOR,
            }),
        );
    });

    it("defaults role to EDITOR when not provided", async () => {
        mockRepo.findByEmail.mockResolvedValue(null);
        mockRepo.create.mockResolvedValue(baseUser);
        await make().execute({
            email: "a@b.com",
            password: "pw",
            fullName: "A",
        });
        expect(mockRepo.create).toHaveBeenCalledWith(
            expect.objectContaining({ role: UserRole.EDITOR }),
        );
    });

    it("respects the provided role", async () => {
        mockRepo.findByEmail.mockResolvedValue(null);
        mockRepo.create.mockResolvedValue({
            ...baseUser,
            role: UserRole.ADMIN,
        });
        await make().execute({
            email: "a@b.com",
            password: "pw",
            fullName: "A",
            role: UserRole.ADMIN,
        });
        expect(mockRepo.create).toHaveBeenCalledWith(
            expect.objectContaining({ role: UserRole.ADMIN }),
        );
    });

    it("throws ConflictException when email is already taken", async () => {
        mockRepo.findByEmail.mockResolvedValue(baseUser);
        await expect(
            make().execute({
                email: "test@test.com",
                password: "pw",
                fullName: "Other",
            }),
        ).rejects.toBeInstanceOf(ConflictException);
    });

    it("hashes the password with bcrypt before saving", async () => {
        mockRepo.findByEmail.mockResolvedValue(null);
        mockRepo.create.mockResolvedValue(baseUser);
        await make().execute({
            email: "new@new.com",
            password: "secret",
            fullName: "N",
        });
        expect(bcrypt.hash).toHaveBeenCalledWith("secret", 12);
    });
});

// ── FindUserUseCase ───────────────────────────────────────────────────────────

describe("FindUserUseCase", () => {
    function make() {
        return new FindUserUseCase(mockRepo as any);
    }

    it("returns user when found by id", async () => {
        mockRepo.findById.mockResolvedValue(baseUser);
        expect(await make().byId("user-1")).toEqual(baseUser);
    });

    it("throws NotFoundException when user not found by id", async () => {
        mockRepo.findById.mockResolvedValue(null);
        await expect(make().byId("missing")).rejects.toBeInstanceOf(
            NotFoundException,
        );
    });

    const pagination = { page: 1, pageSize: 50, skip: 0, take: 50 };

    it("returns paginated users", async () => {
        mockRepo.findAll.mockResolvedValue({ items: [baseUser], total: 1 });
        expect(await make().all(pagination)).toEqual({
            items: [baseUser],
            total: 1,
        });
    });

    it("returns empty page when no users exist", async () => {
        mockRepo.findAll.mockResolvedValue({ items: [], total: 0 });
        expect(await make().all(pagination)).toEqual({ items: [], total: 0 });
    });

    it("forwards role + q filters to the repository", async () => {
        mockRepo.findAll.mockResolvedValue({ items: [], total: 0 });
        await make().all(pagination, { role: UserRole.ADMIN, q: "ana" });
        expect(mockRepo.findAll).toHaveBeenCalledWith(pagination, {
            role: UserRole.ADMIN,
            q: "ana",
        });
    });
});

// ── FindSearchableUsersUseCase ────────────────────────────────────────────────

describe("FindSearchableUsersUseCase", () => {
    function make() {
        return new FindSearchableUsersUseCase(
            mockRepo as any,
            mockClientRepo as any,
        );
    }

    const pagination = { page: 1, pageSize: 50, skip: 0, take: 50 };

    it("returns active users for ADMIN without checking memberships", async () => {
        mockRepo.findAllActive.mockResolvedValue({
            items: [baseUser],
            total: 1,
        });
        const result = await make().execute(
            { id: "admin-1", role: UserRole.ADMIN },
            pagination,
        );
        expect(result).toEqual({ items: [baseUser], total: 1 });
        expect(mockClientRepo.userHasAnyOwnerMembership).not.toHaveBeenCalled();
        expect(mockRepo.findAllActive).toHaveBeenCalledWith(pagination);
    });

    it("returns active users for an EDITOR with at least one OWNER membership", async () => {
        mockClientRepo.userHasAnyOwnerMembership.mockResolvedValue(true);
        mockRepo.findAllActive.mockResolvedValue({
            items: [baseUser],
            total: 1,
        });
        const result = await make().execute(
            { id: "editor-1", role: UserRole.EDITOR },
            pagination,
        );
        expect(result).toEqual({ items: [baseUser], total: 1 });
        expect(mockClientRepo.userHasAnyOwnerMembership).toHaveBeenCalledWith(
            "editor-1",
        );
    });

    it("throws ForbiddenException for an EDITOR with no OWNER memberships", async () => {
        mockClientRepo.userHasAnyOwnerMembership.mockResolvedValue(false);
        await expect(
            make().execute(
                { id: "editor-1", role: UserRole.EDITOR },
                pagination,
            ),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(mockRepo.findAllActive).not.toHaveBeenCalled();
    });
});

// ── UpdateUserUseCase ─────────────────────────────────────────────────────────

describe("UpdateUserUseCase", () => {
    function make() {
        return new UpdateUserUseCase(mockRepo as any);
    }

    it("updates fields and returns updated user", async () => {
        const updated = { ...baseUser, fullName: "New Name" };
        mockRepo.findById.mockResolvedValue(baseUser);
        mockRepo.findByEmail.mockResolvedValue(null);
        mockRepo.update.mockResolvedValue(updated);
        const result = await make().execute("user-1", { fullName: "New Name" });
        expect(result.fullName).toBe("New Name");
    });

    it("throws NotFoundException when user does not exist", async () => {
        mockRepo.findById.mockResolvedValue(null);
        await expect(make().execute("missing", {})).rejects.toBeInstanceOf(
            NotFoundException,
        );
    });

    it("throws ConflictException when new email is taken by another user", async () => {
        const other = { ...baseUser, id: "user-2", email: "other@test.com" };
        mockRepo.findById.mockResolvedValue(baseUser);
        mockRepo.findByEmail.mockResolvedValue(other);
        await expect(
            make().execute("user-1", { email: "other@test.com" }),
        ).rejects.toBeInstanceOf(ConflictException);
    });

    it("allows updating email to the same value without conflict error", async () => {
        mockRepo.findById.mockResolvedValue(baseUser);
        mockRepo.update.mockResolvedValue(baseUser);
        // Same email as the existing user — findByEmail should not be called
        await make().execute("user-1", { email: baseUser.email });
        expect(mockRepo.findByEmail).not.toHaveBeenCalled();
    });
});

// ── DeactivateUserUseCase ─────────────────────────────────────────────────────

describe("DeactivateUserUseCase", () => {
    function make() {
        return new DeactivateUserUseCase(mockRepo as any);
    }

    it("sets isActive to false", async () => {
        mockRepo.findById.mockResolvedValue(baseUser);
        mockRepo.update.mockResolvedValue(undefined);
        await make().execute("user-1");
        expect(mockRepo.update).toHaveBeenCalledWith("user-1", {
            isActive: false,
        });
    });

    it("throws NotFoundException when user does not exist", async () => {
        mockRepo.findById.mockResolvedValue(null);
        await expect(make().execute("missing")).rejects.toBeInstanceOf(
            NotFoundException,
        );
    });
});

// ── ReactivateUserUseCase ─────────────────────────────────────────────────────

describe("ReactivateUserUseCase", () => {
    function make() {
        return new ReactivateUserUseCase(mockRepo as any);
    }

    it("sets isActive to true", async () => {
        mockRepo.findById.mockResolvedValue({ ...baseUser, isActive: false });
        mockRepo.update.mockResolvedValue(undefined);
        await make().execute("user-1");
        expect(mockRepo.update).toHaveBeenCalledWith("user-1", {
            isActive: true,
        });
    });

    it("throws NotFoundException when user does not exist", async () => {
        mockRepo.findById.mockResolvedValue(null);
        await expect(make().execute("missing")).rejects.toBeInstanceOf(
            NotFoundException,
        );
    });
});
