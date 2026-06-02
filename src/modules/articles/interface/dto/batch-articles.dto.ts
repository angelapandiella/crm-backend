import {
    ArrayMaxSize,
    ArrayMinSize,
    ArrayUnique,
    IsArray,
    IsUUID,
} from "class-validator";

export const BATCH_ARTICLES_MAX = 50;

export class BatchArticlesDto {
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(BATCH_ARTICLES_MAX)
    @ArrayUnique()
    @IsUUID(undefined, { each: true })
    ids: string[];
}
