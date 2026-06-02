import { Transform } from "class-transformer";
import { IsEnum, IsOptional, IsString } from "class-validator";
import { PaginationQueryDto } from "../../../../shared/pagination";
import { UserRole } from "../../domain/user.entity";

// Trims a free-text query param and collapses empty strings to `undefined`
// so a blank search box never adds a WHERE clause.
const trimToUndefined = ({ value }: { value: unknown }): unknown => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
};

export class UsersQueryDto extends PaginationQueryDto {
    @IsOptional()
    @IsEnum(UserRole, {
        message: `role debe ser uno de: ${Object.values(UserRole).join(", ")}`,
    })
    role?: UserRole;

    @IsOptional()
    @Transform(trimToUndefined)
    @IsString()
    q?: string;
}
