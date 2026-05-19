export enum ClientPermission {
    OWNER = "OWNER",
    EDITOR = "EDITOR",
}

export class UserClientEntity {
    userId: string;
    clientId: string;
    permission: ClientPermission;
    assignedAt: Date;
}
