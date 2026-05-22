export enum ClientPermission {
    OWNER = "OWNER",
    EDITOR = "EDITOR",
}

export interface UserClientUserSummary {
    id: string;
    email: string;
    fullName: string;
    role: string;
    isActive: boolean;
}

export class UserClientEntity {
    userId: string;
    clientId: string;
    permission: ClientPermission;
    assignedAt: Date;
    user?: UserClientUserSummary;
}
