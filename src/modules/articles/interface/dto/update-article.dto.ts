import { IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class UpdateArticleDto {
    @IsString()
    @IsOptional()
    @MinLength(5)
    title?: string;

    @IsString()
    @IsOptional()
    @MinLength(1)
    content?: string;

    @IsString()
    @IsOptional()
    @MaxLength(160)
    metaDescription?: string;
}
