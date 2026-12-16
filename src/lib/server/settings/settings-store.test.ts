import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { InMemorySettingsStore, JsonFileSettingsStore } from './settings-store';

describe('SettingsStore', () => {
  it('defaults to Swedish locale and updates settings in memory', async () => {
    const store = new InMemorySettingsStore();
    expect(store.get()).toEqual({ locale: 'sv' });

    const updated = await store.update({ locale: 'en' });
    expect(updated).toEqual({ locale: 'en' });
    expect(store.get()).toEqual({ locale: 'en' });
  });

  it('persists settings atomically across reloads with JsonFileSettingsStore', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'homehub-settings-'));
    try {
      const filePath = join(dir, 'settings.json');

      const store1 = await JsonFileSettingsStore.load(filePath);
      expect(store1.get()).toEqual({ locale: 'sv' });

      await store1.update({ locale: 'en' });

      const store2 = await JsonFileSettingsStore.load(filePath);
      expect(store2.get()).toEqual({ locale: 'en' });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
