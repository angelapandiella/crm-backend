import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcrypt";
import { USER_REPOSITORY } from "../../../users/domain/user.repository.interface";
import type { IUserRepository } from "../../../users/domain/user.repository.interface";
import { InvalidRefreshTokenError } from "../../domain/auth.errors";
import { ConfigService } from "@nestjs/config";
import type { AuthTokens } from "./login.use-case";

@Injectable()
export class RefreshTokenUseCase {
    constructor(
        @Inject(USER_REPOSITORY)
        private readonly userRepository: IUserRepository,
        private readonly jwtService: JwtService,
        private readonly configService: ConfigService,
    ) {}

    async execute(userId: string, refreshToken: string): Promise<AuthTokens> {
        const user = await this.userRepository.findById(userId);

        if (!user || !user.isActive || !user.refreshTokenHash) {
            throw new UnauthorizedException(
                new InvalidRefreshTokenError().message,
            );
        }

        const tokenMatches = await bcrypt.compare(
            refreshToken,
            user.refreshTokenHash,
        );
        if (!tokenMatches) {
            throw new UnauthorizedException(
                new InvalidRefreshTokenError().message,
            );
        }

        const payload = { sub: user.id, email: user.email, role: user.role };

        const newAccessToken = this.jwtService.sign(payload, {
            secret: this.configService.getOrThrow<string>("JWT_SECRET"),
            expiresIn: "15m",
        });

        const newRefreshToken = this.jwtService.sign(payload, {
            secret: this.configService.getOrThrow<string>("JWT_REFRESH_SECRET"),
            expiresIn: "7d",
        });

        const newRefreshTokenHash = await bcrypt.hash(newRefreshToken, 10);
        await this.userRepository.updateRefreshToken(
            user.id,
            newRefreshTokenHash,
        );

        return { accessToken: newAccessToken, refreshToken: newRefreshToken };
    }
}
