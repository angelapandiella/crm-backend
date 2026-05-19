import {
    Inject,
    Injectable,
    NotFoundException,
    ConflictException,
} from "@nestjs/common";
import { CLIENT_REPOSITORY } from "../../domain/client.repository.interface";
import type { IClientRepository } from "../../domain/client.repository.interface";
import { USER_REPOSITORY } from "../../../users/domain/user.repository.interface";
import type { IUserRepository } from "../../../users/domain/user.repository.interface";
import {
    UserClientEntity,
    ClientPermission,
} from "../../domain/user-client.entity";
import {
    ClientNotFoundError,
    UserAlreadyAssignedError,
} from "../../domain/client.errors";
import { UserNotFoundError } from "../../../users/domain/user.errors";
import { assertCanManage } from "../client-permission.helper";
import type { RequestingUser } from "../client-permission.helper";

export interface AssignUserInput {
    clientId: string;
    userId: string;
    permission: ClientPermission;
}

@Injectable()
export class AssignUserUseCase {
    constructor(
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
        @Inject(USER_REPOSITORY)
        private readonly userRepository: IUserRepository,
    ) {}

    async execute(
        input: AssignUserInput,
        requestingUser: RequestingUser,
    ): Promise<UserClientEntity> {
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

        const targetUser = await this.userRepository.findById(input.userId);
        if (!targetUser)
            throw new NotFoundException(
                new UserNotFoundError(input.userId).message,
            );

        const alreadyAssigned = await this.clientRepository.findUserClient(
            input.userId,
            input.clientId,
        );
        if (alreadyAssigned)
            throw new ConflictException(new UserAlreadyAssignedError().message);

        return this.clientRepository.assignUser(
            input.userId,
            input.clientId,
            input.permission,
        );
    }
}
