import {
    Body,
    Controller,
    Post,
    UseGuards,
    HttpCode,
    HttpStatus,
} from "@nestjs/common";
import { LoginUseCase } from "../application/use-cases/login.use-case";
import { RefreshTokenUseCase } from "../application/use-cases/refresh-token.use-case";
import { LogoutUseCase } from "../application/use-cases/logout.use-case";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { JwtRefreshGuard } from "./guards/jwt-refresh.guard";
import { CurrentUser } from "./decorators/current-user.decorator";
import { LoginDto, AuthResponseDto } from "./dto/auth.dto";

@Controller("auth")
export class AuthController {
    constructor(
        private readonly loginUseCase: LoginUseCase,
        private readonly refreshTokenUseCase: RefreshTokenUseCase,
        private readonly logoutUseCase: LogoutUseCase,
    ) {}

    @Post("login")
    @HttpCode(HttpStatus.OK)
    async login(@Body() dto: LoginDto): Promise<AuthResponseDto> {
        return this.loginUseCase.execute(dto);
    }

    @Post("refresh")
    @UseGuards(JwtRefreshGuard)
    @HttpCode(HttpStatus.OK)
    async refresh(
        @CurrentUser("id") userId: string,
        @CurrentUser("refreshToken") refreshToken: string,
    ): Promise<AuthResponseDto> {
        return this.refreshTokenUseCase.execute(userId, refreshToken);
    }

    @Post("logout")
    @UseGuards(JwtAuthGuard)
    @HttpCode(HttpStatus.OK)
    async logout(
        @CurrentUser("id") userId: string,
    ): Promise<{ message: string }> {
        await this.logoutUseCase.execute(userId);
        return { message: "Logged out successfully" };
    }
}
