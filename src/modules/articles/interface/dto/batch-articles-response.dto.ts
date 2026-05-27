import { ArticleResponseDto } from "./article-response.dto";

export class BatchArticleFailureDto {
    id: string;
    reason: string;
    statusCode: number; // HTTP-equivalent: 400 = bad transition, 403 = permission, 404 = not found, 500 = unknown
}

export class BatchArticlesResponseDto {
    succeeded: ArticleResponseDto[];
    failed: BatchArticleFailureDto[];
}
