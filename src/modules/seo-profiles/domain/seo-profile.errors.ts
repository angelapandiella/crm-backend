export class SeoProfileNotFoundError extends Error {
    constructor(clientId: string) {
        super(`SEO profile not found for client: ${clientId}`);
        this.name = "SeoProfileNotFoundError";
    }
}

export class SeoProfileAlreadyExistsError extends Error {
    constructor(clientId: string) {
        super(`Client already has a SEO profile: ${clientId}`);
        this.name = "SeoProfileAlreadyExistsError";
    }
}

export class KeywordNotFoundError extends Error {
    constructor(id: string) {
        super(`Keyword not found: ${id}`);
        this.name = "KeywordNotFoundError";
    }
}

export class KeywordAlreadyExistsError extends Error {
    constructor(keyword: string) {
        super(`Keyword already exists in this profile: ${keyword}`);
        this.name = "KeywordAlreadyExistsError";
    }
}

export class KeywordBelongsToAnotherProfileError extends Error {
    constructor() {
        super("Keyword does not belong to this client profile");
        this.name = "KeywordBelongsToAnotherProfileError";
    }
}
