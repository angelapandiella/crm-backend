import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { USER_REPOSITORY } from "../../domain/user.repository.interface";
import type { IUserRepository } from "../../domain/user.repository.interface";
import { UserEntity } from "../../domain/user.entity";
import { UserNotFoundError } from "../../domain/user.errors";

@Injectable()
export class FindUserUseCase {
    constructor(
        @Inject(USER_REPOSITORY)
        private readonly userRepository: IUserRepository,
    ) {}

    async byId(id: string): Promise<UserEntity> {
        const user = await this.userRepository.findById(id);
        if (!user)
            throw new NotFoundException(new UserNotFoundError(id).message);
        return user;
    }

    async all(): Promise<UserEntity[]> {
        return this.userRepository.findAll();
    }
}
