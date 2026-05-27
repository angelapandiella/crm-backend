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
import { PublishArticleUseCase } from "../application/use-cases/publish-article.use-case";
import { RejectArticleUseCase } from "../application/use-cases/reject-article.use-case";
import { UpdateArticleUseCase } from "../application/use-cases/update-article.use-case";
import {
    BatchApproveArticlesUseCase,
    BatchPublishArticlesUseCase,
    BatchRejectArticlesUseCase,
    BatchResult,
} from "../application/use-cases/batch-articles.use-case";
import { ArticleResponseDto } from "./dto/article-response.dto";
import { ArticlesQueryDto } from "./dto/articles-query.dto";
import { UpdateArticleDto } from "./dto/update-article.dto";
import { BatchArticlesDto } from "./dto/batch-articles.dto";
import { BatchArticlesResponseDto } from "./dto/batch-articles-response.dto";

@UseGuards(JwtAuthGuard)
@Controller("articles")
export class ArticlesController {
    constructor(
        private readonly findArticleUseCase: FindArticleUseCase,
        private readonly approveArticleUseCase: ApproveArticleUseCase,
        private readonly publishArticleUseCase: PublishArticleUseCase,
        private readonly rejectArticleUseCase: RejectArticleUseCase,
        private readonly updateArticleUseCase: UpdateArticleUseCase,
        private readonly batchApproveUseCase: BatchApproveArticlesUseCase,
        private readonly batchPublishUseCase: BatchPublishArticlesUseCase,
        private readonly batchRejectUseCase: BatchRejectArticlesUseCase,
    ) {}

    private toBatchResponse(result: BatchResult): BatchArticlesResponseDto {
        return {
            succeeded: result.succeeded.map(ArticleResponseDto.fromEntity),
            failed: result.failed,
        };
    }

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

    // Batch endpoints are declared before the parameterised `:id` routes so
    // Express doesn't treat "batch" as an article ID.
    @Patch("batch/approve")
    @HttpCode(HttpStatus.OK)
    async batchApprove(
        @Body() dto: BatchArticlesDto,
        @CurrentUser() user: RequestingUser,
    ): Promise<BatchArticlesResponseDto> {
        const result = await this.batchApproveUseCase.execute(dto.ids, user);
        return this.toBatchResponse(result);
    }

    @Patch("batch/publish")
    @HttpCode(HttpStatus.OK)
    async batchPublish(
        @Body() dto: BatchArticlesDto,
        @CurrentUser() user: RequestingUser,
    ): Promise<BatchArticlesResponseDto> {
        const result = await this.batchPublishUseCase.execute(dto.ids, user);
        return this.toBatchResponse(result);
    }

    @Patch("batch/reject")
    @HttpCode(HttpStatus.OK)
    async batchReject(
        @Body() dto: BatchArticlesDto,
        @CurrentUser() user: RequestingUser,
    ): Promise<BatchArticlesResponseDto> {
        const result = await this.batchRejectUseCase.execute(dto.ids, user);
        return this.toBatchResponse(result);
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

    @Patch(":id/publish")
    @HttpCode(HttpStatus.OK)
    async publish(
        @Param("id") id: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<ArticleResponseDto> {
        const article = await this.publishArticleUseCase.execute(id, user);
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
