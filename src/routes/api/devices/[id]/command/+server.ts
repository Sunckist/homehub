import { json } from '@sveltejs/kit';
import { DeviceCommandSchema } from '$lib/shared/types';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ params, request, locals }) => {
  const deviceId = decodeURIComponent(params.id);
  const existing = locals.hub.state.getDevice(deviceId);
  if (!existing) {
    return json({ error: `Enheten "${deviceId}" hittades inte` }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Ogiltig JSON i anropet' }, { status: 400 });
  }

  const parsed = DeviceCommandSchema.safeParse(body);
  if (!parsed.success) {
    return json(
      { error: 'Ogiltigt kommando', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    await locals.hub.integrations.executeDeviceCommand(deviceId, parsed.data);
    return json({
      ok: true,
      device: locals.hub.state.getDevice(deviceId)
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return json({ error: message }, { status: 502 });
  }
};
