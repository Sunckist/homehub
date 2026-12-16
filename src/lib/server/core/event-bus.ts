import { randomUUID } from 'node:crypto';
import type { HubEvent, HubEventInput } from '$lib/shared/types';

export type EventHandler<T extends HubEvent = HubEvent> = (event: T) => void | Promise<void>;

export interface EventBusOptions {
  maxHistory?: number;
  onError?: (error: unknown, event: HubEvent) => void;
}

export class EventBus {
  private readonly typedListeners = new Map<HubEvent['type'], Set<EventHandler<any>>>();
  private readonly wildcardListeners = new Set<EventHandler<HubEvent>>();
  private readonly history: HubEvent[] = [];
  private readonly pending = new Set<Promise<void>>();
  private readonly maxHistory: number;
  private readonly onError: (error: unknown, event: HubEvent) => void;

  constructor(options: EventBusOptions = {}) {
    this.maxHistory = options.maxHistory ?? 100;
    this.onError =
      options.onError ??
      ((error, event) => {
        console.error(`[EventBus] Listener failed for event ${event.type}:`, error);
      });
  }

  on<TType extends HubEvent['type']>(
    type: TType,
    handler: EventHandler<Extract<HubEvent, { type: TType }>>
  ): () => void {
    let listeners = this.typedListeners.get(type);
    if (!listeners) {
      listeners = new Set();
      this.typedListeners.set(type, listeners);
    }
    listeners.add(handler);
    return () => {
      listeners?.delete(handler);
      if (listeners && listeners.size === 0) {
        this.typedListeners.delete(type);
      }
    };
  }

  onAny(handler: EventHandler<HubEvent>): () => void {
    this.wildcardListeners.add(handler);
    return () => {
      this.wildcardListeners.delete(handler);
    };
  }

  emit(input: HubEventInput): HubEvent {
    const event: HubEvent = {
      ...input,
      id: randomUUID(),
      timestamp: new Date().toISOString()
    } as HubEvent;

    if (this.maxHistory > 0) {
      this.history.push(event);
      if (this.history.length > this.maxHistory) {
        this.history.shift();
      }
    }

    const listeners: EventHandler<any>[] = [
      ...(this.typedListeners.get(event.type) ?? []),
      ...this.wildcardListeners
    ];

    for (const listener of listeners) {
      this.invokeListener(listener, event);
    }

    return event;
  }

  getRecentEvents(limit = this.maxHistory): HubEvent[] {
    if (limit <= 0) return [];
    return this.history.slice(-limit);
  }

  async waitForIdle(): Promise<void> {
    while (this.pending.size > 0) {
      await Promise.all([...this.pending]);
    }
  }

  private invokeListener(listener: EventHandler<any>, event: HubEvent): void {
    try {
      const result = listener(event);
      if (result && typeof (result as Promise<void>).then === 'function') {
        const tracked = (result as Promise<void>)
          .catch((error) => {
            this.onError(error, event);
          })
          .finally(() => {
            this.pending.delete(tracked);
          });
        this.pending.add(tracked);
      }
    } catch (error) {
      this.onError(error, event);
    }
  }
}
