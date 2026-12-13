import { acoSetupOf, type AcoSetup } from '../../engine';

/** What each example starts with. The menu opens the tour: the problem the pheromone matrix was made for. */
export const exampleSetups: Record<AcoSetup['problem'], AcoSetup> = {
  tsp: acoSetupOf('tsp', { instance: 'burma14', n: 10, seed: 1 }),
  grid: acoSetupOf('grid', 'two-peaks'),
};
