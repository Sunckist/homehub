import { json } from '@sveltejs/kit';
import { HubSettingsPatchSchema } from '$lib/shared/i18n';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals }) => {
  return json({
    settings: locals.hub.settings.get()
  });
};

export const PATCH: RequestHandler = async ({ request, locals }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = HubSettingsPatchSchema.safeParse(body);
  if (!parsed.success) {
    return json(
      { error: 'Invalid settings payload', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const settings = await locals.hub.settings.update(parsed.data);
  locals.hub.bus.emit({
    type: 'settings.updated',
    settings
  });

  return json({ settings });
};
