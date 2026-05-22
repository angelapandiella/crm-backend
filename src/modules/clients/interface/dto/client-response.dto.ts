import { ClientEntity } from "../../domain/client.entity";
import {
    UserClientEntity,
    ClientPermission,
} from "../../domain/user-client.entity";

export class UserClientUserDto {
    id: string;
    email: string;
    fullName: string;
    role: string;
    isActive: boolean;
}

export class UserClientResponseDto {
    userId: string;
    clientId: string;
    permission: ClientPermission;
    assignedAt: Date;
    user: UserClientUserDto | null;

    static fromEntity(e: UserClientEntity): UserClientResponseDto {
        const dto = new UserClientResponseDto();
        dto.userId = e.userId;
        dto.clientId = e.clientId;
        dto.permission = e.permission;
        dto.assignedAt = e.assignedAt;
        dto.user = e.user ?? null;
        return dto;
    }
}

export class ClientResponseDto {
    id: string;
    fullName: string;
    domain: string;
    wpUrl: string;
    wpUser: string;
    // wpAppPassword is intentionally never included in responses
    timezone: string;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    createdByUserId: string;
    mePermission: ClientPermission | null;

    static fromEntity(
        e: ClientEntity,
        mePermission: ClientPermission | null = null,
    ): ClientResponseDto {
        const dto = new ClientResponseDto();
        dto.id = e.id;
        dto.fullName = e.fullName;
        dto.domain = e.domain;
        dto.wpUrl = e.wpUrl;
        dto.wpUser = e.wpUser;
        dto.timezone = e.timezone;
        dto.isActive = e.isActive;
        dto.createdAt = e.createdAt;
        dto.updatedAt = e.updatedAt;
        dto.createdByUserId = e.createdByUserId;
        dto.mePermission = mePermission;
        return dto;
    }
}
