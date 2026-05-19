import {
    BadRequestException,
    Inject,
    Injectable,
    NotFoundException,
    ConflictException,
} from "@nestjs/common";
import { CLIENT_REPOSITORY } from "../../domain/client.repository.interface";
import type {
    IClientRepository,
    UpdateClientData,
} from "../../domain/client.repository.interface";
import { ClientEntity } from "../../domain/client.entity";
import {
    ClientNotFoundError,
    ClientDomainTakenError,
} from "../../domain/client.errors";
import { assertCanManage } from "../client-permission.helper";
import type { RequestingUser } from "../client-permission.helper";
import { EncryptionService } from "../../../../shared/crypto/encryption.service";
import { WordPressApiService } from "../../../wordpress/infrastructure/wordpress-api.service";
import { WordPressCredentialsError } from "../../../wordpress/domain/wordpress.errors";

export interface UpdateClientInput {
    fullName?: string;
    domain?: string;
    wpUrl?: string;
    wpUser?: string;
    wpAppPassword?: string;
    timezone?: string;
}

@Injectable()
export class UpdateClientUseCase {
    constructor(
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
        private readonly encryptionService: EncryptionService,
        private readonly wordpressService: WordPressApiService,
    ) {}

    async execute(
        clientId: string,
        input: UpdateClientInput,
        requestingUser: RequestingUser,
    ): Promise<ClientEntity> {
        const client = await this.clientRepository.findById(clientId);
        if (!client)
            throw new NotFoundException(
                new ClientNotFoundError(clientId).message,
            );

        const membership = await this.clientRepository.findUserClient(
            requestingUser.id,
            clientId,
        );
        assertCanManage(requestingUser, membership?.permission ?? null);

        if (input.domain && input.domain !== client.domain) {
            const taken = await this.clientRepository.findByDomain(
                input.domain,
            );
            if (taken)
                throw new ConflictException(
                    new ClientDomainTakenError(input.domain).message,
                );
        }

        // If any WP-related field changed, re-verify the full credential set before
        // persisting. We need all three pieces (url + user + password) to probe, so
        // fall back to the stored values for whichever the caller didn't send. The
        // stored wpAppPassword is encrypted, so decrypt only for the probe.
        const wpFieldTouched =
            input.wpUrl !== undefined ||
            input.wpUser !== undefined ||
            input.wpAppPassword !== undefined;

        if (wpFieldTouched) {
            const probeUrl = input.wpUrl ?? client.wpUrl;
            const probeUser = input.wpUser ?? client.wpUser;
            const probePassword =
                input.wpAppPassword ??
                this.encryptionService.decrypt(client.wpAppPassword);

            try {
                await this.wordpressService.verifyCredentials(
                    probeUrl,
                    probeUser,
                    probePassword,
                );
            } catch (err) {
                if (err instanceof WordPressCredentialsError) {
                    throw new BadRequestException(err.message);
                }
                throw err;
            }
        }

        const data: UpdateClientData = {
            ...(input.fullName && { fullName: input.fullName }),
            ...(input.domain && { domain: input.domain }),
            ...(input.wpUrl && { wpUrl: input.wpUrl }),
            ...(input.wpUser && { wpUser: input.wpUser }),
            ...(input.timezone && { timezone: input.timezone }),
            ...(input.wpAppPassword && {
                wpAppPassword: this.encryptionService.encrypt(
                    input.wpAppPassword,
                ),
            }),
        };

        return this.clientRepository.update(clientId, data);
    }
}
