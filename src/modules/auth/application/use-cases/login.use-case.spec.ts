import { UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcrypt";
import { LoginUseCase } from "./login.use-case";
import { UserRole } from "../../../users/domain/user.entity";

jest.mock("bcrypt");

const mockUserRepo = {
    findByEmail: jest.fn(),
    updateRefreshToken: jest.fn(),
    updateLastLogin: jest.fn(),
};

const mockJwtService = { sign: jest.fn() } as unknown as JwtService;

const mockConfigService = {
    getOrThrow: jest.fn((key: string) =>
        key === "JWT_SECRET" ? "access-secret" : "refresh-secret",
    ),
};

const activeUser = {
    id: "user-1",
    email: "admin@test.com",
    passwordHash: "hashed",
    fullName: "Admin",
    role: UserRole.ADMIN,
    isActive: true,
};

function makeUseCase() {
    return new LoginUseCase(
        mockUserRepo as any,
        mockJwtService,
        mockConfigService as any,
    );
}

beforeEach(() => {
    jest.clearAllMocks();
    (mockJwtService.sign as jest.Mock)
        .mockReturnValueOnce("access-token")
        .mockReturnValueOnce("refresh-token");
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    (bcrypt.hash as jest.Mock).mockResolvedValue("hashed-refresh");
    mockUserRepo.findByEmail.mockResolvedValue(activeUser);
    mockUserRepo.updateRefreshToken.mockResolvedValue(undefined);
    mockUserRepo.updateLastLogin.mockResolvedValue(undefined);
});

describe("LoginUseCase", () => {
    it("returns access and refresh tokens on valid credentials", async () => {
        const result = await makeUseCase().execute({
            email: "admin@test.com",
            password: "pass",
        });
        expect(result).toEqual({
            accessToken: "access-token",
            refreshToken: "refresh-token",
        });
    });

    it("throws UnauthorizedException when user not found", async () => {
        mockUserRepo.findByEmail.mockResolvedValue(null);
        await expect(
            makeUseCase().execute({ email: "x@x.com", password: "p" }),
        ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("throws UnauthorizedException when user is inactive", async () => {
        mockUserRepo.findByEmail.mockResolvedValue({
            ...activeUser,
            isActive: false,
        });
        await expect(
            makeUseCase().execute({
                email: "admin@test.com",
                password: "pass",
            }),
        ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("throws UnauthorizedException when password is wrong", async () => {
        (bcrypt.compare as jest.Mock).mockResolvedValue(false);
        await expect(
            makeUseCase().execute({
                email: "admin@test.com",
                password: "wrong",
            }),
        ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("stores hashed refresh token after successful login", async () => {
        await makeUseCase().execute({
            email: "admin@test.com",
            password: "pass",
        });
        expect(mockUserRepo.updateRefreshToken).toHaveBeenCalledWith(
            "user-1",
            "hashed-refresh",
        );
    });

    it("updates last login after successful login", async () => {
        await makeUseCase().execute({
            email: "admin@test.com",
            password: "pass",
        });
        expect(mockUserRepo.updateLastLogin).toHaveBeenCalledWith("user-1");
    });

    it("signs access token with JWT_SECRET and 15m expiry", async () => {
        await makeUseCase().execute({
            email: "admin@test.com",
            password: "pass",
        });
        expect(mockJwtService.sign).toHaveBeenCalledWith(
            { sub: "user-1", email: "admin@test.com", role: UserRole.ADMIN },
            { secret: "access-secret", expiresIn: "15m" },
        );
    });

    it("signs refresh token with JWT_REFRESH_SECRET and 7d expiry", async () => {
        await makeUseCase().execute({
            email: "admin@test.com",
            password: "pass",
        });
        expect(mockJwtService.sign).toHaveBeenCalledWith(
            { sub: "user-1", email: "admin@test.com", role: UserRole.ADMIN },
            { secret: "refresh-secret", expiresIn: "7d" },
        );
    });
});
