import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { LLMGenerationError } from "../domain/article.errors";

export interface GeneratedArticle {
    title: string;
    metaDescription: string;
    content: string; // ready HTML
}

@Injectable()
export class GeminiService {
    private readonly logger = new Logger(GeminiService.name);
    private readonly genAI: GoogleGenerativeAI;
    private readonly model: string;

    constructor(private readonly configService: ConfigService) {
        const apiKey = this.configService.getOrThrow<string>("GEMINI_API_KEY");
        this.model = this.configService.get<string>(
            "GEMINI_MODEL",
            "gemini-2.5-flash",
        );
        this.genAI = new GoogleGenerativeAI(apiKey);
    }

    async generateArticle(prompt: string): Promise<GeneratedArticle> {
        try {
            const model = this.genAI.getGenerativeModel({
                model: this.model,
                generationConfig: {
                    responseMimeType: "application/json", // forces Gemini to return valid, fully-escaped JSON
                    maxOutputTokens: 16384,
                },
            });

            const result = await model.generateContent(prompt);
            const finishReason = result.response.candidates?.[0]?.finishReason;
            const text = result.response.text().trim();

            if (finishReason && finishReason !== "STOP") {
                this.logger.error(
                    `Gemini finished with non-STOP reason: ${finishReason}. Output length: ${text.length} chars.`,
                );
                throw new LLMGenerationError(
                    `LLM response incomplete (finishReason=${finishReason}). The article may have exceeded the output token budget.`,
                );
            }

            return this.parseResponse(text);
        } catch (err) {
            this.logger.error("Gemini generation failed", err);
            throw new LLMGenerationError(
                err instanceof Error ? err.message : String(err),
            );
        }
    }

    private parseResponse(raw: string): GeneratedArticle {
        // 1. Strip markdown code fences if present (defensive — shouldn't happen in JSON mode)
        let cleaned = raw
            .replace(/^```json\s*/i, "")
            .replace(/^```\s*/i, "")
            .replace(/```\s*$/i, "")
            .trim();

        // 2. Extract the outermost {...} block in case Gemini prepends/appends any stray text
        const firstBrace = cleaned.indexOf("{");
        const lastBrace = cleaned.lastIndexOf("}");
        if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
            cleaned = cleaned.slice(firstBrace, lastBrace + 1);
        }

        try {
            const parsed = JSON.parse(cleaned);

            if (!parsed.title || !parsed.metaDescription || !parsed.content) {
                throw new Error("Missing required fields in LLM response");
            }

            return {
                title: String(parsed.title).trim(),
                metaDescription: String(parsed.metaDescription).slice(0, 160),
                content: String(parsed.content).trim(),
            };
        } catch (err) {
            const reason = err instanceof Error ? err.message : String(err);
            this.logger.error(
                `LLM JSON parse failed (${reason}). Raw length: ${cleaned.length}. Raw (first 2000 chars): ${cleaned.slice(0, 2000)}`,
            );
            throw new LLMGenerationError(
                `Could not parse LLM response as JSON (${reason}). Raw length: ${cleaned.length} chars.`,
            );
        }
    }
}
