export class InvalidCredentialsError extends Error {
    constructor() {
        super("Invalid email or password");
        this.name = "InvalidCredentialsError";
    }
}

export class InvalidRefreshTokenError extends Error {
    constructor() {
        super("Refresh token is invalid or expired");
        this.name = "InvalidRefreshTokenError";
    }
}
