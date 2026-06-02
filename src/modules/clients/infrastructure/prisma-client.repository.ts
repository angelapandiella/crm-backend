import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../shared/prisma/prisma.service";
import type {
    IClientRepository,
    CreateClientData,
    UpdateClientData,
    FindClientsFilters,
} from "../domain/client.repository.interface";
import type { Prisma } from "@prisma/client";
import { ClientEntity } from "../domain/client.entity";
import {
    UserClientEntity,
    ClientPermission,
} from "../domain/user-client.entity";
import type { Client, User, UserClient } from "@prisma/client";
import type { PageResult, PaginationParams } from "@shared/pagination";

type UserClientWithUser = UserClient & { user?: User };

@Injectable()
export class PrismaClientRepository implements IClientRepository {
    constructor(private readonly prisma: PrismaService) {}

    private toClientEntity(record: Client): ClientEntity {
        const e = new ClientEntity();
        e.id = record.id;
        e.fullName = record.fullName;
        e.domain = record.domain;
        e.wpUrl = record.wpUrl;
        e.wpUser = record.wpUser;
        e.wpAppPassword = record.wpAppPassword;
        e.timezone = record.timezone;
        e.isActive = record.isActive;
        e.createdAt = record.createdAt;
        e.updatedAt = record.updatedAt;
        e.createdByUserId = record.createdByUserId;
        return e;
    }

    private toUserClientEntity(record: UserClientWithUser): UserClientEntity {
        const e = new UserClientEntity();
        e.userId = record.userId;
        e.clientId = record.clientId;
        e.permission = record.permission as ClientPermission;
        e.assignedAt = record.assignedAt;
        if (record.user) {
            e.user = {
                id: record.user.id,
                email: record.user.email,
                fullName: record.user.fullName,
                role: record.user.role,
                isActive: record.user.isActive,
            };
        }
        return e;
    }

    async findById(id: string): Promise<ClientEntity | null> {
        const record = await this.prisma.client.findUnique({ where: { id } });
        return record ? this.toClientEntity(record) : null;
    }

    async findByDomain(domain: string): Promise<ClientEntity | null> {
        const record = await this.prisma.client.findUnique({
            where: { domain },
        });
        return record ? this.toClientEntity(record) : null;
    }

    // Free-text search over the columns that identify a client. Returns a
    // partial `where` so callers can merge it with their own constraints.
    private searchWhere(q?: string): Prisma.ClientWhereInput {
        if (!q) return {};
        return {
            OR: [
                { fullName: { contains: q, mode: "insensitive" } },
                { domain: { contains: q, mode: "insensitive" } },
            ],
        };
    }

    async findAll(
        pagination: PaginationParams,
        filters?: FindClientsFilters,
    ): Promise<PageResult<ClientEntity>> {
        const where: Prisma.ClientWhereInput = {
            ...(filters?.active !== undefined && { isActive: filters.active }),
            ...this.searchWhere(filters?.q),
        };
        const [records, total] = await this.prisma.$transaction([
            this.prisma.client.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip: pagination.skip,
                take: pagination.take,
            }),
            this.prisma.client.count({ where }),
        ]);
        return {
            items: records.map(this.toClientEntity.bind(this)),
            total,
        };
    }

    async findAllAssigned(
        userId: string,
        pagination: PaginationParams,
        filters?: FindClientsFilters,
    ): Promise<PageResult<ClientEntity>> {
        // Assigned (non-ADMIN) callers only ever see their active clients;
        // the `active` filter is an ADMIN-archive concern, so it's not honoured
        // here — only the text search narrows the set.
        const where: Prisma.ClientWhereInput = {
            isActive: true,
            userAccess: { some: { userId } },
            ...this.searchWhere(filters?.q),
        };
        const [records, total] = await this.prisma.$transaction([
            this.prisma.client.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip: pagination.skip,
                take: pagination.take,
            }),
            this.prisma.client.count({ where }),
        ]);
        return {
            items: records.map(this.toClientEntity.bind(this)),
            total,
        };
    }

    async create(data: CreateClientData): Promise<ClientEntity> {
        const record = await this.prisma.client.create({
            data: {
                fullName: data.fullName,
                domain: data.domain,
                wpUrl: data.wpUrl,
                wpUser: data.wpUser,
                wpAppPassword: data.wpAppPassword,
                timezone: data.timezone ?? "Europe/Madrid",
                createdByUserId: data.createdByUserId,
            },
        });
        return this.toClientEntity(record);
    }

    async update(id: string, data: UpdateClientData): Promise<ClientEntity> {
        const record = await this.prisma.client.update({
            where: { id },
            data,
        });
        return this.toClientEntity(record);
    }

    async softDelete(id: string): Promise<void> {
        await this.prisma.client.update({
            where: { id },
            data: { isActive: false },
        });
    }

    async findUserClient(
        userId: string,
        clientId: string,
    ): Promise<UserClientEntity | null> {
        const record = await this.prisma.userClient.findUnique({
            where: { userId_clientId: { userId, clientId } },
        });
        return record ? this.toUserClientEntity(record) : null;
    }

    async findUserClientsForUser(
        userId: string,
        clientIds: string[],
    ): Promise<UserClientEntity[]> {
        if (clientIds.length === 0) return [];
        const records = await this.prisma.userClient.findMany({
            where: { userId, clientId: { in: clientIds } },
        });
        return records.map(this.toUserClientEntity.bind(this));
    }

    async findClientUsers(clientId: string): Promise<UserClientEntity[]> {
        const records = await this.prisma.userClient.findMany({
            where: { clientId },
            orderBy: { assignedAt: "asc" },
            include: { user: true },
        });
        return records.map(this.toUserClientEntity.bind(this));
    }

    async countOwners(clientId: string): Promise<number> {
        return this.prisma.userClient.count({
            where: { clientId, permission: "OWNER" },
        });
    }

    async userHasAnyOwnerMembership(userId: string): Promise<boolean> {
        const record = await this.prisma.userClient.findFirst({
            where: { userId, permission: "OWNER" },
            select: { userId: true },
        });
        return record !== null;
    }

    async assignUser(
        userId: string,
        clientId: string,
        permission: ClientPermission,
    ): Promise<UserClientEntity> {
        const record = await this.prisma.userClient.create({
            data: { userId, clientId, permission },
        });
        return this.toUserClientEntity(record);
    }

    async removeUser(userId: string, clientId: string): Promise<void> {
        await this.prisma.userClient.delete({
            where: { userId_clientId: { userId, clientId } },
        });
    }
}
