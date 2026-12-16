import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { JsonFileRuleStore } from './rule-store';

describe('JsonFileRuleStore', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  it('persists created, updated, and deleted rules atomically across reloads', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'homehub-rules-'));
    tempDirs.push(dir);
    const filePath = join(dir, 'rules.json');

    const store = await JsonFileRuleStore.load(filePath);
    expect(store.list()).toEqual([]);

    const created = await store.create({
      name: 'Evening Light',
      enabled: true,
      cooldownMs: 1000,
      trigger: {
        type: 'device_state_changed',
        deviceId: 'mock:tv',
        attribute: 'playbackState',
        to: 'playing'
      },
      conditions: [],
      actions: [
        { type: 'device_command', deviceId: 'mock:lamp', command: { type: 'set_power', on: false } }
      ]
    });

    await store.markTriggered(created.id, '2026-12-16T20:15:00.000Z');

    const reloaded = await JsonFileRuleStore.load(filePath);
    expect(reloaded.list()).toHaveLength(1);
    expect(reloaded.get(created.id)?.name).toBe('Evening Light');
    expect(reloaded.get(created.id)?.lastTriggeredAt).toBe('2026-12-16T20:15:00.000Z');

    await reloaded.update(created.id, {
      ...created,
      name: 'Movie Light',
      enabled: false
    });

    const reloaded2 = await JsonFileRuleStore.load(filePath);
    expect(reloaded2.get(created.id)?.name).toBe('Movie Light');
    expect(reloaded2.get(created.id)?.enabled).toBe(false);

    expect(await reloaded2.delete(created.id)).toBe(true);
    const reloaded3 = await JsonFileRuleStore.load(filePath);
    expect(reloaded3.list()).toHaveLength(0);
  });
});
