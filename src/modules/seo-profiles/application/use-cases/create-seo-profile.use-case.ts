import { Inject, Injectable, ConflictException } from '@nestjs/common';
import { SEO_PROFILE_REPOSITORY } from '../../domain/seo-profile.repository.interface';
import type { ISeoProfileRepository, CreateSeoProfileData } from '../../domain/seo-profile.repository.interface';
import { CLIENT_REPOSITORY } from '../../../clients/domain/client.repository.interface';
import type { IClientRepository } from '../../../clients/domain/client.repository.interface';
import { SeoProfileEntity } from '../../domain/seo-profile.entity';
import { SeoProfileAlreadyExistsError } from '../../domain/seo-profile.errors';
import { assertClientManageAccess } from '../seo-profile-access.helper';
import type { RequestingUser } from '../../../clients/application/client-permission.helper';
import { GenerateQueueSlotsUseCase } from '../../../post-queue/application/use-cases/generate-queue-slots.use-case'; // ← added

export interface CreateSeoProfileInput {
  clientId: string;
  blogContext: string;
  editorialTone: string;
  articlesPerMonth: number;
  publicationDay: number;
  publicationHour: number;
  publicationMin: number;
  timezone: string;
}

@Injectable()
export class CreateSeoProfileUseCase {
  constructor(
    @Inject(SEO_PROFILE_REPOSITORY)
    private readonly seoProfileRepository: ISeoProfileRepository,
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: IClientRepository,
    private readonly generateQueueSlotsUseCase: GenerateQueueSlotsUseCase,
  ) { }

  async execute(input: CreateSeoProfileInput, requestingUser: RequestingUser): Promise<SeoProfileEntity> {
    await assertClientManageAccess(input.clientId, requestingUser, this.clientRepository);

    const existing = await this.seoProfileRepository.findByClientId(input.clientId);
    if (existing) {
      throw new ConflictException(new SeoProfileAlreadyExistsError(input.clientId).message);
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
    };

    const profile = await this.seoProfileRepository.create(data);

    await this.generateQueueSlotsUseCase.execute({
      profileId: profile.id,
      articlesPerMonth: profile.articlesPerMonth,
      publicationDay: profile.publicationDay,
      publicationHour: profile.publicationHour,
      publicationMin: profile.publicationMin,
      timezone: profile.timezone,
      keywords: [],
    });

    return profile;
  }
}