import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { CLIENT_REPOSITORY } from "../../../clients/domain/client.repository.interface";
import type { IClientRepository } from "../../../clients/domain/client.repository.interface";
import { SEO_PROFILE_REPOSITORY } from "../../../seo-profiles/domain/seo-profile.repository.interface";
import type { ISeoProfileRepository } from "../../../seo-profiles/domain/seo-profile.repository.interface";
import { ClientNotFoundError } from "../../../clients/domain/client.errors";
import { SeoProfileNotFoundError } from "../../../seo-profiles/domain/seo-profile.errors";
import { assertCanManage } from "../../../clients/application/client-permission.helper";
import type { RequestingUser } from "../../../clients/application/client-permission.helper";
import {
    GenerateQueueSlotsUseCase,
    GenerateQueueSlotsResult,
} from "./generate-queue-slots.use-case";
import { QueueEventsService } from "../services/queue-events.service";

@Injectable()
export class GenerateQueueForClientUseCase {
    constructor(
        @Inject(CLIENT_REPOSITORY)
        private readonly clientRepository: IClientRepository,
        @Inject(SEO_PROFILE_REPOSITORY)
        private readonly seoProfileRepository: ISeoProfileRepository,
        private readonly generateQueueSlotsUseCase: GenerateQueueSlotsUseCase,
        private readonly queueEvents: QueueEventsService,
    ) {}

    async execute(
        clientId: string,
        requestingUser: RequestingUser,
    ): Promise<GenerateQueueSlotsResult> {
        const client = await this.clientRepository.findById(clientId);
        if (!client)
            throw new NotFoundException(
                new ClientNotFoundError(clientId).message,
            );

        const membership = await this.clientRepository.findUserClient(
            requestingUser.id,
            clientId,
        );
        assertCanManage(requestingUser, membership?.permission ?? null);

        const profile =
            await this.seoProfileRepository.findByClientId(clientId);
        if (!profile)
            throw new NotFoundException(
                new SeoProfileNotFoundError(clientId).message,
            );

        const keywords =
            await this.seoProfileRepository.findKeywordsByProfileId(profile.id);
        const activeKeywords = keywords.filter((k) => k.isActive);

        const result = await this.generateQueueSlotsUseCase.execute({
            profileId: profile.id,
            articlesPerMonth: profile.articlesPerMonth,
            publicationDay: profile.publicationDay,
            publicationHour: profile.publicationHour,
            publicationMin: profile.publicationMin,
            timezone: profile.timezone,
            startDate: profile.queueStartDate,
            keywords: activeKeywords.map((k) => ({
                id: k.id,
                keyword: k.keyword,
                priority: k.priority,
            })),
        });

        await this.seoProfileRepository.touchLastQueueRegeneration(
            profile.id,
            new Date(),
        );

        // Consume the one-shot anchor: once real slots land, later regenerations
        // roll forward from publicationDay as usual.
        if (result.created > 0) {
            if (profile.queueStartDate) {
                await this.seoProfileRepository.clearQueueStartDate(profile.id);
            }
            this.queueEvents.emitChanged(clientId, "queue.generated");
        }

        return result;
    }
}
