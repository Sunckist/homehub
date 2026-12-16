import { describe, expect, it } from 'vitest';
import type { Device } from './types';
import {
  formatActionHuman,
  formatConditionHuman,
  formatTriggerHuman,
  matchConditionPreset,
  matchTriggerPreset
} from './rule-presets';

const lamp: Device = {
  id: 'mock:window-lamp',
  integrationId: 'mock',
  externalId: 'window-lamp',
  name: 'Window Lamp',
  kind: 'light',
  reachable: true,
  capabilities: ['power', 'brightness'],
  state: { on: true, brightness: 60 },
  updatedAt: '2026-12-16T20:00:00Z'
};

const outlet: Device = {
  id: 'mock:coffee',
  integrationId: 'mock',
  externalId: 'coffee',
  name: 'Coffee Maker',
  kind: 'outlet',
  reachable: true,
  capabilities: ['power'],
  state: { on: false },
  updatedAt: '2026-12-16T20:00:00Z'
};

const tv: Device = {
  id: 'mock:google-tv',
  integrationId: 'mock',
  externalId: 'google-tv',
  name: 'Google TV',
  kind: 'media_player',
  reachable: true,
  capabilities: ['media_playback'],
  state: { playbackState: 'idle' },
  updatedAt: '2026-12-16T20:00:00Z'
};

const devices = new Map([
  [lamp.id, lamp],
  [outlet.id, outlet],
  [tv.id, tv]
]);

describe('rule-presets human formatting and matching', () => {
  it('formats common light, outlet, and media triggers in natural Swedish', () => {
    expect(
      formatTriggerHuman(
        { type: 'device_state_changed', deviceId: tv.id, attribute: 'playbackState', to: 'playing' },
        tv
      )
    ).toBe('Google TV börjar spela');

    expect(
      formatTriggerHuman(
        { type: 'device_state_changed', deviceId: lamp.id, attribute: 'on', to: true },
        lamp
      )
    ).toBe('Window Lamp tänds');

    expect(
      formatTriggerHuman(
        { type: 'device_state_changed', deviceId: outlet.id, attribute: 'on', to: false },
        outlet
      )
    ).toBe('Coffee Maker slås av');
  });

  it('formats and matches device_state conditions with friendly aliases and custom fallback', () => {
    const cond = {
      type: 'device_state' as const,
      deviceId: lamp.id,
      attribute: 'on',
      operator: 'eq' as const,
      value: true
    };
    expect(matchConditionPreset(cond, lamp)?.id).toBe('is_on');
    expect(formatConditionHuman(cond, (id) => devices.get(id))).toBe('Window Lamp är tänd');

    const brightCond = {
      type: 'device_state' as const,
      deviceId: lamp.id,
      attribute: 'brightness',
      operator: 'gt' as const,
      value: 50
    };
    expect(matchConditionPreset(brightCond, lamp)?.id).toBe('brightness_gt');
    expect(formatConditionHuman(brightCond, (id) => devices.get(id))).toBe(
      'Window Lamp har ljusstyrka över 50%'
    );

    const customCond = {
      type: 'device_state' as const,
      deviceId: lamp.id,
      attribute: 'colorTemp',
      operator: 'lt' as const,
      value: 2700
    };
    expect(matchConditionPreset(customCond, lamp)).toBeUndefined();
    expect(formatConditionHuman(customCond, (id) => devices.get(id))).toBe(
      'Window Lamp.colorTemp < 2700'
    );

    expect(
      matchTriggerPreset(
        { type: 'device_state_changed', deviceId: tv.id, attribute: 'playbackState', to: 'paused' },
        tv
      )?.id
    ).toBe('media_paused');
  });

  it('formats actions verb-first in natural Swedish', () => {
    const lookups = {
      device: (id: string) => devices.get(id),
      room: (id: string) =>
        id === 'mock:living-room'
          ? { id, integrationId: 'mock', externalId: 'living-room', name: 'Living Room' }
          : undefined,
      scene: (id: string) =>
        id === 'mock:movie-mode'
          ? { id, integrationId: 'mock', externalId: 'movie-mode', name: 'Movie Mode' }
          : undefined
    };

    expect(
      formatActionHuman(
        {
          type: 'device_command',
          deviceId: lamp.id,
          command: { type: 'set_light', on: true, brightness: 15 }
        },
        lookups
      )
    ).toBe('Tänd Window Lamp (15%)');

    expect(
      formatActionHuman(
        {
          type: 'device_command',
          deviceId: lamp.id,
          command: { type: 'set_light', on: false, brightness: 15 }
        },
        lookups
      )
    ).toBe('Släck Window Lamp');

    expect(
      formatActionHuman(
        { type: 'device_command', deviceId: outlet.id, command: { type: 'set_power', on: false } },
        lookups
      )
    ).toBe('Slå av Coffee Maker');

    expect(
      formatActionHuman(
        { type: 'room_command', roomId: 'mock:living-room', command: { type: 'set_power', on: false } },
        lookups
      )
    ).toBe('Släck alla i Living Room');

    expect(
      formatActionHuman({ type: 'scene_trigger', sceneId: 'mock:movie-mode' }, lookups)
    ).toBe('Aktivera scenen "Movie Mode"');
  });

  it('formats triggers, conditions, and actions in English when locale is en', () => {
    const lookups = {
      device: (id: string) => devices.get(id),
      room: (id: string) =>
        id === 'mock:living-room'
          ? { id, integrationId: 'mock', externalId: 'living-room', name: 'Living Room' }
          : undefined,
      scene: (id: string) =>
        id === 'mock:movie-mode'
          ? { id, integrationId: 'mock', externalId: 'movie-mode', name: 'Movie Mode' }
          : undefined
    };

    expect(
      formatTriggerHuman(
        { type: 'device_state_changed', deviceId: tv.id, attribute: 'playbackState', to: 'playing' },
        tv,
        'en'
      )
    ).toBe('Google TV starts playing');

    expect(
      formatConditionHuman(
        {
          type: 'device_state',
          deviceId: lamp.id,
          attribute: 'brightness',
          operator: 'gt',
          value: 50
        },
        (id) => devices.get(id),
        'en'
      )
    ).toBe('Window Lamp has brightness above 50%');

    expect(
      formatActionHuman(
        {
          type: 'device_command',
          deviceId: lamp.id,
          command: { type: 'set_light', on: true, brightness: 15 }
        },
        lookups,
        'en'
      )
    ).toBe('Turn on Window Lamp (15%)');

    expect(
      formatActionHuman(
        { type: 'scene_trigger', sceneId: 'mock:movie-mode' },
        lookups,
        'en'
      )
    ).toBe('Activate scene "Movie Mode"');
  });
});
