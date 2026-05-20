import {
    BadRequestException,
    Inject,
    Injectable,
    NotFoundException,
} from "@nestjs/common";
import * as bcrypt from "bcrypt";
import { USER_REPOSITORY } from "../../domain/user.repository.interface";
import type { IUserRepository } from "../../domain/user.repository.interface";
import {
    IncorrectPasswordError,
    UserNotFoundError,
} from "../../domain/user.errors";

export interface ChangePasswordInput {
    currentPassword: string;
    newPassword: string;
}

@Injectable()
export class ChangePasswordUseCase {
    constructor(
        @Inject(USER_REPOSITORY)
        private readonly userRepository: IUserRepository,
    ) {}

    async execute(userId: string, input: ChangePasswordInput): Promise<void> {
        const user = await this.userRepository.findById(userId);
        if (!user)
            throw new NotFoundException(new UserNotFoundError(userId).message);

        const valid = await bcrypt.compare(
            input.currentPassword,
            user.passwordHash,
        );
        if (!valid)
            throw new BadRequestException(new IncorrectPasswordError().message);

        const newHash = await bcrypt.hash(input.newPassword, 12);
        await this.userRepository.updatePasswordHash(userId, newHash);
    }
}
