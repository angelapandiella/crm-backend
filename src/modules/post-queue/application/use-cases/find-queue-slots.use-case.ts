import {
    Inject,
    Injectable,
    NotFoundException,
    ForbiddenException,
} from "@nestjs/common";
import { POST_QUEUE_REPOSITORY } from "../../domain/post-queue.repository.interface";
import type {
    FindQueueSlotsFilters,
    IPostQueueRepository,
} from "../../domain/post-queue.repository.interface";
import { CLIENT_REPOSITORY } from "../../../clients/domain/client.repository.interface";
import type { IClientRepository } from "../../../clients/domain/client.repository.interface";
import { PostQueueEntity } from "../../domain/post-queue.entity";
import { PostQueueNotFoundError } from "../../domain/post-queue.errors";
import {
    ClientNotFoundError,
    ClientForbiddenError,
} from "../../../clients/domain/client.errors";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";
import type { PageResult, PaginationParams } from "@shared/pagination";

@Injectable()
export class FindQueueSlotsUseCase {
    constructor(
        @Inject(POST_QUEUE_REPOSITORY)
        private readonly postQueueRepository: IPostQueueRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
    ) {}

    async byClientId(
        clientId: string,
        requestingUser: RequestingUser,
        pagination: PaginationParams,
        filters?: FindQueueSlotsFilters,
    ): Promise<PageResult<PostQueueEntity>> {
        await this.assertCanRead(clientId, requestingUser);
        return this.postQueueRepository.findByClientId(
            clientId,
            pagination,
            filters,
        );
    }

    // Permission check shared with the SSE stream endpoint (and any future
    // queue-read consumer): assigned-or-admin on the client.
    async assertCanRead(
        clientId: string,
        requestingUser: RequestingUser,
    ): Promise<void> {
        const client = await this.clientRepository.findById(clientId);
        if (!client)
            throw new NotFoundException(
                new ClientNotFoundError(clientId).message,
            );

        if (requestingUser.role !== "ADMIN") {
            const membership = await this.clientRepository.findUserClient(
                requestingUser.id,
                clientId,
            );
            if (!membership)
                throw new ForbiddenException(
                    new ClientForbiddenError().message,
                );
        }
    }

    async byId(
        id: string,
        requestingUser: RequestingUser,
    ): Promise<PostQueueEntity> {
        const slot = await this.postQueueRepository.findById(id);
        if (!slot)
            throw new NotFoundException(new PostQueueNotFoundError(id).message);

        if (requestingUser.role !== "ADMIN") {
            const clientId =
                await this.postQueueRepository.findClientIdById(id);
            if (!clientId)
                throw new NotFoundException(
                    new PostQueueNotFoundError(id).message,
                );

            const membership = await this.clientRepository.findUserClient(
                requestingUser.id,
                clientId,
            );
            if (!membership)
                throw new ForbiddenException(
                    new ClientForbiddenError().message,
                );
        }

        return slot;
    }
}
