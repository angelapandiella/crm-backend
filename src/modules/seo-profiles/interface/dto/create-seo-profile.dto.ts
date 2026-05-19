import {
    IsInt,
    IsNotEmpty,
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
}
