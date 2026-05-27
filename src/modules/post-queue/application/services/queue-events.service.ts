import { Injectable } from "@nestjs/common";
import { EventEmitter2, OnEvent } from "@nestjs/event-emitter";
import { Observable, Subject, filter, map } from "rxjs";

export const QUEUE_CHANGED_EVENT = "queue.changed";

export interface QueueChangedPayload {
    clientId: string;
    // Free-form reason useful for the UI to debug or for future fine-grained
    // updates. The current frontend just refetches on any event.
    reason: string;
}

// QueueEventsService is the single place that publishes queue mutations onto
// the @nestjs/event-emitter bus and exposes a per-client Observable<> that the
// SSE controller endpoint pipes to the browser.
//
// Why both an EventEmitter2 and a Subject:
// - EventEmitter2 is the app-wide bus (decoupled emit/listen across modules).
// - The Subject is the multi-subscriber stream that SSE endpoints can `pipe`
//   into RxJS without each subscriber registering a fresh listener on the bus.
// On every bus event we push into the Subject; SSE listeners subscribe to the
// Subject filtered by clientId.
@Injectable()
export class QueueEventsService {
    private readonly subject = new Subject<QueueChangedPayload>();

    constructor(private readonly eventEmitter: EventEmitter2) {}

    emitChanged(clientId: string, reason: string): void {
        this.eventEmitter.emit(QUEUE_CHANGED_EVENT, {
            clientId,
            reason,
        } satisfies QueueChangedPayload);
    }

    @OnEvent(QUEUE_CHANGED_EVENT, { async: true })
    private onChanged(payload: QueueChangedPayload): void {
        this.subject.next(payload);
    }

    // SSE controllers call this to get a stream they can return as an
    // Observable<MessageEvent>. Filters server-side by clientId so each browser
    // only receives events for the client whose queue they're watching.
    streamFor(clientId: string): Observable<{ data: QueueChangedPayload }> {
        return this.subject.asObservable().pipe(
            filter((p) => p.clientId === clientId),
            map((p) => ({ data: p })),
        );
    }
}
