export enum ArticleStatus {
  DRAFT          = 'DRAFT',
  GENERATING     = 'GENERATING',
  REVIEW_PENDING = 'REVIEW_PENDING',
  APPROVED       = 'APPROVED',
  POSTED         = 'POSTED',
  FAILED         = 'FAILED',
  REJECTED       = 'REJECTED',
}

export class ArticleEntity {
  id:               string;
  clientId:         string;
  createdByUserId:  string;
  wpPostId:         number | null;
  title:            string;
  content:          string | null;
  metaDescription:  string | null;
  generationPrompt: string | null;
  status:           ArticleStatus;
  publishedAt:      Date | null;
  createdAt:        Date;
  updatedAt:        Date;
}
