import { PostQueueEntity, QueueStatus } from '../../domain/post-queue.entity';

export class PostQueueResponseDto {
  id:            string;
  seoProfileId:  string;
  keywordId:     string | null;
  scheduledDate: Date;
  status:        QueueStatus;
  attemptCount:  number;
  errorLog:      string | null;
  articleId:     string | null;
  createdAt:     Date;
  updatedAt:     Date;

  static fromEntity(e: PostQueueEntity): PostQueueResponseDto {
    const dto          = new PostQueueResponseDto();
    dto.id             = e.id;
    dto.seoProfileId   = e.seoProfileId;
    dto.keywordId      = e.keywordId;
    dto.scheduledDate  = e.scheduledDate;
    dto.status         = e.status;
    dto.attemptCount   = e.attemptCount;
    dto.errorLog       = e.errorLog;
    dto.articleId      = e.articleId;
    dto.createdAt      = e.createdAt;
    dto.updatedAt      = e.updatedAt;
    return dto;
  }
}
