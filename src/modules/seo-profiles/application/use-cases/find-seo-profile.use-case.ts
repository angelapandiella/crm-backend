import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { SEO_PROFILE_REPOSITORY } from "../../domain/seo-profile.repository.interface";
import type {
    FindKeywordsFilters,
    ISeoProfileRepository,
} from "../../domain/seo-profile.repository.interface";
import { CLIENT_REPOSITORY } from "../../../clients/domain/client.repository.interface";
import type { IClientRepository } from "../../../clients/domain/client.repository.interface";
import { SeoProfileEntity } from "../../domain/seo-profile.entity";
import { SeoKeywordEntity } from "../../domain/seo-keyword.entity";
import { SeoProfileNotFoundError } from "../../domain/seo-profile.errors";
import { assertClientAccess } from "../seo-profile-access.helper";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";
import type { PageResult, PaginationParams } from "@shared/pagination";

@Injectable()
export class FindSeoProfileUseCase {
    constructor(
        @Inject(SEO_PROFILE_REPOSITORY)
        private readonly seoProfileRepository: ISeoProfileRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
    ) {}

    async byClientId(
        clientId: string,
        requestingUser: RequestingUser,
    ): Promise<SeoProfileEntity> {
        await assertClientAccess(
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

        return profile;
    }

    async keywordsByClientId(
        clientId: string,
        requestingUser: RequestingUser,
        pagination: PaginationParams,
        filters?: FindKeywordsFilters,
    ): Promise<PageResult<SeoKeywordEntity>> {
        const profile = await this.byClientId(clientId, requestingUser);
        return this.seoProfileRepository.findKeywordsByProfileIdPaginated(
            profile.id,
            pagination,
            filters,
        );
    }
}
