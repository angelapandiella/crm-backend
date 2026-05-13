import { Inject, Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { SEO_PROFILE_REPOSITORY } from '../../domain/seo-profile.repository.interface';
import type { ISeoProfileRepository } from '../../domain/seo-profile.repository.interface';
import { CLIENT_REPOSITORY } from '../../../clients/domain/client.repository.interface';
import type { IClientRepository } from '../../../clients/domain/client.repository.interface';
import { SeoKeywordEntity, KeywordPriority } from '../../domain/seo-keyword.entity';
import { SeoProfileNotFoundError, KeywordAlreadyExistsError } from '../../domain/seo-profile.errors';
import { assertClientManageAccess } from '../seo-profile-access.helper';
import type { RequestingUser } from '../../../clients/application/client-permission.helper';
import { GenerateQueueSlotsUseCase } from '../../../post-queue/application/use-cases/generate-queue-slots.use-case'; // ← added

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
    private readonly generateQueueSlotsUseCase: GenerateQueueSlotsUseCase, // ← added
  ) { }

  async execute(input: CreateKeywordInput, requestingUser: RequestingUser): Promise<SeoKeywordEntity> {
    await assertClientManageAccess(input.clientId, requestingUser, this.clientRepository);

    const profile = await this.seoProfileRepository.findByClientId(input.clientId);
    if (!profile) throw new NotFoundException(new SeoProfileNotFoundError(input.clientId).message);

    const normalised = input.keyword.trim().toLowerCase();

    const existing = await this.seoProfileRepository.findKeywordByText(profile.id, normalised);
    if (existing) throw new ConflictException(new KeywordAlreadyExistsError(normalised).message);

    const keyword = await this.seoProfileRepository.createKeyword({
      profileId: profile.id,
      keyword: normalised,
      priority: input.priority ?? KeywordPriority.LOW,
    });

    const allActiveKeywords = await this.seoProfileRepository.findKeywordsByProfileId(profile.id);
    const activeKeywords = allActiveKeywords.filter(k => k.isActive);

    await this.generateQueueSlotsUseCase.execute({
      profileId: profile.id,
      articlesPerMonth: profile.articlesPerMonth,
      publicationDay: profile.publicationDay,
      publicationHour: profile.publicationHour,
      publicationMin: profile.publicationMin,
      timezone: profile.timezone,
      keywords: activeKeywords.map(k => ({
        id: k.id,
        keyword: k.keyword,
        priority: k.priority,
      })),
    });

    return keyword;
  }
}