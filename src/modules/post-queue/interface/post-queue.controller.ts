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
    UseGuards,
} from "@nestjs/common";
import { JwtAuthGuard } from "../../auth/interface/guards/jwt-auth.guard";
import { RolesGuard } from "../../auth/interface/guards/roles.guard";
import { Roles } from "../../auth/interface/decorators/roles.decorator";
import { CurrentUser } from "../../auth/interface/decorators/current-user.decorator";
import type { RequestingUser } from "../../clients/application/client-permission.helper";
import { UserRole } from "../../users/domain/user.entity";
import { FindQueueSlotsUseCase } from "../application/use-cases/find-queue-slots.use-case";
import { RetrySlotUseCase } from "../application/use-cases/retry-slot.use-case";
import { ClearQueueSlotsUseCase } from "../application/use-cases/clear-queue-slots.use-case";
import { GenerateQueueForClientUseCase } from "../application/use-cases/generate-queue-for-client.use-case";
import { GenerationOrchestratorService } from "../application/services/generation-orchestrator.service";
import { PostQueueResponseDto } from "./dto/post-queue-response.dto";
import { ClearQueueDto } from "./dto/clear-queue.dto";

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("post-queue")
export class PostQueueController {
    constructor(
        private readonly findQueueSlotsUseCase: FindQueueSlotsUseCase,
        private readonly retrySlotUseCase: RetrySlotUseCase,
        private readonly clearQueueSlotsUseCase: ClearQueueSlotsUseCase,
        private readonly generateQueueForClientUseCase: GenerateQueueForClientUseCase,
        private readonly orchestratorService: GenerationOrchestratorService,
    ) {}

    @Get("client/:clientId")
    async findByClient(
        @Param("clientId") clientId: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<PostQueueResponseDto[]> {
        const slots = await this.findQueueSlotsUseCase.byClientId(
            clientId,
            user,
        );
        return slots.map(PostQueueResponseDto.fromEntity);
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

    // Manually retry a FAILED slot — ADMIN only
    @Patch(":id/retry")
    @Roles(UserRole.ADMIN)
    @HttpCode(HttpStatus.OK)
    async retry(@Param("id") id: string): Promise<{ message: string }> {
        await this.retrySlotUseCase.execute(id);
        return {
            message:
                "Slot reset to PENDING — will be processed on next cron tick",
        };
    }

    // Manually trigger processing of a specific slot — ADMIN only
    @Post(":id/process")
    @Roles(UserRole.ADMIN)
    @HttpCode(HttpStatus.OK)
    async processNow(
        @Param("id") id: string,
        @CurrentUser() user: RequestingUser,
    ): Promise<{ message: string }> {
        const slot = await this.findQueueSlotsUseCase.byId(id, user);
        this.orchestratorService.processSlot(slot); // fire-and-forget
        return { message: "Slot processing triggered" };
    }
}
