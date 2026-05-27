export class ArticleNotFoundError extends Error {
    constructor(id: string) {
        super(`Article not found: ${id}`);
        this.name = "ArticleNotFoundError";
    }
}

export class ArticleNotApprovableError extends Error {
    constructor(status: string) {
        super(`Article cannot be approved in status: ${status}`);
        this.name = "ArticleNotApprovableError";
    }
}

export class ArticleNotRejectableError extends Error {
    constructor(status: string) {
        super(`Article cannot be rejected in status: ${status}`);
        this.name = "ArticleNotRejectableError";
    }
}

export class ArticleNotEditableError extends Error {
    constructor(status: string) {
        super(`Article cannot be edited in status: ${status}`);
        this.name = "ArticleNotEditableError";
    }
}

export class ArticleNotPublishableError extends Error {
    constructor(status: string) {
        super(`Article cannot be published in status: ${status}`);
        this.name = "ArticleNotPublishableError";
    }
}

export class LLMGenerationError extends Error {
    readonly permanent: boolean;

    constructor(message: string, options: { permanent?: boolean } = {}) {
        super(`LLM generation error: ${message}`);
        this.name = "LLMGenerationError";
        this.permanent = options.permanent ?? false;
    }
}
