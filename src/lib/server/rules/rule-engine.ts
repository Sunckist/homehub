import type { Rule, RuleAction } from '$lib/shared/rules';
import type { HubEvent } from '$lib/shared/types';
import type { EventBus } from '../core/event-bus';
import type { IntegrationManager } from '../core/integration';
import type { StateStore } from '../core/state-store';
import { SystemClock, type Clock } from './clock';
import { evaluateConditions, matchesTrigger } from './evaluator';
import type { RuleStore } from './rule-store';

export interface RuleEngineDeps {
  bus: EventBus;
  state: StateStore;
  integrations: IntegrationManager;
  store: RuleStore;
  clock?: Clock;
}

export class RuleEngine {
  private readonly bus: EventBus;
  private readonly state: StateStore;
  private readonly integrations: IntegrationManager;
  private readonly store: RuleStore;
  private readonly clock: Clock;
  private readonly lastRunAtMs = new Map<string, number>();
  private unsubscribe?: () => void;

  constructor(deps: RuleEngineDeps) {
    this.bus = deps.bus;
    this.state = deps.state;
    this.integrations = deps.integrations;
    this.store = deps.store;
    this.clock = deps.clock ?? new SystemClock();
  }

  start(): void {
    if (this.unsubscribe) return;
    this.unsubscribe = this.bus.on('device.updated', async (event) => {
      await this.handleDeviceUpdated(event);
    });
  }

  stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  async runRuleManually(ruleId: string): Promise<boolean> {
    const rule = this.store.get(ruleId);
    if (!rule) return false;
    await this.executeRule(rule);
    return true;
  }

  private async handleDeviceUpdated(
    event: Extract<HubEvent, { type: 'device.updated' }>
  ): Promise<void> {
    const rules = this.store.list();
    const nowMs = this.clock.now().getTime();

    for (const rule of rules) {
      if (!rule.enabled) continue;
      if (!matchesTrigger(rule.trigger, event)) continue;

      const lastRun = this.lastRunAtMs.get(rule.id);
      if (rule.cooldownMs > 0 && lastRun !== undefined && nowMs - lastRun < rule.cooldownMs) {
        continue;
      }

      if (!evaluateConditions(rule.conditions, this.state, this.clock)) {
        continue;
      }

      this.lastRunAtMs.set(rule.id, nowMs);
      await this.executeRule(rule, event.id);
    }
  }

  private async executeRule(rule: Rule, triggerEventId?: string): Promise<void> {
    try {
      for (const action of rule.actions) {
        await this.executeAction(action);
      }

      const timestamp = this.clock.now().toISOString();
      await this.store.markTriggered(rule.id, timestamp);
      this.bus.emit({
        type: 'rule.triggered',
        ruleId: rule.id,
        ruleName: rule.name,
        triggerEventId
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.bus.emit({
        type: 'rule.action_failed',
        ruleId: rule.id,
        ruleName: rule.name,
        error: message
      });
    }
  }

  private async executeAction(action: RuleAction): Promise<void> {
    switch (action.type) {
      case 'device_command':
        await this.integrations.executeDeviceCommand(action.deviceId, action.command);
        break;
      case 'room_command':
        await this.integrations.executeRoomCommand(action.roomId, action.command);
        break;
      case 'scene_trigger':
        await this.integrations.triggerScene(action.sceneId);
        break;
    }
  }
}
