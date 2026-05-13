import { Injectable }            from '@nestjs/common';
import { PrismaService }         from '../../../shared/prisma/prisma.service';
import { ARTICLE_REPOSITORY }    from '../domain/article.repository.interface';
import type { IArticleRepository, CreateArticleData, UpdateArticleData } from '../domain/article.repository.interface';
import { ArticleEntity, ArticleStatus } from '../domain/article.entity';
import type { Article }          from '@prisma/client';

@Injectable()
export class PrismaArticleRepository implements IArticleRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toEntity(r: Article): ArticleEntity {
    const e              = new ArticleEntity();
    e.id                 = r.id;
    e.clientId           = r.clientId;
    e.createdByUserId    = r.createdByUserId;
    e.wpPostId           = r.wpPostId;
    e.title              = r.title;
    e.content            = r.content;
    e.metaDescription    = r.metaDescription;
    e.generationPrompt   = r.generationPrompt;
    e.status             = r.status as ArticleStatus;
    e.publishedAt        = r.publishedAt;
    e.createdAt          = r.createdAt;
    e.updatedAt          = r.updatedAt;
    return e;
  }

  async findById(id: string): Promise<ArticleEntity | null> {
    const r = await this.prisma.article.findUnique({ where: { id } });
    return r ? this.toEntity(r) : null;
  }

  async findByClientId(clientId: string): Promise<ArticleEntity[]> {
    const records = await this.prisma.article.findMany({
      where:   { clientId },
      orderBy: { createdAt: 'desc' },
    });
    return records.map(this.toEntity.bind(this));
  }

  async create(data: CreateArticleData): Promise<ArticleEntity> {
    const r = await this.prisma.article.create({ data });
    return this.toEntity(r);
  }

  async update(id: string, data: UpdateArticleData): Promise<ArticleEntity> {
    const r = await this.prisma.article.update({ where: { id }, data });
    return this.toEntity(r);
  }
}
