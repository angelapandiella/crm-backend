import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { UsersModule } from "../../users/infrastructure/users.module";
import { JwtStrategy } from "./strategies/jwt.strategy";
import { JwtRefreshStrategy } from "./strategies/jwt-refresh.strategy";
import { LoginUseCase } from "../application/use-cases/login.use-case";
import { RefreshTokenUseCase } from "../application/use-cases/refresh-token.use-case";
import { LogoutUseCase } from "../application/use-cases/logout.use-case";
import { AuthController } from "../interface/auth.controller";

@Module({
    imports: [
        UsersModule,
        PassportModule,
        // JwtModule registered without a default secret — each sign() call
        // passes its own secret (access vs refresh) from ConfigService
        JwtModule.register({}),
    ],
    controllers: [AuthController],
    providers: [
        JwtStrategy,
        JwtRefreshStrategy,
        LoginUseCase,
        RefreshTokenUseCase,
        LogoutUseCase,
    ],
})
export class AuthModule {}
