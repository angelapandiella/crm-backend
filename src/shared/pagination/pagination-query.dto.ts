import { Type } from "class-transformer";
import { IsInt, IsOptional, Max, Min } from "class-validator";

export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;

export class PaginationQueryDto {
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(MAX_PAGE_SIZE)
    pageSize?: number;
}

export interface PaginationParams {
    page: number;
    pageSize: number;
    skip: number;
    take: number;
}

export function resolvePagination(dto: PaginationQueryDto): PaginationParams {
    const page = dto.page ?? DEFAULT_PAGE;
    const pageSize = dto.pageSize ?? DEFAULT_PAGE_SIZE;
    return {
        page,
        pageSize,
        skip: (page - 1) * pageSize,
        take: pageSize,
    };
}
