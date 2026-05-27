import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { PrismaModule } from "@shared/prisma/prisma.module";
import { UsersModule } from "@modules/users/infrastructure/users.module";
import { AuthModule } from "@modules/auth/infrastructure/auth.module";
import { CryptoModule } from "@shared/crypto/crypto.module";
import { ClientsModule } from "@modules/clients/infrastructure/clients.module";
import { SeoProfilesModule } from "@modules/seo-profiles/infrastructure/seo-profiles.module";
import { HealthModule } from "@modules/health/health.module";
import { WordpressModule } from "@modules/wordpress/wordpress.module";
import { ArticlesModule } from "@modules/articles/infrastructure/articles.module";
import { PostQueueModule } from "@modules/post-queue/infrastructure/post-queue.module";
import { ScheduleModule } from "@nestjs/schedule";
import { EventEmitterModule } from "@nestjs/event-emitter";

@Module({
    imports: [
        ConfigModule.forRoot({ isGlobal: true, envFilePath: ".env" }),
        ScheduleModule.forRoot(),
        EventEmitterModule.forRoot(),
        PrismaModule,
        CryptoModule,
        UsersModule,
        AuthModule,
        WordpressModule,
        ClientsModule,
        SeoProfilesModule,
        ArticlesModule,
        PostQueueModule,
        HealthModule,
    ],
})
export class AppModule {}
