import { Module }                    from '@nestjs/common';
import { SEO_PROFILE_REPOSITORY }    from '../domain/seo-profile.repository.interface';
import { PrismaSeoProfileRepository } from './prisma-seo-profile.repository';
import { ClientsModule }             from '../../clients/infrastructure/clients.module';
import { CreateSeoProfileUseCase }   from '../application/use-cases/create-seo-profile.use-case';
import { FindSeoProfileUseCase }     from '../application/use-cases/find-seo-profile.use-case';
import { UpdateSeoProfileUseCase }   from '../application/use-cases/update-seo-profile.use-case';
import { CreateKeywordUseCase }      from '../application/use-cases/create-keyword.use-case';
import { UpdateKeywordUseCase }      from '../application/use-cases/update-keyword.use-case';
import { ToggleKeywordUseCase }      from '../application/use-cases/toggle-keyword.use-case';
import { SeoProfilesController }     from '../interface/seo-profiles.controller';

@Module({
  imports: [
    ClientsModule, // exposes CLIENT_REPOSITORY for permission checks
  ],
  controllers: [SeoProfilesController],
  providers: [
    { provide: SEO_PROFILE_REPOSITORY, useClass: PrismaSeoProfileRepository },
    CreateSeoProfileUseCase,
    FindSeoProfileUseCase,
    UpdateSeoProfileUseCase,
    CreateKeywordUseCase,
    UpdateKeywordUseCase,
    ToggleKeywordUseCase,
  ],
  exports: [SEO_PROFILE_REPOSITORY, FindSeoProfileUseCase],
})
export class SeoProfilesModule {}
