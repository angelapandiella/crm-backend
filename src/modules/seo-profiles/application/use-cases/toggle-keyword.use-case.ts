import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { SEO_PROFILE_REPOSITORY } from "../../domain/seo-profile.repository.interface";
import type { ISeoProfileRepository } from "../../domain/seo-profile.repository.interface";
import { CLIENT_REPOSITORY } from "../../../clients/domain/client.repository.interface";
import type { IClientRepository } from "../../../clients/domain/client.repository.interface";
import {
    SeoProfileNotFoundError,
    KeywordNotFoundError,
    KeywordBelongsToAnotherProfileError,
} from "../../domain/seo-profile.errors";
import { assertClientManageAccess } from "../seo-profile-access.helper";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";

@Injectable()
export class ToggleKeywordUseCase {
    constructor(
        @Inject(SEO_PROFILE_REPOSITORY)
        private readonly seoProfileRepository: ISeoProfileRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
    ) {}

    async deactivate(
        clientId: string,
        keywordId: string,
        requestingUser: RequestingUser,
    ): Promise<void> {
        await this.toggle(clientId, keywordId, false, requestingUser);
    }

    async reactivate(
        clientId: string,
        keywordId: string,
        requestingUser: RequestingUser,
    ): Promise<void> {
        await this.toggle(clientId, keywordId, true, requestingUser);
    }

    private async toggle(
        clientId: string,
        keywordId: string,
        isActive: boolean,
        requestingUser: RequestingUser,
    ): Promise<void> {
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

        const keyword =
            await this.seoProfileRepository.findKeywordById(keywordId);
        if (!keyword)
            throw new NotFoundException(
                new KeywordNotFoundError(keywordId).message,
            );

        if (keyword.profileId !== profile.id) {
            throw new NotFoundException(
                new KeywordBelongsToAnotherProfileError().message,
            );
        }

        await this.seoProfileRepository.setKeywordActive(keywordId, isActive);
    }
}
