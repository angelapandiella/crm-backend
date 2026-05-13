import { Injectable, Logger } from '@nestjs/common';
import { ConfigService }       from '@nestjs/config';
import { GoogleGenerativeAI }  from '@google/generative-ai';
import { LLMGenerationError }  from '../domain/article.errors';

export interface GeneratedArticle {
  title:           string;
  metaDescription: string;
  content:         string; // ready HTML
}

@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);
  private readonly genAI:  GoogleGenerativeAI;
  private readonly model:  string = 'gemini-1.5-flash'; // free tier

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.getOrThrow<string>('GEMINI_API_KEY');
    this.genAI   = new GoogleGenerativeAI(apiKey);
  }

  async generateArticle(prompt: string): Promise<GeneratedArticle> {
    try {
      const model    = this.genAI.getGenerativeModel({ model: this.model });
      const result   = await model.generateContent(prompt);
      const text     = result.response.text().trim();

      return this.parseResponse(text);
    } catch (err) {
      this.logger.error('Gemini generation failed', err);
      throw new LLMGenerationError(err instanceof Error ? err.message : String(err));
    }
  }

  private parseResponse(raw: string): GeneratedArticle {
    // Strip markdown code fences if model wraps response
    const cleaned = raw
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim();

    try {
      const parsed = JSON.parse(cleaned);

      if (!parsed.title || !parsed.metaDescription || !parsed.content) {
        throw new Error('Missing required fields in LLM response');
      }

      return {
        title:           String(parsed.title).trim(),
        metaDescription: String(parsed.metaDescription).slice(0, 160),
        content:         String(parsed.content).trim(),
      };
    } catch {
      throw new LLMGenerationError(`Could not parse LLM response as JSON. Raw: ${cleaned.slice(0, 200)}`);
    }
  }
}
