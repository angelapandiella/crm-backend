import {
    Inject,
    Injectable,
    Logger,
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
    ArticleNotRejectableError,
} from "../../domain/article.errors";
import { assertCanManage } from "../../../clients/application/client-permission.helper";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";
import { WordPressApiService } from "../../../wordpress/infrastructure/wordpress-api.service";

const REJECTABLE_STATUSES = [
    ArticleStatus.REVIEW_PENDING,
    ArticleStatus.APPROVED,
];

@Injectable()
export class RejectArticleUseCase {
    private readonly logger = new Logger(RejectArticleUseCase.name);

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

        if (!REJECTABLE_STATUSES.includes(article.status)) {
            throw new BadRequestException(
                new ArticleNotRejectableError(article.status).message,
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

        const rejected = await this.articleRepository.update(articleId, {
            status: ArticleStatus.REJECTED,
        });

        // Best-effort: clean up the auto-generated WP draft. If WP rejects the
        // delete (network, auth, etc.) we log and move on — the article is
        // already REJECTED locally and forcing the rejection to fail because of
        // a WP cleanup hiccup would surprise editors.
        if (article.wpPostId !== null) {
            try {
                await this.wordpressService.deletePost(
                    {
                        wpUrl: client.wpUrl,
                        wpUser: client.wpUser,
                        wpAppPassword: client.wpAppPassword,
                    },
                    article.wpPostId,
                );
            } catch (err) {
                const message =
                    err instanceof Error ? err.message : String(err);
                this.logger.warn(
                    `Failed to delete WP post ${article.wpPostId} for rejected article ${articleId}: ${message}`,
                );
            }
        }

        return rejected;
    }
}
