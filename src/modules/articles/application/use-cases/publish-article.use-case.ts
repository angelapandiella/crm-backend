import {
    Inject,
    Injectable,
    NotFoundException,
    BadRequestException,
} from "@nestjs/common";
import { ARTICLE_REPOSITORY } from "../../domain/article.repository.interface";
import type { IArticleRepository } from "../../domain/article.repository.interface";
import { CLIENT_REPOSITORY } from "../../../clients/domain/client.repository.interface";
import type { IClientRepository } from "../../../clients/domain/client.repository.interface";
import { ArticleEntity, ArticleStatus } from "../../domain/article.entity";
import {
    ArticleNotFoundError,
    ArticleNotPublishableError,
} from "../../domain/article.errors";
import { assertCanManage } from "../../../clients/application/client-permission.helper";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";
import { WordPressApiService } from "../../../wordpress/infrastructure/wordpress-api.service";

// Publish transitions APPROVED → POSTED, pushing the change to WordPress.
// Re-publishing a POSTED article is idempotent (no-op): WP already has it.
const PUBLISHABLE_STATUSES = [
    ArticleStatus.APPROVED,
    ArticleStatus.POSTED,
];

@Injectable()
export class PublishArticleUseCase {
    constructor(
        @Inject(ARTICLE_REPOSITORY)
        private readonly articleRepository: IArticleRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
        private readonly wordpressService: WordPressApiService,
    ) {}

    async execute(
        articleId: string,
        requestingUser: RequestingUser,
    ): Promise<ArticleEntity> {
        const article = await this.articleRepository.findById(articleId);
        if (!article)
            throw new NotFoundException(
                new ArticleNotFoundError(articleId).message,
            );

        if (!PUBLISHABLE_STATUSES.includes(article.status)) {
            throw new BadRequestException(
                new ArticleNotPublishableError(article.status).message,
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

        // Already POSTED → idempotent return (no second WP call).
        if (article.status === ArticleStatus.POSTED) {
            return article;
        }

        const credentials = {
            wpUrl: client.wpUrl,
            wpUser: client.wpUser,
            wpAppPassword: client.wpAppPassword,
        };

        // Happy path: the orchestrator already pushed a draft to WP, so just
        // transition that draft to publish. Fallback (no wpPostId, e.g. the
        // orchestrator failed before linking): create the post directly as
        // published from the stored content.
        const wpResult = article.wpPostId
            ? await this.wordpressService.publishExisting(
                  credentials,
                  article.wpPostId,
              )
            : await this.wordpressService.createPublished(credentials, {
                  title: article.title,
                  content: article.content ?? "",
                  excerpt: article.metaDescription ?? "",
              });

        return this.articleRepository.update(articleId, {
            status: ArticleStatus.POSTED,
            wpPostId: wpResult.wpPostId,
            publishedAt: new Date(),
        });
    }
}
