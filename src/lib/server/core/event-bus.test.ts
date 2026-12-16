import { describe, expect, it, vi } from 'vitest';
import { EventBus } from './event-bus';

describe('EventBus', () => {
  it('delivers typed events to matching listeners and wildcard listeners', () => {
    const bus = new EventBus();
    const removedEvents: string[] = [];
    const allTypes: string[] = [];

    bus.on('device.removed', (event) => {
      removedEvents.push(event.deviceId);
    });
    bus.onAny((event) => {
      allTypes.push(event.type);
    });

    bus.emit({ type: 'device.removed', deviceId: 'mock:lamp-1' });
    bus.emit({ type: 'scene.triggered', sceneId: 'mock:evening', sceneName: 'Evening Cozy' });

    expect(removedEvents).toEqual(['mock:lamp-1']);
    expect(allTypes).toEqual(['device.removed', 'scene.triggered']);
  });

  it('supports unsubscribing listeners', () => {
    const bus = new EventBus();
    const spy = vi.fn();

    const off = bus.on('device.removed', spy);
    bus.emit({ type: 'device.removed', deviceId: 'mock:1' });
    off();
    bus.emit({ type: 'device.removed', deviceId: 'mock:2' });

    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('isolates synchronous and asynchronous listener errors', async () => {
    const onError = vi.fn();
    const bus = new EventBus({ onError });
    const healthyListener = vi.fn();

    bus.on('device.removed', () => {
      throw new Error('sync boom');
    });
    bus.on('device.removed', async () => {
      await Promise.resolve();
      throw new Error('async boom');
    });
    bus.on('device.removed', healthyListener);

    bus.emit({ type: 'device.removed', deviceId: 'mock:1' });
    await bus.waitForIdle();

    expect(healthyListener).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it('keeps a bounded history ring buffer', () => {
    const bus = new EventBus({ maxHistory: 2 });

    bus.emit({ type: 'device.removed', deviceId: '1' });
    bus.emit({ type: 'device.removed', deviceId: '2' });
    bus.emit({ type: 'device.removed', deviceId: '3' });

    const recent = bus.getRecentEvents();
    expect(recent).toHaveLength(2);
    expect(recent.map((e) => (e.type === 'device.removed' ? e.deviceId : ''))).toEqual(['2', '3']);
  });
});
