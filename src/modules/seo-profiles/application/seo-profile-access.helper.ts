import { ForbiddenException, NotFoundException } from "@nestjs/common";
import type { IClientRepository } from "../../clients/domain/client.repository.interface";
import { ClientNotFoundError } from "../../clients/domain/client.errors";
import { assertCanManage } from "../../clients/application/client-permission.helper";
import type { RequestingUser } from "../../clients/application/client-permission.helper";

export async function assertClientAccess(
    clientId: string,
    requestingUser: RequestingUser,
    clientRepository: IClientRepository,
): Promise<void> {
    const client = await clientRepository.findById(clientId);
    if (!client)
        throw new NotFoundException(new ClientNotFoundError(clientId).message);

    if (requestingUser.role !== "ADMIN") {
        const membership = await clientRepository.findUserClient(
            requestingUser.id,
            clientId,
        );
        if (!membership)
            throw new ForbiddenException(
                "You do not have access to this client",
            );
    }
}

export async function assertClientManageAccess(
    clientId: string,
    requestingUser: RequestingUser,
    clientRepository: IClientRepository,
): Promise<void> {
    const client = await clientRepository.findById(clientId);
    if (!client)
        throw new NotFoundException(new ClientNotFoundError(clientId).message);

    const membership = await clientRepository.findUserClient(
        requestingUser.id,
        clientId,
    );
    assertCanManage(requestingUser, membership?.permission ?? null);
}
