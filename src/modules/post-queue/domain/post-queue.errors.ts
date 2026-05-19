export class PostQueueNotFoundError extends Error {
    constructor(id: string) {
        super(`Queue slot not found: ${id}`);
        this.name = "PostQueueNotFoundError";
    }
}

export class SlotNotRetryableError extends Error {
    constructor(status: string) {
        super(`Queue slot cannot be retried in status: ${status}`);
        this.name = "SlotNotRetryableError";
    }
}

export class NoActiveKeywordsError extends Error {
    constructor(clientId: string) {
        super(
            `No active keywords found for client: ${clientId}. Queue generation skipped.`,
        );
        this.name = "NoActiveKeywordsError";
    }
}
