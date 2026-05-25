import {
    Inject,
    Injectable,
    NotFoundException,
    ForbiddenException,
} from "@nestjs/common";
import { ARTICLE_REPOSITORY } from "../../domain/article.repository.interface";
import type {
    FindByClientFilters,
    IArticleRepository,
} from "../../domain/article.repository.interface";
import { CLIENT_REPOSITORY } from "../../../clients/domain/client.repository.interface";
import type { IClientRepository } from "../../../clients/domain/client.repository.interface";
import { ArticleEntity } from "../../domain/article.entity";
import { ArticleNotFoundError } from "../../domain/article.errors";
import {
    ClientNotFoundError,
    ClientForbiddenError,
} from "../../../clients/domain/client.errors";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";
import type { PageResult, PaginationParams } from "@shared/pagination";

@Injectable()
export class FindArticleUseCase {
    constructor(
        @Inject(ARTICLE_REPOSITORY)
        private readonly articleRepository: IArticleRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
    ) {}

    async byClientId(
        clientId: string,
        requestingUser: RequestingUser,
        pagination: PaginationParams,
        filters?: FindByClientFilters,
    ): Promise<PageResult<ArticleEntity>> {
        const client = await this.clientRepository.findById(clientId);
        if (!client)
            throw new NotFoundException(
                new ClientNotFoundError(clientId).message,
            );

        if (requestingUser.role !== "ADMIN") {
            const membership = await this.clientRepository.findUserClient(
                requestingUser.id,
                clientId,
            );
            if (!membership)
                throw new ForbiddenException(
                    new ClientForbiddenError().message,
                );
        }

        return this.articleRepository.findByClientId(
            clientId,
            pagination,
            filters,
        );
    }

    async byId(
        id: string,
        requestingUser: RequestingUser,
    ): Promise<ArticleEntity> {
        const article = await this.articleRepository.findById(id);
        if (!article)
            throw new NotFoundException(new ArticleNotFoundError(id).message);

        if (requestingUser.role !== "ADMIN") {
            const membership = await this.clientRepository.findUserClient(
                requestingUser.id,
                article.clientId,
            );
            if (!membership)
                throw new ForbiddenException(
                    new ClientForbiddenError().message,
                );
        }

        return article;
    }
}
