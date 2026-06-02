import { Transform } from "class-transformer";
import { IsBoolean, IsOptional, IsString } from "class-validator";
import { PaginationQueryDto } from "../../../../shared/pagination";

const trimToUndefined = ({ value }: { value: unknown }): unknown => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
};

// Query params arrive as strings; only "true"/"false" map to a boolean, any
// other value is left untouched so class-validator rejects it.
const toOptionalBoolean = ({ value }: { value: unknown }): unknown => {
    if (value === "true") return true;
    if (value === "false") return false;
    return value;
};

export class ClientsQueryDto extends PaginationQueryDto {
    @IsOptional()
    @Transform(toOptionalBoolean)
    @IsBoolean({ message: "active debe ser true o false" })
    active?: boolean;

    @IsOptional()
    @Transform(trimToUndefined)
    @IsString()
    q?: string;
}
