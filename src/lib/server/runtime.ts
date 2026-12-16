import { join } from 'node:path';
import { loadConfig, type HubConfig } from './config';
import { EventBus } from './core/event-bus';
import { IntegrationManager, type Integration } from './core/integration';
import { StateStore } from './core/state-store';
import { DirigeraIntegration } from './integrations/dirigera/dirigera-integration';
import { MockIntegration } from './integrations/mock/mock-integration';
import type { Clock } from './rules/clock';
import { RuleEngine } from './rules/rule-engine';
import { JsonFileRuleStore, type RuleStore } from './rules/rule-store';
import { HubScenesService } from './scenes/hub-scenes';
import { JsonFileSceneStore, type SceneStore } from './scenes/scene-store';
import { JsonFileSettingsStore, type SettingsStore } from './settings/settings-store';

export interface CreateRuntimeOptions {
  config?: HubConfig;
  ruleStore?: RuleStore;
  sceneStore?: SceneStore;
  settingsStore?: SettingsStore;
  integrations?: Integration[];
  clock?: Clock;
}

export class HomeHubRuntime {
  readonly bus: EventBus;
  readonly state: StateStore;
  readonly integrations: IntegrationManager;
  readonly rules: RuleStore;
  readonly ruleEngine: RuleEngine;
  readonly scenes: HubScenesService;
  readonly settings: SettingsStore;
  private started = false;

  private constructor(deps: {
    bus: EventBus;
    state: StateStore;
    integrations: IntegrationManager;
    rules: RuleStore;
    ruleEngine: RuleEngine;
    scenes: HubScenesService;
    settings: SettingsStore;
  }) {
    this.bus = deps.bus;
    this.state = deps.state;
    this.integrations = deps.integrations;
    this.rules = deps.rules;
    this.ruleEngine = deps.ruleEngine;
    this.scenes = deps.scenes;
    this.settings = deps.settings;
  }

  static async create(options: CreateRuntimeOptions = {}): Promise<HomeHubRuntime> {
    const config = options.config ?? loadConfig();
    const bus = new EventBus({ maxHistory: 150 });
    const state = new StateStore(bus);
    const integrationManager = new IntegrationManager(bus, state);

    if (options.integrations) {
      for (const integration of options.integrations) {
        integrationManager.register(integration);
      }
    } else {
      if (config.dirigeraAccessToken) {
        integrationManager.register(
          new DirigeraIntegration({
            accessToken: config.dirigeraAccessToken,
            gatewayIP: config.dirigeraGatewayIP,
            rejectUnauthorized: config.dirigeraRejectUnauthorized
          })
        );
      }
      if (config.enableMockIntegration) {
        integrationManager.register(new MockIntegration());
      }
    }

    const sceneStore =
      options.sceneStore ?? (await JsonFileSceneStore.load(join(config.dataDir, 'scenes.json')));
    const scenes = new HubScenesService(sceneStore, integrationManager);
    integrationManager.register(scenes);

    const settings =
      options.settingsStore ??
      (await JsonFileSettingsStore.load(join(config.dataDir, 'settings.json')));

    const rules =
      options.ruleStore ?? (await JsonFileRuleStore.load(join(config.dataDir, 'rules.json')));
    const ruleEngine = new RuleEngine({
      bus,
      state,
      integrations: integrationManager,
      store: rules,
      clock: options.clock
    });

    return new HomeHubRuntime({
      bus,
      state,
      integrations: integrationManager,
      rules,
      ruleEngine,
      scenes,
      settings
    });
  }

  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    await this.integrations.startAll();
    this.ruleEngine.start();
  }

  async stop(): Promise<void> {
    if (!this.started) return;
    this.started = false;
    this.ruleEngine.stop();
    await this.integrations.stopAll();
  }
}

const globalForHub = globalThis as typeof globalThis & {
  __homehubRuntimePromise?: Promise<HomeHubRuntime>;
  __homehubShutdownHooked?: boolean;
};

export async function ensureHubRuntimeStarted(
  env?: Record<string, string | undefined>
): Promise<HomeHubRuntime> {
  if (!globalForHub.__homehubRuntimePromise) {
    globalForHub.__homehubRuntimePromise = (async () => {
      const runtime = await HomeHubRuntime.create({
        config: env ? loadConfig(env) : loadConfig()
      });
      await runtime.start();

      if (!globalForHub.__homehubShutdownHooked) {
        globalForHub.__homehubShutdownHooked = true;
        const shutdown = () => {
          void runtime.stop();
        };
        process.once('SIGINT', shutdown);
        process.once('SIGTERM', shutdown);
      }

      return runtime;
    })();
  }
  return await globalForHub.__homehubRuntimePromise;
}
