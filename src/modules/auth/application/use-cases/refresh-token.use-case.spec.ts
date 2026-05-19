import { UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcrypt";
import { RefreshTokenUseCase } from "./refresh-token.use-case";
import { LogoutUseCase } from "./logout.use-case";
import { UserRole } from "../../../users/domain/user.entity";

jest.mock("bcrypt");

const mockUserRepo = {
    findById: jest.fn(),
    updateRefreshToken: jest.fn(),
};

const mockJwtService = { sign: jest.fn() } as unknown as JwtService;

const mockConfigService = {
    getOrThrow: jest.fn((key: string) =>
        key === "JWT_SECRET" ? "access-secret" : "refresh-secret",
    ),
};

const activeUser = {
    id: "user-1",
    email: "editor@test.com",
    role: UserRole.EDITOR,
    isActive: true,
    refreshTokenHash: "stored-hash",
};

function makeRefreshUseCase() {
    return new RefreshTokenUseCase(
        mockUserRepo as any,
        mockJwtService,
        mockConfigService as any,
    );
}

// ── RefreshTokenUseCase ────────────────────────────────────────────────────────

describe("RefreshTokenUseCase", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockUserRepo.findById.mockResolvedValue(activeUser);
        mockUserRepo.updateRefreshToken.mockResolvedValue(undefined);
        (bcrypt.compare as jest.Mock).mockResolvedValue(true);
        (bcrypt.hash as jest.Mock).mockResolvedValue("new-hash");
        (mockJwtService.sign as jest.Mock)
            .mockReturnValueOnce("new-access")
            .mockReturnValueOnce("new-refresh");
    });

    it("returns new tokens when refresh token is valid", async () => {
        const result = await makeRefreshUseCase().execute(
            "user-1",
            "raw-refresh",
        );
        expect(result).toEqual({
            accessToken: "new-access",
            refreshToken: "new-refresh",
        });
    });

    it("throws UnauthorizedException when user not found", async () => {
        mockUserRepo.findById.mockResolvedValue(null);
        await expect(
            makeRefreshUseCase().execute("user-1", "raw"),
        ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("throws UnauthorizedException when user is inactive", async () => {
        mockUserRepo.findById.mockResolvedValue({
            ...activeUser,
            isActive: false,
        });
        await expect(
            makeRefreshUseCase().execute("user-1", "raw"),
        ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("throws UnauthorizedException when refreshTokenHash is null", async () => {
        mockUserRepo.findById.mockResolvedValue({
            ...activeUser,
            refreshTokenHash: null,
        });
        await expect(
            makeRefreshUseCase().execute("user-1", "raw"),
        ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("throws UnauthorizedException when token does not match stored hash", async () => {
        (bcrypt.compare as jest.Mock).mockResolvedValue(false);
        await expect(
            makeRefreshUseCase().execute("user-1", "wrong"),
        ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("updates the stored refresh token hash after rotation", async () => {
        await makeRefreshUseCase().execute("user-1", "raw-refresh");
        expect(mockUserRepo.updateRefreshToken).toHaveBeenCalledWith(
            "user-1",
            "new-hash",
        );
    });
});

// ── LogoutUseCase ──────────────────────────────────────────────────────────────

describe("LogoutUseCase", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockUserRepo.updateRefreshToken.mockResolvedValue(undefined);
    });

    it("clears the refresh token hash", async () => {
        const useCase = new LogoutUseCase(mockUserRepo as any);
        await useCase.execute("user-1");
        expect(mockUserRepo.updateRefreshToken).toHaveBeenCalledWith(
            "user-1",
            null,
        );
    });
});
