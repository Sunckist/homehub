import { json } from '@sveltejs/kit';
import { RuleInputSchema } from '$lib/shared/rules';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = async ({ params, request, locals }) => {
  const ruleId = decodeURIComponent(params.id);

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

  const updated = await locals.hub.rules.update(ruleId, parsed.data);
  if (!updated) {
    return json({ error: `Regeln "${ruleId}" hittades inte` }, { status: 404 });
  }

  return json({ rule: updated });
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
  const ruleId = decodeURIComponent(params.id);
  const deleted = await locals.hub.rules.delete(ruleId);
  if (!deleted) {
    return json({ error: `Regeln "${ruleId}" hittades inte` }, { status: 404 });
  }
  return json({ ok: true });
};
