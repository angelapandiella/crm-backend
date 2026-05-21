import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { POST_QUEUE_REPOSITORY } from "../../domain/post-queue.repository.interface";
import type { IPostQueueRepository } from "../../domain/post-queue.repository.interface";
import { CLIENT_REPOSITORY } from "../../../clients/domain/client.repository.interface";
import type { IClientRepository } from "../../../clients/domain/client.repository.interface";
import { PostQueueNotFoundError } from "../../domain/post-queue.errors";
import { assertCanManage } from "../../../clients/application/client-permission.helper";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";
import { GenerationOrchestratorService } from "../services/generation-orchestrator.service";

@Injectable()
export class ProcessSlotManuallyUseCase {
    constructor(
        @Inject(POST_QUEUE_REPOSITORY)
        private readonly postQueueRepository: IPostQueueRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
        private readonly orchestratorService: GenerationOrchestratorService,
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

        this.orchestratorService.processSlot(slot);
    }
}
