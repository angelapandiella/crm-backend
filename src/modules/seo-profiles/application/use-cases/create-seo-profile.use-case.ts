import { Inject, Injectable, ConflictException } from "@nestjs/common";
import { SEO_PROFILE_REPOSITORY } from "../../domain/seo-profile.repository.interface";
import type {
    ISeoProfileRepository,
    CreateSeoProfileData,
} from "../../domain/seo-profile.repository.interface";
import { CLIENT_REPOSITORY } from "../../../clients/domain/client.repository.interface";
import type { IClientRepository } from "../../../clients/domain/client.repository.interface";
import { SeoProfileEntity } from "../../domain/seo-profile.entity";
import { SeoProfileAlreadyExistsError } from "../../domain/seo-profile.errors";
import { assertClientManageAccess } from "../seo-profile-access.helper";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";

export interface CreateSeoProfileInput {
    clientId: string;
    blogContext: string;
    editorialTone: string;
    articlesPerMonth: number;
    publicationDay: number;
    publicationHour: number;
    publicationMin: number;
    timezone: string;
    queueStartDate?: string;
}

@Injectable()
export class CreateSeoProfileUseCase {
    constructor(
        @Inject(SEO_PROFILE_REPOSITORY)
        private readonly seoProfileRepository: ISeoProfileRepository,
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
    ) {}

    async execute(
        input: CreateSeoProfileInput,
        requestingUser: RequestingUser,
    ): Promise<SeoProfileEntity> {
        await assertClientManageAccess(
            input.clientId,
            requestingUser,
            this.clientRepository,
        );

        const existing = await this.seoProfileRepository.findByClientId(
            input.clientId,
        );
        if (existing) {
            throw new ConflictException(
                new SeoProfileAlreadyExistsError(input.clientId).message,
            );
        }

        const data: CreateSeoProfileData = {
            clientId: input.clientId,
            blogContext: input.blogContext,
            editorialTone: input.editorialTone,
            articlesPerMonth: input.articlesPerMonth,
            publicationDay: input.publicationDay,
            publicationHour: input.publicationHour,
            publicationMin: input.publicationMin,
            timezone: input.timezone,
            ...(input.queueStartDate !== undefined && {
                queueStartDate: new Date(input.queueStartDate),
            }),
        };

        return this.seoProfileRepository.create(data);
    }
}
