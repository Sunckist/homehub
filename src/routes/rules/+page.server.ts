import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
  return {
    initialRules: locals.hub.rules.list()
  };
};
