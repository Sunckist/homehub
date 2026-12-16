import { z } from 'zod';
import type { HubSettings } from './i18n';

export const CapabilitySchema = z.enum([
  'power',
  'brightness',
  'color_temp',
  'color_hs',
  'media_playback'
]);
export type Capability = z.infer<typeof CapabilitySchema>;

export const DeviceKindSchema = z.enum([
  'light',
  'outlet',
  'blind',
  'sensor',
  'media_player',
  'other'
]);
export type DeviceKind = z.infer<typeof DeviceKindSchema>;

export const PlaybackStateSchema = z.enum(['idle', 'playing', 'paused', 'stopped']);
export type PlaybackState = z.infer<typeof PlaybackStateSchema>;

export interface DeviceState {
  on?: boolean;
  brightness?: number; // 0-100
  colorTemp?: number; // Kelvin (e.g. 2200-4000)
  colorTempMin?: number;
  colorTempMax?: number;
  colorHue?: number; // 0-360
  colorSaturation?: number; // 0-1
  playbackState?: PlaybackState;
  mediaApp?: string;
  mediaTitle?: string;
  [key: string]: unknown;
}

export interface Device {
  id: string;
  integrationId: string;
  externalId: string;
  name: string;
  icon?: string;
  roomId?: string;
  roomName?: string;
  kind: DeviceKind;
  reachable: boolean;
  capabilities: Capability[];
  state: DeviceState;
  updatedAt: string;
}

export interface Room {
  id: string;
  integrationId: string;
  externalId: string;
  name: string;
  icon?: string;
}

export interface Scene {
  id: string;
  integrationId: string;
  externalId: string;
  name: string;
  description?: string;
  icon?: string;
  editable?: boolean;
}

export const DeviceCommandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('set_power'),
    on: z.boolean()
  }),
  z.object({
    type: z.literal('set_light'),
    on: z.boolean().optional(),
    brightness: z.number().min(0).max(100).optional(),
    colorTemp: z.number().min(1000).max(12000).optional(),
    colorHue: z.number().min(0).max(360).optional(),
    colorSaturation: z.number().min(0).max(1).optional(),
    transitionMs: z.number().int().min(0).max(60000).optional()
  }),
  z.object({
    type: z.literal('set_playback'),
    state: PlaybackStateSchema,
    mediaApp: z.string().optional(),
    mediaTitle: z.string().optional()
  })
]);
export type DeviceCommand = z.infer<typeof DeviceCommandSchema>;

export type IntegrationStatus = 'starting' | 'connected' | 'degraded' | 'disconnected' | 'stopped';

export interface IntegrationHealth {
  id: string;
  name: string;
  status: IntegrationStatus;
  message?: string;
  deviceCount: number;
  lastUpdatedAt: string;
}

interface BaseHubEvent {
  id: string;
  timestamp: string;
}

export type HubEvent =
  | (BaseHubEvent & {
      type: 'device.discovered';
      device: Device;
    })
  | (BaseHubEvent & {
      type: 'device.updated';
      device: Device;
      previousState: DeviceState;
      changedAttributes: string[];
    })
  | (BaseHubEvent & {
      type: 'device.removed';
      deviceId: string;
    })
  | (BaseHubEvent & {
      type: 'scene.triggered';
      sceneId: string;
      sceneName?: string;
    })
  | (BaseHubEvent & {
      type: 'scene.upserted';
      scene: Scene;
    })
  | (BaseHubEvent & {
      type: 'scene.removed';
      sceneId: string;
    })
  | (BaseHubEvent & {
      type: 'integration.status';
      health: IntegrationHealth;
    })
  | (BaseHubEvent & {
      type: 'rule.triggered';
      ruleId: string;
      ruleName: string;
      triggerEventId?: string;
    })
  | (BaseHubEvent & {
      type: 'rule.action_failed';
      ruleId: string;
      ruleName: string;
      error: string;
    })
  | (BaseHubEvent & {
      type: 'settings.updated';
      settings: HubSettings;
    });

export type HubEventInput =
  | Omit<Extract<HubEvent, { type: 'device.discovered' }>, 'id' | 'timestamp'>
  | Omit<Extract<HubEvent, { type: 'device.updated' }>, 'id' | 'timestamp'>
  | Omit<Extract<HubEvent, { type: 'device.removed' }>, 'id' | 'timestamp'>
  | Omit<Extract<HubEvent, { type: 'scene.triggered' }>, 'id' | 'timestamp'>
  | Omit<Extract<HubEvent, { type: 'scene.upserted' }>, 'id' | 'timestamp'>
  | Omit<Extract<HubEvent, { type: 'scene.removed' }>, 'id' | 'timestamp'>
  | Omit<Extract<HubEvent, { type: 'integration.status' }>, 'id' | 'timestamp'>
  | Omit<Extract<HubEvent, { type: 'rule.triggered' }>, 'id' | 'timestamp'>
  | Omit<Extract<HubEvent, { type: 'rule.action_failed' }>, 'id' | 'timestamp'>
  | Omit<Extract<HubEvent, { type: 'settings.updated' }>, 'id' | 'timestamp'>;

export interface HubSnapshot {
  devices: Device[];
  rooms: Room[];
  scenes: Scene[];
}

export function makeEntityId(integrationId: string, externalId: string): string {
  return `${integrationId}:${externalId}`;
}

export function parseEntityId(entityId: string): { integrationId: string; externalId: string } {
  const separatorIndex = entityId.indexOf(':');
  if (separatorIndex === -1) {
    throw new Error(`Invalid entity ID "${entityId}": missing integration prefix`);
  }
  return {
    integrationId: entityId.slice(0, separatorIndex),
    externalId: entityId.slice(separatorIndex + 1)
  };
}
