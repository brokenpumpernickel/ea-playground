import { inertiaAt, landscapeFunctionInfo, type PsoEvaluateEvent, type PsoEvent, type PsoMoveEvent, type PsoParams, type PsoSetup, type PsoShareEvent, type PsoState, type PsoVec, type SwarmSoFar } from '../../engine';
import { count, sig } from './words';

/** What the step panel needs from the screen. */
export interface StepShown {
  readonly setup: PsoSetup;
  readonly params: PsoParams;
  readonly cycle: number;
  readonly stage: string;
  readonly focus: number | null;
  readonly before: PsoState;
  readonly so: SwarmSoFar;
  readonly events: readonly PsoEvent[];
}

export interface Row {
  readonly name: string;
  readonly x: string;
  readonly y: string;
  /** The row of the result. */
  readonly now?: boolean;
}

export type StepView =
  | { readonly kind: 'start' | 'moves' | 'moved'; readonly title: string; readonly note: string; readonly formula: string; readonly lines: readonly string[] }
  | {
      readonly kind: 'move';
      readonly title: string;
      readonly note: string;
      readonly formula: string;
      readonly rows: readonly Row[];
      /** Each wall and speed limit that acted, and flying out, in words. */
      readonly events: readonly string[];
      /** Set when r₁ differs between x and y. */
      readonly r1: string | null;
      readonly outcome: string;
    }
  | {
      readonly kind: 'evaluate';
      readonly title: string;
      readonly note: string;
      readonly rows: readonly { readonly name: string; readonly place: string; readonly fitness: string }[];
      readonly rule: string;
      readonly outcome: string;
      readonly improved: boolean;
    }
  | {
      readonly kind: 'share';
      readonly title: string;
      readonly note: string;
      readonly lines: readonly string[];
      /** On the ring: who follows another particle's best than before. */
      readonly changes: readonly { readonly particle: number; readonly was: number; readonly now: number }[];
      readonly outcome: string;
      readonly improved: boolean;
    };

const point = ([x, y]: PsoVec) => `(${sig(x)}, ${sig(y)})`;
const w4 = (w: number) => String(Number(w.toFixed(4)));
const formulaOf = (params: PsoParams, w: string) => `v ← w·v + c₁·r₁·(p − x) + c₂·r₂·(g − x) · x ← x + v · w = ${w}, c₁ = ${sig(params.c1)}, c₂ = ${sig(params.c2)}`;
const axis = (d: number) => 'xy'[d]!;

/** A fitness in words: f, and the fitness beside it where f is minimised. */
export const fitnessText = (setup: PsoSetup, fitness: number): string => (landscapeFunctionInfo[setup.function].goal === 'minimise' ? `f = ${sig(-fitness)} (fitness ${sig(fitness)})` : `f = ${sig(fitness)}`);

function startView(shown: StepShown): StepView {
  const { setup, params, before } = shown;
  const { lo, hi } = landscapeFunctionInfo[setup.function].bounds;
  const n = count(setup.particles);
  const w = params.fall ? `${w4(params.inertia)} falling to ${w4(params.inertiaEnd)}` : w4(params.inertia);
  return {
    kind: 'start',
    title: 'Before the first iteration',
    note: `${n} particles`,
    formula: formulaOf(params, w),
    lines: [
      `${n} particles are placed uniformly at random over ${sig(lo)} … ${sig(hi)} in x and in y, ${setup.velocities === 'zero' ? 'standing still' : 'each with a random velocity of up to a quarter of the range each way'}.`,
      `Each is evaluated; where it starts is its first personal best. The best of them, particle ${before.swarmBest + 1} with ${fitnessText(setup, before.pf[before.swarmBest]!)}, is ${params.topology === 'ring' ? 'the best that it and its two neighbours can see' : 'the swarm best everyone will follow'}.`,
      'Each iteration then has three stages: every particle moves using the bests as they stand now; every particle is evaluated and keeps or replaces its personal best; the bests are shared.',
    ],
  };
}

function moveView(shown: StepShown, m: PsoMoveEvent): StepView {
  const { setup, params } = shown;
  const { lo, hi } = landscapeFunctionInfo[setup.function].bounds;
  const row = (name: string, v: PsoVec, now = false): Row => ({ name, x: sig(v[0]), y: sig(v[1]), ...(now ? { now } : {}) });
  const own = m.follows === m.particle;
  const walled = m.walls.some((wall) => wall !== null);
  const rows: Row[] = [
    row('position x', m.x),
    row('velocity v', m.v),
    row('personal best p', m.p),
    row(own ? 'g: its own p' : `g: particle ${m.follows + 1}'s p`, m.g),
    row('r₁ (drawn now)', m.r1),
    row('r₂ (drawn now)', m.r2),
    row('inertia w·v', m.inertia),
    row('cognitive c₁·r₁·(p − x)', m.cognitive),
    row('social c₂·r₂·(g − x)', m.social),
    row('new v', m.velocity, true),
    row('new x = x + v', m.landed),
    ...(walled ? [row('after the walls', m.position)] : []),
  ];
  const events: string[] = [];
  m.limited.forEach((cut, d) => {
    if (cut) events.push(`The speed limit cut v${axis(d)} from ${sig(m.raw[d]!)} to ${sig(m.velocity[d]!)} (vmax = ${sig(m.limit!)}).`);
  });
  m.walls.forEach((wall, d) => {
    if (!wall) return;
    const past = `${axis(d)} would be ${sig(m.landed[d]!)}, past the wall at ${sig(wall.wall)}`;
    if (wall.kind === 'absorb') events.push(`${past}: absorbed. It stops at the wall and v${axis(d)} becomes 0.`);
    else events.push(`${past}: reflected to ${sig(m.position[d]!)}${wall.beyond ? ' (so far out that it stops at the far wall)' : ''}, and v${axis(d)} reverses.`);
  });
  const outside = m.position.some((v) => v < lo || v > hi);
  if (outside) events.push('It is now outside the bounds and flies on: it will not be evaluated there.');
  const step = Math.hypot(m.position[0] - m.x[0], m.position[1] - m.x[1]);
  return {
    kind: 'move',
    title: `Particle ${m.particle + 1} moves`,
    note: `${m.particle + 1} of ${count(setup.particles)} · ${own ? 'it follows its own best' : `it follows particle ${m.follows + 1}'s best`}`,
    formula: formulaOf(params, w4(m.w)),
    rows,
    events,
    r1: m.r1[0] !== m.r1[1] && (m.p[0] !== m.x[0] || m.p[1] !== m.x[1]) ? `r₁ is drawn separately for x and for y (${m.r1[0].toFixed(3)} and ${m.r1[1].toFixed(3)}), so the cognitive pull is not aimed straight at p.` : null,
    outcome: `Particle ${m.particle + 1} goes from ${point(m.x)} to ${point(m.position)}: a step of ${sig(step)}.`,
  };
}

function evaluateView(shown: StepShown, e: PsoEvaluateEvent): StepView {
  const { setup } = shown;
  const minimised = landscapeFunctionInfo[setup.function].goal === 'minimise';
  const i = e.particle + 1;
  const outcome =
    e.fitness === null
      ? 'Outside the bounds: not evaluated, so the personal best stays.'
      : e.improved
        ? `Better: fitness ${sig(e.fitness)} > ${sig(e.best.fitness)}. Its personal best moves here.`
        : `Not better (fitness ${sig(e.fitness)} ≤ ${sig(e.best.fitness)}): the personal best stays.`;
  return {
    kind: 'evaluate',
    title: `Particle ${i}: evaluated`,
    note: `${i} of ${count(setup.particles)}`,
    rows: [
      { name: 'now', place: point(e.position), fitness: e.fitness === null ? 'outside: not evaluated' : fitnessText(setup, e.fitness) },
      { name: 'personal best', place: point(e.best.position), fitness: fitnessText(setup, e.best.fitness) },
    ],
    rule: `A personal best moves only to a strictly better place.${minimised ? ' f is minimised, so fitness = −f: higher is better.' : ''}`,
    outcome,
    improved: e.improved,
  };
}

function shareView(shown: StepShown, share: PsoShareEvent): StepView {
  const { setup, params, before } = shown;
  const ring = params.topology === 'ring';
  const changes = share.follows.flatMap((now, particle) => (share.before[particle] !== now ? [{ particle, was: share.before[particle]!, now }] : []));
  const pf = shown.so.pf;
  const lines = [`Each particle now follows the best personal best ${ring ? 'among itself and its two neighbours' : 'in the whole swarm'}; a tie goes to the lowest-numbered.`];
  if (!ring) {
    const was = share.before[0]!;
    lines.push(`The swarm best is particle ${share.swarmBest + 1}'s, ${fitnessText(setup, pf[share.swarmBest]!)}${was !== share.swarmBest ? ` (it was particle ${was + 1}'s)` : ''}.`);
  } else if (changes.length === 0) lines.push('No particle changes whom it follows.');
  return {
    kind: 'share',
    title: 'Share: the neighbourhood bests',
    note: ring ? 'ring' : 'swarm',
    lines,
    changes: ring ? changes : [],
    outcome: share.improvedBest
      ? `A new best so far: ${fitnessText(setup, share.best.fitness)} at ${point(share.best.position)}, particle ${share.best.particle + 1}.`
      : `The best so far stays ${fitnessText(setup, before.best.fitness)}, from ${before.best.iteration === 0 ? 'the start' : `iteration ${before.best.iteration}`}.`,
    improved: share.improvedBest,
  };
}

export function stepView(shown: StepShown): StepView {
  const { cycle, stage, focus, events, params, setup } = shown;
  if (cycle === 0) return startView(shown);
  if (stage === 'share') return shareView(shown, events.find((e): e is PsoShareEvent => e.kind === 'share')!);
  const moves = events.filter((e): e is PsoMoveEvent => e.kind === 'move');
  if (stage === 'move' && focus !== null) return moveView(shown, moves[focus]!);
  if (stage === 'evaluate' && focus !== null) return evaluateView(shown, events.find((e): e is PsoEvaluateEvent => e.kind === 'evaluate' && e.particle === focus)!);
  const w = w4(inertiaAt(params, cycle));
  if (stage === 'move') {
    return {
      kind: 'moves',
      title: `Iteration ${cycle}: the moves`,
      note: `${count(setup.particles)} particles`,
      formula: formulaOf(params, w),
      lines: [
        'Every particle now moves, one after another, using the personal bests and the neighbourhood bests as they stood at the start of this iteration: nothing found during the moves is used until the share.',
        'r₁ and r₂ are drawn afresh for each particle and for x and y.',
      ],
    };
  }
  return {
    kind: 'moved',
    title: 'Every particle has moved',
    note: 'none evaluated yet',
    formula: formulaOf(params, w),
    lines: [
      'Every particle is at its new place, and none has been evaluated there yet: the personal bests and the bests they follow are still those from the start of the iteration.',
      'Now each is evaluated in turn, and keeps or replaces its personal best.',
    ],
  };
}
