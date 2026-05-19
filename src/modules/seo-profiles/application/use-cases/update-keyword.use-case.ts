import {
    Inject,
    Injectable,
    NotFoundException,
    ConflictException,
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
    KeywordNotFoundError,
    KeywordAlreadyExistsError,
    KeywordBelongsToAnotherProfileError,
} from "../../domain/seo-profile.errors";
import { assertClientManageAccess } from "../seo-profile-access.helper";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";

export interface UpdateKeywordInput {
    keyword?: string;
    priority?: KeywordPriority;
}

@Injectable()
export class UpdateKeywordUseCase {
    constructor(
        @Inject(SEO_PROFILE_REPOSITORY)
        private readonly seoProfileRepository: ISeoProfileRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
    ) {}

    async execute(
        clientId: string,
        keywordId: string,
        input: UpdateKeywordInput,
        requestingUser: RequestingUser,
    ): Promise<SeoKeywordEntity> {
        await assertClientManageAccess(
            clientId,
            requestingUser,
            this.clientRepository,
        );

        const profile =
            await this.seoProfileRepository.findByClientId(clientId);
        if (!profile)
            throw new NotFoundException(
                new SeoProfileNotFoundError(clientId).message,
            );

        const keywordRecord =
            await this.seoProfileRepository.findKeywordById(keywordId);
        if (!keywordRecord)
            throw new NotFoundException(
                new KeywordNotFoundError(keywordId).message,
            );

        // Ensure keyword belongs to this client's profile
        if (keywordRecord.profileId !== profile.id) {
            throw new NotFoundException(
                new KeywordBelongsToAnotherProfileError().message,
            );
        }

        // If renaming, check for duplicates
        if (input.keyword) {
            const normalised = input.keyword.trim().toLowerCase();
            const duplicate = await this.seoProfileRepository.findKeywordByText(
                profile.id,
                normalised,
            );
            if (duplicate && duplicate.id !== keywordId) {
                throw new ConflictException(
                    new KeywordAlreadyExistsError(normalised).message,
                );
            }
            input.keyword = normalised;
        }

        return this.seoProfileRepository.updateKeyword(keywordId, input);
    }
}
