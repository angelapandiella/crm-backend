import { UserEntity, UserRole } from "../../domain/user.entity";

export class UserResponseDto {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
    isActive: boolean;
    lastLogin: Date | null;
    createdAt: Date;

    static fromEntity(entity: UserEntity): UserResponseDto {
        const dto = new UserResponseDto();
        dto.id = entity.id;
        dto.email = entity.email;
        dto.fullName = entity.fullName;
        dto.role = entity.role;
        dto.isActive = entity.isActive;
        dto.lastLogin = entity.lastLogin;
        dto.createdAt = entity.createdAt;
        return dto;
    }
}
