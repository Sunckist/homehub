import type { Handle, ServerInit } from '@sveltejs/kit';
import { ensureHubRuntimeStarted } from '$lib/server/runtime';

export const init: ServerInit = async () => {
  await ensureHubRuntimeStarted();
};

export const handle: Handle = async ({ event, resolve }) => {
  event.locals.hub = await ensureHubRuntimeStarted();
  return await resolve(event);
};
