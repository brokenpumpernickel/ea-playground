import { landscapeFunctionInfo, type LandscapeFunction } from '../landscape';
import { normal, type Walker, type XY } from './walk';

/** One walker on a 2-D function: a move is a normal step in x and in y, kept inside the picture. */
export function landscapeWalker(name: LandscapeFunction): Walker {
  const info = landscapeFunctionInfo[name];
  const { lo, hi } = info.bounds;
  const costOf = (value: number) => (info.goal === 'maximise' ? 0 - value : value);
  const clip = (v: number) => Math.min(hi, Math.max(lo, v));
  return {
    start(rng) {
      const x = lo + rng.next() * (hi - lo);
      const y = lo + rng.next() * (hi - lo);
      return { kind: 'place', at: [x, y] };
    },
    open(solution) {
      if (solution.kind !== 'place') throw new Error('A landscape needs a place');
      let at: XY = solution.at;
      let value = info.objective(at[0], at[1]);
      return {
        get cost() {
          return costOf(value);
        },
        get value() {
          return value;
        },
        solution: () => ({ kind: 'place', at }),
        propose({ step }, rng) {
          const x = clip(at[0] + step * normal(rng));
          const y = clip(at[1] + step * normal(rng));
          return { kind: 'place', from: at, to: [x, y] };
        },
        compare(proposal) {
          if (proposal.kind !== 'place') throw new Error('A landscape moves a place');
          const after = info.objective(proposal.to[0], proposal.to[1]);
          return { before: value, after, delta: costOf(after) - costOf(value) };
        },
        apply(proposal) {
          if (proposal.kind !== 'place') throw new Error('A landscape moves a place');
          at = proposal.to;
          value = info.objective(at[0], at[1]);
        },
      };
    },
  };
}
