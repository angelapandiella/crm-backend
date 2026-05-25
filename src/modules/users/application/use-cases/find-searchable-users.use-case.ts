import { ForbiddenException, Inject, Injectable } from "@nestjs/common";
import {
    CLIENT_REPOSITORY,
    type IClientRepository,
} from "../../../clients/domain/client.repository.interface";
import { USER_REPOSITORY } from "../../domain/user.repository.interface";
import type { IUserRepository } from "../../domain/user.repository.interface";
import { UserEntity, UserRole } from "../../domain/user.entity";
import type { PageResult, PaginationParams } from "@shared/pagination";

export interface SearchableRequester {
    id: string;
    role: UserRole;
}

@Injectable()
export class FindSearchableUsersUseCase {
    constructor(
        @Inject(USER_REPOSITORY)
        private readonly userRepository: IUserRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
    ) {}

    async execute(
        requester: SearchableRequester,
        pagination: PaginationParams,
    ): Promise<PageResult<UserEntity>> {
        if (requester.role !== UserRole.ADMIN) {
            const isOwner =
                await this.clientRepository.userHasAnyOwnerMembership(
                    requester.id,
                );
            if (!isOwner) {
                throw new ForbiddenException(
                    "Solo los administradores o propietarios de algún cliente pueden listar usuarios.",
                );
            }
        }
        return this.userRepository.findAllActive(pagination);
    }
}
