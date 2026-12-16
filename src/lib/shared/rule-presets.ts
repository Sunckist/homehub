import { DEFAULT_LOCALE, translate, type Locale } from './i18n';
import type {
  ComparisonOperator,
  PrimitiveValue,
  RuleAction,
  RuleCondition,
  RuleTrigger
} from './rules';
import type { Device, Room, Scene } from './types';

export interface TriggerPreset {
  id: string;
  label: string;
  attribute: string;
  to?: PrimitiveValue;
  from?: PrimitiveValue;
}

export interface ConditionPreset {
  id: string;
  label: string;
  attribute: string;
  operator: ComparisonOperator;
  /** Fixed value when needsNumberInput is false */
  value?: PrimitiveValue;
  /** When true, UI renders a number input with this default & unit */
  needsNumberInput?: boolean;
  defaultNumber?: number;
  unit?: string;
}

export function getTriggerPresetsForDevice(
  device?: Device,
  locale: Locale = DEFAULT_LOCALE
): TriggerPreset[] {
  if (!device) return [];
  const presets: TriggerPreset[] = [];

  if (device.capabilities.includes('media_playback')) {
    presets.push(
      {
        id: 'media_playing',
        label: translate(locale, 'rulePresets.trigger.mediaPlaying'),
        attribute: 'playbackState',
        to: 'playing'
      },
      {
        id: 'media_paused',
        label: translate(locale, 'rulePresets.trigger.mediaPaused'),
        attribute: 'playbackState',
        to: 'paused'
      },
      {
        id: 'media_stopped',
        label: translate(locale, 'rulePresets.trigger.mediaStopped'),
        attribute: 'playbackState',
        to: 'stopped'
      },
      {
        id: 'media_idle',
        label: translate(locale, 'rulePresets.trigger.mediaIdle'),
        attribute: 'playbackState',
        to: 'idle'
      }
    );
  }

  if (device.capabilities.includes('power')) {
    const isLight = device.kind === 'light';
    presets.push(
      {
        id: 'power_on',
        label: translate(
          locale,
          isLight ? 'rulePresets.trigger.lightOn' : 'rulePresets.trigger.powerOn'
        ),
        attribute: 'on',
        to: true
      },
      {
        id: 'power_off',
        label: translate(
          locale,
          isLight ? 'rulePresets.trigger.lightOff' : 'rulePresets.trigger.powerOff'
        ),
        attribute: 'on',
        to: false
      },
      {
        id: 'power_any',
        label: translate(locale, 'rulePresets.trigger.powerAny'),
        attribute: 'on'
      }
    );
  }

  if (device.capabilities.includes('brightness')) {
    presets.push({
      id: 'brightness_changed',
      label: translate(locale, 'rulePresets.trigger.brightnessChanged'),
      attribute: 'brightness'
    });
  }

  return presets;
}

export function getConditionPresetsForDevice(
  device?: Device,
  locale: Locale = DEFAULT_LOCALE
): ConditionPreset[] {
  if (!device) return [];
  const presets: ConditionPreset[] = [];

  if (device.capabilities.includes('power')) {
    const isLight = device.kind === 'light';
    presets.push(
      {
        id: 'is_on',
        label: translate(
          locale,
          isLight ? 'rulePresets.condition.lightIsOn' : 'rulePresets.condition.powerIsOn'
        ),
        attribute: 'on',
        operator: 'eq',
        value: true
      },
      {
        id: 'is_off',
        label: translate(
          locale,
          isLight ? 'rulePresets.condition.lightIsOff' : 'rulePresets.condition.powerIsOff'
        ),
        attribute: 'on',
        operator: 'eq',
        value: false
      }
    );
  }

  if (device.capabilities.includes('brightness')) {
    presets.push(
      {
        id: 'brightness_gt',
        label: translate(locale, 'rulePresets.condition.brightnessGt'),
        attribute: 'brightness',
        operator: 'gt',
        needsNumberInput: true,
        defaultNumber: 50,
        unit: '%'
      },
      {
        id: 'brightness_lt',
        label: translate(locale, 'rulePresets.condition.brightnessLt'),
        attribute: 'brightness',
        operator: 'lt',
        needsNumberInput: true,
        defaultNumber: 30,
        unit: '%'
      }
    );
  }

  if (device.capabilities.includes('media_playback')) {
    presets.push(
      {
        id: 'media_is_playing',
        label: translate(locale, 'rulePresets.condition.mediaIsPlaying'),
        attribute: 'playbackState',
        operator: 'eq',
        value: 'playing'
      },
      {
        id: 'media_not_playing',
        label: translate(locale, 'rulePresets.condition.mediaNotPlaying'),
        attribute: 'playbackState',
        operator: 'neq',
        value: 'playing'
      },
      {
        id: 'media_is_paused',
        label: translate(locale, 'rulePresets.condition.mediaIsPaused'),
        attribute: 'playbackState',
        operator: 'eq',
        value: 'paused'
      },
      {
        id: 'media_is_stopped',
        label: translate(locale, 'rulePresets.condition.mediaIsStopped'),
        attribute: 'playbackState',
        operator: 'eq',
        value: 'stopped'
      }
    );
  }

  return presets;
}

export function matchTriggerPreset(
  trigger: RuleTrigger,
  device?: Device,
  locale: Locale = DEFAULT_LOCALE
): TriggerPreset | undefined {
  if (trigger.type !== 'device_state_changed') return undefined;
  const presets = getTriggerPresetsForDevice(device, locale);
  return presets.find(
    (p) =>
      p.attribute === trigger.attribute &&
      p.to === trigger.to &&
      (p.from === undefined ? trigger.from === undefined : p.from === trigger.from)
  );
}

export function matchConditionPreset(
  condition: Extract<RuleCondition, { type: 'device_state' }>,
  device?: Device,
  locale: Locale = DEFAULT_LOCALE
): ConditionPreset | undefined {
  const presets = getConditionPresetsForDevice(device, locale);
  return presets.find((p) => {
    if (p.attribute !== condition.attribute || p.operator !== condition.operator) return false;
    if (p.needsNumberInput) return typeof condition.value === 'number';
    return p.value === condition.value;
  });
}

export function formatTriggerHuman(
  trigger: RuleTrigger,
  device?: Device,
  locale: Locale = DEFAULT_LOCALE
): string {
  const name = device?.name ?? trigger.deviceId;
  const preset = matchTriggerPreset(trigger, device, locale);
  if (preset) {
    return `${name} ${preset.label}`;
  }

  if (trigger.to !== undefined) {
    return `${name} (${trigger.attribute} → ${String(trigger.to)})`;
  }
  return translate(locale, 'rulePresets.trigger.attrChanges', {
    name,
    attribute: trigger.attribute
  });
}

export function formatTriggerTechnical(
  attribute: string,
  to?: string,
  locale: Locale = DEFAULT_LOCALE
): string {
  const trimmed = to?.trim();
  if (trimmed) {
    return `${attribute} → ${trimmed}`;
  }
  return translate(locale, 'rulePresets.trigger.technicalChanges', { attribute });
}

export function formatConditionTechnical(
  attribute: string,
  operator: ComparisonOperator,
  value: string
): string {
  const opSymbols: Record<ComparisonOperator, string> = {
    eq: '=',
    neq: '≠',
    gt: '>',
    gte: '≥',
    lt: '<',
    lte: '≤'
  };
  return `${attribute} ${opSymbols[operator]} ${value}`;
}

export function formatConditionHuman(
  condition: RuleCondition,
  lookupDevice: (id: string) => Device | undefined,
  locale: Locale = DEFAULT_LOCALE
): string {
  switch (condition.type) {
    case 'time_window':
      return translate(locale, 'rulePresets.condition.timeWindow', {
        after: condition.after,
        before: condition.before
      });
    case 'device_state': {
      const device = lookupDevice(condition.deviceId);
      const name = device?.name ?? condition.deviceId;
      const preset = matchConditionPreset(condition, device, locale);
      if (preset) {
        if (preset.needsNumberInput) {
          return `${name} ${preset.label} ${String(condition.value)}${preset.unit ?? ''}`;
        }
        return `${name} ${preset.label}`;
      }
      const opSymbols: Record<ComparisonOperator, string> = {
        eq: '=',
        neq: '≠',
        gt: '>',
        gte: '≥',
        lt: '<',
        lte: '≤'
      };
      return `${name}.${condition.attribute} ${opSymbols[condition.operator]} ${String(condition.value)}`;
    }
    case 'all':
      return `(${condition.conditions
        .map((c) => formatConditionHuman(c, lookupDevice, locale))
        .join(translate(locale, 'rulePresets.condition.andJoin'))})`;
    case 'any':
      return `(${condition.conditions
        .map((c) => formatConditionHuman(c, lookupDevice, locale))
        .join(translate(locale, 'rulePresets.condition.orJoin'))})`;
    case 'not':
      return translate(locale, 'rulePresets.condition.not', {
        condition: formatConditionHuman(condition.condition, lookupDevice, locale)
      });
  }
}

export function formatActionHuman(
  action: RuleAction,
  lookups: {
    device: (id: string) => Device | undefined;
    room: (id: string) => Room | undefined;
    scene: (id: string) => Scene | undefined;
  },
  locale: Locale = DEFAULT_LOCALE
): string {
  switch (action.type) {
    case 'scene_trigger': {
      const scene = lookups.scene(action.sceneId);
      return translate(locale, 'rulePresets.action.sceneTrigger', {
        name: scene?.name ?? action.sceneId
      });
    }

    case 'room_command': {
      const room = lookups.room(action.roomId)?.name ?? action.roomId;
      if (action.command.type === 'set_power') {
        return translate(
          locale,
          action.command.on
            ? 'rulePresets.action.roomTurnOn'
            : 'rulePresets.action.roomTurnOff',
          { room, suffix: '' }
        );
      }
      if (action.command.type === 'set_light') {
        if (action.command.on === false) {
          return translate(locale, 'rulePresets.action.roomTurnOff', { room });
        }
        const details: string[] = [];
        if (action.command.brightness !== undefined) details.push(`${action.command.brightness}%`);
        if (action.command.colorTemp !== undefined) details.push(`${action.command.colorTemp}K`);
        const suffix = details.length > 0 ? ` (${details.join(', ')})` : '';
        return translate(locale, 'rulePresets.action.roomTurnOn', { room, suffix });
      }
      return translate(locale, 'rulePresets.action.roomControl', { room });
    }

    case 'device_command': {
      const device = lookups.device(action.deviceId);
      const name = device?.name ?? action.deviceId;
      const isLight = device?.kind === 'light';

      if (action.command.type === 'set_light') {
        if (action.command.on === false) {
          return translate(locale, 'rulePresets.action.lightTurnOff', { name });
        }
        const details: string[] = [];
        if (action.command.brightness !== undefined) details.push(`${action.command.brightness}%`);
        if (action.command.colorTemp !== undefined) details.push(`${action.command.colorTemp}K`);
        const suffix = details.length > 0 ? ` (${details.join(', ')})` : '';
        return translate(
          locale,
          action.command.on === undefined
            ? 'rulePresets.action.lightAdjust'
            : 'rulePresets.action.lightTurnOn',
          { name, suffix }
        );
      }

      if (action.command.type === 'set_power') {
        if (isLight) {
          return translate(
            locale,
            action.command.on
              ? 'rulePresets.action.lightTurnOn'
              : 'rulePresets.action.lightTurnOff',
            { name, suffix: '' }
          );
        }
        return translate(
          locale,
          action.command.on
            ? 'rulePresets.action.powerTurnOn'
            : 'rulePresets.action.powerTurnOff',
          { name }
        );
      }

      switch (action.command.state) {
        case 'playing':
          return translate(locale, 'rulePresets.action.mediaPlay', { name });
        case 'paused':
          return translate(locale, 'rulePresets.action.mediaPause', { name });
        case 'stopped':
          return translate(locale, 'rulePresets.action.mediaStop', { name });
        case 'idle':
          return translate(locale, 'rulePresets.action.mediaIdle', { name });
      }
    }
  }
}
