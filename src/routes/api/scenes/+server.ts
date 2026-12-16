import { json } from '@sveltejs/kit';
import { CustomSceneInputSchema } from '$lib/shared/scenes';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals }) => {
  return json({
    scenes: locals.hub.state.getScenes(),
    customScenes: locals.hub.scenes.listCustomScenes()
  });
};

export const POST: RequestHandler = async ({ request, locals }) => {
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

  try {
    const result = await locals.hub.scenes.createScene(parsed.data);
    return json(result, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return json({ error: message }, { status: 409 });
  }
};
