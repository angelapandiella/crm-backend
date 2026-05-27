import { Injectable, Logger } from "@nestjs/common";
import { EncryptionService } from "../../../shared/crypto/encryption.service";
import {
    WordPressPostError,
    WordPressCredentialsError,
} from "../domain/wordpress.errors";

export interface WordPressPostPayload {
    title: string;
    content: string;
    excerpt: string;
}

export interface WordPressPostResult {
    wpPostId: number;
    link: string;
}

export interface WordPressCredentials {
    wpUrl: string;
    wpUser: string;
    wpAppPassword: string; // encrypted — decrypted internally
}

type WordPressStatus = "draft" | "publish";

@Injectable()
export class WordPressApiService {
    private readonly logger = new Logger(WordPressApiService.name);

    constructor(private readonly encryptionService: EncryptionService) {}

    // Probes GET /wp-json/wp/v2/users/me with the given plaintext credentials.
    // Used to validate wpUrl + wpUser + wpAppPassword at client save time, before
    // the password is encrypted and persisted. Throws WordPressCredentialsError
    // with a human-readable reason on any failure (bad URL, bad auth, non-JSON
    // response, network error).
    async verifyCredentials(
        wpUrl: string,
        wpUser: string,
        plainAppPassword: string,
    ): Promise<{ id: number; name: string }> {
        const endpoint = `${this.normaliseUrl(wpUrl)}/wp-json/wp/v2/users/me?context=edit`;
        const token = Buffer.from(`${wpUser}:${plainAppPassword}`).toString(
            "base64",
        );

        let response: Response;
        try {
            response = await fetch(endpoint, {
                method: "GET",
                headers: { Authorization: `Basic ${token}` },
            });
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            throw new WordPressCredentialsError(
                `no se pudo contactar con WordPress (${message})`,
            );
        }

        if (response.status === 401 || response.status === 403) {
            throw new WordPressCredentialsError(
                "usuario o contraseña de aplicación incorrectos",
            );
        }

        if (!response.ok) {
            const body = await response.text();
            const snippet = body.slice(0, 200);
            throw new WordPressCredentialsError(
                `HTTP ${response.status} desde ${endpoint} — ${snippet}`,
            );
        }

        const contentType = response.headers.get("content-type") ?? "";
        if (!contentType.includes("application/json")) {
            throw new WordPressCredentialsError(
                `la URL no parece ser una instalación de WordPress (respuesta no-JSON desde ${endpoint})`,
            );
        }

        const data = (await response.json()) as { id: number; name: string };
        this.logger.log(
            `WordPress credentials verified for user ${data.name} (id ${data.id}) at ${wpUrl}`,
        );
        return { id: data.id, name: data.name };
    }

    createDraft(
        credentials: WordPressCredentials,
        payload: WordPressPostPayload,
    ): Promise<WordPressPostResult> {
        return this.createPost(credentials, payload, "draft");
    }

    createPublished(
        credentials: WordPressCredentials,
        payload: WordPressPostPayload,
    ): Promise<WordPressPostResult> {
        return this.createPost(credentials, payload, "publish");
    }

    // Transitions an existing WP post to status: 'publish' via
    // PUT /wp-json/wp/v2/posts/:id. Used by the approve flow when the
    // orchestrator already created a draft.
    async publishExisting(
        credentials: WordPressCredentials,
        wpPostId: number,
    ): Promise<WordPressPostResult> {
        const endpoint = `${this.postsEndpoint(credentials.wpUrl)}/${wpPostId}`;
        const token = this.buildAuthToken(credentials);

        try {
            const response = await fetch(endpoint, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Basic ${token}`,
                },
                body: JSON.stringify({ status: "publish" }),
            });

            if (!response.ok) {
                const body = await response.text();
                throw new WordPressPostError(
                    `HTTP ${response.status}: ${body}`,
                );
            }

            const data = (await response.json()) as {
                id: number;
                link: string;
            };

            this.logger.log(
                `WordPress post ${data.id} transitioned to publish`,
            );
            return { wpPostId: data.id, link: data.link };
        } catch (err) {
            if (err instanceof WordPressPostError) throw err;
            throw new WordPressPostError(
                err instanceof Error ? err.message : String(err),
            );
        }
    }

    // Deletes a WP post (force=true → bypasses trash). Used by the reject flow
    // to clean up the auto-generated draft. Throws WordPressPostError on failure
    // so callers can decide whether to surface or swallow it (reject is
    // best-effort — see RejectArticleUseCase).
    async deletePost(
        credentials: WordPressCredentials,
        wpPostId: number,
    ): Promise<void> {
        const endpoint = `${this.postsEndpoint(credentials.wpUrl)}/${wpPostId}?force=true`;
        const token = this.buildAuthToken(credentials);

        try {
            const response = await fetch(endpoint, {
                method: "DELETE",
                headers: { Authorization: `Basic ${token}` },
            });

            // 404 = already gone (someone deleted it manually). Treat as success.
            if (response.status === 404) {
                this.logger.log(
                    `WordPress post ${wpPostId} already deleted (404)`,
                );
                return;
            }

            if (!response.ok) {
                const body = await response.text();
                throw new WordPressPostError(
                    `HTTP ${response.status}: ${body}`,
                );
            }

            this.logger.log(`WordPress post ${wpPostId} deleted`);
        } catch (err) {
            if (err instanceof WordPressPostError) throw err;
            throw new WordPressPostError(
                err instanceof Error ? err.message : String(err),
            );
        }
    }

    // Updates an existing WP draft's title/content/excerpt without changing its status.
    // Used to keep WP in sync when an editor edits an article during review.
    async updateDraft(
        credentials: WordPressCredentials,
        wpPostId: number,
        payload: WordPressPostPayload,
    ): Promise<WordPressPostResult> {
        const endpoint = `${this.postsEndpoint(credentials.wpUrl)}/${wpPostId}`;
        const token = this.buildAuthToken(credentials);

        try {
            const response = await fetch(endpoint, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Basic ${token}`,
                },
                body: JSON.stringify({
                    title: payload.title,
                    content: payload.content,
                    excerpt: payload.excerpt,
                }),
            });

            if (!response.ok) {
                const body = await response.text();
                throw new WordPressPostError(
                    `HTTP ${response.status}: ${body}`,
                );
            }

            const data = (await response.json()) as {
                id: number;
                link: string;
            };

            this.logger.log(`WordPress draft ${data.id} updated`);
            return { wpPostId: data.id, link: data.link };
        } catch (err) {
            if (err instanceof WordPressPostError) throw err;
            throw new WordPressPostError(
                err instanceof Error ? err.message : String(err),
            );
        }
    }

    private async createPost(
        credentials: WordPressCredentials,
        payload: WordPressPostPayload,
        status: WordPressStatus,
    ): Promise<WordPressPostResult> {
        const endpoint = this.postsEndpoint(credentials.wpUrl);
        const token = this.buildAuthToken(credentials);

        try {
            const response = await fetch(endpoint, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Basic ${token}`,
                },
                body: JSON.stringify({
                    title: payload.title,
                    content: payload.content,
                    excerpt: payload.excerpt,
                    status,
                }),
            });

            if (!response.ok) {
                const body = await response.text();
                throw new WordPressPostError(
                    `HTTP ${response.status}: ${body}`,
                );
            }

            const data = (await response.json()) as {
                id: number;
                link: string;
            };

            this.logger.log(`WordPress ${status} created: post ID ${data.id}`);
            return { wpPostId: data.id, link: data.link };
        } catch (err) {
            if (err instanceof WordPressPostError) throw err;
            throw new WordPressPostError(
                err instanceof Error ? err.message : String(err),
            );
        }
    }

    private normaliseUrl(wpUrl: string): string {
        return wpUrl.replace(/\/$/, "");
    }

    private postsEndpoint(wpUrl: string): string {
        return `${this.normaliseUrl(wpUrl)}/wp-json/wp/v2/posts`;
    }

    private buildAuthToken(credentials: WordPressCredentials): string {
        const decryptedPassword = this.encryptionService.decrypt(
            credentials.wpAppPassword,
        );
        return Buffer.from(
            `${credentials.wpUser}:${decryptedPassword}`,
        ).toString("base64");
    }
}
