import {
    Inject,
    Injectable,
    NotFoundException,
    BadRequestException,
} from "@nestjs/common";
import { POST_QUEUE_REPOSITORY } from "../../domain/post-queue.repository.interface";
import type { IPostQueueRepository } from "../../domain/post-queue.repository.interface";
import { QueueStatus } from "../../domain/post-queue.entity";
import {
    PostQueueNotFoundError,
    SlotNotRetryableError,
} from "../../domain/post-queue.errors";

@Injectable()
export class RetrySlotUseCase {
    constructor(
        @Inject(POST_QUEUE_REPOSITORY)
        private readonly postQueueRepository: IPostQueueRepository,
    ) {}

    async execute(slotId: string): Promise<void> {
        const slot = await this.postQueueRepository.findById(slotId);
        if (!slot)
            throw new NotFoundException(
                new PostQueueNotFoundError(slotId).message,
            );

        if (slot.status !== QueueStatus.FAILED) {
            throw new BadRequestException(
                new SlotNotRetryableError(slot.status).message,
            );
        }

        // Reset attempt count and status so the cron picks it up again
        await this.postQueueRepository.updateStatus(
            slotId,
            QueueStatus.PENDING,
        );
    }
}
