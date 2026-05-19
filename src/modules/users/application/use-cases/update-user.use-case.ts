import {
    Inject,
    Injectable,
    NotFoundException,
    ConflictException,
} from "@nestjs/common";
import { USER_REPOSITORY } from "../../domain/user.repository.interface";
import type {
    IUserRepository,
    UpdateUserData,
} from "../../domain/user.repository.interface";
import { UserEntity, UserRole } from "../../domain/user.entity";
import {
    UserNotFoundError,
    UserEmailTakenError,
} from "../../domain/user.errors";

export interface UpdateUserInput {
    email?: string;
    fullName?: string;
    role?: UserRole;
}

@Injectable()
export class UpdateUserUseCase {
    constructor(
        @Inject(USER_REPOSITORY)
        private readonly userRepository: IUserRepository,
    ) {}

    async execute(id: string, input: UpdateUserInput): Promise<UserEntity> {
        const user = await this.userRepository.findById(id);
        if (!user)
            throw new NotFoundException(new UserNotFoundError(id).message);

        if (input.email && input.email !== user.email) {
            const taken = await this.userRepository.findByEmail(input.email);
            if (taken)
                throw new ConflictException(
                    new UserEmailTakenError(input.email).message,
                );
        }

        const data: UpdateUserData = {
            ...(input.email && { email: input.email }),
            ...(input.fullName && { fullName: input.fullName }),
            ...(input.role && { role: input.role }),
        };

        return this.userRepository.update(id, data);
    }
}
