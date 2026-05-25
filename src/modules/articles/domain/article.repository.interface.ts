import { ArticleEntity, ArticleStatus } from "./article.entity";
import type { PageResult, PaginationParams } from "@shared/pagination";

export const ARTICLE_REPOSITORY = Symbol("ARTICLE_REPOSITORY");

export interface CreateArticleData {
    clientId: string;
    createdByUserId: string;
    title: string;
    generationPrompt: string;
    status: ArticleStatus;
}

export interface UpdateArticleData {
    title?: string;
    content?: string;
    metaDescription?: string;
    status?: ArticleStatus;
    wpPostId?: number;
    publishedAt?: Date;
}

export interface FindByClientFilters {
    statuses?: ArticleStatus[];
}

export interface IArticleRepository {
    findById(id: string): Promise<ArticleEntity | null>;
    findByClientId(
        clientId: string,
        pagination: PaginationParams,
        filters?: FindByClientFilters,
    ): Promise<PageResult<ArticleEntity>>;
    create(data: CreateArticleData): Promise<ArticleEntity>;
    update(id: string, data: UpdateArticleData): Promise<ArticleEntity>;
}
