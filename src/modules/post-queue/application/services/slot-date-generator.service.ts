import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class SlotDateGeneratorService {
  private readonly logger = new Logger(SlotDateGeneratorService.name);

  /**
   * Generates scheduled UTC dates for a given month.
   *
   * Strategy: spread `articlesPerMonth` slots evenly across the month,
   * starting from `publicationDay`. Interval = floor(daysInMonth / articlesPerMonth).
   * All slots use the same publicationHour:publicationMin in the client's timezone.
   *
   * Example: articlesPerMonth=4, publicationDay=1, daysInMonth=30
   * → days 1, 8, 15, 22 (interval = 7)
   */
  generateForMonth(
    year: number,
    month: number, // 1-12
    articlesPerMonth: number,
    publicationDay: number,
    publicationHour: number,
    publicationMin: number,
    timezone: string,
  ): Date[] {
    const daysInMonth = new Date(year, month, 0).getDate();
    const interval    = Math.floor(daysInMonth / articlesPerMonth);
    const dates: Date[] = [];

    for (let i = 0; i < articlesPerMonth; i++) {
      let day = publicationDay + i * interval;

      // Clamp to last day of month
      if (day > daysInMonth) day = daysInMonth;

      const utcDate = this.toUtc(year, month, day, publicationHour, publicationMin, timezone);
      if (utcDate) dates.push(utcDate);
    }

    return dates;
  }

  /**
   * Converts a local time in a given IANA timezone to a UTC Date.
   * Uses the Intl API (built into Node 18+) — no external dependencies.
   */
  toUtc(
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
    timezone: string,
  ): Date | null {
    try {
      // Build an ISO string treated as UTC, then find the offset
      const isoUtc  = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));

      // Format isoUtc in the target timezone to find local representation
      const localStr = isoUtc.toLocaleString('en-CA', { timeZone: timezone });
      const tzDate   = new Date(localStr);

      // Offset = diff between our assumed-UTC input and what TZ thinks it is
      const offset   = isoUtc.getTime() - tzDate.getTime();

      return new Date(isoUtc.getTime() + offset);
    } catch (err) {
      this.logger.error(`Failed to compute UTC for timezone ${timezone}: ${err}`);
      return null;
    }
  }
}
