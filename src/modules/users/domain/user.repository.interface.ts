import { UserEntity, UserRole } from "./user.entity";
import type { PageResult, PaginationParams } from "@shared/pagination";

export const USER_REPOSITORY = Symbol("USER_REPOSITORY");

export interface CreateUserData {
    email: string;
    passwordHash: string;
    fullName: string;
    role?: UserRole;
}

export interface UpdateUserData {
    email?: string;
    fullName?: string;
    role?: UserRole;
    isActive?: boolean;
}

export interface FindUsersFilters {
    role?: UserRole;
    q?: string;
}

export interface IUserRepository {
    findById(id: string): Promise<UserEntity | null>;
    findByEmail(email: string): Promise<UserEntity | null>;
    findAll(
        pagination: PaginationParams,
        filters?: FindUsersFilters,
    ): Promise<PageResult<UserEntity>>;
    findAllActive(
        pagination: PaginationParams,
    ): Promise<PageResult<UserEntity>>;
    create(data: CreateUserData): Promise<UserEntity>;
    update(id: string, data: UpdateUserData): Promise<UserEntity>;
    updatePasswordHash(id: string, passwordHash: string): Promise<void>;
    updateLastLogin(id: string): Promise<void>;
    updateRefreshToken(id: string, tokenHash: string | null): Promise<void>;
}
