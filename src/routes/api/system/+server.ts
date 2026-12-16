import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals }) => {
  return json({
    integrations: locals.hub.integrations.getHealth(),
    recentEvents: locals.hub.bus.getRecentEvents(100),
    settings: locals.hub.settings.get()
  });
};
