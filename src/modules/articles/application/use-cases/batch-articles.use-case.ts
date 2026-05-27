import {
    Injectable,
    BadRequestException,
    ForbiddenException,
    NotFoundException,
} from "@nestjs/common";
import { ArticleEntity } from "../../domain/article.entity";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";
import { ApproveArticleUseCase } from "./approve-article.use-case";
import { PublishArticleUseCase } from "./publish-article.use-case";
import { RejectArticleUseCase } from "./reject-article.use-case";

export interface BatchFailure {
    id: string;
    reason: string;
    statusCode: number;
}

export interface BatchResult {
    succeeded: ArticleEntity[];
    failed: BatchFailure[];
}

// Runs a per-article action over an array of IDs sequentially. Failures don't
// abort the batch — they accumulate in `failed` with a human-readable reason
// and an HTTP-equivalent status code so the UI can surface them per-row.
// Sequential (not parallel) on purpose: publish hits WordPress per article,
// and we don't want to thunder on a single WP instance.
async function runBatch(
    ids: string[],
    action: (id: string) => Promise<ArticleEntity>,
): Promise<BatchResult> {
    const succeeded: ArticleEntity[] = [];
    const failed: BatchFailure[] = [];

    for (const id of ids) {
        try {
            succeeded.push(await action(id));
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            let statusCode = 500;
            if (err instanceof NotFoundException) statusCode = 404;
            else if (err instanceof BadRequestException) statusCode = 400;
            else if (err instanceof ForbiddenException) statusCode = 403;
            failed.push({ id, reason: message, statusCode });
        }
    }

    return { succeeded, failed };
}

@Injectable()
export class BatchApproveArticlesUseCase {
    constructor(private readonly approve: ApproveArticleUseCase) {}

    execute(ids: string[], user: RequestingUser): Promise<BatchResult> {
        return runBatch(ids, (id) => this.approve.execute(id, user));
    }
}

@Injectable()
export class BatchPublishArticlesUseCase {
    constructor(private readonly publish: PublishArticleUseCase) {}

    execute(ids: string[], user: RequestingUser): Promise<BatchResult> {
        return runBatch(ids, (id) => this.publish.execute(id, user));
    }
}

@Injectable()
export class BatchRejectArticlesUseCase {
    constructor(private readonly reject: RejectArticleUseCase) {}

    execute(ids: string[], user: RequestingUser): Promise<BatchResult> {
        return runBatch(ids, (id) => this.reject.execute(id, user));
    }
}
