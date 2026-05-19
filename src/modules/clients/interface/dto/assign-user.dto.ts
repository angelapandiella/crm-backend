import { IsEnum, IsUUID } from "class-validator";
import { ClientPermission } from "../../domain/user-client.entity";

export class AssignUserDto {
    @IsUUID()
    userId: string;

    @IsEnum(ClientPermission)
    permission: ClientPermission;
}
