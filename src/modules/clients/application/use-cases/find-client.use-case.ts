import {
    Inject,
    Injectable,
    NotFoundException,
    ForbiddenException,
} from "@nestjs/common";
import { CLIENT_REPOSITORY } from "../../domain/client.repository.interface";
import type {
    FindClientsFilters,
    IClientRepository,
} from "../../domain/client.repository.interface";
import { ClientEntity } from "../../domain/client.entity";
import { UserClientEntity } from "../../domain/user-client.entity";
import {
    ClientNotFoundError,
    ClientForbiddenError,
} from "../../domain/client.errors";
import type { RequestingUser } from "../client-permission.helper";
import type { PageResult, PaginationParams } from "@shared/pagination";

@Injectable()
export class FindClientUseCase {
    constructor(
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
    ) {}

    async byId(
        id: string,
        requestingUser: RequestingUser,
    ): Promise<ClientEntity> {
        const client = await this.clientRepository.findById(id);
        if (!client)
            throw new NotFoundException(new ClientNotFoundError(id).message);

        if (requestingUser.role !== "ADMIN") {
            const membership = await this.clientRepository.findUserClient(
                requestingUser.id,
                id,
            );
            if (!membership) {
                throw new ForbiddenException(
                    new ClientForbiddenError().message,
                );
            }
        }

        return client;
    }

    async allForUser(
        requestingUser: RequestingUser,
        pagination: PaginationParams,
        filters?: FindClientsFilters,
    ): Promise<PageResult<ClientEntity>> {
        if (requestingUser.role === "ADMIN") {
            return this.clientRepository.findAll(pagination, filters);
        }
        return this.clientRepository.findAllAssigned(
            requestingUser.id,
            pagination,
            filters,
        );
    }

    async clientUsers(
        clientId: string,
        requestingUser: RequestingUser,
    ): Promise<UserClientEntity[]> {
        await this.byId(clientId, requestingUser);
        return this.clientRepository.findClientUsers(clientId);
    }
}
