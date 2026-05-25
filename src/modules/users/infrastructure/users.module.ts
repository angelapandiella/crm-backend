import { forwardRef, Module } from "@nestjs/common";
import { USER_REPOSITORY } from "../domain/user.repository.interface";
import { PrismaUserRepository } from "./prisma-user.repository";
import { CreateUserUseCase } from "../application/use-cases/create-user.use-case";
import { FindUserUseCase } from "../application/use-cases/find-user.use-case";
import { FindSearchableUsersUseCase } from "../application/use-cases/find-searchable-users.use-case";
import { UpdateUserUseCase } from "../application/use-cases/update-user.use-case";
import { DeactivateUserUseCase } from "../application/use-cases/deactivate-user.use-case";
import { ReactivateUserUseCase } from "../application/use-cases/reactivate-user.use-case";
import { ChangePasswordUseCase } from "../application/use-cases/change-password.use-case";
import { UsersController } from "../interface/users.controller";
import { ClientsModule } from "../../clients/infrastructure/clients.module";

@Module({
    imports: [forwardRef(() => ClientsModule)],
    controllers: [UsersController],
    providers: [
        { provide: USER_REPOSITORY, useClass: PrismaUserRepository },
        CreateUserUseCase,
        FindUserUseCase,
        FindSearchableUsersUseCase,
        UpdateUserUseCase,
        DeactivateUserUseCase,
        ReactivateUserUseCase,
        ChangePasswordUseCase,
    ],
    exports: [USER_REPOSITORY, FindUserUseCase],
})
export class UsersModule {}
