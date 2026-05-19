import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    Patch,
    Post,
    UseGuards,
} from "@nestjs/common";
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
import {
    ClientResponseDto,
    UserClientResponseDto,
} from "./dto/client-response.dto";
import type { RequestingUser } from "../application/client-permission.helper";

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
    ) {}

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
        return ClientResponseDto.fromEntity(client);
    }

    @Get()
    async findAll(
        @CurrentUser() user: RequestingUser,
    ): Promise<ClientResponseDto[]> {
        const clients = await this.findClientUseCase.allForUser(user);
        return clients.map(ClientResponseDto.fromEntity);
    }

    @Get(":id")
    async findOne(
        @Param("id") id: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<ClientResponseDto> {
        const client = await this.findClientUseCase.byId(id, user);
        return ClientResponseDto.fromEntity(client);
    }

    @Patch(":id")
    async update(
        @Param("id") id: string,
        @Body() dto: UpdateClientDto,
        @CurrentUser() user: RequestingUser,
    ): Promise<ClientResponseDto> {
        const client = await this.updateClientUseCase.execute(id, dto, user);
        return ClientResponseDto.fromEntity(client);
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
