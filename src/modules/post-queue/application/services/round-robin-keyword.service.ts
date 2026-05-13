import { Injectable } from '@nestjs/common';

export interface KeywordOption {
  id:       string;
  keyword:  string;
  priority: string;
}

@Injectable()
export class RoundRobinKeywordService {
  /**
   * Given a sorted list of active keywords and the last used keyword ID,
   * returns the next keyword in the rotation.
   * Keywords are ordered: HIGH priority first, then MEDIUM, then LOW.
   * Within the same priority, ordered by creation (insertion order preserved).
   */
  getNextKeyword(keywords: KeywordOption[], lastKeywordId: string | null): KeywordOption {
    const sorted = this.sortByPriority(keywords);

    if (!lastKeywordId || sorted.length === 0) {
      return sorted[0];
    }

    const lastIndex = sorted.findIndex(k => k.id === lastKeywordId);

    // If last keyword not found in active list (was deactivated), start from beginning
    if (lastIndex === -1) return sorted[0];

    const nextIndex = (lastIndex + 1) % sorted.length;
    return sorted[nextIndex];
  }

  /**
   * Assigns keywords round-robin for a batch of N slots.
   * Returns an array of keyword IDs in order.
   */
  assignKeywordsForBatch(
    keywords: KeywordOption[],
    count: number,
    lastKeywordId: string | null,
  ): string[] {
    if (keywords.length === 0) return Array(count).fill(null);

    const sorted   = this.sortByPriority(keywords);
    const result: string[] = [];
    let lastId     = lastKeywordId;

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
