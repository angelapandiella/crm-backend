import { Inject, Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { CLIENT_REPOSITORY }    from '../../domain/client.repository.interface';
import type { IClientRepository, UpdateClientData } from '../../domain/client.repository.interface';
import { ClientEntity }         from '../../domain/client.entity';
import { ClientNotFoundError, ClientDomainTakenError } from '../../domain/client.errors';
import { assertCanManage }      from '../client-permission.helper';
import type { RequestingUser }  from '../client-permission.helper';
import { EncryptionService }    from '../../../../shared/crypto/encryption.service';

export interface UpdateClientInput {
  fullName?:      string;
  domain?:        string;
  wpUrl?:         string;
  wpUser?:        string;
  wpAppPassword?: string; // plaintext — re-encrypted here if provided
  timezone?:      string;
}

@Injectable()
export class UpdateClientUseCase {
  constructor(
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: IClientRepository,
    private readonly encryptionService: EncryptionService,
  ) {}

  async execute(
    clientId: string,
    input: UpdateClientInput,
    requestingUser: RequestingUser,
  ): Promise<ClientEntity> {
    const client = await this.clientRepository.findById(clientId);
    if (!client) throw new NotFoundException(new ClientNotFoundError(clientId).message);

    const membership = await this.clientRepository.findUserClient(requestingUser.id, clientId);
    assertCanManage(requestingUser, membership?.permission ?? null);

    if (input.domain && input.domain !== client.domain) {
      const taken = await this.clientRepository.findByDomain(input.domain);
      if (taken) throw new ConflictException(new ClientDomainTakenError(input.domain).message);
    }

    const data: UpdateClientData = {
      ...(input.fullName  && { fullName:  input.fullName }),
      ...(input.domain    && { domain:    input.domain }),
      ...(input.wpUrl     && { wpUrl:     input.wpUrl }),
      ...(input.wpUser    && { wpUser:    input.wpUser }),
      ...(input.timezone  && { timezone:  input.timezone }),
      ...(input.wpAppPassword && {
        wpAppPassword: this.encryptionService.encrypt(input.wpAppPassword),
      }),
    };

    return this.clientRepository.update(clientId, data);
  }
}
