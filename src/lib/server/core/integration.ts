import type {
  DeviceCommand,
  IntegrationHealth,
  IntegrationStatus
} from '$lib/shared/types';
import { parseEntityId } from '$lib/shared/types';
import type { EventBus } from './event-bus';
import type { StateStore } from './state-store';

export interface IntegrationContext {
  readonly bus: EventBus;
  readonly state: StateStore;
  reportStatus(status: IntegrationStatus, message?: string): void;
}

export interface Integration {
  readonly id: string;
  readonly name: string;
  start(ctx: IntegrationContext): Promise<void>;
  stop(): Promise<void>;
  executeCommand(externalId: string, command: DeviceCommand): Promise<void>;
  triggerScene?(externalSceneId: string): Promise<void>;
}

export class IntegrationManager {
  private readonly integrations = new Map<string, Integration>();
  private readonly healthMap = new Map<string, IntegrationHealth>();

  constructor(
    private readonly bus: EventBus,
    private readonly state: StateStore
  ) {}

  register(integration: Integration): void {
    if (this.integrations.has(integration.id)) {
      throw new Error(`Integration "${integration.id}" is already registered`);
    }
    this.integrations.set(integration.id, integration);
    this.updateHealth(integration.id, integration.name, 'stopped');
  }

  getIntegration(id: string): Integration | undefined {
    return this.integrations.get(id);
  }

  async startAll(): Promise<void> {
    await Promise.all(
      [...this.integrations.values()].map(async (integration) => {
        this.updateHealth(integration.id, integration.name, 'starting');
        const ctx: IntegrationContext = {
          bus: this.bus,
          state: this.state,
          reportStatus: (status, message) => {
            this.updateHealth(integration.id, integration.name, status, message);
          }
        };

        try {
          await integration.start(ctx);
          const current = this.healthMap.get(integration.id);
          if (current?.status === 'starting') {
            this.updateHealth(integration.id, integration.name, 'connected');
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          this.updateHealth(integration.id, integration.name, 'disconnected', message);
        }
      })
    );
  }

  async stopAll(): Promise<void> {
    await Promise.all(
      [...this.integrations.values()].map(async (integration) => {
        try {
          await integration.stop();
        } finally {
          this.updateHealth(integration.id, integration.name, 'stopped');
        }
      })
    );
  }

  async executeDeviceCommand(deviceId: string, command: DeviceCommand): Promise<void> {
    const device = this.state.getDevice(deviceId);
    const { integrationId, externalId } = device
      ? { integrationId: device.integrationId, externalId: device.externalId }
      : parseEntityId(deviceId);

    const integration = this.integrations.get(integrationId);
    if (!integration) {
      throw new Error(`No integration registered with id "${integrationId}"`);
    }

    await integration.executeCommand(externalId, command);
  }

  async executeRoomCommand(roomId: string, command: DeviceCommand): Promise<void> {
    const devices = this.state.getDevicesByRoom(roomId);
    const matching = devices.filter((device) => {
      if (command.type === 'set_light') {
        return device.kind === 'light';
      }
      if (command.type === 'set_power') {
        return device.capabilities.includes('power');
      }
      if (command.type === 'set_playback') {
        return device.capabilities.includes('media_playback');
      }
      return false;
    });

    await Promise.all(
      matching.map((device) => this.executeDeviceCommand(device.id, command))
    );
  }

  async triggerScene(sceneId: string): Promise<void> {
    const scene = this.state.getScene(sceneId);
    const { integrationId, externalId } = scene
      ? { integrationId: scene.integrationId, externalId: scene.externalId }
      : parseEntityId(sceneId);

    const integration = this.integrations.get(integrationId);
    if (!integration) {
      throw new Error(`No integration registered with id "${integrationId}"`);
    }
    if (!integration.triggerScene) {
      throw new Error(`Integration "${integrationId}" does not support scenes`);
    }

    await integration.triggerScene(externalId);
    this.bus.emit({
      type: 'scene.triggered',
      sceneId,
      sceneName: scene?.name
    });
  }

  getHealth(): IntegrationHealth[] {
    return [...this.healthMap.values()].map((h) => ({
      ...h,
      deviceCount: this.state.getDevicesByIntegration(h.id).length
    }));
  }

  private updateHealth(
    id: string,
    name: string,
    status: IntegrationStatus,
    message?: string
  ): void {
    const health: IntegrationHealth = {
      id,
      name,
      status,
      message,
      deviceCount: this.state.getDevicesByIntegration(id).length,
      lastUpdatedAt: new Date().toISOString()
    };
    this.healthMap.set(id, health);
    this.bus.emit({
      type: 'integration.status',
      health
    });
  }
}
