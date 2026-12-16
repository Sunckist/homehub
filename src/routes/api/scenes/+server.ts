import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals }) => {
  return json({
    scenes: locals.hub.state.getScenes()
  });
};
