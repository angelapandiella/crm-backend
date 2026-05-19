import {
    BadRequestException,
    Inject,
    Injectable,
    ConflictException,
} from "@nestjs/common";
import { CLIENT_REPOSITORY } from "../../domain/client.repository.interface";
import type {
    IClientRepository,
    CreateClientData,
} from "../../domain/client.repository.interface";
import { ClientEntity } from "../../domain/client.entity";
import { ClientPermission } from "../../domain/user-client.entity";
import { ClientDomainTakenError } from "../../domain/client.errors";
import { EncryptionService } from "../../../../shared/crypto/encryption.service";
import { WordPressApiService } from "../../../wordpress/infrastructure/wordpress-api.service";
import { WordPressCredentialsError } from "../../../wordpress/domain/wordpress.errors";

export interface CreateClientInput {
    fullName: string;
    domain: string;
    wpUrl: string;
    wpUser: string;
    wpAppPassword: string;
    timezone?: string;
    requestedById: string;
}

@Injectable()
export class CreateClientUseCase {
    constructor(
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
        private readonly encryptionService: EncryptionService,
        private readonly wordpressService: WordPressApiService,
    ) {}

    async execute(input: CreateClientInput): Promise<ClientEntity> {
        const existing = await this.clientRepository.findByDomain(input.domain);
        if (existing) {
            throw new ConflictException(
                new ClientDomainTakenError(input.domain).message,
            );
        }

        // Probe the WP credentials before encrypting/persisting. Reason: if these
        // are wrong, every downstream slot will fail with a cryptic error. Catching
        // them at save time gives the user a useful 400 instead of silent failure.
        try {
            await this.wordpressService.verifyCredentials(
                input.wpUrl,
                input.wpUser,
                input.wpAppPassword,
            );
        } catch (err) {
            if (err instanceof WordPressCredentialsError) {
                throw new BadRequestException(err.message);
            }
            throw err;
        }

        const encryptedPassword = this.encryptionService.encrypt(
            input.wpAppPassword,
        );

        const data: CreateClientData = {
            fullName: input.fullName,
            domain: input.domain,
            wpUrl: input.wpUrl,
            wpUser: input.wpUser,
            wpAppPassword: encryptedPassword,
            timezone: input.timezone,
            createdByUserId: input.requestedById,
        };

        const client = await this.clientRepository.create(data);

        await this.clientRepository.assignUser(
            input.requestedById,
            client.id,
            ClientPermission.OWNER,
        );

        return client;
    }
}
