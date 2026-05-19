import {
    Inject,
    Injectable,
    ConflictException,
    NotFoundException,
} from "@nestjs/common";
import { SEO_PROFILE_REPOSITORY } from "../../domain/seo-profile.repository.interface";
import type { ISeoProfileRepository } from "../../domain/seo-profile.repository.interface";
import { CLIENT_REPOSITORY } from "../../../clients/domain/client.repository.interface";
import type { IClientRepository } from "../../../clients/domain/client.repository.interface";
import {
    SeoKeywordEntity,
    KeywordPriority,
} from "../../domain/seo-keyword.entity";
import {
    SeoProfileNotFoundError,
    KeywordAlreadyExistsError,
} from "../../domain/seo-profile.errors";
import { assertClientManageAccess } from "../seo-profile-access.helper";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";

export interface CreateKeywordInput {
    clientId: string;
    keyword: string;
    priority?: KeywordPriority;
}

@Injectable()
export class CreateKeywordUseCase {
    constructor(
        @Inject(SEO_PROFILE_REPOSITORY)
        private readonly seoProfileRepository: ISeoProfileRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
    ) {}

    async execute(
        input: CreateKeywordInput,
        requestingUser: RequestingUser,
    ): Promise<SeoKeywordEntity> {
        await assertClientManageAccess(
            input.clientId,
            requestingUser,
            this.clientRepository,
        );

        const profile = await this.seoProfileRepository.findByClientId(
            input.clientId,
        );
        if (!profile)
            throw new NotFoundException(
                new SeoProfileNotFoundError(input.clientId).message,
            );

        const normalised = input.keyword.trim().toLowerCase();

        const existing = await this.seoProfileRepository.findKeywordByText(
            profile.id,
            normalised,
        );
        if (existing)
            throw new ConflictException(
                new KeywordAlreadyExistsError(normalised).message,
            );

        return this.seoProfileRepository.createKeyword({
            profileId: profile.id,
            keyword: normalised,
            priority: input.priority ?? KeywordPriority.LOW,
        });
    }
}
