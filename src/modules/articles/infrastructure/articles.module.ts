import { Module }                from '@nestjs/common';
import { ARTICLE_REPOSITORY }    from '../domain/article.repository.interface';
import { PrismaArticleRepository } from './prisma-article.repository';
import { ClientsModule }         from '../../clients/infrastructure/clients.module';
import { GeminiService }         from './gemini.service';
import { WordPressApiService }   from './wordpress-api.service';
import { PromptBuilderService }  from '../application/services/prompt-builder.service';
import { FindArticleUseCase }    from '../application/use-cases/find-article.use-case';
import { ApproveArticleUseCase } from '../application/use-cases/approve-article.use-case';
import { RejectArticleUseCase }  from '../application/use-cases/reject-article.use-case';
import { ArticlesController }    from '../interface/articles.controller';

@Module({
  imports: [ClientsModule],
  controllers: [ArticlesController],
  providers: [
    { provide: ARTICLE_REPOSITORY, useClass: PrismaArticleRepository },
    GeminiService,
    WordPressApiService,
    PromptBuilderService,
    FindArticleUseCase,
    ApproveArticleUseCase,
    RejectArticleUseCase,
  ],
  // Exported so PostQueueModule can inject them into the orchestrator
  exports: [
    ARTICLE_REPOSITORY,
    GeminiService,
    WordPressApiService,
    PromptBuilderService,
    FindArticleUseCase,
    ApproveArticleUseCase,
    RejectArticleUseCase,
  ],
})
export class ArticlesModule {}
