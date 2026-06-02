import {
    ConflictException,
    ForbiddenException,
    NotFoundException,
    BadRequestException,
} from "@nestjs/common";
import { CreateClientUseCase } from "./create-client.use-case";
import { FindClientUseCase } from "./find-client.use-case";
import { UpdateClientUseCase } from "./update-client.use-case";
import { DeactivateClientUseCase } from "./deactivate-client.use-case";
import { ReactivateClientUseCase } from "./reactivate-client.use-case";
import { AssignUserUseCase } from "./assign-user.use-case";
import { RemoveUserUseCase } from "./remove-user.use-case";
import { canManageClient, assertCanManage } from "../client-permission.helper";
import { ClientPermission } from "../../domain/user-client.entity";
import { UserRole } from "../../../users/domain/user.entity";

// ─── shared mocks ─────────────────────────────────────────────────────────────

const mockClientRepo = {
    findByDomain: jest.fn(),
    findById: jest.fn(),
    findAll: jest.fn(),
    findAllAssigned: jest.fn(),
    findUserClient: jest.fn(),
    findUserClientsForUser: jest.fn(),
    findClientUsers: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    softDelete: jest.fn(),
    assignUser: jest.fn(),
    removeUser: jest.fn(),
    countOwners: jest.fn(),
    userHasAnyOwnerMembership: jest.fn(),
};

const mockUserRepo = {
    findById: jest.fn(),
};

const mockEncryption = {
    encrypt: jest.fn((v: string) => `enc:${v}`),
    decrypt: jest.fn((v: string) => v.replace(/^enc:/, "")),
};

const mockWordpress = {
    verifyCredentials: jest.fn().mockResolvedValue({ id: 1, name: "admin" }),
};

const adminUser = { id: "admin-1", role: "ADMIN" };
const editorUser = { id: "editor-1", role: "EDITOR" };
const ownerMembership = { permission: ClientPermission.OWNER };
const editorMembership = { permission: ClientPermission.EDITOR };

const baseClient = {
    id: "client-1",
    fullName: "Acme Corp",
    domain: "acme.com",
    wpUrl: "https://acme.com",
    wpUser: "admin",
    wpAppPassword: "enc:secret",
    isActive: true,
    createdByUserId: "admin-1",
    createdAt: new Date(),
    updatedAt: new Date(),
};

beforeEach(() => jest.clearAllMocks());

// ─── Permission helper ────────────────────────────────────────────────────────

describe("client-permission helper", () => {
    it("canManageClient: admin can always manage", () => {
        expect(canManageClient(adminUser, null)).toBe(true);
        expect(canManageClient(adminUser, ClientPermission.EDITOR)).toBe(true);
    });

    it("canManageClient: owner can manage", () => {
        expect(canManageClient(editorUser, ClientPermission.OWNER)).toBe(true);
    });

    it("canManageClient: editor cannot manage", () => {
        expect(canManageClient(editorUser, ClientPermission.EDITOR)).toBe(
            false,
        );
        expect(canManageClient(editorUser, null)).toBe(false);
    });

    it("assertCanManage: throws ForbiddenException for editor", () => {
        expect(() =>
            assertCanManage(editorUser, ClientPermission.EDITOR),
        ).toThrow(ForbiddenException);
    });

    it("assertCanManage: does not throw for admin", () => {
        expect(() => assertCanManage(adminUser, null)).not.toThrow();
    });
});

// ─── CreateClientUseCase ──────────────────────────────────────────────────────

describe("CreateClientUseCase", () => {
    function make() {
        return new CreateClientUseCase(
            mockClientRepo,
            mockEncryption as any,
            mockWordpress as any,
        );
    }

    it("creates a client and assigns creator as OWNER", async () => {
        mockClientRepo.findByDomain.mockResolvedValue(null);
        mockClientRepo.create.mockResolvedValue(baseClient);
        mockClientRepo.assignUser.mockResolvedValue(undefined);

        const result = await make().execute({
            fullName: "Acme Corp",
            domain: "acme.com",
            wpUrl: "https://acme.com",
            wpUser: "admin",
            wpAppPassword: "secret",
            requestedById: "admin-1",
        });

        expect(result).toEqual(baseClient);
        expect(mockClientRepo.assignUser).toHaveBeenCalledWith(
            "admin-1",
            "client-1",
            ClientPermission.OWNER,
        );
    });

    it("encrypts the wpAppPassword before saving", async () => {
        mockClientRepo.findByDomain.mockResolvedValue(null);
        mockClientRepo.create.mockResolvedValue(baseClient);
        mockClientRepo.assignUser.mockResolvedValue(undefined);

        await make().execute({
            fullName: "A",
            domain: "a.com",
            wpUrl: "https://a.com",
            wpUser: "u",
            wpAppPassword: "plain",
            requestedById: "admin-1",
        });

        expect(mockEncryption.encrypt).toHaveBeenCalledWith("plain");
        expect(mockClientRepo.create).toHaveBeenCalledWith(
            expect.objectContaining({ wpAppPassword: "enc:plain" }),
        );
    });

    it("throws ConflictException when domain already exists", async () => {
        mockClientRepo.findByDomain.mockResolvedValue(baseClient);
        await expect(
            make().execute({
                fullName: "B",
                domain: "acme.com",
                wpUrl: "u",
                wpUser: "u",
                wpAppPassword: "p",
                requestedById: "admin-1",
            }),
        ).rejects.toBeInstanceOf(ConflictException);
    });

    it("verifies WP credentials before persisting", async () => {
        mockClientRepo.findByDomain.mockResolvedValue(null);
        mockClientRepo.create.mockResolvedValue(baseClient);
        mockClientRepo.assignUser.mockResolvedValue(undefined);

        await make().execute({
            fullName: "A",
            domain: "a.com",
            wpUrl: "https://a.com",
            wpUser: "admin",
            wpAppPassword: "plain",
            requestedById: "admin-1",
        });

        expect(mockWordpress.verifyCredentials).toHaveBeenCalledWith(
            "https://a.com",
            "admin",
            "plain",
        );
        // Verification must happen before encryption (and therefore before persistence)
        const verifyOrder =
            mockWordpress.verifyCredentials.mock.invocationCallOrder[0];
        const encryptOrder = mockEncryption.encrypt.mock.invocationCallOrder[0];
        expect(verifyOrder).toBeLessThan(encryptOrder);
    });

    it("throws BadRequestException with WP error when credentials are rejected", async () => {
        const { WordPressCredentialsError } =
            await import("../../../wordpress/domain/wordpress.errors");
        mockClientRepo.findByDomain.mockResolvedValue(null);
        mockWordpress.verifyCredentials.mockRejectedValueOnce(
            new WordPressCredentialsError(
                "usuario o contraseña de aplicación incorrectos",
            ),
        );

        await expect(
            make().execute({
                fullName: "A",
                domain: "a.com",
                wpUrl: "https://a.com",
                wpUser: "admin",
                wpAppPassword: "wrong",
                requestedById: "admin-1",
            }),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(mockClientRepo.create).not.toHaveBeenCalled();
    });
});

// ─── FindClientUseCase ────────────────────────────────────────────────────────

describe("FindClientUseCase", () => {
    function make() {
        return new FindClientUseCase(mockClientRepo);
    }

    it("admin can find any client by id", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        expect(await make().byId("client-1", adminUser)).toEqual(baseClient);
    });

    it("editor with membership can find client", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(editorMembership);
        expect(await make().byId("client-1", editorUser)).toEqual(baseClient);
    });

    it("editor without membership gets ForbiddenException", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        await expect(
            make().byId("client-1", editorUser),
        ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("throws NotFoundException when client does not exist", async () => {
        mockClientRepo.findById.mockResolvedValue(null);
        await expect(make().byId("missing", adminUser)).rejects.toBeInstanceOf(
            NotFoundException,
        );
    });

    const pagination = { page: 1, pageSize: 50, skip: 0, take: 50 };

    it("allForUser: admin gets all clients", async () => {
        mockClientRepo.findAll.mockResolvedValue({
            items: [baseClient],
            total: 1,
        });
        expect(await make().allForUser(adminUser, pagination)).toEqual({
            items: [baseClient],
            total: 1,
        });
    });

    it("allForUser: admin forwards active + q filters", async () => {
        mockClientRepo.findAll.mockResolvedValue({ items: [], total: 0 });
        await make().allForUser(adminUser, pagination, {
            active: false,
            q: "acme",
        });
        expect(mockClientRepo.findAll).toHaveBeenCalledWith(pagination, {
            active: false,
            q: "acme",
        });
    });

    it("allForUser: editor gets only assigned clients", async () => {
        mockClientRepo.findAllAssigned.mockResolvedValue({
            items: [baseClient],
            total: 1,
        });
        await make().allForUser(editorUser, pagination);
        expect(mockClientRepo.findAllAssigned).toHaveBeenCalledWith(
            "editor-1",
            pagination,
            undefined,
        );
    });

    it("allForUser: editor forwards the search filter", async () => {
        mockClientRepo.findAllAssigned.mockResolvedValue({
            items: [],
            total: 0,
        });
        await make().allForUser(editorUser, pagination, { q: "acme" });
        expect(mockClientRepo.findAllAssigned).toHaveBeenCalledWith(
            "editor-1",
            pagination,
            { q: "acme" },
        );
    });

    it("clientUsers: returns user list for accessible client", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findClientUsers.mockResolvedValue([
            {
                userId: "admin-1",
                clientId: "client-1",
                permission: ClientPermission.OWNER,
            },
        ]);
        const result = await make().clientUsers("client-1", adminUser);
        expect(result).toHaveLength(1);
    });
});

// ─── UpdateClientUseCase ──────────────────────────────────────────────────────

describe("UpdateClientUseCase", () => {
    function make() {
        return new UpdateClientUseCase(
            mockClientRepo,
            mockEncryption as any,
            mockWordpress as any,
        );
    }

    it("admin can update any client", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockClientRepo.findByDomain.mockResolvedValue(null);
        mockClientRepo.update.mockResolvedValue({
            ...baseClient,
            fullName: "Updated",
        });

        const result = await make().execute(
            "client-1",
            { fullName: "Updated" },
            adminUser,
        );
        expect(result.fullName).toBe("Updated");
    });

    it("owner can update their client", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(ownerMembership);
        mockClientRepo.update.mockResolvedValue(baseClient);

        await make().execute("client-1", {}, editorUser);
        expect(mockClientRepo.update).toHaveBeenCalled();
    });

    it("editor cannot update client", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(editorMembership);
        await expect(
            make().execute("client-1", {}, editorUser),
        ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("throws ConflictException if new domain is already taken", async () => {
        const otherClient = {
            ...baseClient,
            id: "client-2",
            domain: "taken.com",
        };
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockClientRepo.findByDomain.mockResolvedValue(otherClient);
        await expect(
            make().execute("client-1", { domain: "taken.com" }, adminUser),
        ).rejects.toBeInstanceOf(ConflictException);
    });

    it("encrypts wpAppPassword when provided", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockClientRepo.update.mockResolvedValue(baseClient);
        await make().execute(
            "client-1",
            { wpAppPassword: "new-pass" },
            adminUser,
        );
        expect(mockEncryption.encrypt).toHaveBeenCalledWith("new-pass");
    });

    it("verifies WP credentials when wpAppPassword changes (using stored url/user as fallback)", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockClientRepo.update.mockResolvedValue(baseClient);
        await make().execute(
            "client-1",
            { wpAppPassword: "new-pass" },
            adminUser,
        );
        expect(mockWordpress.verifyCredentials).toHaveBeenCalledWith(
            baseClient.wpUrl,
            baseClient.wpUser,
            "new-pass",
        );
    });

    it("does not probe WP when no WP field is touched", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockClientRepo.update.mockResolvedValue(baseClient);
        await make().execute("client-1", { fullName: "Renamed" }, adminUser);
        expect(mockWordpress.verifyCredentials).not.toHaveBeenCalled();
    });

    it("throws BadRequestException when WP rejects updated credentials", async () => {
        const { WordPressCredentialsError } =
            await import("../../../wordpress/domain/wordpress.errors");
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockWordpress.verifyCredentials.mockRejectedValueOnce(
            new WordPressCredentialsError(
                "usuario o contraseña de aplicación incorrectos",
            ),
        );
        await expect(
            make().execute("client-1", { wpAppPassword: "bad" }, adminUser),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(mockClientRepo.update).not.toHaveBeenCalled();
    });

    it("throws NotFoundException when client does not exist", async () => {
        mockClientRepo.findById.mockResolvedValue(null);
        await expect(
            make().execute("missing", {}, adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
    });
});

// ─── DeactivateClientUseCase ──────────────────────────────────────────────────

describe("DeactivateClientUseCase", () => {
    function make() {
        return new DeactivateClientUseCase(mockClientRepo);
    }

    it("admin can deactivate a client", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockClientRepo.softDelete.mockResolvedValue(undefined);
        await make().execute("client-1", adminUser);
        expect(mockClientRepo.softDelete).toHaveBeenCalledWith("client-1");
    });

    it("editor cannot deactivate a client", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(editorMembership);
        await expect(
            make().execute("client-1", editorUser),
        ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("throws NotFoundException when client does not exist", async () => {
        mockClientRepo.findById.mockResolvedValue(null);
        await expect(
            make().execute("missing", adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
    });
});

// ─── ReactivateClientUseCase ──────────────────────────────────────────────────

describe("ReactivateClientUseCase", () => {
    function make() {
        return new ReactivateClientUseCase(mockClientRepo);
    }

    it("admin can reactivate a client", async () => {
        mockClientRepo.findById.mockResolvedValue({
            ...baseClient,
            isActive: false,
        });
        mockClientRepo.findUserClient.mockResolvedValue(null);
        mockClientRepo.update.mockResolvedValue(undefined);
        await make().execute("client-1", adminUser);
        expect(mockClientRepo.update).toHaveBeenCalledWith("client-1", {
            isActive: true,
        });
    });

    it("editor cannot reactivate a client", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(editorMembership);
        await expect(
            make().execute("client-1", editorUser),
        ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("throws NotFoundException when client does not exist", async () => {
        mockClientRepo.findById.mockResolvedValue(null);
        await expect(
            make().execute("missing", adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
    });
});

// ─── AssignUserUseCase ────────────────────────────────────────────────────────

describe("AssignUserUseCase", () => {
    function make() {
        return new AssignUserUseCase(mockClientRepo, mockUserRepo as any);
    }

    const input = {
        clientId: "client-1",
        userId: "editor-1",
        permission: ClientPermission.EDITOR,
    };
    const newMembership = {
        userId: "editor-1",
        clientId: "client-1",
        permission: ClientPermission.EDITOR,
        assignedAt: new Date(),
    };

    it("assigns user to client", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient
            .mockResolvedValueOnce(ownerMembership) // requester membership
            .mockResolvedValueOnce(null); // target not yet assigned
        mockUserRepo.findById.mockResolvedValue({ id: "editor-1" });
        mockClientRepo.assignUser.mockResolvedValue(newMembership);

        const result = await make().execute(input, editorUser);
        expect(result).toEqual(newMembership);
    });

    it("throws NotFoundException when client not found", async () => {
        mockClientRepo.findById.mockResolvedValue(null);
        await expect(make().execute(input, adminUser)).rejects.toBeInstanceOf(
            NotFoundException,
        );
    });

    it("throws NotFoundException when target user not found", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(null); // admin has no membership but is admin
        mockUserRepo.findById.mockResolvedValue(null);
        await expect(make().execute(input, adminUser)).rejects.toBeInstanceOf(
            NotFoundException,
        );
    });

    it("throws ConflictException when user is already assigned", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient
            .mockResolvedValueOnce(null) // requester (admin)
            .mockResolvedValueOnce(editorMembership); // target already assigned
        mockUserRepo.findById.mockResolvedValue({ id: "editor-1" });
        await expect(make().execute(input, adminUser)).rejects.toBeInstanceOf(
            ConflictException,
        );
    });

    it("editor without owner permission cannot assign", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(editorMembership);
        await expect(make().execute(input, editorUser)).rejects.toBeInstanceOf(
            ForbiddenException,
        );
    });
});

// ─── RemoveUserUseCase ────────────────────────────────────────────────────────

describe("RemoveUserUseCase", () => {
    function make() {
        return new RemoveUserUseCase(mockClientRepo);
    }

    it("admin can remove an editor from a client", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient
            .mockResolvedValueOnce(null) // requester (admin)
            .mockResolvedValueOnce(editorMembership); // target
        mockClientRepo.removeUser.mockResolvedValue(undefined);

        await make().execute("client-1", "editor-1", adminUser);
        expect(mockClientRepo.removeUser).toHaveBeenCalledWith(
            "editor-1",
            "client-1",
        );
    });

    it("throws BadRequestException when removing the last owner", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient
            .mockResolvedValueOnce(null) // requester (admin)
            .mockResolvedValueOnce(ownerMembership); // target is owner
        mockClientRepo.countOwners.mockResolvedValue(1);

        await expect(
            make().execute("client-1", "owner-1", adminUser),
        ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("can remove one of multiple owners", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(ownerMembership);
        mockClientRepo.countOwners.mockResolvedValue(2);
        mockClientRepo.removeUser.mockResolvedValue(undefined);

        await make().execute("client-1", "owner-2", adminUser);
        expect(mockClientRepo.removeUser).toHaveBeenCalled();
    });

    it("throws NotFoundException when target user is not assigned", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient
            .mockResolvedValueOnce(null) // requester (admin)
            .mockResolvedValueOnce(null); // target not assigned
        await expect(
            make().execute("client-1", "nobody", adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("throws NotFoundException when client does not exist", async () => {
        mockClientRepo.findById.mockResolvedValue(null);
        await expect(
            make().execute("missing", "editor-1", adminUser),
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("editor without manage permission cannot remove users", async () => {
        mockClientRepo.findById.mockResolvedValue(baseClient);
        mockClientRepo.findUserClient.mockResolvedValue(editorMembership);
        await expect(
            make().execute("client-1", "somebody", editorUser),
        ).rejects.toBeInstanceOf(ForbiddenException);
    });
});
