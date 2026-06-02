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
    Query,
    UseGuards,
} from "@nestjs/common";
import {
    PaginatedResponseDto,
    PaginationQueryDto,
    resolvePagination,
} from "@shared/pagination";
import { JwtAuthGuard } from "@modules/auth/interface/guards/jwt-auth.guard";
import { RolesGuard } from "@modules/auth/interface/guards/roles.guard";
import { Roles } from "@modules/auth/interface/decorators/roles.decorator";
import { CurrentUser } from "@modules/auth/interface/decorators/current-user.decorator";
import { UserRole } from "../domain/user.entity";
import { CreateUserUseCase } from "../application/use-cases/create-user.use-case";
import { FindUserUseCase } from "../application/use-cases/find-user.use-case";
import { FindSearchableUsersUseCase } from "../application/use-cases/find-searchable-users.use-case";
import { UpdateUserUseCase } from "../application/use-cases/update-user.use-case";
import { DeactivateUserUseCase } from "../application/use-cases/deactivate-user.use-case";
import { ReactivateUserUseCase } from "../application/use-cases/reactivate-user.use-case";
import { ChangePasswordUseCase } from "../application/use-cases/change-password.use-case";
import { CreateUserDto } from "./dto/create-user.dto";
import { UpdateUserDto } from "./dto/update-user.dto";
import { UpdateMeDto } from "./dto/update-me.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { UserResponseDto } from "./dto/user-response.dto";
import { UserSearchableDto } from "./dto/user-searchable.dto";
import { UsersQueryDto } from "./dto/users-query.dto";

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("users")
export class UsersController {
    constructor(
        private readonly createUser: CreateUserUseCase,
        private readonly findUser: FindUserUseCase,
        private readonly findSearchableUsers: FindSearchableUsersUseCase,
        private readonly updateUser: UpdateUserUseCase,
        private readonly deactivateUser: DeactivateUserUseCase,
        private readonly reactivateUser: ReactivateUserUseCase,
        private readonly changePassword: ChangePasswordUseCase,
    ) {}

    // Solo los administradores pueden crear usuarios, ver todos los usuarios, actualizar o desactivar cualquier usuario.
    @Post()
    @Roles(UserRole.ADMIN)
    async create(@Body() dto: CreateUserDto): Promise<UserResponseDto> {
        const user = await this.createUser.execute(dto);
        return UserResponseDto.fromEntity(user);
    }

    @Get()
    @Roles(UserRole.ADMIN)
    async findAll(
        @Query() query: UsersQueryDto,
    ): Promise<PaginatedResponseDto<UserResponseDto>> {
        const pagination = resolvePagination(query);
        const result = await this.findUser.all(pagination, {
            role: query.role,
            q: query.q,
        });
        return PaginatedResponseDto.from(
            result,
            pagination.page,
            pagination.pageSize,
            UserResponseDto.fromEntity,
        );
    }

    // Cualquier usuario autenticado puede ver su propio perfil.
    @Get("me")
    async getMe(@CurrentUser("id") id: string): Promise<UserResponseDto> {
        const user = await this.findUser.byId(id);
        return UserResponseDto.fromEntity(user);
    }

    // Cualquier usuario autenticado puede editar su propio perfil (sin role).
    @Patch("me")
    async updateMe(
        @CurrentUser("id") id: string,
        @Body() dto: UpdateMeDto,
    ): Promise<UserResponseDto> {
        const user = await this.updateUser.execute(id, dto);
        return UserResponseDto.fromEntity(user);
    }

    @Patch("me/password")
    @HttpCode(HttpStatus.NO_CONTENT)
    async changeOwnPassword(
        @CurrentUser("id") id: string,
        @Body() dto: ChangePasswordDto,
    ): Promise<void> {
        await this.changePassword.execute(id, dto);
    }

    // Lista mínima de usuarios activos para selectores de asignación.
    // Accesible para ADMIN o usuarios con al menos una membresía OWNER.
    @Get("searchable")
    async findSearchable(
        @CurrentUser() requester: { id: string; role: UserRole },
        @Query() query: PaginationQueryDto,
    ): Promise<PaginatedResponseDto<UserSearchableDto>> {
        const pagination = resolvePagination(query);
        const result = await this.findSearchableUsers.execute(
            requester,
            pagination,
        );
        return PaginatedResponseDto.from(
            result,
            pagination.page,
            pagination.pageSize,
            UserSearchableDto.fromEntity,
        );
    }

    @Get(":id")
    @Roles(UserRole.ADMIN)
    async findOne(@Param("id") id: string): Promise<UserResponseDto> {
        const user = await this.findUser.byId(id);
        return UserResponseDto.fromEntity(user);
    }

    @Patch(":id")
    @Roles(UserRole.ADMIN)
    async update(
        @Param("id") id: string,
        @Body() dto: UpdateUserDto,
    ): Promise<UserResponseDto> {
        const user = await this.updateUser.execute(id, dto);
        return UserResponseDto.fromEntity(user);
    }

    @Delete(":id")
    @Roles(UserRole.ADMIN)
    async deactivate(@Param("id") id: string): Promise<{ message: string }> {
        await this.deactivateUser.execute(id);
        return { message: "User deactivated successfully" };
    }

    @Patch(":id/reactivate")
    @Roles(UserRole.ADMIN)
    async reactivate(@Param("id") id: string): Promise<{ message: string }> {
        await this.reactivateUser.execute(id);
        return { message: "User reactivated successfully" };
    }
}
