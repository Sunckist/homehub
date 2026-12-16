import { json } from '@sveltejs/kit';
import { RuleInputSchema } from '$lib/shared/rules';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals }) => {
  return json({
    rules: locals.hub.rules.list()
  });
};

export const POST: RequestHandler = async ({ request, locals }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Ogiltig JSON i anropet' }, { status: 400 });
  }

  const parsed = RuleInputSchema.safeParse(body);
  if (!parsed.success) {
    return json(
      { error: 'Ogiltig regeldefinition', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const rule = await locals.hub.rules.create(parsed.data);
    return json({ rule }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return json({ error: message }, { status: 409 });
  }
};
