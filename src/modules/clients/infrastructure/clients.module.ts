import { forwardRef, Module } from "@nestjs/common";
import { CLIENT_REPOSITORY } from "../domain/client.repository.interface";
import { PrismaClientRepository } from "./prisma-client.repository";
import { UsersModule } from "../../users/infrastructure/users.module";
import { WordpressModule } from "../../wordpress/wordpress.module";
import { CreateClientUseCase } from "../application/use-cases/create-client.use-case";
import { FindClientUseCase } from "../application/use-cases/find-client.use-case";
import { UpdateClientUseCase } from "../application/use-cases/update-client.use-case";
import { DeactivateClientUseCase } from "../application/use-cases/deactivate-client.use-case";
import { ReactivateClientUseCase } from "../application/use-cases/reactivate-client.use-case";
import { AssignUserUseCase } from "../application/use-cases/assign-user.use-case";
import { RemoveUserUseCase } from "../application/use-cases/remove-user.use-case";
import { ClientsController } from "../interface/clients.controller";

@Module({
    imports: [forwardRef(() => UsersModule), WordpressModule],
    controllers: [ClientsController],
    providers: [
        { provide: CLIENT_REPOSITORY, useClass: PrismaClientRepository },
        CreateClientUseCase,
        FindClientUseCase,
        UpdateClientUseCase,
        DeactivateClientUseCase,
        ReactivateClientUseCase,
        AssignUserUseCase,
        RemoveUserUseCase,
    ],
    exports: [CLIENT_REPOSITORY, FindClientUseCase],
})
export class ClientsModule {}
