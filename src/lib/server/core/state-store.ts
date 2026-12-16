import type { Device, DeviceState, HubSnapshot, Room, Scene } from '$lib/shared/types';
import type { EventBus } from './event-bus';

function getChangedStateKeys(prev: DeviceState, next: DeviceState): string[] {
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  const changed: string[] = [];
  for (const key of keys) {
    if (prev[key] !== next[key]) {
      changed.push(key);
    }
  }
  return changed;
}

export class StateStore {
  private readonly devices = new Map<string, Device>();
  private readonly rooms = new Map<string, Room>();
  private readonly scenes = new Map<string, Scene>();

  constructor(private readonly bus: EventBus) {}

  upsertDevice(incoming: Device): Device {
    const cloned: Device = {
      ...incoming,
      capabilities: [...incoming.capabilities],
      state: { ...incoming.state }
    };

    const existing = this.devices.get(cloned.id);
    if (!existing) {
      this.devices.set(cloned.id, cloned);
      this.bus.emit({
        type: 'device.discovered',
        device: cloned
      });
      return cloned;
    }

    const changedAttributes = getChangedStateKeys(existing.state, cloned.state);
    const metadataChanged =
      existing.name !== cloned.name ||
      existing.icon !== cloned.icon ||
      existing.reachable !== cloned.reachable ||
      existing.roomId !== cloned.roomId ||
      existing.roomName !== cloned.roomName ||
      existing.kind !== cloned.kind;

    this.devices.set(cloned.id, cloned);

    if (changedAttributes.length > 0 || metadataChanged) {
      this.bus.emit({
        type: 'device.updated',
        device: cloned,
        previousState: { ...existing.state },
        changedAttributes
      });
    }

    return cloned;
  }

  patchDeviceState(
    deviceId: string,
    patch: Partial<DeviceState>,
    meta?: Partial<Pick<Device, 'name' | 'icon' | 'reachable' | 'roomId' | 'roomName'>>
  ): Device | undefined {
    const existing = this.devices.get(deviceId);
    if (!existing) return undefined;

    return this.upsertDevice({
      ...existing,
      ...meta,
      state: {
        ...existing.state,
        ...patch
      },
      updatedAt: new Date().toISOString()
    });
  }

  removeDevice(deviceId: string): boolean {
    const deleted = this.devices.delete(deviceId);
    if (deleted) {
      this.bus.emit({
        type: 'device.removed',
        deviceId
      });
    }
    return deleted;
  }

  upsertRoom(room: Room): void {
    this.rooms.set(room.id, { ...room });
  }

  upsertScene(scene: Scene): void {
    const cloned = { ...scene };
    this.scenes.set(cloned.id, cloned);
    this.bus.emit({
      type: 'scene.upserted',
      scene: cloned
    });
  }

  removeScene(sceneId: string): boolean {
    const deleted = this.scenes.delete(sceneId);
    if (deleted) {
      this.bus.emit({
        type: 'scene.removed',
        sceneId
      });
    }
    return deleted;
  }

  removeIntegrationEntities(integrationId: string): void {
    for (const device of [...this.devices.values()]) {
      if (device.integrationId === integrationId) {
        this.removeDevice(device.id);
      }
    }
    for (const room of [...this.rooms.values()]) {
      if (room.integrationId === integrationId) {
        this.rooms.delete(room.id);
      }
    }
    for (const scene of [...this.scenes.values()]) {
      if (scene.integrationId === integrationId) {
        this.scenes.delete(scene.id);
      }
    }
  }

  getDevice(deviceId: string): Device | undefined {
    return this.devices.get(deviceId);
  }

  getDevices(): Device[] {
    return [...this.devices.values()].sort((a, b) => a.name.localeCompare(b.name, 'sv'));
  }

  getDevicesByRoom(roomId: string): Device[] {
    return this.getDevices().filter((d) => d.roomId === roomId);
  }

  getDevicesByIntegration(integrationId: string): Device[] {
    return this.getDevices().filter((d) => d.integrationId === integrationId);
  }

  getRoom(roomId: string): Room | undefined {
    return this.rooms.get(roomId);
  }

  getRooms(): Room[] {
    return [...this.rooms.values()].sort((a, b) => a.name.localeCompare(b.name, 'sv'));
  }

  getScene(sceneId: string): Scene | undefined {
    return this.scenes.get(sceneId);
  }

  getScenes(): Scene[] {
    return [...this.scenes.values()].sort((a, b) => a.name.localeCompare(b.name, 'sv'));
  }

  getSnapshot(): HubSnapshot {
    return {
      devices: this.getDevices(),
      rooms: this.getRooms(),
      scenes: this.getScenes()
    };
  }
}
