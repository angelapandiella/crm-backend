import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { USER_REPOSITORY } from "../../domain/user.repository.interface";
import type { IUserRepository } from "../../domain/user.repository.interface";
import { UserNotFoundError } from "../../domain/user.errors";

@Injectable()
export class DeactivateUserUseCase {
    constructor(
        @Inject(USER_REPOSITORY)
        private readonly userRepository: IUserRepository,
    ) {}

    async execute(id: string): Promise<void> {
        const user = await this.userRepository.findById(id);
        if (!user)
            throw new NotFoundException(new UserNotFoundError(id).message);
        await this.userRepository.update(id, { isActive: false });
    }
}
