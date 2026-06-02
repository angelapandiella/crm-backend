import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    Patch,
    Post,
    Query,
    UseGuards,
} from "@nestjs/common";
import { PaginatedResponseDto, resolvePagination } from "@shared/pagination";
import { JwtAuthGuard } from "../../auth/interface/guards/jwt-auth.guard";
import { CurrentUser } from "../../auth/interface/decorators/current-user.decorator";
import type { RequestingUser } from "../../clients/application/client-permission.helper";
import { CreateSeoProfileUseCase } from "../application/use-cases/create-seo-profile.use-case";
import { FindSeoProfileUseCase } from "../application/use-cases/find-seo-profile.use-case";
import { UpdateSeoProfileUseCase } from "../application/use-cases/update-seo-profile.use-case";
import { CreateKeywordUseCase } from "../application/use-cases/create-keyword.use-case";
import { UpdateKeywordUseCase } from "../application/use-cases/update-keyword.use-case";
import { ToggleKeywordUseCase } from "../application/use-cases/toggle-keyword.use-case";
import { CreateSeoProfileDto } from "./dto/create-seo-profile.dto";
import { UpdateSeoProfileDto } from "./dto/update-seo-profile.dto";
import { CreateKeywordDto } from "./dto/create-keyword.dto";
import { UpdateKeywordDto } from "./dto/update-keyword.dto";
import { KeywordsQueryDto } from "./dto/keywords-query.dto";
import {
    SeoProfileResponseDto,
    SeoKeywordResponseDto,
} from "./dto/seo-profile-response.dto";

@UseGuards(JwtAuthGuard)
@Controller("seo-profiles")
export class SeoProfilesController {
    constructor(
        private readonly createSeoProfileUseCase: CreateSeoProfileUseCase,
        private readonly findSeoProfileUseCase: FindSeoProfileUseCase,
        private readonly updateSeoProfileUseCase: UpdateSeoProfileUseCase,
        private readonly createKeywordUseCase: CreateKeywordUseCase,
        private readonly updateKeywordUseCase: UpdateKeywordUseCase,
        private readonly toggleKeywordUseCase: ToggleKeywordUseCase,
    ) {}

    @Post(":clientId")
    async create(
        @Param("clientId") clientId: string,
        @Body() dto: CreateSeoProfileDto,
        @CurrentUser() user: RequestingUser,
    ): Promise<SeoProfileResponseDto> {
        const profile = await this.createSeoProfileUseCase.execute(
            { ...dto, clientId },
            user,
        );
        return SeoProfileResponseDto.fromEntity(profile);
    }

    @Get(":clientId")
    async findOne(
        @Param("clientId") clientId: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<SeoProfileResponseDto> {
        const profile = await this.findSeoProfileUseCase.byClientId(
            clientId,
            user,
        );
        return SeoProfileResponseDto.fromEntity(profile);
    }

    @Patch(":clientId")
    async update(
        @Param("clientId") clientId: string,
        @Body() dto: UpdateSeoProfileDto,
        @CurrentUser() user: RequestingUser,
    ): Promise<SeoProfileResponseDto> {
        const profile = await this.updateSeoProfileUseCase.execute(
            clientId,
            dto,
            user,
        );
        return SeoProfileResponseDto.fromEntity(profile);
    }

    // ── Keywords ─────────────────────────────────────────────────────────────────

    @Get(":clientId/keywords")
    async getKeywords(
        @Param("clientId") clientId: string,
        @CurrentUser() user: RequestingUser,
        @Query() query: KeywordsQueryDto,
    ): Promise<PaginatedResponseDto<SeoKeywordResponseDto>> {
        const pagination = resolvePagination(query);
        const result = await this.findSeoProfileUseCase.keywordsByClientId(
            clientId,
            user,
            pagination,
            { active: query.active, priority: query.priority, q: query.q },
        );
        return PaginatedResponseDto.from(
            result,
            pagination.page,
            pagination.pageSize,
            SeoKeywordResponseDto.fromEntity,
        );
    }

    @Post(":clientId/keywords")
    async createKeyword(
        @Param("clientId") clientId: string,
        @Body() dto: CreateKeywordDto,
        @CurrentUser() user: RequestingUser,
    ): Promise<SeoKeywordResponseDto> {
        const keyword = await this.createKeywordUseCase.execute(
            { ...dto, clientId },
            user,
        );
        return SeoKeywordResponseDto.fromEntity(keyword);
    }

    @Patch(":clientId/keywords/:keywordId")
    async updateKeyword(
        @Param("clientId") clientId: string,
        @Param("keywordId") keywordId: string,
        @Body() dto: UpdateKeywordDto,
        @CurrentUser() user: RequestingUser,
    ): Promise<SeoKeywordResponseDto> {
        const keyword = await this.updateKeywordUseCase.execute(
            clientId,
            keywordId,
            dto,
            user,
        );
        return SeoKeywordResponseDto.fromEntity(keyword);
    }

    @Delete(":clientId/keywords/:keywordId")
    @HttpCode(HttpStatus.OK)
    async deactivateKeyword(
        @Param("clientId") clientId: string,
        @Param("keywordId") keywordId: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<{ message: string }> {
        await this.toggleKeywordUseCase.deactivate(clientId, keywordId, user);
        return { message: "Keyword deactivated successfully" };
    }

    @Patch(":clientId/keywords/:keywordId/reactivate")
    @HttpCode(HttpStatus.OK)
    async reactivateKeyword(
        @Param("clientId") clientId: string,
        @Param("keywordId") keywordId: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<{ message: string }> {
        await this.toggleKeywordUseCase.reactivate(clientId, keywordId, user);
        return { message: "Keyword reactivated successfully" };
    }
}
