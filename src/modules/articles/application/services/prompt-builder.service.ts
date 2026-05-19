import { Injectable } from "@nestjs/common";

export interface PromptContext {
    blogContext: string;
    editorialTone: string;
    keyword: string;
    secondaryKeywords?: string[];
}

@Injectable()
export class PromptBuilderService {
    build(context: PromptContext): string {
        const secondaryBlock = context.secondaryKeywords?.length
            ? `\nSECONDARY KEYWORDS:\n${context.secondaryKeywords.join(", ")}`
            : "";

        const secondaryInstructions = context.secondaryKeywords?.length
            ? `- Naturally incorporate secondary keywords throughout the article without forcing them\n- Secondary keywords should appear at least once but must not disrupt readability`
            : "";

        return `
You are an expert SEO content writer. Your task is to write a complete, high-quality blog article.

BLOG CONTEXT:
${context.blogContext}

EDITORIAL TONE:
${context.editorialTone}

PRIMARY KEYWORD:
${context.keyword}${secondaryBlock}

INSTRUCTIONS:
- Write a full blog article optimized for the primary keyword
- Match the editorial tone described above
- The article must be at minimum 800 words
- Include the primary keyword naturally in the title, introduction, at least two subheadings, and conclusion
${secondaryInstructions}
- Use proper heading hierarchy (h1 for main title, h2 for sections, h3 for subsections)
- Write an engaging introduction and a clear conclusion
- The HTML content must NOT include DOCTYPE, <html>, <head>, or <body> tags

RESPONSE FORMAT:
Respond ONLY with a valid JSON object. No markdown fences. No explanation. No extra text.

{
  "title": "The SEO-optimized article title (plain text, no HTML)",
  "metaDescription": "A compelling meta description between 120-160 characters summarizing the article",
  "content": "<h1>Article title here</h1><p>Introduction paragraph...</p><h2>First section</h2><p>Content...</p>"
}
`.trim();
    }
}
