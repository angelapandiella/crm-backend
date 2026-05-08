import { Inject, Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { CLIENT_REPOSITORY }    from '../../domain/client.repository.interface';
import type { IClientRepository } from '../../domain/client.repository.interface';
import { ClientEntity }         from '../../domain/client.entity';
import { UserClientEntity }     from '../../domain/user-client.entity';
import { ClientNotFoundError, ClientForbiddenError } from '../../domain/client.errors';
import type { RequestingUser }  from '../client-permission.helper';

@Injectable()
export class FindClientUseCase {
  constructor(
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: IClientRepository,
  ) {}

  /**
   * Returns a single client if the requesting user is assigned to it or is ADMIN.
   */
  async byId(id: string, requestingUser: RequestingUser): Promise<ClientEntity> {
    const client = await this.clientRepository.findById(id);
    if (!client) throw new NotFoundException(new ClientNotFoundError(id).message);

    if (requestingUser.role !== 'ADMIN') {
      const membership = await this.clientRepository.findUserClient(requestingUser.id, id);
      if (!membership) {
        throw new ForbiddenException(new ClientForbiddenError().message);
      }
    }

    return client;
  }

  /**
   * ADMIN → all clients (active + inactive).
   * EDITOR → only clients they are assigned to (active only).
   */
  async allForUser(requestingUser: RequestingUser): Promise<ClientEntity[]> {
    if (requestingUser.role === 'ADMIN') {
      return this.clientRepository.findAll();
    }
    return this.clientRepository.findAllAssigned(requestingUser.id);
  }

  /**
   * Returns all users assigned to a client.
   * Requires the requesting user to be assigned or be ADMIN.
   */
  async clientUsers(clientId: string, requestingUser: RequestingUser): Promise<UserClientEntity[]> {
    // Re-use byId to enforce access check
    await this.byId(clientId, requestingUser);
    return this.clientRepository.findClientUsers(clientId);
  }
}
