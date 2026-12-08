import { tspAnnealDefaultMap, type AnnealSetup } from '../../engine';

/** What each example starts with. The menu opens the landscape: one walker is the easiest to follow. */
export const exampleSetups: Record<AnnealSetup['problem'], AnnealSetup> = {
  landscape: { problem: 'landscape', function: 'two-peaks' },
  datasaurus: { problem: 'datasaurus', target: 'star', start: 'dino', fit: true, drawing: [] },
  tsp: { problem: 'tsp', map: tspAnnealDefaultMap },
};
