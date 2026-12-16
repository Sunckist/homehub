import {
  makeEntityId,
  type Device,
  type DeviceCommand,
  type PlaybackState,
  type Room,
  type Scene
} from '$lib/shared/types';
import type { Integration, IntegrationContext } from '$lib/server/core/integration';

export class MockIntegration implements Integration {
  readonly id = 'mock';
  readonly name = 'Simulator (Mock)';

  private ctx?: IntegrationContext;

  async start(ctx: IntegrationContext): Promise<void> {
    this.ctx = ctx;
    const now = new Date().toISOString();

    const rooms: Room[] = [
      { id: makeEntityId(this.id, 'living-room'), integrationId: this.id, externalId: 'living-room', name: 'Living Room', icon: 'rooms_sofa' },
      { id: makeEntityId(this.id, 'kitchen'), integrationId: this.id, externalId: 'kitchen', name: 'Kitchen', icon: 'rooms_kitchen' },
      { id: makeEntityId(this.id, 'bedroom'), integrationId: this.id, externalId: 'bedroom', name: 'Bedroom', icon: 'rooms_bed' }
    ];

    for (const room of rooms) {
      ctx.state.upsertRoom(room);
    }

    const devices: Device[] = [
      {
        id: makeEntityId(this.id, 'sofa-lamp'),
        integrationId: this.id,
        externalId: 'sofa-lamp',
        name: 'Sofa Lamp',
        icon: 'lighting_floor_lamp',
        roomId: makeEntityId(this.id, 'living-room'),
        roomName: 'Living Room',
        kind: 'light',
        reachable: true,
        capabilities: ['power', 'brightness', 'color_temp'],
        state: { on: true, brightness: 80, colorTemp: 2700, colorTempMin: 2200, colorTempMax: 4000 },
        updatedAt: now
      },
      {
        id: makeEntityId(this.id, 'window-lamp'),
        integrationId: this.id,
        externalId: 'window-lamp',
        name: 'Window Lamp',
        icon: 'lighting_pendant_light',
        roomId: makeEntityId(this.id, 'living-room'),
        roomName: 'Living Room',
        kind: 'light',
        reachable: true,
        capabilities: ['power', 'brightness'],
        state: { on: true, brightness: 60 },
        updatedAt: now
      },
      {
        id: makeEntityId(this.id, 'google-tv'),
        integrationId: this.id,
        externalId: 'google-tv',
        name: 'Google TV',
        roomId: makeEntityId(this.id, 'living-room'),
        roomName: 'Living Room',
        kind: 'media_player',
        reachable: true,
        capabilities: ['media_playback'],
        state: { playbackState: 'idle', mediaApp: 'Netflix', mediaTitle: 'Severance' },
        updatedAt: now
      },
      {
        id: makeEntityId(this.id, 'kitchen-ceiling'),
        integrationId: this.id,
        externalId: 'kitchen-ceiling',
        name: 'Ceiling Light',
        icon: 'lighting_chandelier',
        roomId: makeEntityId(this.id, 'kitchen'),
        roomName: 'Kitchen',
        kind: 'light',
        reachable: true,
        capabilities: ['power', 'brightness', 'color_temp'],
        state: { on: false, brightness: 100, colorTemp: 3000, colorTempMin: 2200, colorTempMax: 4000 },
        updatedAt: now
      },
      {
        id: makeEntityId(this.id, 'coffee-plug'),
        integrationId: this.id,
        externalId: 'coffee-plug',
        name: 'Coffee Maker',
        roomId: makeEntityId(this.id, 'kitchen'),
        roomName: 'Kitchen',
        kind: 'outlet',
        reachable: true,
        capabilities: ['power'],
        state: { on: false },
        updatedAt: now
      },
      {
        id: makeEntityId(this.id, 'bedside-lamp'),
        integrationId: this.id,
        externalId: 'bedside-lamp',
        name: 'Bedside Lamp',
        icon: 'lighting_nightstand_light',
        roomId: makeEntityId(this.id, 'bedroom'),
        roomName: 'Bedroom',
        kind: 'light',
        reachable: true,
        capabilities: ['power', 'brightness', 'color_temp'],
        state: { on: false, brightness: 40, colorTemp: 2200, colorTempMin: 2200, colorTempMax: 4000 },
        updatedAt: now
      }
    ];

    for (const device of devices) {
      ctx.state.upsertDevice(device);
    }

    const scenes: Scene[] = [
      { id: makeEntityId(this.id, 'evening-cozy'), integrationId: this.id, externalId: 'evening-cozy', name: 'Evening Cozy', icon: 'moon' },
      { id: makeEntityId(this.id, 'movie-mode'), integrationId: this.id, externalId: 'movie-mode', name: 'Movie Mode', icon: 'film' },
      { id: makeEntityId(this.id, 'all-off'), integrationId: this.id, externalId: 'all-off', name: 'All Off', icon: 'power' }
    ];

    for (const scene of scenes) {
      ctx.state.upsertScene(scene);
    }

    ctx.reportStatus('connected', 'Simulated IKEA devices + Google TV ready');
  }

  async stop(): Promise<void> {
    this.ctx = undefined;
  }

  async executeCommand(externalId: string, command: DeviceCommand): Promise<void> {
    if (!this.ctx) {
      throw new Error('MockIntegration is not started');
    }

    const deviceId = makeEntityId(this.id, externalId);
    const device = this.ctx.state.getDevice(deviceId);
    if (!device) {
      throw new Error(`Mock device "${externalId}" not found`);
    }

    switch (command.type) {
      case 'set_power':
        this.ctx.state.patchDeviceState(deviceId, { on: command.on });
        break;

      case 'set_light': {
        const patch: Record<string, unknown> = {};
        if (command.on !== undefined) {
          patch.on = command.on;
        } else if (command.brightness !== undefined) {
          patch.on = command.brightness > 0;
        }
        if (command.brightness !== undefined) {
          patch.brightness = Math.round(command.brightness);
        }
        if (command.colorTemp !== undefined) {
          patch.colorTemp = Math.round(command.colorTemp);
        }
        if (command.colorHue !== undefined) {
          patch.colorHue = command.colorHue;
        }
        if (command.colorSaturation !== undefined) {
          patch.colorSaturation = command.colorSaturation;
        }
        this.ctx.state.patchDeviceState(deviceId, patch);
        break;
      }

      case 'set_playback':
        this.ctx.state.patchDeviceState(deviceId, {
          playbackState: command.state,
          ...(command.mediaApp !== undefined ? { mediaApp: command.mediaApp } : {}),
          ...(command.mediaTitle !== undefined ? { mediaTitle: command.mediaTitle } : {})
        });
        break;
    }
  }

  async triggerScene(externalSceneId: string): Promise<void> {
    if (!this.ctx) {
      throw new Error('MockIntegration is not started');
    }

    switch (externalSceneId) {
      case 'evening-cozy':
        await this.executeCommand('sofa-lamp', { type: 'set_light', on: true, brightness: 30, colorTemp: 2200 });
        await this.executeCommand('window-lamp', { type: 'set_light', on: true, brightness: 40 });
        await this.executeCommand('kitchen-ceiling', { type: 'set_power', on: false });
        break;

      case 'movie-mode':
        await this.executeCommand('sofa-lamp', { type: 'set_light', on: true, brightness: 12, colorTemp: 2200 });
        await this.executeCommand('window-lamp', { type: 'set_power', on: false });
        await this.executeCommand('kitchen-ceiling', { type: 'set_power', on: false });
        break;

      case 'all-off':
        for (const device of this.ctx.state.getDevicesByIntegration(this.id)) {
          if (device.capabilities.includes('power')) {
            this.ctx.state.patchDeviceState(device.id, { on: false });
          }
        }
        break;

      default:
        throw new Error(`Unknown mock scene "${externalSceneId}"`);
    }
  }

  async simulatePlayback(
    state: PlaybackState,
    meta?: { mediaApp?: string; mediaTitle?: string }
  ): Promise<void> {
    await this.executeCommand('google-tv', {
      type: 'set_playback',
      state,
      mediaApp: meta?.mediaApp,
      mediaTitle: meta?.mediaTitle
    });
  }
}
