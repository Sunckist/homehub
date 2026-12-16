import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
  return {
    initialCustomScenes: locals.hub.scenes.listCustomScenes()
  };
};
