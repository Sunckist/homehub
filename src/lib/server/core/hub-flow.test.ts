import { describe, expect, it } from 'vitest';
import { EventBus } from './event-bus';
import { IntegrationManager } from './integration';
import { StateStore } from './state-store';
import { MockIntegration } from '../integrations/mock/mock-integration';
import { FakeClock } from '../rules/clock';
import { RuleEngine } from '../rules/rule-engine';
import { InMemoryRuleStore } from '../rules/rule-store';

describe('HomeHub end-to-end flow with MockIntegration', () => {
  it('connects Google TV playback events to IKEA lighting rules and scenes', async () => {
    const bus = new EventBus();
    const state = new StateStore(bus);
    const integrations = new IntegrationManager(bus, state);
    const mock = new MockIntegration();
    integrations.register(mock);

    const clock = new FakeClock('2026-12-16T20:30:00');
    const ruleStore = new InMemoryRuleStore();
    const ruleEngine = new RuleEngine({ bus, state, integrations, store: ruleStore, clock });

    await integrations.startAll();
    ruleEngine.start();

    await ruleStore.create({
      id: 'tv-play-dim',
      name: 'Movie mode when Google TV plays',
      enabled: true,
      cooldownMs: 0,
      trigger: {
        type: 'device_state_changed',
        deviceId: 'mock:google-tv',
        attribute: 'playbackState',
        to: 'playing'
      },
      conditions: [
        { type: 'time_window', after: '18:00', before: '02:00' },
        { type: 'device_state', deviceId: 'mock:sofa-lamp', attribute: 'on', operator: 'eq', value: true }
      ],
      actions: [{ type: 'scene_trigger', sceneId: 'mock:movie-mode' }]
    });

    await ruleStore.create({
      id: 'tv-pause-brighten',
      name: 'Brighten light on pause',
      enabled: true,
      cooldownMs: 0,
      trigger: {
        type: 'device_state_changed',
        deviceId: 'mock:google-tv',
        attribute: 'playbackState',
        from: 'playing',
        to: 'paused'
      },
      conditions: [],
      actions: [
        {
          type: 'device_command',
          deviceId: 'mock:sofa-lamp',
          command: { type: 'set_light', on: true, brightness: 65 }
        }
      ]
    });

    // Start playing -> triggers movie-mode scene
    await mock.simulatePlayback('playing', { mediaApp: 'Apple TV+', mediaTitle: 'Silo' });
    await bus.waitForIdle();

    expect(state.getDevice('mock:sofa-lamp')?.state.brightness).toBe(12);
    expect(state.getDevice('mock:window-lamp')?.state.on).toBe(false);

    // Pause playback -> restores sofa lamp to 65%
    await mock.simulatePlayback('paused');
    await bus.waitForIdle();

    expect(state.getDevice('mock:sofa-lamp')?.state.brightness).toBe(65);
    expect(state.getDevice('mock:sofa-lamp')?.state.on).toBe(true);

    // Trigger all-off scene
    await integrations.triggerScene('mock:all-off');
    expect(state.getDevice('mock:sofa-lamp')?.state.on).toBe(false);
    expect(state.getDevice('mock:coffee-plug')?.state.on).toBe(false);
  });
});
