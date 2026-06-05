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

export class UpdateSeoProfileDto {
    @IsString()
    @IsNotEmpty()
    @IsOptional()
    blogContext?: string;

    @IsString()
    @IsNotEmpty()
    @IsOptional()
    editorialTone?: string;

    @IsInt()
    @Min(1)
    @Max(31)
    @IsOptional()
    articlesPerMonth?: number;

    @IsInt()
    @Min(1)
    @Max(31)
    @IsOptional()
    publicationDay?: number;

    @IsInt()
    @Min(0)
    @Max(23)
    @IsOptional()
    publicationHour?: number;

    @IsInt()
    @Min(0)
    @Max(59)
    @IsOptional()
    publicationMin?: number;

    @IsString()
    @IsNotEmpty()
    @IsTimeZone()
    @IsOptional()
    timezone?: string; // ← added

    /**
     * Reset the one-shot first-generation anchor (ISO-8601 date) before the
     * queue has been generated. Ignored once slots exist.
     */
    @IsDateString()
    @IsOptional()
    queueStartDate?: string;
}
