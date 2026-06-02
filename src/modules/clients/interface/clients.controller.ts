import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Inject,
    Param,
    Patch,
    Post,
    Query,
    UseGuards,
} from "@nestjs/common";
import { PaginatedResponseDto, resolvePagination } from "@shared/pagination";
import { JwtAuthGuard } from "../../auth/interface/guards/jwt-auth.guard";
import { CurrentUser } from "../../auth/interface/decorators/current-user.decorator";
import { CreateClientUseCase } from "../application/use-cases/create-client.use-case";
import { FindClientUseCase } from "../application/use-cases/find-client.use-case";
import { UpdateClientUseCase } from "../application/use-cases/update-client.use-case";
import { DeactivateClientUseCase } from "../application/use-cases/deactivate-client.use-case";
import { ReactivateClientUseCase } from "../application/use-cases/reactivate-client.use-case";
import { AssignUserUseCase } from "../application/use-cases/assign-user.use-case";
import { RemoveUserUseCase } from "../application/use-cases/remove-user.use-case";
import { CreateClientDto } from "./dto/create-client.dto";
import { UpdateClientDto } from "./dto/update-client.dto";
import { AssignUserDto } from "./dto/assign-user.dto";
import { ClientsQueryDto } from "./dto/clients-query.dto";
import {
    ClientResponseDto,
    UserClientResponseDto,
} from "./dto/client-response.dto";
import type { RequestingUser } from "../application/client-permission.helper";
import { CLIENT_REPOSITORY } from "../domain/client.repository.interface";
import type { IClientRepository } from "../domain/client.repository.interface";
import {
    ClientPermission,
    UserClientEntity,
} from "../domain/user-client.entity";
import type { ClientEntity } from "../domain/client.entity";

@UseGuards(JwtAuthGuard)
@Controller("clients")
export class ClientsController {
    constructor(
        private readonly createClientUseCase: CreateClientUseCase,
        private readonly findClientUseCase: FindClientUseCase,
        private readonly updateClientUseCase: UpdateClientUseCase,
        private readonly deactivateClientUseCase: DeactivateClientUseCase,
        private readonly assignUserUseCase: AssignUserUseCase,
        private readonly removeUserUseCase: RemoveUserUseCase,
        private readonly reactivateClientUseCase: ReactivateClientUseCase,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
    ) {}

    private async resolveMePermission(
        userId: string,
        clientId: string,
    ): Promise<ClientPermission | null> {
        const membership = await this.clientRepository.findUserClient(
            userId,
            clientId,
        );
        return membership?.permission ?? null;
    }

    private async toResponseList(
        clients: ClientEntity[],
        userId: string,
    ): Promise<ClientResponseDto[]> {
        if (clients.length === 0) return [];
        const memberships = await this.clientRepository.findUserClientsForUser(
            userId,
            clients.map((c) => c.id),
        );
        const byClient = new Map<string, UserClientEntity>(
            memberships.map((m) => [m.clientId, m]),
        );
        return clients.map((c) =>
            ClientResponseDto.fromEntity(
                c,
                byClient.get(c.id)?.permission ?? null,
            ),
        );
    }

    // ── Clients ──────────────────────────────────────────────────────────────────

    @Post()
    async create(
        @Body() dto: CreateClientDto,
        @CurrentUser() user: RequestingUser,
    ): Promise<ClientResponseDto> {
        const client = await this.createClientUseCase.execute({
            ...dto,
            requestedById: user.id,
        });
        return ClientResponseDto.fromEntity(client, ClientPermission.OWNER);
    }

    @Get()
    async findAll(
        @CurrentUser() user: RequestingUser,
        @Query() query: ClientsQueryDto,
    ): Promise<PaginatedResponseDto<ClientResponseDto>> {
        const pagination = resolvePagination(query);
        const result = await this.findClientUseCase.allForUser(
            user,
            pagination,
            { active: query.active, q: query.q },
        );
        const items = await this.toResponseList(result.items, user.id);
        return new PaginatedResponseDto<ClientResponseDto>(
            items,
            result.total,
            pagination.page,
            pagination.pageSize,
        );
    }

    @Get(":id")
    async findOne(
        @Param("id") id: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<ClientResponseDto> {
        const client = await this.findClientUseCase.byId(id, user);
        const mePermission = await this.resolveMePermission(user.id, id);
        return ClientResponseDto.fromEntity(client, mePermission);
    }

    @Patch(":id")
    async update(
        @Param("id") id: string,
        @Body() dto: UpdateClientDto,
        @CurrentUser() user: RequestingUser,
    ): Promise<ClientResponseDto> {
        const client = await this.updateClientUseCase.execute(id, dto, user);
        const mePermission = await this.resolveMePermission(user.id, id);
        return ClientResponseDto.fromEntity(client, mePermission);
    }

    @Delete(":id")
    @HttpCode(HttpStatus.OK)
    async deactivate(
        @Param("id") id: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<{ message: string }> {
        await this.deactivateClientUseCase.execute(id, user);
        return { message: "Client deactivated successfully" };
    }

    @Patch(":id/reactivate")
    @HttpCode(HttpStatus.OK)
    async reactivate(
        @Param("id") id: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<{ message: string }> {
        await this.reactivateClientUseCase.execute(id, user);
        return { message: "Client reactivated successfully" };
    }

    // ── User assignments ─────────────────────────────────────────────────────────

    @Get(":id/users")
    async getUsers(
        @Param("id") clientId: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<UserClientResponseDto[]> {
        const users = await this.findClientUseCase.clientUsers(clientId, user);
        return users.map(UserClientResponseDto.fromEntity);
    }

    @Post(":id/users")
    async assignUser(
        @Param("id") clientId: string,
        @Body() dto: AssignUserDto,
        @CurrentUser() user: RequestingUser,
    ): Promise<UserClientResponseDto> {
        const userClient = await this.assignUserUseCase.execute(
            { clientId, userId: dto.userId, permission: dto.permission },
            user,
        );
        return UserClientResponseDto.fromEntity(userClient);
    }

    @Delete(":id/users/:userId")
    @HttpCode(HttpStatus.OK)
    async removeUser(
        @Param("id") clientId: string,
        @Param("userId") targetUserId: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<{ message: string }> {
        await this.removeUserUseCase.execute(clientId, targetUserId, user);
        return { message: "User removed from client successfully" };
    }
}
