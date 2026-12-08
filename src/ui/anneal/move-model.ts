import { cutToTwo, dinoStatistics, distanceToShape, targetOf, type AnnealParams, type AnnealSetup, type BlockSoFar, type MoveOutcome, type Proposal, type XY } from '../../engine';
import { chanceText, count, fixed, sig } from './words';

export const statisticShortNames = ['mean x', 'mean y', 'sd x', 'sd y', 'correlation'] as const;

export interface MoveView {
  readonly title: string;
  readonly proposal: { readonly text: string; /** Datasaurus: screen angles (y downwards) of the way to the shape and of the step. */ readonly compass?: { readonly toShape: number; readonly moved: number } } | undefined;
  readonly judge:
    | {
        readonly label: string;
        readonly before: string;
        readonly after: string;
        readonly badge: 'better' | 'worse' | 'equal';
        /** The rule's chance for this move, in words. */
        readonly why: string;
        readonly u?: string;
        readonly draw?: { readonly p: number; readonly u: number };
        readonly verdict?: string;
      }
    | undefined;
  readonly statistics:
    | { readonly note?: string; readonly rows?: readonly { readonly name: string; readonly must: string; readonly after: string; readonly same: boolean }[] }
    | undefined;
  readonly outcome: { readonly kind: MoveOutcome; readonly text: string } | undefined;
}

const place = ([x, y]: XY, decimals: number) => `(${fixed(x, decimals)}, ${fixed(y, decimals)})`;

function proposalOf(setup: AnnealSetup, proposal: Proposal): NonNullable<MoveView['proposal']> {
  if (proposal.kind === 'point') {
    if (setup.problem !== 'datasaurus') throw new Error('A point move belongs to the Datasaurus');
    const { from, to, index } = proposal;
    const near = distanceToShape(from, targetOf(setup)).at;
    const angle = (towards: XY) => Math.atan2(-(towards[1] - from[1]), towards[0] - from[0]);
    return { text: `Point ${index + 1} of 142, picked at random: ${place(from, 3)} → ${place(to, 3)}`, compass: { toShape: angle(near), moved: angle(to) } };
  }
  if (proposal.kind === 'place') return { text: `A step from ${place(proposal.from, 2)} to ${place(proposal.to, 2)}, drawn from a normal distribution around where the walker stands.` };
  const [i, j] = [proposal.first + 1, proposal.second + 1];
  const text = {
    inversion: `Reverse the part of the tour from stop ${i} to stop ${j}.`,
    swap: `Swap the cities at stops ${i} and ${j}.`,
    insertion: `Take the city at stop ${i} and put it at stop ${j}.`,
  }[proposal.move];
  return { text };
}

const labels: Record<AnnealSetup['problem'], string> = { datasaurus: 'Distance of this point to the shape', landscape: 'f at the walker’s place', tsp: 'Length of the tour' };

/** Both values with enough decimals that two different ones never read alike. */
function pair(before: number, after: number, decimals: number): [string, string] {
  const write = (v: number, d: number) => (d === 0 ? count(v) : fixed(v, d));
  let d = decimals;
  while (d < 9 && before !== after && write(before, d) === write(after, d)) d++;
  return [write(before, d), write(after, d)];
}

function whyOf(rule: AnnealParams['rule'], delta: number, p: number, temperature: number): string {
  if (delta < 0) return 'A better move is always taken.';
  if (rule === 'greedy') return 'Only better moves are taken, so p = 0.';
  if (rule === 'fixed') return `The paper’s rule: not better, so p = T = ${chanceText(p)}, however much worse.`;
  if (delta === 0) return 'No worse, so it is taken.';
  return `Metropolis: worse by ${sig(delta)}, so p = exp(−${sig(delta)} / ${sig(temperature)}) = ${chanceText(p)}.`;
}

/** A draw with enough decimals that it reads on the side of p that it is on. */
function drawText(u: number, p: number): string {
  let d = 3;
  while (d < 9 && u !== p && u.toFixed(d) === p.toFixed(d)) d++;
  return fixed(u, d);
}

/** Cut, not rounded, so that the digits agree with the two-decimal reading that decides. */
const four = (v: number) => fixed(Math.trunc(v * 1e4) / 1e4, 4);

const joined = (names: readonly string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

export function moveView(setup: AnnealSetup, params: AnnealParams, so: BlockSoFar): MoveView {
  const last = so.last;
  if (!last) return { title: 'This move', proposal: undefined, judge: undefined, statistics: undefined, outcome: undefined };
  const { propose, judge, statistics, apply } = last;
  const changed = statistics?.changed ? statisticShortNames.filter((_, k) => statistics.changed![k]) : [];
  const outcomes: Record<MoveOutcome, string> = {
    better: '✓ Taken: it is better',
    equal: '✓ Taken: no better, no worse',
    worse: '✓ Taken, although it is worse',
    refused: '✗ Refused: the solution stays as it was',
    stats: `✗ Refused: ${joined(changed)} would change`,
  };
  const values = judge && pair(judge.before, judge.after, setup.problem === 'tsp' && Number.isInteger(judge.before) && Number.isInteger(judge.after) ? 0 : setup.problem === 'tsp' ? 1 : 3);
  return {
    title: `Move ${count(propose.number)}`,
    proposal: proposalOf(setup, propose.proposal),
    judge:
      judge && values
        ? {
            label: labels[setup.problem],
            before: values[0],
            after: values[1],
            badge: judge.delta < 0 ? 'better' : judge.delta > 0 ? 'worse' : 'equal',
            why: whyOf(params.rule, judge.delta, judge.p, propose.temperature ?? 0),
            ...(judge.u === null
              ? {}
              : { u: drawText(judge.u, judge.p), draw: { p: judge.p, u: judge.u }, verdict: judge.passed ? 'u is below p: take it' : 'u is not below p: refuse' }),
          }
        : undefined,
    statistics: statistics
      ? !statistics.checked
        ? { note: 'Not needed: the move is already refused.' }
        : {
            rows: statisticShortNames.map((name, k) => ({ name, must: fixed(cutToTwo(dinoStatistics[k]!)), after: four(statistics.after![k]!), same: !statistics.changed![k] })),
          }
      : undefined,
    outcome: apply && { kind: apply.outcome, text: outcomes[apply.outcome] },
  };
}
