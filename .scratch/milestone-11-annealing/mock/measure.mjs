// The numbers in README.md. Run from this folder: node measure.mjs [saurus|landscape|tsp]
import { createRequire } from 'node:module';
const SA = createRequire(import.meta.url)('./sa.js');
const only = process.argv[2];
const end = (c) => { const run = SA.createRun(c); return { run, last: run.block(c.blocks) }; };
const median = (v) => v.slice().sort((a, b) => a - b)[Math.floor(v.length / 2)];

if (!only || only === 'saurus')
  for (const target of Object.keys(SA.shapes)) {
    const line = [target.padEnd(10)];
    for (const rule of SA.rules) {
      const d = [1, 2, 3].map((seed) => end(SA.config('saurus', { target, rule, seed })).last.state.cost / 142);
      line.push(`${rule} ${median(d).toFixed(2)}`);
    }
    console.log(line.join('  '));
  }
if (!only || only === 'landscape')
  for (const fn of ['two-peaks', 'rastrigin', 'himmelblau'])
    for (const rule of SA.rules) {
      let ends = 0, saw = 0;
      for (let seed = 1; seed <= 100; seed++) {
        const { last } = end(SA.config('landscape', { fn, rule, seed }));
        const L = SA.landscapes[fn];
        const good = (cost) => (fn === 'two-peaks' ? -cost > 0.9 : fn === 'rastrigin' ? cost < 0.5 : cost < 0.5);
        ends += good(last.state.cost) ? 1 : 0;
        saw += good(last.best) ? 1 : 0;
      }
      console.log(fn.padEnd(11), rule.padEnd(10), `ends at the best ${ends}/100, ever there ${saw}/100`);
    }
if (!only || only === 'tsp')
  for (const move of ['inversion', 'swap', 'insertion'])
    for (const rule of SA.rules) {
      const best = [], t0 = Date.now();
      for (let seed = 1; seed <= 5; seed++) best.push(end(SA.config('tsp', { move, rule, seed })).last.best);
      console.log(move.padEnd(10), rule.padEnd(10), `best tour: median ${median(best)} (${Math.min(...best)} to ${Math.max(...best)}), optimum 7542, ${Math.round((Date.now() - t0) / 5)} ms a run`);
    }
