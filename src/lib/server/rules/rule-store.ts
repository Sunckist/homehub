import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import { RuleInputSchema, RuleSchema, type Rule, type RuleInput } from '$lib/shared/rules';

export interface RuleStore {
  list(): Rule[];
  get(id: string): Rule | undefined;
  create(input: RuleInput): Promise<Rule>;
  update(id: string, input: RuleInput): Promise<Rule | undefined>;
  delete(id: string): Promise<boolean>;
  markTriggered(id: string, timestamp: string): Promise<void>;
}

export class InMemoryRuleStore implements RuleStore {
  private readonly rules = new Map<string, Rule>();

  constructor(initialRules: Rule[] = []) {
    for (const rule of initialRules) {
      this.rules.set(rule.id, RuleSchema.parse(rule));
    }
  }

  list(): Rule[] {
    return [...this.rules.values()];
  }

  get(id: string): Rule | undefined {
    return this.rules.get(id);
  }

  async create(input: RuleInput): Promise<Rule> {
    const parsed = RuleInputSchema.parse(input);
    const id = parsed.id ?? randomUUID();
    if (this.rules.has(id)) {
      throw new Error(`Rule with id "${id}" already exists`);
    }
    const rule: Rule = RuleSchema.parse({
      ...parsed,
      id
    });
    this.rules.set(id, rule);
    return rule;
  }

  async update(id: string, input: RuleInput): Promise<Rule | undefined> {
    const existing = this.rules.get(id);
    if (!existing) return undefined;
    const parsed = RuleInputSchema.parse(input);
    const updated: Rule = RuleSchema.parse({
      ...parsed,
      id,
      lastTriggeredAt: existing.lastTriggeredAt
    });
    this.rules.set(id, updated);
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    return this.rules.delete(id);
  }

  async markTriggered(id: string, timestamp: string): Promise<void> {
    const existing = this.rules.get(id);
    if (!existing) return;
    this.rules.set(id, { ...existing, lastTriggeredAt: timestamp });
  }
}

const RulesFileSchema = z.object({
  version: z.literal(1).default(1),
  rules: z.array(RuleSchema)
});

export class JsonFileRuleStore implements RuleStore {
  private readonly memory: InMemoryRuleStore;
  private writeQueue: Promise<void> = Promise.resolve();

  private constructor(
    private readonly filePath: string,
    initialRules: Rule[]
  ) {
    this.memory = new InMemoryRuleStore(initialRules);
  }

  static async load(filePath: string): Promise<JsonFileRuleStore> {
    try {
      const raw = await readFile(filePath, 'utf-8');
      const parsed = RulesFileSchema.parse(JSON.parse(raw));
      return new JsonFileRuleStore(filePath, parsed.rules);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
        return new JsonFileRuleStore(filePath, []);
      }
      throw error;
    }
  }

  list(): Rule[] {
    return this.memory.list();
  }

  get(id: string): Rule | undefined {
    return this.memory.get(id);
  }

  async create(input: RuleInput): Promise<Rule> {
    const created = await this.memory.create(input);
    await this.persist();
    return created;
  }

  async update(id: string, input: RuleInput): Promise<Rule | undefined> {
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

  async markTriggered(id: string, timestamp: string): Promise<void> {
    await this.memory.markTriggered(id, timestamp);
    await this.persist();
  }

  private persist(): Promise<void> {
    const snapshot = JSON.stringify(
      {
        version: 1,
        rules: this.memory.list()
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
