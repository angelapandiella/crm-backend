import { IsEnum, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { KeywordPriority } from "../../domain/seo-keyword.entity";

export class UpdateKeywordDto {
    @IsString()
    @IsNotEmpty()
    @IsOptional()
    keyword?: string;

    @IsEnum(KeywordPriority)
    @IsOptional()
    priority?: KeywordPriority;
}
