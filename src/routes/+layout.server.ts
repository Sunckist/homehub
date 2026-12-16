import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => {
  return {
    initialHub: {
      devices: locals.hub.state.getDevices(),
      rooms: locals.hub.state.getRooms(),
      scenes: locals.hub.state.getScenes(),
      integrations: locals.hub.integrations.getHealth(),
      recentEvents: locals.hub.bus.getRecentEvents(100),
      settings: locals.hub.settings.get()
    }
  };
};
