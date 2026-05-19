import { Injectable } from "@nestjs/common";

export interface KeywordOption {
    id: string;
    keyword: string;
    priority: string;
}

const MAX_SECONDARY_KEYWORDS = 2;

@Injectable()
export class RoundRobinKeywordService {
    getNextKeyword(
        keywords: KeywordOption[],
        lastKeywordId: string | null,
    ): KeywordOption {
        const sorted = this.sortByPriority(keywords);

        if (!lastKeywordId || sorted.length === 0) {
            return sorted[0];
        }

        const lastIndex = sorted.findIndex((k) => k.id === lastKeywordId);

        if (lastIndex === -1) return sorted[0];

        const nextIndex = (lastIndex + 1) % sorted.length;
        return sorted[nextIndex];
    }

    getSecondaryKeywords(
        keywords: KeywordOption[],
        primaryKeywordId: string,
    ): KeywordOption[] {
        return this.sortByPriority(keywords)
            .filter((k) => k.id !== primaryKeywordId)
            .slice(0, MAX_SECONDARY_KEYWORDS);
    }

    assignKeywordsForBatch(
        keywords: KeywordOption[],
        count: number,
        lastKeywordId: string | null,
    ): string[] {
        if (keywords.length === 0) return Array(count).fill(null);

        const sorted = this.sortByPriority(keywords);
        const result: string[] = [];
        let lastId = lastKeywordId;

        for (let i = 0; i < count; i++) {
            const next = this.getNextKeyword(sorted, lastId);
            result.push(next.id);
            lastId = next.id;
        }

        return result;
    }

    private sortByPriority(keywords: KeywordOption[]): KeywordOption[] {
        const order: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
        return [...keywords].sort(
            (a, b) => (order[a.priority] ?? 2) - (order[b.priority] ?? 2),
        );
    }
}
