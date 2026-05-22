export interface PageResult<T> {
    items: T[];
    total: number;
}

export class PaginatedResponseDto<T> {
    items: T[];
    total: number;
    page: number;
    pageSize: number;

    constructor(items: T[], total: number, page: number, pageSize: number) {
        this.items = items;
        this.total = total;
        this.page = page;
        this.pageSize = pageSize;
    }

    static from<TEntity, TDto>(
        result: PageResult<TEntity>,
        page: number,
        pageSize: number,
        toDto: (entity: TEntity) => TDto,
    ): PaginatedResponseDto<TDto> {
        return new PaginatedResponseDto<TDto>(
            result.items.map(toDto),
            result.total,
            page,
            pageSize,
        );
    }
}
