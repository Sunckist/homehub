import { makeEntityId, type DeviceCommand } from '$lib/shared/types';
import type { Integration, IntegrationContext } from '$lib/server/core/integration';
import {
  createRealDirigeraClient,
  type DirigeraClientFactory,
  type DirigeraClientPort,
  type DirigeraConfig,
  type DirigeraEvent
} from './client-port';
import {
  DIRIGERA_INTEGRATION_ID,
  extractDirigeraStatePatch,
  mapDirigeraLight,
  mapDirigeraOutlet,
  mapDirigeraRoom,
  mapDirigeraScene
} from './mapper';

export class DirigeraIntegration implements Integration {
  readonly id = DIRIGERA_INTEGRATION_ID;
  readonly name = 'IKEA Dirigera';

  private ctx?: IntegrationContext;
  private client?: DirigeraClientPort;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private stopped = false;

  constructor(
    private readonly config: DirigeraConfig,
    private readonly clientFactory: DirigeraClientFactory = createRealDirigeraClient
  ) {}

  async start(ctx: IntegrationContext): Promise<void> {
    this.ctx = ctx;
    this.stopped = false;
    await this.connectAndSync();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = undefined;
    }
    try {
      this.client?.stopListeningForUpdates();
    } catch {
      // Ignore shutdown errors
    }
    this.client = undefined;
    this.ctx = undefined;
  }

  async executeCommand(externalId: string, command: DeviceCommand): Promise<void> {
    if (!this.client || !this.ctx) {
      throw new Error('Dirigera integration is not connected');
    }

    const deviceId = makeEntityId(this.id, externalId);
    const device = this.ctx.state.getDevice(deviceId);
    const kind = device?.kind ?? 'light';

    switch (command.type) {
      case 'set_power': {
        if (kind === 'outlet') {
          await this.client.outlets.setIsOn({ id: externalId, isOn: command.on });
        } else {
          await this.client.lights.setIsOn({ id: externalId, isOn: command.on });
        }
        this.ctx.state.patchDeviceState(deviceId, { on: command.on });
        break;
      }

      case 'set_light': {
        if (kind !== 'light') {
          throw new Error(`Cannot send set_light command to ${kind} device "${externalId}"`);
        }

        const statePatch: Record<string, unknown> = {};
        const transitionTime = command.transitionMs;

        if (command.on !== undefined && command.on !== device?.state.on) {
          await this.client.lights.setIsOn({ id: externalId, isOn: command.on });
          statePatch.on = command.on;
        }
        if (command.brightness !== undefined) {
          const lightLevel = Math.max(1, Math.min(100, Math.round(command.brightness)));
          if (command.brightness === 0 && command.on === undefined) {
            await this.client.lights.setIsOn({ id: externalId, isOn: false });
            statePatch.on = false;
          } else {
            await this.client.lights.setLightLevel({
              id: externalId,
              lightLevel,
              ...(transitionTime !== undefined ? { transitionTime } : {})
            });
            statePatch.brightness = lightLevel;
            if (command.on === undefined) {
              statePatch.on = true;
            }
          }
        }
        if (command.colorTemp !== undefined) {
          let colorTemperature = Math.round(command.colorTemp);
          if (device?.state.colorTempMin !== undefined) {
            colorTemperature = Math.max(device.state.colorTempMin, colorTemperature);
          }
          if (device?.state.colorTempMax !== undefined) {
            colorTemperature = Math.min(device.state.colorTempMax, colorTemperature);
          }
          await this.client.lights.setLightTemperature({
            id: externalId,
            colorTemperature,
            ...(transitionTime !== undefined ? { transitionTime } : {})
          });
          statePatch.colorTemp = colorTemperature;
        }
        if (command.colorHue !== undefined && command.colorSaturation !== undefined) {
          await this.client.lights.setLightColor({
            id: externalId,
            colorHue: command.colorHue,
            colorSaturation: command.colorSaturation,
            ...(transitionTime !== undefined ? { transitionTime } : {})
          });
          statePatch.colorHue = command.colorHue;
          statePatch.colorSaturation = command.colorSaturation;
        }

        if (Object.keys(statePatch).length > 0) {
          this.ctx.state.patchDeviceState(deviceId, statePatch);
        }
        break;
      }

      case 'set_playback':
        throw new Error('Dirigera integration does not support set_playback commands');
    }
  }

  async triggerScene(externalSceneId: string): Promise<void> {
    if (!this.client) {
      throw new Error('Dirigera integration is not connected');
    }
    await this.client.scenes.trigger({ id: externalSceneId });
  }

  private async connectAndSync(): Promise<void> {
    if (!this.ctx || this.stopped) return;

    try {
      const client = await this.clientFactory(this.config);
      if (this.stopped) {
        client.stopListeningForUpdates();
        return;
      }

      this.client = client;

      const [rooms, lights, outlets, scenes] = await Promise.all([
        client.rooms.list(),
        client.lights.list(),
        client.outlets.list(),
        client.scenes.list()
      ]);

      for (const room of rooms) {
        this.ctx.state.upsertRoom(mapDirigeraRoom(room));
      }
      for (const light of lights) {
        this.ctx.state.upsertDevice(mapDirigeraLight(light));
      }
      for (const outlet of outlets) {
        this.ctx.state.upsertDevice(mapDirigeraOutlet(outlet));
      }
      for (const scene of scenes) {
        this.ctx.state.upsertScene(mapDirigeraScene(scene));
      }

      client.startListeningForUpdates((event) => {
        this.handleUpdateEvent(event);
      });

      this.ctx.reportStatus(
        'connected',
        this.config.gatewayIP
          ? `Ansluten till Dirigera (${this.config.gatewayIP})`
          : 'Ansluten till Dirigera via mDNS'
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.ctx.reportStatus('disconnected', `Kunde inte ansluta till Dirigera: ${message}`);
      this.scheduleRetry();
    }
  }

  private scheduleRetry(): void {
    if (this.stopped || this.retryTimer) return;
    const delayMs = this.config.reconnectDelayMs ?? 15_000;
    if (delayMs <= 0) return;

    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      void this.connectAndSync();
    }, delayMs);
  }

  private handleUpdateEvent(event: DirigeraEvent): void {
    if (!this.ctx) return;

    switch (event.type) {
      case 'deviceStateChanged':
      case 'deviceConfigurationChanged': {
        const deviceId = makeEntityId(this.id, event.data.id);
        const attributes = event.data.attributes as Record<string, unknown> | undefined;
        const patch = extractDirigeraStatePatch(attributes);
        const meta: {
          name?: string;
          icon?: string;
          reachable?: boolean;
          roomId?: string;
          roomName?: string;
        } = {};

        if (typeof attributes?.customName === 'string' && attributes.customName.length > 0) {
          meta.name = attributes.customName;
        }
        if (typeof event.data.customIcon === 'string' && event.data.customIcon.length > 0) {
          meta.icon = event.data.customIcon;
        }
        if (typeof event.data.isReachable === 'boolean') {
          meta.reachable = event.data.isReachable;
        }
        if (event.data.room) {
          meta.roomId = makeEntityId(this.id, event.data.room.id);
          meta.roomName = event.data.room.name;
        }

        if (Object.keys(patch).length > 0 || Object.keys(meta).length > 0) {
          this.ctx.state.patchDeviceState(deviceId, patch, meta);
        }
        break;
      }

      case 'deviceRemoved': {
        this.ctx.state.removeDevice(makeEntityId(this.id, event.removedDeviceId.id));
        break;
      }

      case 'roomCreated':
      case 'roomUpdated': {
        this.ctx.state.upsertRoom(mapDirigeraRoom(event.data));
        break;
      }

      case 'sceneCreated':
      case 'sceneUpdated': {
        this.ctx.state.upsertScene(mapDirigeraScene(event.data));
        break;
      }

      default:
        break;
    }
  }
}
