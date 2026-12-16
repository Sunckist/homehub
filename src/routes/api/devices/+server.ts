import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals }) => {
  return json({
    devices: locals.hub.state.getDevices(),
    rooms: locals.hub.state.getRooms()
  });
};
