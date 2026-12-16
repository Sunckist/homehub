import { env } from '$env/dynamic/private';
import type { Handle, ServerInit } from '@sveltejs/kit';
import { ensureHubRuntimeStarted } from '$lib/server/runtime';

export const init: ServerInit = async () => {
  await ensureHubRuntimeStarted(env);
};

export const handle: Handle = async ({ event, resolve }) => {
  event.locals.hub = await ensureHubRuntimeStarted(env);
  const locale = event.locals.hub.settings.get().locale;
  return await resolve(event, {
    transformPageChunk: ({ html }) => html.replace('<html lang="sv"', `<html lang="${locale}"`)
  });
};
