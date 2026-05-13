export enum QueueStatus {
  PENDING    = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED  = 'COMPLETED',
  FAILED     = 'FAILED',
  CANCELLED  = 'CANCELLED',
}

export class PostQueueEntity {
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
}
