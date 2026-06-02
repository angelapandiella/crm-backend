import { Transform } from "class-transformer";
import { IsBoolean, IsEnum, IsOptional, IsString } from "class-validator";
import { PaginationQueryDto } from "../../../../shared/pagination";
import { KeywordPriority } from "../../domain/seo-keyword.entity";

const trimToUndefined = ({ value }: { value: unknown }): unknown => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
};

const toOptionalBoolean = ({ value }: { value: unknown }): unknown => {
    if (value === "true") return true;
    if (value === "false") return false;
    return value;
};

export class KeywordsQueryDto extends PaginationQueryDto {
    @IsOptional()
    @Transform(toOptionalBoolean)
    @IsBoolean({ message: "active debe ser true o false" })
    active?: boolean;

    @IsOptional()
    @IsEnum(KeywordPriority, {
        message: `priority debe ser uno de: ${Object.values(KeywordPriority).join(", ")}`,
    })
    priority?: KeywordPriority;

    @IsOptional()
    @Transform(trimToUndefined)
    @IsString()
    q?: string;
}
