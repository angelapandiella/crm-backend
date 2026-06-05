import {
    IsDateString,
    IsInt,
    IsNotEmpty,
    IsOptional,
    IsString,
    IsTimeZone,
    Max,
    Min,
} from "class-validator";

export class CreateSeoProfileDto {
    @IsString()
    @IsNotEmpty()
    blogContext: string;

    @IsString()
    @IsNotEmpty()
    editorialTone: string;

    @IsInt()
    @Min(1)
    articlesPerMonth: number;

    @IsInt()
    @Min(1)
    @Max(31)
    publicationDay: number;

    @IsInt()
    @Min(0)
    @Max(23)
    publicationHour: number;

    @IsInt()
    @Min(0)
    @Max(59)
    publicationMin: number;

    @IsString()
    @IsNotEmpty()
    @IsTimeZone()
    timezone: string;

    /**
     * Optional one-shot anchor for the first queue generation (ISO-8601 date,
     * e.g. "2026-06-20"). Its month/day replace the current-month + publicationDay
     * anchor for the first generation only, then it is cleared.
     */
    @IsDateString()
    @IsOptional()
    queueStartDate?: string;
}
