import { Module } from '@nestjs/common';
import { USER_REPOSITORY } from '../domain/user.repository.interface';
import { PrismaUserRepository } from './prisma-user.repository';
import { CreateUserUseCase } from '../application/use-cases/create-user.use-case';
import { FindUserUseCase } from '../application/use-cases/find-user.use-case';
import { UpdateUserUseCase } from '../application/use-cases/update-user.use-case';
import { DeactivateUserUseCase } from '../application/use-cases/deactivate-user.use-case';
import { ReactivateUserUseCase } from '../application/use-cases/reactivate-user.use-case';
import { UsersController } from '../interface/users.controller';

@Module({
  controllers: [UsersController],
  providers: [
    // Bind the interface token to the Prisma adapter
    { provide: USER_REPOSITORY, useClass: PrismaUserRepository },
    CreateUserUseCase,
    FindUserUseCase,
    UpdateUserUseCase,
    DeactivateUserUseCase,
    ReactivateUserUseCase,
  ],
  // Export so AuthModule can resolve users by email
  exports: [USER_REPOSITORY, FindUserUseCase],
})
export class UsersModule { }
