import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    Patch,
    Post,
    Query,
    Sse,
    UseGuards,
} from "@nestjs/common";
import type { Observable } from "rxjs";
import { PaginatedResponseDto, resolvePagination } from "@shared/pagination";
import { JwtAuthGuard } from "../../auth/interface/guards/jwt-auth.guard";
import { CurrentUser } from "../../auth/interface/decorators/current-user.decorator";
import type { RequestingUser } from "../../clients/application/client-permission.helper";
import { FindQueueSlotsUseCase } from "../application/use-cases/find-queue-slots.use-case";
import { RetrySlotUseCase } from "../application/use-cases/retry-slot.use-case";
import { ClearQueueSlotsUseCase } from "../application/use-cases/clear-queue-slots.use-case";
import { GenerateQueueForClientUseCase } from "../application/use-cases/generate-queue-for-client.use-case";
import { ProcessSlotManuallyUseCase } from "../application/use-cases/process-slot-manually.use-case";
import {
    QueueChangedPayload,
    QueueEventsService,
} from "../application/services/queue-events.service";
import { PostQueueResponseDto } from "./dto/post-queue-response.dto";
import { ClearQueueDto } from "./dto/clear-queue.dto";
import { PostQueueQueryDto } from "./dto/post-queue-query.dto";

@UseGuards(JwtAuthGuard)
@Controller("post-queue")
export class PostQueueController {
    constructor(
        private readonly findQueueSlotsUseCase: FindQueueSlotsUseCase,
        private readonly retrySlotUseCase: RetrySlotUseCase,
        private readonly clearQueueSlotsUseCase: ClearQueueSlotsUseCase,
        private readonly generateQueueForClientUseCase: GenerateQueueForClientUseCase,
        private readonly processSlotManuallyUseCase: ProcessSlotManuallyUseCase,
        private readonly queueEvents: QueueEventsService,
    ) {}

    // SSE stream of queue mutations for a given client. The controller does the
    // permission check up-front (Assigned + ADMIN); on subscribe we hand off to
    // the QueueEventsService observable filtered by clientId. Declared before
    // the parameterised `:id` routes so Express doesn't treat "events" as an ID.
    @Sse("client/:clientId/events")
    async streamEvents(
        @Param("clientId") clientId: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<Observable<{ data: QueueChangedPayload }>> {
        await this.findQueueSlotsUseCase.assertCanRead(clientId, user);
        return this.queueEvents.streamFor(clientId);
    }

    @Get("client/:clientId")
    async findByClient(
        @Param("clientId") clientId: string,
        @CurrentUser() user: RequestingUser,
        @Query() query: PostQueueQueryDto,
    ): Promise<PaginatedResponseDto<PostQueueResponseDto>> {
        const pagination = resolvePagination(query);
        const result = await this.findQueueSlotsUseCase.byClientId(
            clientId,
            user,
            pagination,
            { statuses: query.status, q: query.q },
        );
        return PaginatedResponseDto.from(
            result,
            pagination.page,
            pagination.pageSize,
            PostQueueResponseDto.fromEntity,
        );
    }

    // Generate queue slots from the client's SEO profile + active keywords — OWNER+ADMIN
    @Post("client/:clientId/generate")
    @HttpCode(HttpStatus.OK)
    async generateForClient(
        @Param("clientId") clientId: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<{ created: number; skipped: number }> {
        return this.generateQueueForClientUseCase.execute(clientId, user);
    }

    // Clear pending/failed/cancelled slots for a client — OWNER+ADMIN. Never touches PROCESSING or COMPLETED.
    @Delete("client/:clientId")
    @HttpCode(HttpStatus.OK)
    async clearForClient(
        @Param("clientId") clientId: string,
        @Body() dto: ClearQueueDto,
        @CurrentUser() user: RequestingUser,
    ): Promise<{ deleted: number }> {
        return this.clearQueueSlotsUseCase.execute(
            { clientId, statuses: dto.statuses },
            user,
        );
    }

    @Get(":id")
    async findOne(
        @Param("id") id: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<PostQueueResponseDto> {
        const slot = await this.findQueueSlotsUseCase.byId(id, user);
        return PostQueueResponseDto.fromEntity(slot);
    }

    // Manually retry a FAILED slot — OWNER + ADMIN
    @Patch(":id/retry")
    @HttpCode(HttpStatus.OK)
    async retry(
        @Param("id") id: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<{ message: string }> {
        await this.retrySlotUseCase.execute(id, user);
        return {
            message:
                "Slot reset to PENDING — will be processed on next cron tick",
        };
    }

    // Manually trigger processing of a specific slot — OWNER + ADMIN. Fire-and-forget.
    @Post(":id/process")
    @HttpCode(HttpStatus.OK)
    async processNow(
        @Param("id") id: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<{ message: string }> {
        await this.processSlotManuallyUseCase.execute(id, user);
        return { message: "Slot processing triggered" };
    }
}
