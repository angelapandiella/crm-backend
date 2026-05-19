import {
    IsNotEmpty,
    IsOptional,
    IsString,
    IsUrl,
    Matches,
} from "class-validator";

export class CreateClientDto {
    @IsString()
    @IsNotEmpty()
    fullName: string;

    @IsString()
    @IsNotEmpty()
    domain: string;

    // require_tld: false lets us accept http://localhost:8080 for the dev WP
    // sandbox. The credential probe in CreateClientUseCase is the real check —
    // if the URL doesn't point at a WP install, the verifyCredentials call
    // catches it with a useful 400 anyway.
    @IsUrl({ require_tld: false })
    wpUrl: string;

    @IsString()
    @IsNotEmpty()
    wpUser: string;

    @IsString()
    @IsNotEmpty()
    wpAppPassword: string;

    @IsString()
    @IsOptional()
    // Basic IANA timezone format: Region/City
    @Matches(/^[A-Za-z]+\/[A-Za-z_]+$/, {
        message: "timezone must be a valid IANA timezone (e.g. Europe/Madrid)",
    })
    timezone?: string;
}
