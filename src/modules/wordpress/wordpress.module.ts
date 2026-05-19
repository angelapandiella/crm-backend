import { Module } from "@nestjs/common";
import { WordPressApiService } from "./infrastructure/wordpress-api.service";

@Module({
    providers: [WordPressApiService],
    exports: [WordPressApiService],
})
export class WordpressModule {}
