import { Transform } from "class-transformer";
import { ArrayNotEmpty, IsEnum, IsOptional, IsString } from "class-validator";
import { PaginationQueryDto } from "../../../../shared/pagination";
import { QueueStatus } from "../../domain/post-queue.entity";

const trimToUndefined = ({ value }: { value: unknown }): unknown => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
};

// Normalises a status param given as a single value, a comma-separated list,
// or repeated query params into a flat string[] (same idiom as ArticlesQueryDto).
const toStringArray = ({ value }: { value: unknown }): unknown => {
    const split = (s: string) =>
        s
            .split(",")
            .map((part) => part.trim())
            .filter((part) => part.length > 0);
    if (Array.isArray(value)) {
        return value.flatMap((v) => (typeof v === "string" ? split(v) : []));
    }
    if (typeof value === "string") return split(value);
    return value;
};

export class PostQueueQueryDto extends PaginationQueryDto {
    @IsOptional()
    @Transform(toStringArray)
    @ArrayNotEmpty({
        message: "status no puede estar vacío si se proporciona",
    })
    @IsEnum(QueueStatus, {
        each: true,
        message: `status debe ser uno de: ${Object.values(QueueStatus).join(", ")}`,
    })
    status?: QueueStatus[];

    @IsOptional()
    @Transform(trimToUndefined)
    @IsString()
    q?: string;
}
