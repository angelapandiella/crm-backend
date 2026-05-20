export class UserNotFoundError extends Error {
    constructor(identifier: string) {
        super(`User not found: ${identifier}`);
        this.name = "UserNotFoundError";
    }
}

export class UserEmailTakenError extends Error {
    constructor(email: string) {
        super(`Email already in use: ${email}`);
        this.name = "UserEmailTakenError";
    }
}

export class UserInactiveError extends Error {
    constructor() {
        super("User account is deactivated");
        this.name = "UserInactiveError";
    }
}

export class IncorrectPasswordError extends Error {
    constructor() {
        super("La contraseña actual no es correcta");
        this.name = "IncorrectPasswordError";
    }
}
