// The numbers in README.md: each candidate preset over seeds 1 to 20 (node measure.cjs, from this folder).
const P = require('./pso.js');
const seeds = Array.from({ length: 20 }, (_, k) => k + 1);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return (s[9] + s[10]) / 2; };
const nearOptimum = (r, pt) => r.land.optima.findIndex(([a, b]) => Math.hypot(pt[0] - a, pt[1] - b) < 0.1);
function row(name, options, extra) {
  const runs = seeds.map((seed) => P.run({ stopAtTarget: false, ...options, seed }));
  const eps = runs[0].land.epsilon, top = runs[0].land.range.max;
  const reached = runs.filter((r) => r.metrics.some((m) => m.best >= top - eps));
  const firstAt = reached.map((r) => r.metrics.find((m) => m.best >= top - eps).t);
  const end = runs.map((r) => r.metrics.at(-1));
  console.log(`${name}: reached ${reached.length}/20 (median iteration ${firstAt.length ? median(firstAt.concat(Array(20 - firstAt.length).fill(Infinity))) : '–'}), best median ${median(end.map((m) => m.best)).toFixed(4)}, spread at end median ${median(end.map((m) => m.spread)).toFixed(3)}, speed median ${median(end.map((m) => m.speed)).toFixed(3)}${extra ? ' · ' + extra(runs) : ''}`);
  return runs;
}
const minimaHeld = (runs) => {
  // how many of Himmelblau's minima have a personal best within 0.1 at the end, median over seeds; and at iteration 20
  const held = (r, t) => new Set(r.states[t].p.map((pt) => nearOptimum(r, pt)).filter((k) => k >= 0)).size;
  return `minima held by personal bests: median ${median(runs.map((r) => held(r, r.states.length - 1)))} at the end, ${median(runs.map((r) => held(r, 20)))} at iteration 20; neighbourhood bests on different minima at iteration 20: median ${median(runs.map((r) => new Set(r.states[20].nb.map((k) => nearOptimum(r, r.states[20].p[k])).filter((k) => k >= 0)).size))}`;
};
const wallHits = (runs) => {
  const hits = runs.map((r) => r.iterations.reduce((s, it) => s + it.moves.filter((m) => m.walls.some(Boolean)).length, 0));
  const maxSpread = runs.map((r) => Math.max(...r.metrics.map((m) => m.spread)));
  return `wall hits median ${median(hits)}, largest spread median ${median(maxSpread).toFixed(2)}`;
};
const outside = (runs) => `particles outside at the end median ${median(runs.map((r) => r.metrics.at(-1).outside))}, farthest out median ${median(runs.map((r) => Math.max(...r.states.at(-1).x.flat().map((q) => Math.max(0, Math.abs(q) - 5))))).toFixed(1)}`;

console.log('--- two peaks');
row('1 standard swarm', { fn: 'two-peaks' }, (runs) => `narrow hill ${runs.filter((r) => r.metrics.at(-1).best > 0.9).length}/20`);
row('1b standard ring', { fn: 'two-peaks', topology: 'ring' }, (runs) => `narrow hill ${runs.filter((r) => r.metrics.at(-1).best > 0.9).length}/20`);
row('2 w = 1, no limit (absorb)', { fn: 'two-peaks', w: 1 }, wallHits);
row('2b w = 1, let fly', { fn: 'two-peaks', w: 1, boundary: 'fly' }, outside);
row('2c w = 1, vmax 0.2', { fn: 'two-peaks', w: 1, vmax: 0.2 }, wallHits);
row('7 falling w 0.9 → 0.4', { fn: 'two-peaks', w: 0.9, wEnd: 0.4, wMode: 'linear' }, (runs) => `narrow hill ${runs.filter((r) => r.metrics.at(-1).best > 0.9).length}/20`);
row('7b falling w, c = 2', { fn: 'two-peaks', w: 0.9, wEnd: 0.4, wMode: 'linear', c1: 2, c2: 2 }, (runs) => `narrow hill ${runs.filter((r) => r.metrics.at(-1).best > 0.9).length}/20`);
console.log('--- himmelblau');
row('3 cognitive only', { fn: 'himmelblau', c2: 0 }, minimaHeld);
row('6 ring', { fn: 'himmelblau', topology: 'ring' }, minimaHeld);
row('6b swarm', { fn: 'himmelblau' }, minimaHeld);
console.log('--- rastrigin');
row('4 social only', { fn: 'rastrigin', c1: 0 });
row('5a swarm', { fn: 'rastrigin' });
row('5b ring', { fn: 'rastrigin', topology: 'ring' });

console.log('--- details');
const runsOf = (o) => seeds.map((seed) => P.run({ stopAtTarget: false, ...o, seed }));
const onMinimum = (r, pt) => r.land.optima.some(([a, b]) => Math.hypot(pt[0] - a, pt[1] - b) < 0.1);
const cog = runsOf({ fn: 'himmelblau', c2: 0 }), swh = runsOf({ fn: 'himmelblau' });
console.log('himmelblau: particles with p on a minimum at the end, median: cognitive only', median(cog.map((r) => r.states.at(-1).p.filter((pt) => onMinimum(r, pt)).length)), ', swarm', median(swh.map((r) => r.states.at(-1).p.filter((pt) => onMinimum(r, pt)).length)), '; cognitive only, median personal best f', median(cog.map((r) => median(r.states.at(-1).pf.map((q) => -q)))).toFixed(1));
console.log('himmelblau swarm: seeds whose personal bests end on one minimum', swh.filter((r) => new Set(r.states.at(-1).p.map((pt) => r.land.optima.findIndex(([a, b]) => Math.hypot(pt[0] - a, pt[1] - b) < 0.1)).filter((k) => k >= 0)).size === 1).length);
const so = runsOf({ fn: 'rastrigin', c1: 0 });
console.log('rastrigin social only: seeds ending at f = 0.995', so.filter((r) => Math.abs(-r.metrics.at(-1).best - 0.995) < 0.01).length);
for (const [name, o] of [['constant', {}], ['falling c = 1.49618', { w: 0.9, wEnd: 0.4, wMode: 'linear' }], ['falling c = 2', { w: 0.9, wEnd: 0.4, wMode: 'linear', c1: 2, c2: 2 }]]) {
  const runs = runsOf({ fn: 'two-peaks', ...o });
  const found = runs.filter((r) => r.metrics.at(-1).best > 0.9);
  console.log(`two peaks ${name}: spread median at 30 ${median(runs.map((r) => r.metrics[30].spread)).toFixed(2)}, at 100 ${median(runs.map((r) => r.metrics[100].spread)).toFixed(3)}; runs on the narrow hill ${found.length}, their smallest spread at the end ${found.length ? Math.min(...found.map((r) => r.metrics.at(-1).spread)).toFixed(2) : '–'}`);
}
for (const fn of ['single-peak', 'two-peaks', 'rastrigin', 'himmelblau']) {
  const at = seeds.map((seed) => P.run({ fn, seed }).stopped);
  console.log(`${fn} with stop within ε on: ${at.filter((s) => s.why === 'target').length} of 20 stop, median iteration ${median(at.map((s) => (s.why === 'target' ? s.at : 999)))}`);
}
