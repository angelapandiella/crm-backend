import { ClientEntity }                    from './client.entity';
import { UserClientEntity, ClientPermission } from './user-client.entity';

export const CLIENT_REPOSITORY = Symbol('CLIENT_REPOSITORY');

export interface CreateClientData {
  fullName:        string;
  domain:          string;
  wpUrl:           string;
  wpUser:          string;
  wpAppPassword:   string; // pre-encrypted
  timezone?:       string;
  createdByUserId: string;
}

export interface UpdateClientData {
  fullName?:      string;
  domain?:        string;
  wpUrl?:         string;
  wpUser?:        string;
  wpAppPassword?: string; // pre-encrypted if provided
  timezone?:      string;
}

export interface IClientRepository {
  // ── Client ───────────────────────────────────────────────
  findById(id: string): Promise<ClientEntity | null>;
  findByDomain(domain: string): Promise<ClientEntity | null>;
  findAll(): Promise<ClientEntity[]>;                          // ADMIN only
  findAllAssigned(userId: string): Promise<ClientEntity[]>;   // EDITOR — active only
  create(data: CreateClientData): Promise<ClientEntity>;
  update(id: string, data: UpdateClientData): Promise<ClientEntity>;
  softDelete(id: string): Promise<void>;

  // ── UserClient ────────────────────────────────────────────
  findUserClient(userId: string, clientId: string): Promise<UserClientEntity | null>;
  findClientUsers(clientId: string): Promise<UserClientEntity[]>;
  countOwners(clientId: string): Promise<number>;
  assignUser(userId: string, clientId: string, permission: ClientPermission): Promise<UserClientEntity>;
  removeUser(userId: string, clientId: string): Promise<void>;
}
