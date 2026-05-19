export class ClientNotFoundError extends Error {
    constructor(id: string) {
        super(`Client not found: ${id}`);
        this.name = "ClientNotFoundError";
    }
}

export class ClientDomainTakenError extends Error {
    constructor(domain: string) {
        super(`Domain already registered: ${domain}`);
        this.name = "ClientDomainTakenError";
    }
}

export class ClientForbiddenError extends Error {
    constructor() {
        super(
            "You do not have permission to perform this action on this client",
        );
        this.name = "ClientForbiddenError";
    }
}

export class UserAlreadyAssignedError extends Error {
    constructor() {
        super("User is already assigned to this client");
        this.name = "UserAlreadyAssignedError";
    }
}

export class UserNotAssignedError extends Error {
    constructor() {
        super("User is not assigned to this client");
        this.name = "UserNotAssignedError";
    }
}

export class CannotRemoveLastOwnerError extends Error {
    constructor() {
        super("Cannot remove the last OWNER of a client");
        this.name = "CannotRemoveLastOwnerError";
    }
}
