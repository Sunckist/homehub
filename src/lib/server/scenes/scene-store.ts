import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import {
  CustomSceneInputSchema,
  CustomSceneSchema,
  type CustomScene,
  type CustomSceneInput
} from '$lib/shared/scenes';

export interface SceneStore {
  list(): CustomScene[];
  get(id: string): CustomScene | undefined;
  create(input: CustomSceneInput): Promise<CustomScene>;
  update(id: string, input: CustomSceneInput): Promise<CustomScene | undefined>;
  delete(id: string): Promise<boolean>;
}

export class InMemorySceneStore implements SceneStore {
  private readonly scenes = new Map<string, CustomScene>();

  constructor(initialScenes: CustomScene[] = []) {
    for (const scene of initialScenes) {
      this.scenes.set(scene.id, CustomSceneSchema.parse(scene));
    }
  }

  list(): CustomScene[] {
    return [...this.scenes.values()].sort((a, b) => a.name.localeCompare(b.name, 'sv'));
  }

  get(id: string): CustomScene | undefined {
    return this.scenes.get(id);
  }

  async create(input: CustomSceneInput): Promise<CustomScene> {
    const parsed = CustomSceneInputSchema.parse(input);
    const id = parsed.id ?? randomUUID();
    if (this.scenes.has(id)) {
      throw new Error(`Scene with id "${id}" already exists`);
    }
    const scene = CustomSceneSchema.parse({ ...parsed, id });
    this.scenes.set(id, scene);
    return scene;
  }

  async update(id: string, input: CustomSceneInput): Promise<CustomScene | undefined> {
    if (!this.scenes.has(id)) return undefined;
    const parsed = CustomSceneInputSchema.parse(input);
    const updated = CustomSceneSchema.parse({ ...parsed, id });
    this.scenes.set(id, updated);
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    return this.scenes.delete(id);
  }
}

const ScenesFileSchema = z.object({
  version: z.literal(1).default(1),
  scenes: z.array(CustomSceneSchema)
});

export class JsonFileSceneStore implements SceneStore {
  private readonly memory: InMemorySceneStore;
  private writeQueue: Promise<void> = Promise.resolve();

  private constructor(
    private readonly filePath: string,
    initialScenes: CustomScene[]
  ) {
    this.memory = new InMemorySceneStore(initialScenes);
  }

  static async load(filePath: string): Promise<JsonFileSceneStore> {
    try {
      const raw = await readFile(filePath, 'utf-8');
      const parsed = ScenesFileSchema.parse(JSON.parse(raw));
      return new JsonFileSceneStore(filePath, parsed.scenes);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
        return new JsonFileSceneStore(filePath, []);
      }
      throw error;
    }
  }

  list(): CustomScene[] {
    return this.memory.list();
  }

  get(id: string): CustomScene | undefined {
    return this.memory.get(id);
  }

  async create(input: CustomSceneInput): Promise<CustomScene> {
    const created = await this.memory.create(input);
    await this.persist();
    return created;
  }

  async update(id: string, input: CustomSceneInput): Promise<CustomScene | undefined> {
    const updated = await this.memory.update(id, input);
    if (updated) {
      await this.persist();
    }
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    const deleted = await this.memory.delete(id);
    if (deleted) {
      await this.persist();
    }
    return deleted;
  }

  private persist(): Promise<void> {
    const snapshot = JSON.stringify(
      {
        version: 1,
        scenes: this.memory.list()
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
