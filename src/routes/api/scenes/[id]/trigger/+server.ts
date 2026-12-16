import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ params, locals }) => {
  const sceneId = decodeURIComponent(params.id);
  const existing = locals.hub.state.getScene(sceneId);
  if (!existing) {
    return json({ error: `Scenen "${sceneId}" hittades inte` }, { status: 404 });
  }

  try {
    await locals.hub.integrations.triggerScene(sceneId);
    return json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return json({ error: message }, { status: 502 });
  }
};
