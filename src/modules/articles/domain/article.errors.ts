export class ArticleNotFoundError extends Error {
  constructor(id: string) {
    super(`Article not found: ${id}`);
    this.name = 'ArticleNotFoundError';
  }
}

export class ArticleNotApprovableError extends Error {
  constructor(status: string) {
    super(`Article cannot be approved in status: ${status}`);
    this.name = 'ArticleNotApprovableError';
  }
}

export class ArticleNotRejectableError extends Error {
  constructor(status: string) {
    super(`Article cannot be rejected in status: ${status}`);
    this.name = 'ArticleNotRejectableError';
  }
}

export class WordPressPostError extends Error {
  constructor(message: string) {
    super(`WordPress API error: ${message}`);
    this.name = 'WordPressPostError';
  }
}

export class LLMGenerationError extends Error {
  constructor(message: string) {
    super(`LLM generation error: ${message}`);
    this.name = 'LLMGenerationError';
  }
}
