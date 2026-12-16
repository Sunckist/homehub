import { z } from 'zod';
import { DeviceCommandSchema } from './types';

export const SceneActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('device_command'),
    deviceId: z.string().min(1),
    command: DeviceCommandSchema
  }),
  z.object({
    type: z.literal('room_command'),
    roomId: z.string().min(1),
    command: DeviceCommandSchema
  })
]);
export type SceneAction = z.infer<typeof SceneActionSchema>;

export const CustomSceneSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  icon: z.string().optional(),
  actions: z.array(SceneActionSchema).min(1)
});
export type CustomScene = z.infer<typeof CustomSceneSchema>;

export const CustomSceneInputSchema = CustomSceneSchema.omit({ id: true }).extend({
  id: z.string().min(1).optional()
});
export type CustomSceneInput = z.infer<typeof CustomSceneInputSchema>;
