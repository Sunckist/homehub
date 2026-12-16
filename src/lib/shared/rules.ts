import { z } from 'zod';
import { DeviceCommandSchema } from './types';

export const PrimitiveValueSchema = z.union([z.string(), z.number(), z.boolean()]);
export type PrimitiveValue = z.infer<typeof PrimitiveValueSchema>;

export const ComparisonOperatorSchema = z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte']);
export type ComparisonOperator = z.infer<typeof ComparisonOperatorSchema>;

const TimeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM format (00:00-23:59)');

export const RuleTriggerSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('device_state_changed'),
    deviceId: z.string().min(1),
    attribute: z.string().min(1),
    from: PrimitiveValueSchema.optional(),
    to: PrimitiveValueSchema.optional()
  })
]);
export type RuleTrigger = z.infer<typeof RuleTriggerSchema>;

export type RuleCondition =
  | {
      type: 'device_state';
      deviceId: string;
      attribute: string;
      operator: ComparisonOperator;
      value: PrimitiveValue;
    }
  | {
      type: 'time_window';
      after: string;
      before: string;
    }
  | {
      type: 'all';
      conditions: RuleCondition[];
    }
  | {
      type: 'any';
      conditions: RuleCondition[];
    }
  | {
      type: 'not';
      condition: RuleCondition;
    };

export const RuleConditionSchema: z.ZodType<RuleCondition> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({
      type: z.literal('device_state'),
      deviceId: z.string().min(1),
      attribute: z.string().min(1),
      operator: ComparisonOperatorSchema,
      value: PrimitiveValueSchema
    }),
    z.object({
      type: z.literal('time_window'),
      after: TimeStringSchema,
      before: TimeStringSchema
    }),
    z.object({
      type: z.literal('all'),
      conditions: z.array(RuleConditionSchema)
    }),
    z.object({
      type: z.literal('any'),
      conditions: z.array(RuleConditionSchema)
    }),
    z.object({
      type: z.literal('not'),
      condition: RuleConditionSchema
    })
  ])
);

export const RuleActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('device_command'),
    deviceId: z.string().min(1),
    command: DeviceCommandSchema
  }),
  z.object({
    type: z.literal('room_command'),
    roomId: z.string().min(1),
    command: DeviceCommandSchema
  }),
  z.object({
    type: z.literal('scene_trigger'),
    sceneId: z.string().min(1)
  })
]);
export type RuleAction = z.infer<typeof RuleActionSchema>;

export const RuleSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  enabled: z.boolean().default(true),
  cooldownMs: z.number().int().min(0).default(0),
  trigger: RuleTriggerSchema,
  conditions: z.array(RuleConditionSchema).default([]),
  actions: z.array(RuleActionSchema).min(1),
  lastTriggeredAt: z.string().optional()
});
export type Rule = z.infer<typeof RuleSchema>;

export const RuleInputSchema = RuleSchema.omit({ id: true, lastTriggeredAt: true }).extend({
  id: z.string().min(1).optional()
});
export type RuleInput = z.infer<typeof RuleInputSchema>;
