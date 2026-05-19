import {
    Inject,
    Injectable,
    NotFoundException,
    BadRequestException,
    HttpException,
    HttpStatus,
} from "@nestjs/common";
import { ARTICLE_REPOSITORY } from "../../domain/article.repository.interface";
import type {
    IArticleRepository,
    UpdateArticleData,
} from "../../domain/article.repository.interface";
import { CLIENT_REPOSITORY } from "../../../clients/domain/client.repository.interface";
import type { IClientRepository } from "../../../clients/domain/client.repository.interface";
import { ArticleEntity, ArticleStatus } from "../../domain/article.entity";
import {
    ArticleNotFoundError,
    ArticleNotEditableError,
} from "../../domain/article.errors";
import { WordPressPostError } from "../../../wordpress/domain/wordpress.errors";
import { assertCanManage } from "../../../clients/application/client-permission.helper";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";
import { WordPressApiService } from "../../../wordpress/infrastructure/wordpress-api.service";

export interface UpdateArticleInput {
    title?: string;
    content?: string;
    metaDescription?: string;
}

@Injectable()
export class UpdateArticleUseCase {
    constructor(
        @Inject(ARTICLE_REPOSITORY)
        private readonly articleRepository: IArticleRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
        private readonly wordpressService: WordPressApiService,
    ) {}

    async execute(
        articleId: string,
        input: UpdateArticleInput,
        requestingUser: RequestingUser,
    ): Promise<ArticleEntity> {
        const article = await this.articleRepository.findById(articleId);
        if (!article)
            throw new NotFoundException(
                new ArticleNotFoundError(articleId).message,
            );

        if (article.status !== ArticleStatus.REVIEW_PENDING) {
            throw new BadRequestException(
                new ArticleNotEditableError(article.status).message,
            );
        }

        const client = await this.clientRepository.findById(article.clientId);
        if (!client)
            throw new NotFoundException(
                `Client not found for article ${articleId}`,
            );

        const membership = await this.clientRepository.findUserClient(
            requestingUser.id,
            client.id,
        );
        assertCanManage(requestingUser, membership?.permission ?? null);

        const merged = {
            title: input.title ?? article.title,
            content: input.content ?? article.content ?? "",
            metaDescription:
                input.metaDescription ?? article.metaDescription ?? "",
        };

        // If a WP draft exists, sync first. On failure abort the whole op so we
        // don't desync the local DB from WP.
        if (article.wpPostId !== null) {
            try {
                await this.wordpressService.updateDraft(
                    {
                        wpUrl: client.wpUrl,
                        wpUser: client.wpUser,
                        wpAppPassword: client.wpAppPassword,
                    },
                    article.wpPostId,
                    {
                        title: merged.title,
                        content: merged.content,
                        excerpt: merged.metaDescription,
                    },
                );
            } catch (err) {
                const message =
                    err instanceof WordPressPostError
                        ? err.message
                        : String(err);
                throw new HttpException(message, HttpStatus.BAD_GATEWAY);
            }
        }

        const updateData: UpdateArticleData = {
            ...(input.title !== undefined && { title: input.title }),
            ...(input.content !== undefined && { content: input.content }),
            ...(input.metaDescription !== undefined && {
                metaDescription: input.metaDescription,
            }),
        };

        return this.articleRepository.update(articleId, updateData);
    }
}
