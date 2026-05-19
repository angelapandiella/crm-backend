import { Injectable, Logger } from "@nestjs/common";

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
        const interval = Math.floor(daysInMonth / articlesPerMonth);
        const dates: Date[] = [];

        for (let i = 0; i < articlesPerMonth; i++) {
            let day = publicationDay + i * interval;

            // Clamp to last day of month
            if (day > daysInMonth) day = daysInMonth;

            const utcDate = this.toUtc(
                year,
                month,
                day,
                publicationHour,
                publicationMin,
                timezone,
            );
            if (utcDate) dates.push(utcDate);
        }

        return dates;
    }

    /**
     * Converts a local time in a given IANA timezone to a UTC Date.
     *
     * Uses Intl.DateTimeFormat.formatToParts() instead of toLocaleString() to
     * avoid unreliable locale string parsing. formatToParts() returns structured
     * data (year, month, day, hour, minute) that can be safely read as integers.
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
            // Treat the input as UTC first so we have a Date to pass to the formatter
            const assumedUtc = new Date(
                Date.UTC(year, month - 1, day, hour, minute, 0),
            );

            // Use formatToParts to get what the target timezone thinks the time is
            const formatter = new Intl.DateTimeFormat("en-CA", {
                timeZone: timezone,
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                hour12: false,
            });

            const parts = formatter.formatToParts(assumedUtc);
            const get = (type: string): number => {
                const value = parts.find((p) => p.type === type)?.value ?? "0";
                return parseInt(value, 10);
            };

            const localYear = get("year");
            const localMonth = get("month");
            const localDay = get("day");
            const localHour = get("hour") % 24; // hour12:false can return 24 at midnight
            const localMinute = get("minute");

            // localAsUtc: what UTC timestamp the formatter "thinks" our assumedUtc is
            const localAsUtc = Date.UTC(
                localYear,
                localMonth - 1,
                localDay,
                localHour,
                localMinute,
                0,
            );

            // offset = difference between what we fed in (UTC) and the local representation
            const offsetMs = assumedUtc.getTime() - localAsUtc;

            return new Date(assumedUtc.getTime() + offsetMs);
        } catch (err) {
            this.logger.error(
                `Failed to compute UTC for timezone "${timezone}": ${err}`,
            );
            return null;
        }
    }
}
