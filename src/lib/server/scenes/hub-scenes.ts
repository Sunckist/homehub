import type { CustomScene, CustomSceneInput } from '$lib/shared/scenes';
import { makeEntityId, type DeviceCommand, type Scene } from '$lib/shared/types';
import type { Integration, IntegrationContext, IntegrationManager } from '../core/integration';
import type { SceneStore } from './scene-store';

export const HUB_SCENE_INTEGRATION_ID = 'hub';

function toStateScene(customScene: CustomScene): Scene {
  return {
    id: makeEntityId(HUB_SCENE_INTEGRATION_ID, customScene.id),
    integrationId: HUB_SCENE_INTEGRATION_ID,
    externalId: customScene.id,
    name: customScene.name,
    description: customScene.description,
    icon: customScene.icon,
    editable: true
  };
}

export class HubScenesService implements Integration {
  readonly id = HUB_SCENE_INTEGRATION_ID;
  readonly name = 'HomeHub Scener';

  private ctx?: IntegrationContext;

  constructor(
    private readonly store: SceneStore,
    private readonly integrations: IntegrationManager
  ) {}

  async start(ctx: IntegrationContext): Promise<void> {
    this.ctx = ctx;
    for (const scene of this.store.list()) {
      ctx.state.upsertScene(toStateScene(scene));
    }
    ctx.reportStatus('connected', `${this.store.list().length} egna scener inlästa`);
  }

  async stop(): Promise<void> {
    this.ctx = undefined;
  }

  async executeCommand(_externalId: string, _command: DeviceCommand): Promise<void> {
    throw new Error('HomeHub Scener stöder bara scener, inte enhetskommandon');
  }

  async triggerScene(externalSceneId: string): Promise<void> {
    const customScene = this.store.get(externalSceneId);
    if (!customScene) {
      throw new Error(`Scenen "${externalSceneId}" hittades inte`);
    }

    for (const action of customScene.actions) {
      if (action.type === 'device_command') {
        await this.integrations.executeDeviceCommand(action.deviceId, action.command);
      } else if (action.type === 'room_command') {
        await this.integrations.executeRoomCommand(action.roomId, action.command);
      }
    }
  }

  listCustomScenes(): CustomScene[] {
    return this.store.list();
  }

  getCustomScene(id: string): CustomScene | undefined {
    return this.store.get(id);
  }

  async createScene(input: CustomSceneInput): Promise<{ scene: Scene; customScene: CustomScene }> {
    const customScene = await this.store.create(input);
    const scene = toStateScene(customScene);
    this.ctx?.state.upsertScene(scene);
    this.updateStatus();
    return { scene, customScene };
  }

  async updateScene(
    externalId: string,
    input: CustomSceneInput
  ): Promise<{ scene: Scene; customScene: CustomScene } | undefined> {
    const customScene = await this.store.update(externalId, input);
    if (!customScene) return undefined;
    const scene = toStateScene(customScene);
    this.ctx?.state.upsertScene(scene);
    return { scene, customScene };
  }

  async deleteScene(externalId: string): Promise<boolean> {
    const deleted = await this.store.delete(externalId);
    if (deleted) {
      this.ctx?.state.removeScene(makeEntityId(HUB_SCENE_INTEGRATION_ID, externalId));
      this.updateStatus();
    }
    return deleted;
  }

  private updateStatus(): void {
    this.ctx?.reportStatus('connected', `${this.store.list().length} egna scener`);
  }
}
