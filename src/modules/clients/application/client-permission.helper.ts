import { ForbiddenException } from "@nestjs/common";
import { ClientPermission } from "../domain/user-client.entity";
import { ClientForbiddenError } from "../domain/client.errors";

export interface RequestingUser {
    id: string;
    role: string;
}

export function canManageClient(
    requestingUser: RequestingUser,
    userPermission: ClientPermission | null,
): boolean {
    return (
        requestingUser.role === "ADMIN" ||
        userPermission === ClientPermission.OWNER
    );
}

export function assertCanManage(
    requestingUser: RequestingUser,
    userPermission: ClientPermission | null,
): void {
    if (!canManageClient(requestingUser, userPermission)) {
        throw new ForbiddenException(new ClientForbiddenError().message);
    }
}
