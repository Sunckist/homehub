import type { ComparisonOperator, RuleCondition, RuleTrigger } from '$lib/shared/rules';
import type { HubEvent } from '$lib/shared/types';
import type { StateStore } from '../core/state-store';
import type { Clock } from './clock';

function parseTimeToMinutes(hhmm: string): number {
  const [hoursStr, minutesStr] = hhmm.split(':');
  return Number(hoursStr) * 60 + Number(minutesStr);
}

function compareValues(actual: unknown, operator: ComparisonOperator, expected: unknown): boolean {
  switch (operator) {
    case 'eq':
      return actual === expected;
    case 'neq':
      return actual !== expected;
    case 'gt':
      return typeof actual === 'number' && typeof expected === 'number' && actual > expected;
    case 'gte':
      return typeof actual === 'number' && typeof expected === 'number' && actual >= expected;
    case 'lt':
      return typeof actual === 'number' && typeof expected === 'number' && actual < expected;
    case 'lte':
      return typeof actual === 'number' && typeof expected === 'number' && actual <= expected;
  }
}

export function matchesTrigger(
  trigger: RuleTrigger,
  event: Extract<HubEvent, { type: 'device.updated' }>
): boolean {
  if (trigger.type !== 'device_state_changed') {
    return false;
  }

  if (event.device.id !== trigger.deviceId) {
    return false;
  }

  if (!event.changedAttributes.includes(trigger.attribute)) {
    return false;
  }

  const prevValue = event.previousState[trigger.attribute];
  const nextValue = event.device.state[trigger.attribute];

  if (trigger.from !== undefined && prevValue !== trigger.from) {
    return false;
  }

  if (trigger.to !== undefined && nextValue !== trigger.to) {
    return false;
  }

  return true;
}

export function evaluateCondition(
  condition: RuleCondition,
  state: StateStore,
  clock: Clock
): boolean {
  switch (condition.type) {
    case 'device_state': {
      const device = state.getDevice(condition.deviceId);
      if (!device) return false;
      const actual = device.state[condition.attribute];
      return compareValues(actual, condition.operator, condition.value);
    }

    case 'time_window': {
      const now = clock.now();
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const afterMinutes = parseTimeToMinutes(condition.after);
      const beforeMinutes = parseTimeToMinutes(condition.before);

      if (afterMinutes === beforeMinutes) {
        return true;
      }
      if (afterMinutes < beforeMinutes) {
        return nowMinutes >= afterMinutes && nowMinutes < beforeMinutes;
      }
      // Overnight window (e.g. 22:00 -> 06:00)
      return nowMinutes >= afterMinutes || nowMinutes < beforeMinutes;
    }

    case 'all':
      return condition.conditions.every((sub) => evaluateCondition(sub, state, clock));

    case 'any':
      return condition.conditions.some((sub) => evaluateCondition(sub, state, clock));

    case 'not':
      return !evaluateCondition(condition.condition, state, clock);
  }
}

export function evaluateConditions(
  conditions: RuleCondition[],
  state: StateStore,
  clock: Clock
): boolean {
  return conditions.every((condition) => evaluateCondition(condition, state, clock));
}
