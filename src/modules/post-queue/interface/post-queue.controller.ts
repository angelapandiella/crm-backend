import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard }          from '../../auth/interface/guards/jwt-auth.guard';
import { RolesGuard }            from '../../auth/interface/guards/roles.guard';
import { Roles }                 from '../../auth/interface/decorators/roles.decorator';
import { CurrentUser }           from '../../auth/interface/decorators/current-user.decorator';
import type { RequestingUser }   from '../../clients/application/client-permission.helper';
import { UserRole }              from '../../users/domain/user.entity';
import { FindQueueSlotsUseCase } from '../application/use-cases/find-queue-slots.use-case';
import { RetrySlotUseCase }      from '../application/use-cases/retry-slot.use-case';
import { GenerationOrchestratorService } from '../application/services/generation-orchestrator.service';
import { PostQueueResponseDto }  from './dto/post-queue-response.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('post-queue')
export class PostQueueController {
  constructor(
    private readonly findQueueSlotsUseCase:      FindQueueSlotsUseCase,
    private readonly retrySlotUseCase:           RetrySlotUseCase,
    private readonly orchestratorService:        GenerationOrchestratorService,
  ) {}

  @Get('client/:clientId')
  async findByClient(
    @Param('clientId') clientId: string,
    @CurrentUser() user: RequestingUser,
  ): Promise<PostQueueResponseDto[]> {
    const slots = await this.findQueueSlotsUseCase.byClientId(clientId, user);
    return slots.map(PostQueueResponseDto.fromEntity);
  }

  @Get(':id')
  async findOne(
    @Param('id') id: string,
    @CurrentUser() user: RequestingUser,
  ): Promise<PostQueueResponseDto> {
    const slot = await this.findQueueSlotsUseCase.byId(id, user);
    return PostQueueResponseDto.fromEntity(slot);
  }

  // Manually retry a FAILED slot — ADMIN only
  @Patch(':id/retry')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async retry(@Param('id') id: string): Promise<{ message: string }> {
    await this.retrySlotUseCase.execute(id);
    return { message: 'Slot reset to PENDING — will be processed on next cron tick' };
  }

  // Manually trigger processing of a specific slot — ADMIN only
  @Post(':id/process')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async processNow(
    @Param('id') id: string,
    @CurrentUser() user: RequestingUser,
  ): Promise<{ message: string }> {
    const slot = await this.findQueueSlotsUseCase.byId(id, user);
    this.orchestratorService.processSlot(slot); // fire-and-forget
    return { message: 'Slot processing triggered' };
  }
}
