import { Transform } from "class-transformer";
import { ArrayNotEmpty, IsEnum, IsOptional } from "class-validator";
import { PaginationQueryDto } from "../../../../shared/pagination";
import { ArticleStatus } from "../../domain/article.entity";

export class ArticlesQueryDto extends PaginationQueryDto {
    @IsOptional()
    @Transform(({ value }: { value: unknown }) => {
        if (Array.isArray(value)) {
            return value.flatMap((v) =>
                typeof v === "string"
                    ? v
                          .split(",")
                          .map((s) => s.trim())
                          .filter((s) => s.length > 0)
                    : [],
            );
        }
        if (typeof value === "string") {
            return value
                .split(",")
                .map((s) => s.trim())
                .filter((s) => s.length > 0);
        }
        return value;
    })
    @ArrayNotEmpty({
        message: "status no puede estar vacío si se proporciona",
    })
    @IsEnum(ArticleStatus, {
        each: true,
        message: `status debe ser uno de: ${Object.values(ArticleStatus).join(", ")}`,
    })
    status?: ArticleStatus[];
}
