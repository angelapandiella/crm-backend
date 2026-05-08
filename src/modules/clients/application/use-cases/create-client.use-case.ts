import { Inject, Injectable, ConflictException } from '@nestjs/common';
import { CLIENT_REPOSITORY }                     from '../../domain/client.repository.interface';
import type { IClientRepository, CreateClientData } from '../../domain/client.repository.interface';
import { ClientEntity }                          from '../../domain/client.entity';
import { ClientPermission }                      from '../../domain/user-client.entity';
import { ClientDomainTakenError }                from '../../domain/client.errors';
import { EncryptionService }                     from '../../../../shared/crypto/encryption.service';

export interface CreateClientInput {
  fullName:      string;
  domain:        string;
  wpUrl:         string;
  wpUser:        string;
  wpAppPassword: string; // plaintext — encrypted here before persisting
  timezone?:     string;
  requestedById: string;
}

@Injectable()
export class CreateClientUseCase {
  constructor(
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: IClientRepository,
    private readonly encryptionService: EncryptionService,
  ) {}

  async execute(input: CreateClientInput): Promise<ClientEntity> {
    const existing = await this.clientRepository.findByDomain(input.domain);
    if (existing) {
      throw new ConflictException(new ClientDomainTakenError(input.domain).message);
    }

    const encryptedPassword = this.encryptionService.encrypt(input.wpAppPassword);

    const data: CreateClientData = {
      fullName:        input.fullName,
      domain:          input.domain,
      wpUrl:           input.wpUrl,
      wpUser:          input.wpUser,
      wpAppPassword:   encryptedPassword,
      timezone:        input.timezone,
      createdByUserId: input.requestedById,
    };

    const client = await this.clientRepository.create(data);

    // Creator automatically becomes the OWNER
    await this.clientRepository.assignUser(
      input.requestedById,
      client.id,
      ClientPermission.OWNER,
    );

    return client;
  }
}
