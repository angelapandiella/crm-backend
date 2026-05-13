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

@Injectable()
export class WordPressApiService {
  private readonly logger = new Logger(WordPressApiService.name);

  constructor(private readonly encryptionService: EncryptionService) {}

  async createDraft(
    credentials: WordPressCredentials,
    payload: WordPressPostPayload,
  ): Promise<WordPressPostResult> {
    const decryptedPassword = this.encryptionService.decrypt(credentials.wpAppPassword);
    const token             = Buffer.from(`${credentials.wpUser}:${decryptedPassword}`).toString('base64');
    const endpoint          = `${credentials.wpUrl.replace(/\/$/, '')}/wp-json/wp/v2/posts`;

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
          status:  'draft',
        }),
      });

      if (!response.ok) {
        const body = await response.text();
        throw new WordPressPostError(`HTTP ${response.status}: ${body}`);
      }

      const data = await response.json() as { id: number; link: string };

      this.logger.log(`WordPress draft created: post ID ${data.id}`);
      return { wpPostId: data.id, link: data.link };
    } catch (err) {
      if (err instanceof WordPressPostError) throw err;
      throw new WordPressPostError(err instanceof Error ? err.message : String(err));
    }
  }
}
