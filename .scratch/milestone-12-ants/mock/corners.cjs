// Does the pheromone ever favour both hills of two peaks, so that p(x)·p(y) lights the mixed corners? node corners.cjs
globalThis.window = globalThis;
require('./data.js'); require('./aco.js');
const { config, createRun } = ACO;
const share = (row, N, tau, alpha, lo, hi, values) => { const w = Array.from({ length: N }, (_, i) => tau[row * N + i] ** alpha); const s = w.reduce((a, b) => a + b, 0); return w.reduce((a, v, i) => a + (values[i] >= lo && values[i] <= hi ? v : 0), 0) / s; };
for (const [label, over] of [['all', {}], ['all ρ=0.02', { rho: 0.02 }], ['rank', { rule: 'rank' }], ['ib', { rule: 'ib' }], ['bs', { rule: 'bs' }], ['ib+mm', { rule: 'ib', mmas: true }], ['all+mm', { mmas: true }]]) {
  const rows = [];
  for (let seed = 1; seed <= 20; seed++) {
    const run = createRun(config('grid', { ...over, seed }));
    const p = run.problem;
    let best = null;
    for (const it of run.iterations) {
      const t = it.end;
      const nx = share(0, p.N, t, 1, 2.5, 3.5, p.values), ny = share(1, p.N, t, 1, 2.5, 3.5, p.values);
      const bx = share(0, p.N, t, 1, -4, -1, p.values), by = share(1, p.N, t, 1, -4, -1, p.values);
      const corner = Math.min(nx * by, bx * ny); // the smaller of the two mixed corners
      if (!best || corner > best.corner) best = { k: it.k, corner, nx, ny, bx, by };
    }
    rows.push({ seed, ...best });
  }
  rows.sort((a, b) => b.corner - a.corner);
  console.log(label.padEnd(12), rows.slice(0, 4).map((r) => `seed ${r.seed} it ${r.k}: corners ${(r.corner * 100).toFixed(1)}% (x near 3 ${(r.nx * 100).toFixed(0)}%, y near 3 ${(r.ny * 100).toFixed(0)}%)`).join(' | '));
}
