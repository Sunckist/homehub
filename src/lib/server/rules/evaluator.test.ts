import { describe, expect, it } from 'vitest';
import type { RuleCondition } from '$lib/shared/rules';
import { EventBus } from '../core/event-bus';
import { StateStore } from '../core/state-store';
import { FakeClock } from './clock';
import { evaluateCondition, evaluateConditions, matchesTrigger } from './evaluator';

describe('Rule evaluator', () => {
  it('matches device_state_changed trigger with optional from/to filters', () => {
    const event = {
      id: 'evt-1',
      timestamp: '2026-12-16T20:00:00.000Z',
      type: 'device.updated' as const,
      device: {
        id: 'googletv:living-room',
        integrationId: 'googletv',
        externalId: 'living-room',
        name: 'Google TV',
        kind: 'media_player' as const,
        reachable: true,
        capabilities: ['media_playback' as const],
        state: { playbackState: 'playing' as const },
        updatedAt: '2026-12-16T20:00:00.000Z'
      },
      previousState: { playbackState: 'paused' as const },
      changedAttributes: ['playbackState']
    };

    expect(
      matchesTrigger(
        {
          type: 'device_state_changed',
          deviceId: 'googletv:living-room',
          attribute: 'playbackState',
          to: 'playing'
        },
        event
      )
    ).toBe(true);

    expect(
      matchesTrigger(
        {
          type: 'device_state_changed',
          deviceId: 'googletv:living-room',
          attribute: 'playbackState',
          from: 'idle',
          to: 'playing'
        },
        event
      )
    ).toBe(false);
  });

  it('evaluates daytime and overnight time_window conditions', () => {
    const state = new StateStore(new EventBus());
    const overnight: RuleCondition = { type: 'time_window', after: '22:00', before: '06:00' };
    const daytime: RuleCondition = { type: 'time_window', after: '08:00', before: '17:00' };

    expect(evaluateCondition(overnight, state, new FakeClock('2026-12-16T23:30:00'))).toBe(true);
    expect(evaluateCondition(overnight, state, new FakeClock('2026-12-16T03:15:00'))).toBe(true);
    expect(evaluateCondition(overnight, state, new FakeClock('2026-12-16T12:00:00'))).toBe(false);

    expect(evaluateCondition(daytime, state, new FakeClock('2026-12-16T12:00:00'))).toBe(true);
    expect(evaluateCondition(daytime, state, new FakeClock('2026-12-16T17:00:00'))).toBe(false);
  });

  it('evaluates compound all/any/not conditions with numeric and boolean operators', () => {
    const state = new StateStore(new EventBus());
    state.upsertDevice({
      id: 'dirigera:sofa',
      integrationId: 'dirigera',
      externalId: 'sofa',
      name: 'Sofa Lamp',
      kind: 'light',
      reachable: true,
      capabilities: ['power', 'brightness'],
      state: { on: true, brightness: 80 },
      updatedAt: '2026-12-16T20:00:00.000Z'
    });

    const clock = new FakeClock('2026-12-16T20:30:00');
    const conditions: RuleCondition[] = [
      {
        type: 'all',
        conditions: [
          { type: 'device_state', deviceId: 'dirigera:sofa', attribute: 'on', operator: 'eq', value: true },
          { type: 'device_state', deviceId: 'dirigera:sofa', attribute: 'brightness', operator: 'gt', value: 50 }
        ]
      },
      {
        type: 'not',
        condition: { type: 'time_window', after: '08:00', before: '17:00' }
      }
    ];

    expect(evaluateConditions(conditions, state, clock)).toBe(true);
  });
});
