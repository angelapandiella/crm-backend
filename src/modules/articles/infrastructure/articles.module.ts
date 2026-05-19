import { Module } from "@nestjs/common";
import { ARTICLE_REPOSITORY } from "../domain/article.repository.interface";
import { PrismaArticleRepository } from "./prisma-article.repository";
import { ClientsModule } from "../../clients/infrastructure/clients.module";
import { WordpressModule } from "../../wordpress/wordpress.module";
import { GeminiService } from "./gemini.service";
import { PromptBuilderService } from "../application/services/prompt-builder.service";
import { FindArticleUseCase } from "../application/use-cases/find-article.use-case";
import { ApproveArticleUseCase } from "../application/use-cases/approve-article.use-case";
import { RejectArticleUseCase } from "../application/use-cases/reject-article.use-case";
import { UpdateArticleUseCase } from "../application/use-cases/update-article.use-case";
import { ArticlesController } from "../interface/articles.controller";

@Module({
    imports: [ClientsModule, WordpressModule],
    controllers: [ArticlesController],
    providers: [
        { provide: ARTICLE_REPOSITORY, useClass: PrismaArticleRepository },
        GeminiService,
        PromptBuilderService,
        FindArticleUseCase,
        ApproveArticleUseCase,
        RejectArticleUseCase,
        UpdateArticleUseCase,
    ],
    // Exported so PostQueueModule can inject them into the orchestrator
    exports: [
        ARTICLE_REPOSITORY,
        GeminiService,
        PromptBuilderService,
        FindArticleUseCase,
        ApproveArticleUseCase,
        RejectArticleUseCase,
        WordpressModule,
    ],
})
export class ArticlesModule {}
