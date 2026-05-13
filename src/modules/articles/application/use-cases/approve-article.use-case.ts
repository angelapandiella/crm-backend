import { Inject, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { ARTICLE_REPOSITORY }    from '../../domain/article.repository.interface';
import type { IArticleRepository } from '../../domain/article.repository.interface';
import { CLIENT_REPOSITORY }     from '../../../clients/domain/client.repository.interface';
import type { IClientRepository } from '../../../clients/domain/client.repository.interface';
import { ArticleEntity, ArticleStatus } from '../../domain/article.entity';
import { ArticleNotFoundError, ArticleNotApprovableError } from '../../domain/article.errors';
import { assertCanManage }       from '../../../clients/application/client-permission.helper';
import type { RequestingUser }   from '../../../clients/application/client-permission.helper';
import { WordPressApiService }   from '../../infrastructure/wordpress-api.service';

const APPROVABLE_STATUSES = [ArticleStatus.REVIEW_PENDING, ArticleStatus.APPROVED];

@Injectable()
export class ApproveArticleUseCase {
  constructor(
    @Inject(ARTICLE_REPOSITORY)
    private readonly articleRepository: IArticleRepository,
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: IClientRepository,
    private readonly wordpressService: WordPressApiService,
  ) {}

  async execute(articleId: string, requestingUser: RequestingUser): Promise<ArticleEntity> {
    const article = await this.articleRepository.findById(articleId);
    if (!article) throw new NotFoundException(new ArticleNotFoundError(articleId).message);

    if (!APPROVABLE_STATUSES.includes(article.status)) {
      throw new BadRequestException(new ArticleNotApprovableError(article.status).message);
    }

    const client = await this.clientRepository.findById(article.clientId);
    if (!client) throw new NotFoundException(`Client not found for article ${articleId}`);

    const membership = await this.clientRepository.findUserClient(requestingUser.id, client.id);
    assertCanManage(requestingUser, membership?.permission ?? null);

    // Mark as APPROVED first
    await this.articleRepository.update(articleId, { status: ArticleStatus.APPROVED });

    // Post to WordPress as draft
    const wpResult = await this.wordpressService.createDraft(
      {
        wpUrl:         client.wpUrl,
        wpUser:        client.wpUser,
        wpAppPassword: client.wpAppPassword,
      },
      {
        title:   article.title,
        content: article.content ?? '',
        excerpt: article.metaDescription ?? '',
      },
    );

    // Update article with WP post ID and POSTED status
    return this.articleRepository.update(articleId, {
      status:      ArticleStatus.POSTED,
      wpPostId:    wpResult.wpPostId,
      publishedAt: new Date(),
    });
  }
}
