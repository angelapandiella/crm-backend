import { Injectable } from "@nestjs/common";
import { PrismaService } from "@shared/prisma/prisma.service";
import {
    IUserRepository,
    CreateUserData,
    UpdateUserData,
    FindUsersFilters,
} from "../domain/user.repository.interface";
import type { Prisma } from "@prisma/client";
import { UserEntity, UserRole } from "../domain/user.entity";
import { User } from "@prisma/client";
import type { PageResult, PaginationParams } from "@shared/pagination";

@Injectable()
export class PrismaUserRepository implements IUserRepository {
    constructor(private readonly prisma: PrismaService) {}

    private toEntity(record: User): UserEntity {
        const entity = new UserEntity();
        entity.id = record.id;
        entity.email = record.email;
        entity.passwordHash = record.passwordHash;
        entity.fullName = record.fullName;
        entity.role = record.role as UserRole;
        entity.isActive = record.isActive;
        entity.lastLogin = record.lastLogin;
        entity.refreshTokenHash = record.refreshTokenHash;
        entity.createdAt = record.createdAt;
        return entity;
    }

    async findById(id: string): Promise<UserEntity | null> {
        const record = await this.prisma.user.findUnique({ where: { id } });
        return record ? this.toEntity(record) : null;
    }

    async findByEmail(email: string): Promise<UserEntity | null> {
        const record = await this.prisma.user.findUnique({ where: { email } });
        return record ? this.toEntity(record) : null;
    }

    async findAll(
        pagination: PaginationParams,
        filters?: FindUsersFilters,
    ): Promise<PageResult<UserEntity>> {
        const where: Prisma.UserWhereInput = {
            ...(filters?.role && { role: filters.role }),
            ...(filters?.q && {
                OR: [
                    { fullName: { contains: filters.q, mode: "insensitive" } },
                    { email: { contains: filters.q, mode: "insensitive" } },
                ],
            }),
        };
        const [records, total] = await this.prisma.$transaction([
            this.prisma.user.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip: pagination.skip,
                take: pagination.take,
            }),
            this.prisma.user.count({ where }),
        ]);
        return {
            items: records.map(this.toEntity.bind(this)),
            total,
        };
    }

    async findAllActive(
        pagination: PaginationParams,
    ): Promise<PageResult<UserEntity>> {
        const where = { isActive: true };
        const [records, total] = await this.prisma.$transaction([
            this.prisma.user.findMany({
                where,
                orderBy: { fullName: "asc" },
                skip: pagination.skip,
                take: pagination.take,
            }),
            this.prisma.user.count({ where }),
        ]);
        return {
            items: records.map(this.toEntity.bind(this)),
            total,
        };
    }

    async create(data: CreateUserData): Promise<UserEntity> {
        const record = await this.prisma.user.create({
            data: {
                email: data.email,
                passwordHash: data.passwordHash,
                fullName: data.fullName,
                role: data.role ?? "EDITOR",
            },
        });
        return this.toEntity(record);
    }

    async update(id: string, data: UpdateUserData): Promise<UserEntity> {
        const record = await this.prisma.user.update({
            where: { id },
            data,
        });
        return this.toEntity(record);
    }

    async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
        await this.prisma.user.update({
            where: { id },
            data: { passwordHash, refreshTokenHash: null },
        });
    }

    async updateLastLogin(id: string): Promise<void> {
        await this.prisma.user.update({
            where: { id },
            data: { lastLogin: new Date() },
        });
    }

    async updateRefreshToken(
        id: string,
        tokenHash: string | null,
    ): Promise<void> {
        await this.prisma.user.update({
            where: { id },
            data: { refreshTokenHash: tokenHash },
        });
    }
}
