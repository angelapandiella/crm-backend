import { ArticleEntity, ArticleStatus } from '../../domain/article.entity';

export class ArticleResponseDto {
  id:               string;
  clientId:         string;
  createdByUserId:  string;
  wpPostId:         number | null;
  title:            string;
  content:          string | null;
  metaDescription:  string | null;
  status:           ArticleStatus;
  publishedAt:      Date | null;
  createdAt:        Date;
  updatedAt:        Date;

  static fromEntity(e: ArticleEntity): ArticleResponseDto {
    const dto              = new ArticleResponseDto();
    dto.id                 = e.id;
    dto.clientId           = e.clientId;
    dto.createdByUserId    = e.createdByUserId;
    dto.wpPostId           = e.wpPostId;
    dto.title              = e.title;
    dto.content            = e.content;
    dto.metaDescription    = e.metaDescription;
    dto.status             = e.status;
    dto.publishedAt        = e.publishedAt;
    dto.createdAt          = e.createdAt;
    dto.updatedAt          = e.updatedAt;
    return dto;
  }
}
