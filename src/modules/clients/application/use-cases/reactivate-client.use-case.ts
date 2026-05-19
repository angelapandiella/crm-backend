import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { CLIENT_REPOSITORY } from "../../domain/client.repository.interface";
import type { IClientRepository } from "../../domain/client.repository.interface";
import { ClientNotFoundError } from "../../domain/client.errors";
import { assertCanManage } from "../client-permission.helper";
import type { RequestingUser } from "../client-permission.helper";

@Injectable()
export class ReactivateClientUseCase {
    constructor(
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
    ) {}

    async execute(
        clientId: string,
        requestingUser: RequestingUser,
    ): Promise<void> {
        const client = await this.clientRepository.findById(clientId);
        if (!client)
            throw new NotFoundException(
                new ClientNotFoundError(clientId).message,
            );

        const membership = await this.clientRepository.findUserClient(
            requestingUser.id,
            clientId,
        );
        assertCanManage(requestingUser, membership?.permission ?? null);

        await this.clientRepository.update(clientId, { isActive: true });
    }
}
