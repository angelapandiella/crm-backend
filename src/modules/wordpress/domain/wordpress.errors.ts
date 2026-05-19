export class WordPressPostError extends Error {
    constructor(message: string) {
        super(`WordPress API error: ${message}`);
        this.name = "WordPressPostError";
    }
}

export class WordPressCredentialsError extends Error {
    constructor(message: string) {
        super(`WordPress credentials rejected: ${message}`);
        this.name = "WordPressCredentialsError";
    }
}
