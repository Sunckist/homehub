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

export function getTriggerPresetsForDevice(device?: Device): TriggerPreset[] {
  if (!device) return [];
  const presets: TriggerPreset[] = [];

  if (device.capabilities.includes('media_playback')) {
    presets.push(
      { id: 'media_playing', label: 'börjar spela', attribute: 'playbackState', to: 'playing' },
      { id: 'media_paused', label: 'pausas', attribute: 'playbackState', to: 'paused' },
      { id: 'media_stopped', label: 'stoppas', attribute: 'playbackState', to: 'stopped' },
      { id: 'media_idle', label: 'går till viloläge', attribute: 'playbackState', to: 'idle' }
    );
  }

  if (device.capabilities.includes('power')) {
    const isLight = device.kind === 'light';
    presets.push(
      { id: 'power_on', label: isLight ? 'tänds' : 'slås på', attribute: 'on', to: true },
      { id: 'power_off', label: isLight ? 'släcks' : 'slås av', attribute: 'on', to: false },
      { id: 'power_any', label: 'ändrar på/av-status', attribute: 'on' }
    );
  }

  if (device.capabilities.includes('brightness')) {
    presets.push({ id: 'brightness_changed', label: 'ändrar ljusstyrka', attribute: 'brightness' });
  }

  return presets;
}

export function getConditionPresetsForDevice(device?: Device): ConditionPreset[] {
  if (!device) return [];
  const presets: ConditionPreset[] = [];

  if (device.capabilities.includes('power')) {
    const isLight = device.kind === 'light';
    presets.push(
      {
        id: 'is_on',
        label: isLight ? 'är tänd' : 'är på',
        attribute: 'on',
        operator: 'eq',
        value: true
      },
      {
        id: 'is_off',
        label: isLight ? 'är släckt' : 'är av',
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
        label: 'har ljusstyrka över',
        attribute: 'brightness',
        operator: 'gt',
        needsNumberInput: true,
        defaultNumber: 50,
        unit: '%'
      },
      {
        id: 'brightness_lt',
        label: 'har ljusstyrka under',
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
        label: 'spelar',
        attribute: 'playbackState',
        operator: 'eq',
        value: 'playing'
      },
      {
        id: 'media_not_playing',
        label: 'spelar inte',
        attribute: 'playbackState',
        operator: 'neq',
        value: 'playing'
      },
      {
        id: 'media_is_paused',
        label: 'är pausad',
        attribute: 'playbackState',
        operator: 'eq',
        value: 'paused'
      },
      {
        id: 'media_is_stopped',
        label: 'är stoppad',
        attribute: 'playbackState',
        operator: 'eq',
        value: 'stopped'
      }
    );
  }

  return presets;
}

export function matchTriggerPreset(trigger: RuleTrigger, device?: Device): TriggerPreset | undefined {
  if (trigger.type !== 'device_state_changed') return undefined;
  const presets = getTriggerPresetsForDevice(device);
  return presets.find(
    (p) =>
      p.attribute === trigger.attribute &&
      p.to === trigger.to &&
      (p.from === undefined ? trigger.from === undefined : p.from === trigger.from)
  );
}

export function matchConditionPreset(
  condition: Extract<RuleCondition, { type: 'device_state' }>,
  device?: Device
): ConditionPreset | undefined {
  const presets = getConditionPresetsForDevice(device);
  return presets.find((p) => {
    if (p.attribute !== condition.attribute || p.operator !== condition.operator) return false;
    if (p.needsNumberInput) return typeof condition.value === 'number';
    return p.value === condition.value;
  });
}

export function formatTriggerHuman(trigger: RuleTrigger, device?: Device): string {
  const name = device?.name ?? trigger.deviceId;
  const preset = matchTriggerPreset(trigger, device);
  if (preset) {
    return `${name} ${preset.label}`;
  }

  if (trigger.to !== undefined) {
    return `${name} (${trigger.attribute} → ${String(trigger.to)})`;
  }
  return `${name} (${trigger.attribute} ändras)`;
}

export function formatTriggerTechnical(attribute: string, to?: string): string {
  const trimmed = to?.trim();
  if (trimmed) {
    return `${attribute} → ${trimmed}`;
  }
  return `${attribute} (ändras)`;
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
  lookupDevice: (id: string) => Device | undefined
): string {
  switch (condition.type) {
    case 'time_window':
      return `klockan är mellan ${condition.after} och ${condition.before}`;
    case 'device_state': {
      const device = lookupDevice(condition.deviceId);
      const name = device?.name ?? condition.deviceId;
      const preset = matchConditionPreset(condition, device);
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
      return `(${condition.conditions.map((c) => formatConditionHuman(c, lookupDevice)).join(' OCH ')})`;
    case 'any':
      return `(${condition.conditions.map((c) => formatConditionHuman(c, lookupDevice)).join(' ELLER ')})`;
    case 'not':
      return `inte (${formatConditionHuman(condition.condition, lookupDevice)})`;
  }
}

export function formatActionHuman(
  action: RuleAction,
  lookups: {
    device: (id: string) => Device | undefined;
    room: (id: string) => Room | undefined;
    scene: (id: string) => Scene | undefined;
  }
): string {
  switch (action.type) {
    case 'scene_trigger': {
      const scene = lookups.scene(action.sceneId);
      return `Aktivera scenen "${scene?.name ?? action.sceneId}"`;
    }

    case 'room_command': {
      const room = lookups.room(action.roomId)?.name ?? action.roomId;
      if (action.command.type === 'set_power') {
        return action.command.on ? `Tänd alla i ${room}` : `Släck alla i ${room}`;
      }
      if (action.command.type === 'set_light') {
        if (action.command.on === false) return `Släck alla i ${room}`;
        const details: string[] = [];
        if (action.command.brightness !== undefined) details.push(`${action.command.brightness}%`);
        if (action.command.colorTemp !== undefined) details.push(`${action.command.colorTemp}K`);
        const suffix = details.length > 0 ? ` (${details.join(', ')})` : '';
        return `Tänd alla i ${room}${suffix}`;
      }
      return `Styr rummet ${room}`;
    }

    case 'device_command': {
      const device = lookups.device(action.deviceId);
      const name = device?.name ?? action.deviceId;
      const isLight = device?.kind === 'light';

      if (action.command.type === 'set_light') {
        if (action.command.on === false) {
          return `Släck ${name}`;
        }
        const details: string[] = [];
        if (action.command.brightness !== undefined) details.push(`${action.command.brightness}%`);
        if (action.command.colorTemp !== undefined) details.push(`${action.command.colorTemp}K`);
        const suffix = details.length > 0 ? ` (${details.join(', ')})` : '';
        return action.command.on === undefined ? `Justera ${name}${suffix}` : `Tänd ${name}${suffix}`;
      }

      if (action.command.type === 'set_power') {
        if (isLight) {
          return action.command.on ? `Tänd ${name}` : `Släck ${name}`;
        }
        return action.command.on ? `Slå på ${name}` : `Slå av ${name}`;
      }

      switch (action.command.state) {
        case 'playing':
          return `Spela ${name}`;
        case 'paused':
          return `Pausa ${name}`;
        case 'stopped':
          return `Stoppa ${name}`;
        case 'idle':
          return `Sätt ${name} i viloläge`;
      }
    }
  }
}
