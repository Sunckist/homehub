import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { EventBus } from '../core/event-bus';
import { IntegrationManager } from '../core/integration';
import { StateStore } from '../core/state-store';
import { MockIntegration } from '../integrations/mock/mock-integration';
import { HubScenesService } from './hub-scenes';
import { InMemorySceneStore, JsonFileSceneStore } from './scene-store';

describe('HubScenesService & JsonFileSceneStore', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  it('persists custom scenes across reloads via JsonFileSceneStore', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'homehub-scenes-'));
    tempDirs.push(dir);
    const filePath = join(dir, 'scenes.json');

    const store = await JsonFileSceneStore.load(filePath);
    const created = await store.create({
      name: 'Reading Mode',
      description: 'Warm light by the sofa',
      actions: [
        {
          type: 'device_command',
          deviceId: 'mock:sofa-lamp',
          command: { type: 'set_light', on: true, brightness: 45, colorTemp: 2400 }
        }
      ]
    });

    const reloaded = await JsonFileSceneStore.load(filePath);
    expect(reloaded.list()).toHaveLength(1);
    expect(reloaded.get(created.id)?.name).toBe('Reading Mode');

    await reloaded.update(created.id, { ...created, name: 'Evening Reading' });
    const reloaded2 = await JsonFileSceneStore.load(filePath);
    expect(reloaded2.get(created.id)?.name).toBe('Evening Reading');

    expect(await reloaded2.delete(created.id)).toBe(true);
    const reloaded3 = await JsonFileSceneStore.load(filePath);
    expect(reloaded3.list()).toHaveLength(0);
  });

  it('registers, triggers, updates, and deletes custom scenes in StateStore & IntegrationManager', async () => {
    const bus = new EventBus();
    const state = new StateStore(bus);
    const integrations = new IntegrationManager(bus, state);
    const mock = new MockIntegration();
    const sceneService = new HubScenesService(new InMemorySceneStore(), integrations);

    integrations.register(mock);
    integrations.register(sceneService);
    await integrations.startAll();

    const { scene, customScene } = await sceneService.createScene({
      name: 'Movie Ambience',
      actions: [
        {
          type: 'device_command',
          deviceId: 'mock:sofa-lamp',
          command: { type: 'set_light', on: true, brightness: 18, colorTemp: 2200 }
        },
        {
          type: 'device_command',
          deviceId: 'mock:window-lamp',
          command: { type: 'set_power', on: false }
        }
      ]
    });

    expect(state.getScene(scene.id)?.editable).toBe(true);

    await integrations.triggerScene(scene.id);
    expect(state.getDevice('mock:sofa-lamp')?.state.brightness).toBe(18);
    expect(state.getDevice('mock:sofa-lamp')?.state.colorTemp).toBe(2200);
    expect(state.getDevice('mock:window-lamp')?.state.on).toBe(false);

    await sceneService.deleteScene(customScene.id);
    expect(state.getScene(scene.id)).toBeUndefined();
  });
});
