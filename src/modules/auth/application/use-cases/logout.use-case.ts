import { Inject, Injectable } from "@nestjs/common";
import { USER_REPOSITORY } from "../../../users/domain/user.repository.interface";
import type { IUserRepository } from "../../../users/domain/user.repository.interface";

@Injectable()
export class LogoutUseCase {
    constructor(
        @Inject(USER_REPOSITORY)
        private readonly userRepository: IUserRepository,
    ) {}

    async execute(userId: string): Promise<void> {
        await this.userRepository.updateRefreshToken(userId, null);
    }
}
