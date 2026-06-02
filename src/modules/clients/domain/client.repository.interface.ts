import { ClientEntity } from "./client.entity";
import { UserClientEntity, ClientPermission } from "./user-client.entity";
import type { PageResult, PaginationParams } from "@shared/pagination";

export const CLIENT_REPOSITORY = Symbol("CLIENT_REPOSITORY");

export interface CreateClientData {
    fullName: string;
    domain: string;
    wpUrl: string;
    wpUser: string;
    wpAppPassword: string;
    timezone?: string;
    createdByUserId: string;
}

export interface UpdateClientData {
    fullName?: string;
    domain?: string;
    wpUrl?: string;
    wpUser?: string;
    wpAppPassword?: string;
    timezone?: string;
    isActive?: boolean;
}

export interface FindClientsFilters {
    active?: boolean;
    q?: string;
}

export interface IClientRepository {
    findById(id: string): Promise<ClientEntity | null>;
    findByDomain(domain: string): Promise<ClientEntity | null>;
    findAll(
        pagination: PaginationParams,
        filters?: FindClientsFilters,
    ): Promise<PageResult<ClientEntity>>;
    findAllAssigned(
        userId: string,
        pagination: PaginationParams,
        filters?: FindClientsFilters,
    ): Promise<PageResult<ClientEntity>>;
    create(data: CreateClientData): Promise<ClientEntity>;
    update(id: string, data: UpdateClientData): Promise<ClientEntity>;
    softDelete(id: string): Promise<void>;
    findUserClient(
        userId: string,
        clientId: string,
    ): Promise<UserClientEntity | null>;
    findUserClientsForUser(
        userId: string,
        clientIds: string[],
    ): Promise<UserClientEntity[]>;
    findClientUsers(clientId: string): Promise<UserClientEntity[]>;
    countOwners(clientId: string): Promise<number>;
    userHasAnyOwnerMembership(userId: string): Promise<boolean>;
    assignUser(
        userId: string,
        clientId: string,
        permission: ClientPermission,
    ): Promise<UserClientEntity>;
    removeUser(userId: string, clientId: string): Promise<void>;
}
