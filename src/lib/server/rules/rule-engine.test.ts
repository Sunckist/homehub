import { describe, expect, it, vi } from 'vitest';
import type { DeviceCommand, HubEvent } from '$lib/shared/types';
import { EventBus } from '../core/event-bus';
import { IntegrationManager, type Integration } from '../core/integration';
import { StateStore } from '../core/state-store';
import { FakeClock } from './clock';
import { RuleEngine } from './rule-engine';
import { InMemoryRuleStore } from './rule-store';

function createFixture(initialTime = '2026-12-16T20:30:00') {
  const bus = new EventBus();
  const state = new StateStore(bus);
  const integrations = new IntegrationManager(bus, state);
  const clock = new FakeClock(initialTime);
  const store = new InMemoryRuleStore();
  const commands: Array<{ externalId: string; command: DeviceCommand }> = [];

  const ikeaFake: Integration = {
    id: 'dirigera',
    name: 'Dirigera Fake',
    async start(ctx) {
      ctx.state.upsertDevice({
        id: 'dirigera:sofa-lamp',
        integrationId: 'dirigera',
        externalId: 'sofa-lamp',
        name: 'Sofa Lamp',
        roomId: 'dirigera:living-room',
        roomName: 'Living Room',
        kind: 'light',
        reachable: true,
        capabilities: ['power', 'brightness'],
        state: { on: true, brightness: 80 },
        updatedAt: clock.now().toISOString()
      });
    },
    async stop() {},
    async executeCommand(externalId, command) {
      commands.push({ externalId, command });
      if (command.type === 'set_light') {
        state.patchDeviceState(`dirigera:${externalId}`, {
          ...(command.on !== undefined ? { on: command.on } : {}),
          ...(command.brightness !== undefined ? { brightness: command.brightness } : {})
        });
      }
    }
  };

  const tvFake: Integration = {
    id: 'googletv',
    name: 'Google TV Fake',
    async start(ctx) {
      ctx.state.upsertDevice({
        id: 'googletv:living-room',
        integrationId: 'googletv',
        externalId: 'living-room',
        name: 'Living Room TV',
        roomId: 'dirigera:living-room',
        roomName: 'Living Room',
        kind: 'media_player',
        reachable: true,
        capabilities: ['media_playback'],
        state: { playbackState: 'paused' },
        updatedAt: clock.now().toISOString()
      });
    },
    async stop() {},
    async executeCommand() {}
  };

  integrations.register(ikeaFake);
  integrations.register(tvFake);

  const engine = new RuleEngine({ bus, state, integrations, store, clock });
  return { bus, state, integrations, clock, store, engine, commands };
}

describe('RuleEngine', () => {
  it('dims IKEA light when Google TV starts playing AND evening window AND light is on', async () => {
    const { bus, state, integrations, store, engine, commands } = createFixture('2026-12-16T21:00:00');
    await integrations.startAll();

    await store.create({
      id: 'movie-mode',
      name: 'Movie Mode',
      enabled: true,
      cooldownMs: 5000,
      trigger: {
        type: 'device_state_changed',
        deviceId: 'googletv:living-room',
        attribute: 'playbackState',
        to: 'playing'
      },
      conditions: [
        { type: 'time_window', after: '19:00', before: '01:00' },
        { type: 'device_state', deviceId: 'dirigera:sofa-lamp', attribute: 'on', operator: 'eq', value: true }
      ],
      actions: [
        {
          type: 'device_command',
          deviceId: 'dirigera:sofa-lamp',
          command: { type: 'set_light', on: true, brightness: 15 }
        }
      ]
    });

    const triggered: HubEvent[] = [];
    bus.on('rule.triggered', (e) => {
      triggered.push(e);
    });

    engine.start();
    state.patchDeviceState('googletv:living-room', { playbackState: 'playing' });
    await bus.waitForIdle();

    expect(commands).toEqual([
      { externalId: 'sofa-lamp', command: { type: 'set_light', on: true, brightness: 15 } }
    ]);
    expect(state.getDevice('dirigera:sofa-lamp')?.state.brightness).toBe(15);
    expect(triggered).toHaveLength(1);
    expect(store.get('movie-mode')?.lastTriggeredAt).toBeDefined();
  });

  it('does not trigger when a condition is false or cooldown has not elapsed', async () => {
    const { bus, state, integrations, clock, store, engine, commands } = createFixture('2026-12-16T14:00:00');
    await integrations.startAll();

    await store.create({
      id: 'evening-only',
      name: 'Evening Only',
      enabled: true,
      cooldownMs: 10_000,
      trigger: {
        type: 'device_state_changed',
        deviceId: 'googletv:living-room',
        attribute: 'playbackState',
        to: 'playing'
      },
      conditions: [{ type: 'time_window', after: '19:00', before: '23:59' }],
      actions: [
        { type: 'device_command', deviceId: 'dirigera:sofa-lamp', command: { type: 'set_power', on: false } }
      ]
    });

    engine.start();

    // Daytime -> should not trigger
    state.patchDeviceState('googletv:living-room', { playbackState: 'playing' });
    await bus.waitForIdle();
    expect(commands).toHaveLength(0);

    // Evening -> should trigger once
    clock.set('2026-12-16T20:00:00');
    state.patchDeviceState('googletv:living-room', { playbackState: 'paused' });
    state.patchDeviceState('googletv:living-room', { playbackState: 'playing' });
    await bus.waitForIdle();
    expect(commands).toHaveLength(1);

    // Within cooldown -> suppressed
    clock.advanceMs(3000);
    state.patchDeviceState('googletv:living-room', { playbackState: 'paused' });
    state.patchDeviceState('googletv:living-room', { playbackState: 'playing' });
    await bus.waitForIdle();
    expect(commands).toHaveLength(1);

    // After cooldown -> triggers again
    clock.advanceMs(8000);
    state.patchDeviceState('googletv:living-room', { playbackState: 'paused' });
    state.patchDeviceState('googletv:living-room', { playbackState: 'playing' });
    await bus.waitForIdle();
    expect(commands).toHaveLength(2);
  });

  it('emits rule.action_failed when an action throws without crashing the engine', async () => {
    const { bus, integrations, store, engine } = createFixture();
    await integrations.startAll();

    vi.spyOn(integrations, 'executeDeviceCommand').mockRejectedValueOnce(new Error('Device offline'));

    await store.create({
      id: 'failing-rule',
      name: 'Failing',
      enabled: true,
      cooldownMs: 0,
      trigger: {
        type: 'device_state_changed',
        deviceId: 'googletv:living-room',
        attribute: 'playbackState',
        to: 'playing'
      },
      conditions: [],
      actions: [
        { type: 'device_command', deviceId: 'dirigera:sofa-lamp', command: { type: 'set_power', on: true } }
      ]
    });

    const failures: string[] = [];
    bus.on('rule.action_failed', (e) => {
      failures.push(e.error);
    });

    await engine.runRuleManually('failing-rule');
    expect(failures).toEqual(['Device offline']);
  });
});
