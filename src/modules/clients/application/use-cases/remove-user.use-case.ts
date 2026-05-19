import {
    Inject,
    Injectable,
    NotFoundException,
    BadRequestException,
} from "@nestjs/common";
import { CLIENT_REPOSITORY } from "../../domain/client.repository.interface";
import type { IClientRepository } from "../../domain/client.repository.interface";
import {
    ClientNotFoundError,
    UserNotAssignedError,
    CannotRemoveLastOwnerError,
} from "../../domain/client.errors";
import { ClientPermission } from "../../domain/user-client.entity";
import { assertCanManage } from "../client-permission.helper";
import type { RequestingUser } from "../client-permission.helper";

@Injectable()
export class RemoveUserUseCase {
    constructor(
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
    ) {}

    async execute(
        clientId: string,
        targetUserId: string,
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

        const targetMembership = await this.clientRepository.findUserClient(
            targetUserId,
            clientId,
        );
        if (!targetMembership)
            throw new NotFoundException(new UserNotAssignedError().message);

        if (targetMembership.permission === ClientPermission.OWNER) {
            const ownerCount =
                await this.clientRepository.countOwners(clientId);
            if (ownerCount <= 1) {
                throw new BadRequestException(
                    new CannotRemoveLastOwnerError().message,
                );
            }
        }

        await this.clientRepository.removeUser(targetUserId, clientId);
    }
}
