import {
    Inject,
    Injectable,
    NotFoundException,
    BadRequestException,
} from "@nestjs/common";
import { POST_QUEUE_REPOSITORY } from "../../domain/post-queue.repository.interface";
import type { IPostQueueRepository } from "../../domain/post-queue.repository.interface";
import { CLIENT_REPOSITORY } from "../../../clients/domain/client.repository.interface";
import type { IClientRepository } from "../../../clients/domain/client.repository.interface";
import { QueueStatus } from "../../domain/post-queue.entity";
import {
    PostQueueNotFoundError,
    SlotNotRetryableError,
} from "../../domain/post-queue.errors";
import { assertCanManage } from "../../../clients/application/client-permission.helper";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";
import { QueueEventsService } from "../services/queue-events.service";

@Injectable()
export class RetrySlotUseCase {
    constructor(
        @Inject(POST_QUEUE_REPOSITORY)
        private readonly postQueueRepository: IPostQueueRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
        private readonly queueEvents: QueueEventsService,
    ) {}

    async execute(
        slotId: string,
        requestingUser: RequestingUser,
    ): Promise<void> {
        const slot = await this.postQueueRepository.findById(slotId);
        if (!slot)
            throw new NotFoundException(
                new PostQueueNotFoundError(slotId).message,
            );

        const clientId =
            await this.postQueueRepository.findClientIdById(slotId);
        if (!clientId)
            throw new NotFoundException(
                new PostQueueNotFoundError(slotId).message,
            );

        const membership = await this.clientRepository.findUserClient(
            requestingUser.id,
            clientId,
        );
        assertCanManage(requestingUser, membership?.permission ?? null);

        if (slot.status !== QueueStatus.FAILED) {
            throw new BadRequestException(
                new SlotNotRetryableError(slot.status).message,
            );
        }

        // Manual retry → fresh start: clears attemptCount, errorLog, and bumps
        // scheduledDate to now() so the cron picks it up on the next tick.
        await this.postQueueRepository.resetForManualRetry(slotId);
        this.queueEvents.emitChanged(clientId, "slot.retry");
    }
}
