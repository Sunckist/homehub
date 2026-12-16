import {
  makeEntityId,
  type Capability,
  type Device,
  type DeviceState,
  type Room,
  type Scene
} from '$lib/shared/types';
import type {
  DirigeraLight,
  DirigeraOutlet,
  DirigeraRoom,
  DirigeraScene
} from './client-port';

export const DIRIGERA_INTEGRATION_ID = 'dirigera';

export function mapDirigeraRoom(room: DirigeraRoom): Room {
  return {
    id: makeEntityId(DIRIGERA_INTEGRATION_ID, room.id),
    integrationId: DIRIGERA_INTEGRATION_ID,
    externalId: room.id,
    name: room.name,
    icon: room.icon
  };
}

export function mapDirigeraScene(scene: DirigeraScene): Scene {
  return {
    id: makeEntityId(DIRIGERA_INTEGRATION_ID, scene.id),
    integrationId: DIRIGERA_INTEGRATION_ID,
    externalId: scene.id,
    name: scene.info.name,
    icon: scene.info.icon
  };
}

export function mapDirigeraLight(light: DirigeraLight): Device {
  const canReceive = new Set(light.capabilities?.canReceive ?? []);
  const hasCapabilitiesList = canReceive.size > 0;
  const capabilities: Capability[] = ['power'];

  if (canReceive.has('lightLevel') || (!hasCapabilitiesList && light.attributes.lightLevel !== undefined)) {
    capabilities.push('brightness');
  }
  if (
    canReceive.has('colorTemperature') ||
    (!hasCapabilitiesList && light.attributes.colorTemperature !== undefined)
  ) {
    capabilities.push('color_temp');
  }
  if (
    canReceive.has('colorHue') ||
    canReceive.has('colorSaturation') ||
    (!hasCapabilitiesList && light.attributes.colorHue !== undefined)
  ) {
    capabilities.push('color_hs');
  }

  const rawMin = light.attributes.colorTemperatureMin;
  const rawMax = light.attributes.colorTemperatureMax;
  const colorTempMin =
    rawMin !== undefined && rawMax !== undefined ? Math.min(rawMin, rawMax) : rawMin;
  const colorTempMax =
    rawMin !== undefined && rawMax !== undefined ? Math.max(rawMin, rawMax) : rawMax;

  const state: DeviceState = {
    on: Boolean(light.attributes.isOn),
    ...(light.attributes.lightLevel !== undefined ? { brightness: light.attributes.lightLevel } : {}),
    ...(light.attributes.colorTemperature !== undefined
      ? { colorTemp: light.attributes.colorTemperature }
      : {}),
    ...(colorTempMin !== undefined ? { colorTempMin } : {}),
    ...(colorTempMax !== undefined ? { colorTempMax } : {}),
    ...(light.attributes.colorHue !== undefined ? { colorHue: light.attributes.colorHue } : {}),
    ...(light.attributes.colorSaturation !== undefined
      ? { colorSaturation: light.attributes.colorSaturation }
      : {})
  };

  const icon = light.customIcon || light.deviceSet?.[0]?.icon || undefined;

  return {
    id: makeEntityId(DIRIGERA_INTEGRATION_ID, light.id),
    integrationId: DIRIGERA_INTEGRATION_ID,
    externalId: light.id,
    name: light.attributes.customName || light.attributes.model || light.id,
    ...(icon ? { icon } : {}),
    roomId: light.room ? makeEntityId(DIRIGERA_INTEGRATION_ID, light.room.id) : undefined,
    roomName: light.room?.name,
    kind: 'light',
    reachable: light.isReachable,
    capabilities,
    state,
    updatedAt: light.lastSeen || new Date().toISOString()
  };
}

export function mapDirigeraOutlet(outlet: DirigeraOutlet): Device {
  const icon = outlet.customIcon || outlet.deviceSet?.[0]?.icon || undefined;

  return {
    id: makeEntityId(DIRIGERA_INTEGRATION_ID, outlet.id),
    integrationId: DIRIGERA_INTEGRATION_ID,
    externalId: outlet.id,
    name: outlet.attributes.customName || outlet.attributes.model || outlet.id,
    ...(icon ? { icon } : {}),
    roomId: outlet.room ? makeEntityId(DIRIGERA_INTEGRATION_ID, outlet.room.id) : undefined,
    roomName: outlet.room?.name,
    kind: 'outlet',
    reachable: outlet.isReachable,
    capabilities: ['power'],
    state: {
      on: Boolean(outlet.attributes.isOn)
    },
    updatedAt: outlet.lastSeen || new Date().toISOString()
  };
}

export function extractDirigeraStatePatch(
  attributes?: Record<string, unknown>
): Partial<DeviceState> {
  if (!attributes) return {};
  const patch: Partial<DeviceState> = {};

  if (typeof attributes.isOn === 'boolean') {
    patch.on = attributes.isOn;
  }
  if (typeof attributes.lightLevel === 'number') {
    patch.brightness = attributes.lightLevel;
  }
  if (typeof attributes.colorTemperature === 'number') {
    patch.colorTemp = attributes.colorTemperature;
  }
  if (typeof attributes.colorHue === 'number') {
    patch.colorHue = attributes.colorHue;
  }
  if (typeof attributes.colorSaturation === 'number') {
    patch.colorSaturation = attributes.colorSaturation;
  }

  return patch;
}
