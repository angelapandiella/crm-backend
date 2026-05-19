import { ArrayNotEmpty, IsArray, IsEnum, IsOptional } from "class-validator";
import { QueueStatus } from "../../domain/post-queue.entity";

const CLEARABLE = [
    QueueStatus.PENDING,
    QueueStatus.FAILED,
    QueueStatus.CANCELLED,
] as const;
type ClearableStatus = (typeof CLEARABLE)[number];

export class ClearQueueDto {
    @IsArray()
    @ArrayNotEmpty()
    @IsEnum(QueueStatus, { each: true })
    @IsOptional()
    statuses?: ClearableStatus[];
}
