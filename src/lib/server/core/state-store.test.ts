import { describe, expect, it } from 'vitest';
import type { Device, HubEvent } from '$lib/shared/types';
import { EventBus } from './event-bus';
import { StateStore } from './state-store';

function makeLamp(overrides: Partial<Device> = {}): Device {
  return {
    id: 'mock:lamp-1',
    integrationId: 'mock',
    externalId: 'lamp-1',
    name: 'Sofa Lamp',
    roomId: 'mock:living-room',
    roomName: 'Living Room',
    kind: 'light',
    reachable: true,
    capabilities: ['power', 'brightness'],
    state: { on: false, brightness: 100 },
    updatedAt: '2026-12-16T20:00:00.000Z',
    ...overrides
  };
}

describe('StateStore', () => {
  it('emits device.discovered on first upsert and device.updated with previousState on changes', () => {
    const bus = new EventBus();
    const store = new StateStore(bus);
    const events: HubEvent[] = [];
    bus.onAny((e) => {
      events.push(e);
    });

    store.upsertDevice(makeLamp());
    store.patchDeviceState('mock:lamp-1', { on: true, brightness: 40 });

    expect(events).toHaveLength(2);
    expect(events[0].type).toBe('device.discovered');
    expect(events[1].type).toBe('device.updated');

    if (events[1].type === 'device.updated') {
      expect(events[1].previousState).toEqual({ on: false, brightness: 100 });
      expect(events[1].device.state).toEqual({ on: true, brightness: 40 });
      expect(events[1].changedAttributes.sort()).toEqual(['brightness', 'on']);
    }
  });

  it('does not emit device.updated when state and metadata are unchanged', () => {
    const bus = new EventBus();
    const store = new StateStore(bus);
    const updates: HubEvent[] = [];
    bus.on('device.updated', (e) => {
      updates.push(e);
    });

    store.upsertDevice(makeLamp());
    store.upsertDevice(makeLamp());

    expect(updates).toHaveLength(0);
  });

  it('removes all entities for a given integration', () => {
    const bus = new EventBus();
    const store = new StateStore(bus);

    store.upsertRoom({ id: 'mock:r1', integrationId: 'mock', externalId: 'r1', name: 'Kitchen' });
    store.upsertScene({ id: 'mock:s1', integrationId: 'mock', externalId: 's1', name: 'Morning' });
    store.upsertDevice(makeLamp());
    store.upsertDevice(
      makeLamp({
        id: 'dirigera:lamp-2',
        integrationId: 'dirigera',
        externalId: 'lamp-2',
        name: 'Ceiling Light'
      })
    );

    store.removeIntegrationEntities('mock');

    expect(store.getDevices().map((d) => d.id)).toEqual(['dirigera:lamp-2']);
    expect(store.getRooms()).toHaveLength(0);
    expect(store.getScenes()).toHaveLength(0);
  });
});
