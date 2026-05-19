import { Inject, Injectable, ConflictException } from "@nestjs/common";
import * as bcrypt from "bcrypt";
import { USER_REPOSITORY } from "../../domain/user.repository.interface";
import type {
    IUserRepository,
    CreateUserData,
} from "../../domain/user.repository.interface";
import { UserEntity, UserRole } from "../../domain/user.entity";
import { UserEmailTakenError } from "../../domain/user.errors";

export interface CreateUserInput {
    email: string;
    password: string;
    fullName: string;
    role?: UserRole;
}

@Injectable()
export class CreateUserUseCase {
    constructor(
        @Inject(USER_REPOSITORY)
        private readonly userRepository: IUserRepository,
    ) {}

    async execute(input: CreateUserInput): Promise<UserEntity> {
        const existing = await this.userRepository.findByEmail(input.email);
        if (existing) {
            throw new ConflictException(
                new UserEmailTakenError(input.email).message,
            );
        }

        const passwordHash = await bcrypt.hash(input.password, 12);

        const data: CreateUserData = {
            email: input.email,
            passwordHash,
            fullName: input.fullName,
            role: input.role ?? UserRole.EDITOR,
        };

        return this.userRepository.create(data);
    }
}
