import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ params, locals }) => {
  const ruleId = decodeURIComponent(params.id);
  const ok = await locals.hub.ruleEngine.runRuleManually(ruleId);
  if (!ok) {
    return json({ error: `Regeln "${ruleId}" hittades inte` }, { status: 404 });
  }
  return json({ ok: true });
};
