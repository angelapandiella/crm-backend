import { Injectable, Logger } from '@nestjs/common';
import { EncryptionService }   from '../../../shared/crypto/encryption.service';
import { WordPressPostError }  from '../domain/article.errors';

export interface WordPressPostPayload {
  title:   string;
  content: string;
  excerpt: string;
}

export interface WordPressPostResult {
  wpPostId: number;
  link:     string;
}

export interface WordPressCredentials {
  wpUrl:         string;
  wpUser:        string;
  wpAppPassword: string; // encrypted — decrypted internally
}

type WordPressStatus = 'draft' | 'publish';

@Injectable()
export class WordPressApiService {
  private readonly logger = new Logger(WordPressApiService.name);

  constructor(private readonly encryptionService: EncryptionService) {}

  createDraft(
    credentials: WordPressCredentials,
    payload: WordPressPostPayload,
  ): Promise<WordPressPostResult> {
    return this.createPost(credentials, payload, 'draft');
  }

  createPublished(
    credentials: WordPressCredentials,
    payload: WordPressPostPayload,
  ): Promise<WordPressPostResult> {
    return this.createPost(credentials, payload, 'publish');
  }

  // Transitions an existing WP post to status: 'publish' via
  // PUT /wp-json/wp/v2/posts/:id. Used by the approve flow when the
  // orchestrator already created a draft.
  async publishExisting(
    credentials: WordPressCredentials,
    wpPostId: number,
  ): Promise<WordPressPostResult> {
    const endpoint = `${this.baseEndpoint(credentials.wpUrl)}/${wpPostId}`;
    const token    = this.buildAuthToken(credentials);

    try {
      const response = await fetch(endpoint, {
        method:  'PUT',
        headers: {
          'Content-Type':  'application/json',
          'Authorization': `Basic ${token}`,
        },
        body: JSON.stringify({ status: 'publish' }),
      });

      if (!response.ok) {
        const body = await response.text();
        throw new WordPressPostError(`HTTP ${response.status}: ${body}`);
      }

      const data = await response.json() as { id: number; link: string };

      this.logger.log(`WordPress post ${data.id} transitioned to publish`);
      return { wpPostId: data.id, link: data.link };
    } catch (err) {
      if (err instanceof WordPressPostError) throw err;
      throw new WordPressPostError(err instanceof Error ? err.message : String(err));
    }
  }

  private async createPost(
    credentials: WordPressCredentials,
    payload: WordPressPostPayload,
    status: WordPressStatus,
  ): Promise<WordPressPostResult> {
    const endpoint = this.baseEndpoint(credentials.wpUrl);
    const token    = this.buildAuthToken(credentials);

    try {
      const response = await fetch(endpoint, {
        method:  'POST',
        headers: {
          'Content-Type':  'application/json',
          'Authorization': `Basic ${token}`,
        },
        body: JSON.stringify({
          title:   payload.title,
          content: payload.content,
          excerpt: payload.excerpt,
          status,
        }),
      });

      if (!response.ok) {
        const body = await response.text();
        throw new WordPressPostError(`HTTP ${response.status}: ${body}`);
      }

      const data = await response.json() as { id: number; link: string };

      this.logger.log(`WordPress ${status} created: post ID ${data.id}`);
      return { wpPostId: data.id, link: data.link };
    } catch (err) {
      if (err instanceof WordPressPostError) throw err;
      throw new WordPressPostError(err instanceof Error ? err.message : String(err));
    }
  }

  private baseEndpoint(wpUrl: string): string {
    return `${wpUrl.replace(/\/$/, '')}/wp-json/wp/v2/posts`;
  }

  private buildAuthToken(credentials: WordPressCredentials): string {
    const decryptedPassword = this.encryptionService.decrypt(credentials.wpAppPassword);
    return Buffer.from(`${credentials.wpUser}:${decryptedPassword}`).toString('base64');
  }
}
