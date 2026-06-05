import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { SEO_PROFILE_REPOSITORY } from "../../domain/seo-profile.repository.interface";
import type {
    ISeoProfileRepository,
    UpdateSeoProfileData,
} from "../../domain/seo-profile.repository.interface";
import { CLIENT_REPOSITORY } from "../../../clients/domain/client.repository.interface";
import type { IClientRepository } from "../../../clients/domain/client.repository.interface";
import { SeoProfileEntity } from "../../domain/seo-profile.entity";
import { SeoProfileNotFoundError } from "../../domain/seo-profile.errors";
import { assertClientManageAccess } from "../seo-profile-access.helper";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";

export interface UpdateSeoProfileInput {
    blogContext?: string;
    editorialTone?: string;
    articlesPerMonth?: number;
    publicationDay?: number;
    publicationHour?: number;
    publicationMin?: number;
    timezone?: string;
    queueStartDate?: string;
}

@Injectable()
export class UpdateSeoProfileUseCase {
    constructor(
        @Inject(SEO_PROFILE_REPOSITORY)
        private readonly seoProfileRepository: ISeoProfileRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
    ) {}

    async execute(
        clientId: string,
        input: UpdateSeoProfileInput,
        requestingUser: RequestingUser,
    ): Promise<SeoProfileEntity> {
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

        const data: UpdateSeoProfileData = {
            ...(input.blogContext !== undefined && {
                blogContext: input.blogContext,
            }),
            ...(input.editorialTone !== undefined && {
                editorialTone: input.editorialTone,
            }),
            ...(input.articlesPerMonth !== undefined && {
                articlesPerMonth: input.articlesPerMonth,
            }),
            ...(input.publicationDay !== undefined && {
                publicationDay: input.publicationDay,
            }),
            ...(input.publicationHour !== undefined && {
                publicationHour: input.publicationHour,
            }),
            ...(input.publicationMin !== undefined && {
                publicationMin: input.publicationMin,
            }),
            ...(input.timezone !== undefined && {
                timezone: input.timezone,
            }),
            ...(input.queueStartDate !== undefined && {
                queueStartDate: new Date(input.queueStartDate),
            }),
        };

        return this.seoProfileRepository.update(clientId, data);
    }
}
