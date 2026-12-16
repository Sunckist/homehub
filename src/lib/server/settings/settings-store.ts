import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import {
  HubSettingsPatchSchema,
  HubSettingsSchema,
  type HubSettings,
  type HubSettingsPatch
} from '$lib/shared/i18n';

export interface SettingsStore {
  get(): HubSettings;
  update(patch: HubSettingsPatch): Promise<HubSettings>;
}

export class InMemorySettingsStore implements SettingsStore {
  private settings: HubSettings;

  constructor(initial?: Partial<HubSettings>) {
    this.settings = HubSettingsSchema.parse(initial ?? {});
  }

  get(): HubSettings {
    return { ...this.settings };
  }

  async update(patch: HubSettingsPatch): Promise<HubSettings> {
    const parsedPatch = HubSettingsPatchSchema.parse(patch);
    this.settings = HubSettingsSchema.parse({
      ...this.settings,
      ...parsedPatch
    });
    return this.get();
  }
}

const SettingsFileSchema = z.object({
  version: z.literal(1).default(1),
  settings: HubSettingsSchema
});

export class JsonFileSettingsStore implements SettingsStore {
  private readonly memory: InMemorySettingsStore;
  private writeQueue: Promise<void> = Promise.resolve();

  private constructor(
    private readonly filePath: string,
    initial: HubSettings
  ) {
    this.memory = new InMemorySettingsStore(initial);
  }

  static async load(filePath: string): Promise<JsonFileSettingsStore> {
    try {
      const raw = await readFile(filePath, 'utf-8');
      const parsed = SettingsFileSchema.parse(JSON.parse(raw));
      return new JsonFileSettingsStore(filePath, parsed.settings);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
        return new JsonFileSettingsStore(filePath, HubSettingsSchema.parse({}));
      }
      throw error;
    }
  }

  get(): HubSettings {
    return this.memory.get();
  }

  async update(patch: HubSettingsPatch): Promise<HubSettings> {
    const updated = await this.memory.update(patch);
    await this.persist();
    return updated;
  }

  private persist(): Promise<void> {
    const snapshot = JSON.stringify(
      {
        version: 1,
        settings: this.memory.get()
      },
      null,
      2
    );

    const nextWrite = this.writeQueue.then(async () => {
      await mkdir(dirname(this.filePath), { recursive: true });
      const tempPath = `${this.filePath}.${randomUUID()}.tmp`;
      await writeFile(tempPath, `${snapshot}\n`, 'utf-8');
      await rename(tempPath, this.filePath);
    });

    this.writeQueue = nextWrite.catch(() => {});
    return nextWrite;
  }
}
