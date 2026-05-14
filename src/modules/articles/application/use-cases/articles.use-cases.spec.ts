import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ApproveArticleUseCase } from './approve-article.use-case';
import { RejectArticleUseCase } from './reject-article.use-case';
import { PromptBuilderService } from './../services/prompt-builder.service';
import { ArticleStatus } from '../../domain/article.entity';
import { ClientPermission } from '../../../clients/domain/user-client.entity';

// ─── shared mocks ─────────────────────────────────────────────────────────────

const mockArticleRepo = {
  findById: jest.fn(),
  update: jest.fn(),
};

const mockClientRepo = {
  findById: jest.fn(),
  findUserClient: jest.fn(),
};

const mockWordpress = {
  createDraft: jest.fn(),
};

const adminUser = { id: 'admin-1', role: 'ADMIN' };
const editorUser = { id: 'editor-1', role: 'EDITOR' };
const ownerMembership = { permission: ClientPermission.OWNER };
const editorMembership = { permission: ClientPermission.EDITOR };

const baseArticle = {
  id: 'article-1',
  clientId: 'client-1',
  createdByUserId: 'admin-1',
  title: 'Test Article',
  content: '<p>Hello</p>',
  metaDescription: 'A test article',
  status: ArticleStatus.REVIEW_PENDING,
  wpPostId: null,
  publishedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const baseClient = {
  id: 'client-1',
  wpUrl: 'https://acme.com',
  wpUser: 'admin',
  wpAppPassword: 'enc:password',
};

beforeEach(() => jest.clearAllMocks());

// ─── ApproveArticleUseCase ────────────────────────────────────────────────────

describe('ApproveArticleUseCase', () => {
  function make() {
    return new ApproveArticleUseCase(mockArticleRepo as any, mockClientRepo as any, mockWordpress as any);
  }

  it('approves and posts a REVIEW_PENDING article', async () => {
    mockArticleRepo.findById.mockResolvedValue(baseArticle);
    mockClientRepo.findById.mockResolvedValue(baseClient);
    mockClientRepo.findUserClient.mockResolvedValue(null); // admin
    mockWordpress.createDraft.mockResolvedValue({ wpPostId: 42 });
    mockArticleRepo.update
      .mockResolvedValueOnce({ ...baseArticle, status: ArticleStatus.APPROVED })
      .mockResolvedValueOnce({ ...baseArticle, status: ArticleStatus.POSTED, wpPostId: 42 });

    const result = await make().execute('article-1', adminUser);
    expect(result.status).toBe(ArticleStatus.POSTED);
    expect(result.wpPostId).toBe(42);
  });

  it('can approve an already APPROVED article (idempotent re-post)', async () => {
    const approvedArticle = { ...baseArticle, status: ArticleStatus.APPROVED };
    mockArticleRepo.findById.mockResolvedValue(approvedArticle);
    mockClientRepo.findById.mockResolvedValue(baseClient);
    mockClientRepo.findUserClient.mockResolvedValue(null);
    mockWordpress.createDraft.mockResolvedValue({ wpPostId: 99 });
    mockArticleRepo.update
      .mockResolvedValueOnce(approvedArticle)
      .mockResolvedValueOnce({ ...approvedArticle, status: ArticleStatus.POSTED, wpPostId: 99 });

    const result = await make().execute('article-1', adminUser);
    expect(result.status).toBe(ArticleStatus.POSTED);
  });

  it('throws NotFoundException when article not found', async () => {
    mockArticleRepo.findById.mockResolvedValue(null);
    await expect(make().execute('missing', adminUser)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws BadRequestException for non-approvable statuses', async () => {
    for (const status of [ArticleStatus.DRAFT, ArticleStatus.GENERATING, ArticleStatus.POSTED, ArticleStatus.FAILED, ArticleStatus.REJECTED]) {
      mockArticleRepo.findById.mockResolvedValue({ ...baseArticle, status });
      await expect(make().execute('article-1', adminUser)).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('throws NotFoundException when associated client not found', async () => {
    mockArticleRepo.findById.mockResolvedValue(baseArticle);
    mockClientRepo.findById.mockResolvedValue(null);
    await expect(make().execute('article-1', adminUser)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws ForbiddenException for editor without manage permission', async () => {
    mockArticleRepo.findById.mockResolvedValue(baseArticle);
    mockClientRepo.findById.mockResolvedValue(baseClient);
    mockClientRepo.findUserClient.mockResolvedValue(editorMembership);
    await expect(make().execute('article-1', editorUser)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('owner can approve an article', async () => {
    mockArticleRepo.findById.mockResolvedValue(baseArticle);
    mockClientRepo.findById.mockResolvedValue(baseClient);
    mockClientRepo.findUserClient.mockResolvedValue(ownerMembership);
    mockWordpress.createDraft.mockResolvedValue({ wpPostId: 7 });
    mockArticleRepo.update
      .mockResolvedValueOnce({ ...baseArticle, status: ArticleStatus.APPROVED })
      .mockResolvedValueOnce({ ...baseArticle, status: ArticleStatus.POSTED, wpPostId: 7 });

    const result = await make().execute('article-1', editorUser);
    expect(result.status).toBe(ArticleStatus.POSTED);
  });

  it('posts to WordPress with correct client credentials', async () => {
    mockArticleRepo.findById.mockResolvedValue(baseArticle);
    mockClientRepo.findById.mockResolvedValue(baseClient);
    mockClientRepo.findUserClient.mockResolvedValue(null);
    mockWordpress.createDraft.mockResolvedValue({ wpPostId: 1 });
    mockArticleRepo.update.mockResolvedValue({ ...baseArticle, status: ArticleStatus.POSTED });

    await make().execute('article-1', adminUser);

    expect(mockWordpress.createDraft).toHaveBeenCalledWith(
      { wpUrl: 'https://acme.com', wpUser: 'admin', wpAppPassword: 'enc:password' },
      expect.any(Object),
    );
  });
});

// ─── RejectArticleUseCase ─────────────────────────────────────────────────────

describe('RejectArticleUseCase', () => {
  function make() {
    return new RejectArticleUseCase(mockArticleRepo as any, mockClientRepo as any);
  }

  it('rejects a REVIEW_PENDING article', async () => {
    mockArticleRepo.findById.mockResolvedValue(baseArticle);
    mockClientRepo.findById.mockResolvedValue(baseClient);
    mockClientRepo.findUserClient.mockResolvedValue(null);
    mockArticleRepo.update.mockResolvedValue({ ...baseArticle, status: ArticleStatus.REJECTED });

    const result = await make().execute('article-1', adminUser);
    expect(result.status).toBe(ArticleStatus.REJECTED);
    expect(mockArticleRepo.update).toHaveBeenCalledWith('article-1', { status: ArticleStatus.REJECTED });
  });

  it('can reject an APPROVED article', async () => {
    mockArticleRepo.findById.mockResolvedValue({ ...baseArticle, status: ArticleStatus.APPROVED });
    mockClientRepo.findById.mockResolvedValue(baseClient);
    mockClientRepo.findUserClient.mockResolvedValue(null);
    mockArticleRepo.update.mockResolvedValue({ ...baseArticle, status: ArticleStatus.REJECTED });

    const result = await make().execute('article-1', adminUser);
    expect(result.status).toBe(ArticleStatus.REJECTED);
  });

  it('throws NotFoundException when article not found', async () => {
    mockArticleRepo.findById.mockResolvedValue(null);
    await expect(make().execute('missing', adminUser)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws BadRequestException for non-rejectable statuses', async () => {
    for (const status of [ArticleStatus.DRAFT, ArticleStatus.GENERATING, ArticleStatus.POSTED, ArticleStatus.FAILED, ArticleStatus.REJECTED]) {
      mockArticleRepo.findById.mockResolvedValue({ ...baseArticle, status });
      await expect(make().execute('article-1', adminUser)).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('throws ForbiddenException for editor without manage permission', async () => {
    mockArticleRepo.findById.mockResolvedValue(baseArticle);
    mockClientRepo.findById.mockResolvedValue(baseClient);
    mockClientRepo.findUserClient.mockResolvedValue(editorMembership);
    await expect(make().execute('article-1', editorUser)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('owner can reject an article', async () => {
    mockArticleRepo.findById.mockResolvedValue(baseArticle);
    mockClientRepo.findById.mockResolvedValue(baseClient);
    mockClientRepo.findUserClient.mockResolvedValue(ownerMembership);
    mockArticleRepo.update.mockResolvedValue({ ...baseArticle, status: ArticleStatus.REJECTED });

    const result = await make().execute('article-1', editorUser);
    expect(result.status).toBe(ArticleStatus.REJECTED);
  });

  it('throws NotFoundException when associated client not found', async () => {
    mockArticleRepo.findById.mockResolvedValue(baseArticle);
    mockClientRepo.findById.mockResolvedValue(null);
    await expect(make().execute('article-1', adminUser)).rejects.toBeInstanceOf(NotFoundException);
  });
});

// ─── PromptBuilderService ─────────────────────────────────────────────────────

describe('PromptBuilderService', () => {
  let service: PromptBuilderService;
  beforeEach(() => { service = new PromptBuilderService(); });

  it('includes blog context and editorial tone in the prompt', () => {
    const prompt = service.build({ blogContext: 'Tech blog', editorialTone: 'Casual', keyword: 'SEO' });
    expect(prompt).toContain('Tech blog');
    expect(prompt).toContain('Casual');
  });

  it('includes primary keyword in the prompt', () => {
    const prompt = service.build({ blogContext: 'B', editorialTone: 'T', keyword: 'my-keyword' });
    expect(prompt).toContain('my-keyword');
  });

  it('includes secondary keywords when provided', () => {
    const prompt = service.build({
      blogContext: 'B', editorialTone: 'T', keyword: 'primary',
      secondaryKeywords: ['secondary-1', 'secondary-2'],
    });
    expect(prompt).toContain('secondary-1');
    expect(prompt).toContain('secondary-2');
    expect(prompt).toContain('SECONDARY KEYWORDS');
  });

  it('omits secondary keyword block when empty', () => {
    const prompt = service.build({ blogContext: 'B', editorialTone: 'T', keyword: 'kw', secondaryKeywords: [] });
    expect(prompt).not.toContain('SECONDARY KEYWORDS');
  });

  it('omits secondary keyword block when not provided', () => {
    const prompt = service.build({ blogContext: 'B', editorialTone: 'T', keyword: 'kw' });
    expect(prompt).not.toContain('SECONDARY KEYWORDS');
  });

  it('requests JSON-only response format', () => {
    const prompt = service.build({ blogContext: 'B', editorialTone: 'T', keyword: 'kw' });
    expect(prompt).toContain('valid JSON object');
  });

  it('enforces minimum 800 words instruction', () => {
    const prompt = service.build({ blogContext: 'B', editorialTone: 'T', keyword: 'kw' });
    expect(prompt).toContain('800 words');
  });

  it('returns a non-empty trimmed string', () => {
    const prompt = service.build({ blogContext: 'B', editorialTone: 'T', keyword: 'kw' });
    expect(prompt.trim()).toBe(prompt);
    expect(prompt.length).toBeGreaterThan(100);
  });
});
