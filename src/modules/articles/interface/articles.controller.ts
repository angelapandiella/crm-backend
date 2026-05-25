import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    Patch,
    Query,
    UseGuards,
} from "@nestjs/common";
import {
    PaginatedResponseDto,
    resolvePagination,
} from "@shared/pagination";
import { JwtAuthGuard } from "../../auth/interface/guards/jwt-auth.guard";
import { CurrentUser } from "../../auth/interface/decorators/current-user.decorator";
import type { RequestingUser } from "../../clients/application/client-permission.helper";
import { FindArticleUseCase } from "../application/use-cases/find-article.use-case";
import { ApproveArticleUseCase } from "../application/use-cases/approve-article.use-case";
import { RejectArticleUseCase } from "../application/use-cases/reject-article.use-case";
import { UpdateArticleUseCase } from "../application/use-cases/update-article.use-case";
import { ArticleResponseDto } from "./dto/article-response.dto";
import { ArticlesQueryDto } from "./dto/articles-query.dto";
import { UpdateArticleDto } from "./dto/update-article.dto";

@UseGuards(JwtAuthGuard)
@Controller("articles")
export class ArticlesController {
    constructor(
        private readonly findArticleUseCase: FindArticleUseCase,
        private readonly approveArticleUseCase: ApproveArticleUseCase,
        private readonly rejectArticleUseCase: RejectArticleUseCase,
        private readonly updateArticleUseCase: UpdateArticleUseCase,
    ) {}

    @Get("client/:clientId")
    async findByClient(
        @Param("clientId") clientId: string,
        @CurrentUser() user: RequestingUser,
        @Query() query: ArticlesQueryDto,
    ): Promise<PaginatedResponseDto<ArticleResponseDto>> {
        const pagination = resolvePagination(query);
        const result = await this.findArticleUseCase.byClientId(
            clientId,
            user,
            pagination,
            { statuses: query.status },
        );
        return PaginatedResponseDto.from(
            result,
            pagination.page,
            pagination.pageSize,
            ArticleResponseDto.fromEntity,
        );
    }

    @Get(":id")
    async findOne(
        @Param("id") id: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<ArticleResponseDto> {
        const article = await this.findArticleUseCase.byId(id, user);
        return ArticleResponseDto.fromEntity(article);
    }

    // Edit an article in review (OWNER + ADMIN). Only valid while status === REVIEW_PENDING.
    // Syncs the WP draft if `wpPostId` is set; WP failure aborts the local write.
    @Patch(":id")
    @HttpCode(HttpStatus.OK)
    async update(
        @Param("id") id: string,
        @Body() dto: UpdateArticleDto,
        @CurrentUser() user: RequestingUser,
    ): Promise<ArticleResponseDto> {
        const article = await this.updateArticleUseCase.execute(id, dto, user);
        return ArticleResponseDto.fromEntity(article);
    }

    @Patch(":id/approve")
    @HttpCode(HttpStatus.OK)
    async approve(
        @Param("id") id: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<ArticleResponseDto> {
        const article = await this.approveArticleUseCase.execute(id, user);
        return ArticleResponseDto.fromEntity(article);
    }

    @Patch(":id/reject")
    @HttpCode(HttpStatus.OK)
    async reject(
        @Param("id") id: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<ArticleResponseDto> {
        const article = await this.rejectArticleUseCase.execute(id, user);
        return ArticleResponseDto.fromEntity(article);
    }
}
