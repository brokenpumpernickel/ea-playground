// Numbers for the README: node measure.cjs (from this folder)
globalThis.window = globalThis;
require('./data.js'); require('./aco.js');
const { config, createRun } = ACO;
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
function tsp(label, over, seeds = 20) {
  const res = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const run = createRun(config('tsp', { ...over, seed }));
    const last = run.iterations.at(-1);
    const hit = run.iterations.find((it) => it.best.value === run.problem.optimum);
    res.push({ best: last.best.value, lambda: last.lambda, hit: hit ? hit.k : null });
  }
  const hits = res.filter((r) => r.hit);
  console.log(`${label.padEnd(38)} optimum ${String(hits.length).padStart(2)}/${seeds}  median best ${med(res.map((r) => r.best))}  worst ${Math.max(...res.map((r) => r.best))}  median λ ${med(res.map((r) => r.lambda)).toFixed(2)}  median iteration of optimum ${hits.length ? med(hits.map((r) => r.hit)) : '—'}`);
}
function grid(label, over, seeds = 20) {
  const res = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const run = createRun(config('grid', { ...over, seed }));
    const last = run.iterations.at(-1);
    const p = run.problem;
    res.push({ q: last.best.value, at: last.best.path.map((i) => p.values[i].toFixed(2)).join(','), lambda: last.lambda, ib: last.ibest });
  }
  console.log(`${label.padEnd(38)} reached (ε) ${res.filter((r) => r.q >= 0.999).length}/${seeds}  median λ ${med(res.map((r) => r.lambda)).toFixed(2)}  ends at: ${[...new Set(res.map((r) => r.at))].slice(0, 6).join(' ')}`);
}
const t0 = Date.now();
console.log('burma14 (optimum 3323; nearest neighbour', createRun(config('tsp', {iterations:1})).problem.nn.length, ')');
for (const rule of ['all', 'elitist', 'rank', 'ib', 'bs']) { tsp(`  ${rule}`, { rule }); tsp(`  ${rule} + MAX–MIN`, { rule, mmas: true }); }
tsp('  all, β = 0', { beta: 0 }); tsp('  all, α = 0', { alpha: 0 });
console.log('berlin52 (optimum 7542; nn', createRun(config('tsp', {map:'berlin52',iterations:1})).problem.nn.length, ')');
tsp('  all', { map: 'berlin52' }, 5); tsp('  rank', { map: 'berlin52', rule: 'rank' }, 5); tsp('  bs + MAX–MIN', { map: 'berlin52', rule: 'bs', mmas: true }, 5);
for (const fn of ['two-peaks', 'rastrigin', 'himmelblau']) {
  console.log(fn);
  for (const rule of ['all', 'rank', 'ib', 'bs']) { grid(`  ${rule}`, { fn, rule }); grid(`  ${rule} + MAX–MIN`, { fn, rule, mmas: true }); }
}
console.log('ms', Date.now() - t0);
