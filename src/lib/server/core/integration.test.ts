import { describe, expect, it, vi } from 'vitest';
import type { DeviceCommand } from '$lib/shared/types';
import { EventBus } from './event-bus';
import { IntegrationManager, type Integration } from './integration';
import { StateStore } from './state-store';

describe('IntegrationManager', () => {
  it('starts integrations, routes device/room/scene commands, and isolates startup failures', async () => {
    const bus = new EventBus();
    const state = new StateStore(bus);
    const manager = new IntegrationManager(bus, state);

    const commands: Array<{ externalId: string; command: DeviceCommand }> = [];
    const triggeredScenes: string[] = [];

    const workingIntegration: Integration = {
      id: 'fake',
      name: 'Fake Hub',
      async start(ctx) {
        ctx.state.upsertDevice({
          id: 'fake:lamp-1',
          integrationId: 'fake',
          externalId: 'lamp-1',
          name: 'Lamp 1',
          roomId: 'fake:room-1',
          roomName: 'Living Room',
          kind: 'light',
          reachable: true,
          capabilities: ['power', 'brightness'],
          state: { on: false, brightness: 100 },
          updatedAt: new Date().toISOString()
        });
        ctx.state.upsertScene({
          id: 'fake:scene-1',
          integrationId: 'fake',
          externalId: 'scene-1',
          name: 'Evening'
        });
      },
      async stop() {},
      async executeCommand(externalId, command) {
        commands.push({ externalId, command });
      },
      async triggerScene(externalSceneId) {
        triggeredScenes.push(externalSceneId);
      }
    };

    const brokenIntegration: Integration = {
      id: 'broken',
      name: 'Broken Hub',
      async start() {
        throw new Error('Hub unreachable');
      },
      async stop() {},
      async executeCommand() {}
    };

    manager.register(workingIntegration);
    manager.register(brokenIntegration);

    await manager.startAll();

    const health = manager.getHealth();
    expect(health.find((h) => h.id === 'fake')?.status).toBe('connected');
    expect(health.find((h) => h.id === 'fake')?.deviceCount).toBe(1);
    expect(health.find((h) => h.id === 'broken')?.status).toBe('disconnected');
    expect(health.find((h) => h.id === 'broken')?.message).toBe('Hub unreachable');

    await manager.executeDeviceCommand('fake:lamp-1', { type: 'set_light', on: true, brightness: 25 });
    await manager.executeRoomCommand('fake:room-1', { type: 'set_power', on: false });
    await manager.triggerScene('fake:scene-1');

    expect(commands).toEqual([
      { externalId: 'lamp-1', command: { type: 'set_light', on: true, brightness: 25 } },
      { externalId: 'lamp-1', command: { type: 'set_power', on: false } }
    ]);
    expect(triggeredScenes).toEqual(['scene-1']);

    const stopSpy = vi.spyOn(workingIntegration, 'stop');
    await manager.stopAll();
    expect(stopSpy).toHaveBeenCalledTimes(1);
  });
});
