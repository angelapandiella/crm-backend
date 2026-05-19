import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcrypt";
import { USER_REPOSITORY } from "../../../users/domain/user.repository.interface";
import type { IUserRepository } from "../../../users/domain/user.repository.interface";
import { InvalidCredentialsError } from "../../domain/auth.errors";
import { ConfigService } from "@nestjs/config";

export interface LoginInput {
    email: string;
    password: string;
}

export interface AuthTokens {
    accessToken: string;
    refreshToken: string;
}

@Injectable()
export class LoginUseCase {
    constructor(
        @Inject(USER_REPOSITORY)
        private readonly userRepository: IUserRepository,
        private readonly jwtService: JwtService,
        private readonly configService: ConfigService,
    ) {}

    async execute(input: LoginInput): Promise<AuthTokens> {
        const user = await this.userRepository.findByEmail(input.email);

        if (!user || !user.isActive) {
            throw new UnauthorizedException(
                new InvalidCredentialsError().message,
            );
        }

        const passwordValid = await bcrypt.compare(
            input.password,
            user.passwordHash,
        );
        if (!passwordValid) {
            throw new UnauthorizedException(
                new InvalidCredentialsError().message,
            );
        }

        const payload = { sub: user.id, email: user.email, role: user.role };

        const accessToken = this.jwtService.sign(payload, {
            secret: this.configService.getOrThrow<string>("JWT_SECRET"),
            expiresIn: "15m",
        });

        const refreshToken = this.jwtService.sign(payload, {
            secret: this.configService.getOrThrow<string>("JWT_REFRESH_SECRET"),
            expiresIn: "7d",
        });

        const refreshTokenHash = await bcrypt.hash(refreshToken, 10);
        await this.userRepository.updateRefreshToken(user.id, refreshTokenHash);
        await this.userRepository.updateLastLogin(user.id);

        return { accessToken, refreshToken };
    }
}
