import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';
import { MockIntegration } from './integrations/mock/mock-integration';
import { InMemoryRuleStore } from './rules/rule-store';
import { InMemorySceneStore } from './scenes/scene-store';
import { InMemorySettingsStore } from './settings/settings-store';
import { HomeHubRuntime } from './runtime';
import { POST as sendCommand } from '../../routes/api/devices/[id]/command/+server';
import { GET as listDevices } from '../../routes/api/devices/+server';
import { GET as streamEvents } from '../../routes/api/events/+server';
import { GET as listRules, POST as createRule } from '../../routes/api/rules/+server';
import { GET as getSettings, PATCH as patchSettings } from '../../routes/api/settings/+server';

describe('Config & HomeHubRuntime & API routes', () => {
  it('enables mock integration automatically when DIRIGERA_ACCESS_TOKEN is unset', () => {
    expect(loadConfig({}).enableMockIntegration).toBe(true);
    expect(loadConfig({ DIRIGERA_ACCESS_TOKEN: 'abc' }).enableMockIntegration).toBe(false);
    expect(
      loadConfig({ DIRIGERA_ACCESS_TOKEN: 'abc', ENABLE_MOCK_INTEGRATION: 'true' })
        .enableMockIntegration
    ).toBe(true);
  });

  it('serves devices, executes commands, creates rules, and streams SSE events', async () => {
    const hub = await HomeHubRuntime.create({
      integrations: [new MockIntegration()],
      ruleStore: new InMemoryRuleStore(),
      sceneStore: new InMemorySceneStore(),
      settingsStore: new InMemorySettingsStore()
    });
    await hub.start();

    const locals = { hub } as App.Locals;

    const devicesRes = await listDevices({ locals } as never);
    const devicesData = await devicesRes.json();
    expect(devicesData.devices.length).toBeGreaterThanOrEqual(5);

    const cmdReq = new Request('http://localhost/api/devices/mock:sofa-lamp/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'set_light', on: true, brightness: 22 })
    });
    const cmdRes = await sendCommand({
      params: { id: 'mock:sofa-lamp' },
      request: cmdReq,
      locals
    } as never);
    expect(cmdRes.status).toBe(200);
    const cmdData = await cmdRes.json();
    expect(cmdData.device.state.brightness).toBe(22);

    const createRuleReq = new Request('http://localhost/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'TV dim',
        enabled: true,
        cooldownMs: 0,
        trigger: {
          type: 'device_state_changed',
          deviceId: 'mock:google-tv',
          attribute: 'playbackState',
          to: 'playing'
        },
        conditions: [],
        actions: [{ type: 'scene_trigger', sceneId: 'mock:movie-mode' }]
      })
    });
    const createRes = await createRule({ request: createRuleReq, locals } as never);
    expect(createRes.status).toBe(201);

    const rulesRes = await listRules({ locals } as never);
    expect((await rulesRes.json()).rules).toHaveLength(1);

    const initialSettingsRes = await getSettings({ locals } as never);
    expect((await initialSettingsRes.json()).settings).toEqual({ locale: 'sv' });

    const patchSettingsReq = new Request('http://localhost/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ locale: 'en' })
    });
    const patchSettingsRes = await patchSettings({ request: patchSettingsReq, locals } as never);
    expect(patchSettingsRes.status).toBe(200);
    expect((await patchSettingsRes.json()).settings).toEqual({ locale: 'en' });

    // Verify SSE stream delivers live events
    const abortController = new AbortController();
    const sseRes = await streamEvents({
      locals,
      request: new Request('http://localhost/api/events', { signal: abortController.signal })
    } as never);
    expect(sseRes.headers.get('Content-Type')).toBe('text/event-stream');

    const reader = sseRes.body!.getReader();
    const decoder = new TextDecoder();

    const firstChunk = await reader.read();
    expect(decoder.decode(firstChunk.value)).toContain('event: ready');

    await hub.integrations.executeDeviceCommand('mock:coffee-plug', { type: 'set_power', on: true });
    const secondChunk = await reader.read();
    const eventText = decoder.decode(secondChunk.value);
    expect(eventText).toContain('event: hub');
    expect(eventText).toContain('mock:coffee-plug');

    abortController.abort();
    await hub.stop();
  });
});
