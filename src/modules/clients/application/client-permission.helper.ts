import { ForbiddenException } from '@nestjs/common';
import { ClientPermission }   from '../domain/user-client.entity';
import { ClientForbiddenError } from '../domain/client.errors';

export interface RequestingUser {
  id:   string;
  role: string;
}

/**
 * Returns true if the requesting user is a system ADMIN
 * or holds the OWNER permission for this specific client.
 */
export function canManageClient(
  requestingUser: RequestingUser,
  userPermission: ClientPermission | null,
): boolean {
  return (
    requestingUser.role === 'ADMIN' ||
    userPermission === ClientPermission.OWNER
  );
}

/**
 * Throws ForbiddenException if the user cannot manage the client.
 */
export function assertCanManage(
  requestingUser: RequestingUser,
  userPermission: ClientPermission | null,
): void {
  if (!canManageClient(requestingUser, userPermission)) {
    throw new ForbiddenException(new ClientForbiddenError().message);
  }
}
