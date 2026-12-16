import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '$lib/server/core/event-bus';
import { IntegrationManager } from '$lib/server/core/integration';
import { StateStore } from '$lib/server/core/state-store';
import type {
  DirigeraClientPort,
  DirigeraEvent,
  DirigeraLight,
  DirigeraOutlet,
  DirigeraRoom,
  DirigeraScene
} from './client-port';
import { DirigeraIntegration } from './dirigera-integration';

function createFakeClient() {
  let updateCallback: ((event: DirigeraEvent) => void) | undefined;

  const client: DirigeraClientPort = {
    rooms: {
      list: vi.fn(async () => [
        { id: 'r1', name: 'Living Room', color: 'ikea_green_no_65', icon: 'rooms_sofa' } as DirigeraRoom
      ])
    },
    lights: {
      list: vi.fn(async () => [
        {
          id: 'l1',
          type: 'light',
          deviceType: 'light',
          isReachable: true,
          lastSeen: '2026-12-16T20:00:00Z',
          capabilities: { canSend: [], canReceive: ['isOn', 'lightLevel', 'colorTemperature'] },
          room: { id: 'r1', name: 'Living Room' },
          attributes: {
            customName: 'Ceiling Light',
            model: 'TRADFRI',
            isOn: false,
            lightLevel: 100,
            colorTemperature: 2700
          }
        } as unknown as DirigeraLight
      ]),
      setIsOn: vi.fn(async () => {}),
      setLightLevel: vi.fn(async () => {}),
      setLightTemperature: vi.fn(async () => {}),
      setLightColor: vi.fn(async () => {})
    },
    outlets: {
      list: vi.fn(async () => [
        {
          id: 'o1',
          type: 'outlet',
          deviceType: 'outlet',
          isReachable: true,
          lastSeen: '2026-12-16T20:00:00Z',
          room: { id: 'r1', name: 'Living Room' },
          attributes: { customName: 'Outlet', model: 'TRETAKT', isOn: false }
        } as unknown as DirigeraOutlet
      ]),
      setIsOn: vi.fn(async () => {})
    },
    scenes: {
      list: vi.fn(async () => [
        {
          id: 's1',
          info: { name: 'Evening', icon: 'scenes_moon' },
          type: 'userScene',
          actions: [],
          commands: []
        } as unknown as DirigeraScene
      ]),
      trigger: vi.fn(async () => {})
    },
    startListeningForUpdates: vi.fn((cb) => {
      updateCallback = cb;
    }),
    stopListeningForUpdates: vi.fn(() => {
      updateCallback = undefined;
    })
  };

  return {
    client,
    pushEvent(event: DirigeraEvent) {
      updateCallback?.(event);
    }
  };
}

describe('DirigeraIntegration', () => {
  it('syncs devices/rooms/scenes, sends commands, and processes live WebSocket updates', async () => {
    const bus = new EventBus();
    const state = new StateStore(bus);
    const manager = new IntegrationManager(bus, state);
    const { client, pushEvent } = createFakeClient();

    const integration = new DirigeraIntegration(
      { accessToken: 'test-token', gatewayIP: '192.168.1.50', reconnectDelayMs: 0 },
      async () => client
    );
    manager.register(integration);

    await manager.startAll();

    expect(state.getRooms()).toHaveLength(1);
    expect(state.getDevices()).toHaveLength(2);
    expect(state.getScenes()).toHaveLength(1);
    expect(manager.getHealth()[0].status).toBe('connected');

    // Control light & outlet
    await manager.executeDeviceCommand('dirigera:l1', {
      type: 'set_light',
      on: true,
      brightness: 35,
      colorTemp: 2400
    });
    expect(client.lights.setIsOn).toHaveBeenCalledWith({ id: 'l1', isOn: true });
    expect(client.lights.setLightLevel).toHaveBeenCalledWith({ id: 'l1', lightLevel: 35 });
    expect(client.lights.setLightTemperature).toHaveBeenCalledWith({ id: 'l1', colorTemperature: 2400 });

    await manager.executeDeviceCommand('dirigera:o1', { type: 'set_power', on: true });
    expect(client.outlets.setIsOn).toHaveBeenCalledWith({ id: 'o1', isOn: true });

    await manager.triggerScene('dirigera:s1');
    expect(client.scenes.trigger).toHaveBeenCalledWith({ id: 's1' });

    // Receive live WebSocket update (e.g. physical IKEA remote pressed)
    const updatedEvents: string[][] = [];
    bus.on('device.updated', (e) => {
      updatedEvents.push(e.changedAttributes);
    });

    pushEvent({
      id: 'ws-1',
      time: '2026-12-16T20:05:00Z',
      specversion: '1.1.0',
      source: 'dirigera',
      type: 'deviceStateChanged',
      data: {
        id: 'l1',
        type: 'light',
        deviceType: 'light',
        lastSeen: '2026-12-16T20:05:00Z',
        remoteLinks: [],
        attributes: { isOn: false, lightLevel: 10 }
      }
    });

    expect(state.getDevice('dirigera:l1')?.state.on).toBe(false);
    expect(state.getDevice('dirigera:l1')?.state.brightness).toBe(10);
    expect(updatedEvents.at(-1)?.sort()).toEqual(['brightness', 'on']);

    pushEvent({
      id: 'ws-2',
      time: '2026-12-16T20:06:00Z',
      specversion: '1.1.0',
      source: 'dirigera',
      type: 'deviceRemoved',
      removedDeviceId: { id: 'o1', type: 'outlet' }
    });
    expect(state.getDevice('dirigera:o1')).toBeUndefined();

    // Stop cleanly
    await manager.stopAll();
    expect(client.stopListeningForUpdates).toHaveBeenCalledTimes(1);
  });

  it('reports disconnected health when initial Dirigera connection fails', async () => {
    const bus = new EventBus();
    const state = new StateStore(bus);
    const manager = new IntegrationManager(bus, state);

    const integration = new DirigeraIntegration(
      { accessToken: 'bad-token', reconnectDelayMs: 0 },
      async () => {
        throw new Error('ECONNREFUSED');
      }
    );
    manager.register(integration);

    await manager.startAll();

    const health = manager.getHealth()[0];
    expect(health.status).toBe('disconnected');
    expect(health.message).toContain('ECONNREFUSED');
  });
});
