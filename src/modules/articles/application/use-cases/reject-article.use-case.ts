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
    ArticleNotRejectableError,
} from "../../domain/article.errors";
import { assertCanManage } from "../../../clients/application/client-permission.helper";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";

const REJECTABLE_STATUSES = [
    ArticleStatus.REVIEW_PENDING,
    ArticleStatus.APPROVED,
];

@Injectable()
export class RejectArticleUseCase {
    constructor(
        @Inject(ARTICLE_REPOSITORY)
        private readonly articleRepository: IArticleRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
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

        return this.articleRepository.update(articleId, {
            status: ArticleStatus.REJECTED,
        });
    }
}
