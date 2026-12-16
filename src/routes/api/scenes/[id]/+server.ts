import { json } from '@sveltejs/kit';
import { CustomSceneInputSchema } from '$lib/shared/scenes';
import { HUB_SCENE_INTEGRATION_ID } from '$lib/server/scenes/hub-scenes';
import type { RequestHandler } from './$types';

function extractExternalId(rawId: string): string {
  const decoded = decodeURIComponent(rawId);
  const prefix = `${HUB_SCENE_INTEGRATION_ID}:`;
  return decoded.startsWith(prefix) ? decoded.slice(prefix.length) : decoded;
}

export const PUT: RequestHandler = async ({ params, request, locals }) => {
  const externalId = extractExternalId(params.id);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Ogiltig JSON i anropet' }, { status: 400 });
  }

  const parsed = CustomSceneInputSchema.safeParse(body);
  if (!parsed.success) {
    return json(
      { error: 'Ogiltig scendefinition', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const updated = await locals.hub.scenes.updateScene(externalId, parsed.data);
  if (!updated) {
    return json({ error: `Scenen "${externalId}" hittades inte` }, { status: 404 });
  }

  return json(updated);
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
  const externalId = extractExternalId(params.id);
  const deleted = await locals.hub.scenes.deleteScene(externalId);
  if (!deleted) {
    return json({ error: `Scenen "${externalId}" hittades inte` }, { status: 404 });
  }
  return json({ ok: true });
};
