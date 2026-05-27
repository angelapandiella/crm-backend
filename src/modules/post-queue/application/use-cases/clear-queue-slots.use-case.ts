import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { POST_QUEUE_REPOSITORY } from "../../domain/post-queue.repository.interface";
import type { IPostQueueRepository } from "../../domain/post-queue.repository.interface";
import { CLIENT_REPOSITORY } from "../../../clients/domain/client.repository.interface";
import type { IClientRepository } from "../../../clients/domain/client.repository.interface";
import { QueueStatus } from "../../domain/post-queue.entity";
import { ClientNotFoundError } from "../../../clients/domain/client.errors";
import { assertCanManage } from "../../../clients/application/client-permission.helper";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";
import { QueueEventsService } from "../services/queue-events.service";

const CLEARABLE_STATUSES: QueueStatus[] = [
    QueueStatus.PENDING,
    QueueStatus.FAILED,
    QueueStatus.CANCELLED,
];

export interface ClearQueueSlotsInput {
    clientId: string;
    statuses?: QueueStatus[];
}

@Injectable()
export class ClearQueueSlotsUseCase {
    constructor(
        @Inject(POST_QUEUE_REPOSITORY)
        private readonly postQueueRepository: IPostQueueRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
        private readonly queueEvents: QueueEventsService,
    ) {}

    async execute(
        input: ClearQueueSlotsInput,
        requestingUser: RequestingUser,
    ): Promise<{ deleted: number }> {
        const client = await this.clientRepository.findById(input.clientId);
        if (!client)
            throw new NotFoundException(
                new ClientNotFoundError(input.clientId).message,
            );

        const membership = await this.clientRepository.findUserClient(
            requestingUser.id,
            input.clientId,
        );
        assertCanManage(requestingUser, membership?.permission ?? null);

        const requested =
            input.statuses && input.statuses.length > 0
                ? input.statuses
                : CLEARABLE_STATUSES;

        // PROCESSING is in-flight; COMPLETED preserves the historical link to a real article.
        const safe = requested.filter((s) => CLEARABLE_STATUSES.includes(s));

        const deleted =
            await this.postQueueRepository.deleteByClientIdAndStatuses(
                input.clientId,
                safe,
            );

        if (deleted > 0) {
            this.queueEvents.emitChanged(input.clientId, "queue.cleared");
        }

        return { deleted };
    }
}
