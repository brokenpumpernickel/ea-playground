// What the mock's mini CGP solves, over seeds 1 to 100. Run from this folder: node measure.mjs
import fs from 'node:fs';
new Function(fs.readFileSync(new URL('./cgp.js', import.meta.url), 'utf8'))();
const { evolve, tasks } = globalThis.CGP;

const base = { rows: 3, cols: 6, lambda: 4, p: 0.05, neutral: true, limit: 2000 };
const measure = (task, over = {}) => {
  const gens = [];
  for (let seed = 1; seed <= 100; seed++) {
    const run = evolve({ ...base, task, seed, ...over });
    if (run.gens.at(-1).score.solved) gens.push(run.gens.length - 1);
  }
  gens.sort((a, b) => a - b);
  return `${String(gens.length).padStart(3)} of 100 solved, median generation ${gens.length ? gens[Math.floor(gens.length / 2)] : '-'}`;
};

for (const task of Object.keys(tasks)) {
  console.log(task.padEnd(10), '| drift on :', measure(task), '| drift off:', measure(task, { neutral: false }));
}
console.log('\nquartic, other settings (drift on):');
for (const [name, over] of [['1 x 18', { rows: 1, cols: 18 }], ['5 x 10', { rows: 5, cols: 10 }], ['p 0.02', { p: 0.02 }], ['p 0.1', { p: 0.1 }]]) console.log(name.padEnd(8), measure('quartic', over));

console.log('\ncandidate demo seeds (solved in 80..500 generations, number of improvements):');
for (const task of ['quartic', 'parity', 'fulladder', 'halfadder']) {
  const found = [];
  for (let seed = 1; seed <= 200 && found.length < 6; seed++) {
    const { gens } = evolve({ ...base, task, seed });
    const n = gens.length - 1;
    const improvements = gens.filter((g, i) => i && g.score.error < gens[i - 1].score.error - 1e-9).length;
    if (gens.at(-1).score.solved && n >= 60 && n <= 500 && improvements >= (task === 'quartic' ? 5 : 3)) found.push(`${seed} (gen ${n}, ${improvements})`);
  }
  console.log(task.padEnd(10), found.join(', '));
}
