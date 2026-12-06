import type { CgpEvent, CgpState, Chromosome } from '../../engine';
import type { View } from '../../run';

/** The program the screen shows at the cursor, and the parent it is compared with. */
export interface Shown {
  readonly genes: Chromosome;
  /** The parent the generation started from; null while no child of it is in play. */
  readonly base: Chromosome | null;
  /** What it is, as the panel's title says it. */
  readonly who: string;
  /** The number (from 1) of the child on show; null when it is a parent. */
  readonly child: number | null;
  /** Whether its error is known yet at this position. */
  readonly evaluated: boolean;
  readonly generation: number;
}

/**
 * Inside a generation the screen follows the newest thing that happened: the child just made, then the child just
 * scored, and after selection the parent that came out of it. `picked` asks for one child instead, once it exists.
 */
export function shownProgram(view: View<CgpState, CgpEvent>, picked?: number): Shown {
  const generation = view.position.cycle;
  const parentBefore = (): Shown => ({
    genes: view.before!.parent.genes,
    base: null,
    who: generation === 1 ? 'Initial parent' : `Parent after generation ${generation - 1}`,
    child: null,
    evaluated: true,
    generation,
  });
  if (generation === 0) return { genes: view.after.parent.genes, base: null, who: 'Initial parent', child: null, evaluated: true, generation };

  const base = view.before!.parent.genes;
  const made = view.events.flatMap((e) => (e.stage === 'mutation' ? [e] : []));
  const scored = view.events.flatMap((e) => (e.stage === 'evaluation' ? [e] : []));
  const selection = view.events.find((e) => e.stage === 'selection');
  const child = (number: number): Shown => ({
    genes: made[number - 1]!.after,
    base,
    who: `Child ${number} of generation ${generation}`,
    child: number,
    evaluated: scored.some((e) => e.child === number),
    generation,
  });

  if (picked !== undefined && made.length > 0) return child(Math.min(picked, made.length));
  if (selection && selection.stage === 'selection') {
    const who = selection.accepted ? `New parent (child ${selection.chosen} of generation ${generation})` : `Parent, kept in generation ${generation}`;
    return { genes: view.after.parent.genes, base, who, child: null, evaluated: true, generation };
  }
  if (view.stage === 'evaluation' && scored.length > 0) return child(scored.length);
  if (made.length > 0) return child(made.length);
  return parentBefore();
}
