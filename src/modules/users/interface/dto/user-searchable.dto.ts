import { UserEntity } from "../../domain/user.entity";

export class UserSearchableDto {
    id: string;
    email: string;
    fullName: string;

    static fromEntity(entity: UserEntity): UserSearchableDto {
        const dto = new UserSearchableDto();
        dto.id = entity.id;
        dto.email = entity.email;
        dto.fullName = entity.fullName;
        return dto;
    }
}
