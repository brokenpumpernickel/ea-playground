// Checks the mock. Run from the repository root: node .scratch/milestone-13-pso/mock/smoke.mjs
import { chromium } from '@playwright/test';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const PSO = createRequire(import.meta.url)(`${here}pso.js`);
const fails = [];
const check = (ok, what) => { if (!ok) fails.push(what); };
const close = (a, b) => Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a), Math.abs(b));

for (const o of [{}, { topology: 'ring' }, { fn: 'himmelblau', boundary: 'reflect', w: 1 }, { fn: 'rastrigin', boundary: 'fly', w: 1 }, { fn: 'two-peaks', vmax: 0.1, wMode: 'linear', w: 0.9 }]) {
  const name = JSON.stringify(o);
  const r = PSO.run({ ...o, stopAtTarget: false, seed: 4 }), again = PSO.run({ ...o, stopAtTarget: false, seed: 4 });
  check(JSON.stringify(r.states) === JSON.stringify(again.states), `${name}: the same seed gives the same run`);
  const { lo, hi } = r.land;
  r.iterations.forEach((it, k) => {
    const before = r.states[k], after = r.states[k + 1];
    it.moves.forEach((m) => {
      // synchronous: g is the personal best of the neighbourhood best as it stood at the start of the iteration
      check(JSON.stringify(m.g) === JSON.stringify(before.p[before.nb[m.i]]), `${name}: iteration ${it.t}, particle ${m.i + 1}: g from the start of the iteration`);
      [0, 1].forEach((d) => {
        check(close(m.raw[d], m.inertia[d] + m.cog[d] + m.soc[d]), `${name}: the parts add up`);
        check(m.r1[d] >= 0 && m.r1[d] < 1 && m.r2[d] >= 0 && m.r2[d] < 1, `${name}: r in [0, 1)`);
        if (!m.walls[d]) check(close(m.xNew[d], m.x[d] + m.vNew[d]), `${name}: x + v`);
        if (r.cfg.vmax > 0) check(Math.abs(m.vNew[d]) <= r.cfg.vmax * (hi - lo) + 1e-12, `${name}: vmax holds`);
        if (r.cfg.boundary !== 'fly') check(m.xNew[d] >= lo && m.xNew[d] <= hi, `${name}: the walls hold`);
      });
    });
    after.pf.forEach((q, i) => check(q >= before.pf[i], `${name}: a personal best never gets worse`));
    it.evals.forEach((e) => { if (!e.inside) check(!e.improved && e.fit === null, `${name}: outside is not evaluated`); });
    after.nb.forEach((j, i) => {
      const n = r.cfg.n, hood = r.cfg.topology === 'ring' ? [(i - 1 + n) % n, i, (i + 1) % n] : [...Array(n).keys()];
      check(hood.includes(j) && hood.every((k) => after.pf[k] <= after.pf[j]), `${name}: the neighbourhood best is the best in the neighbourhood`);
    });
  });
}

// on the screen: stepping back retraces what stepping forward showed, across iterations
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(pathToFileURL(`${here}index.html`).href);
for (const preset of [2, 3]) {
  await page.evaluate((k) => window.MOCK.setPreset(k), preset);
  const seen = await page.evaluate(() => {
    const out = [], screen = () => ['land', 'vec', 'stepbody'].map((id) => document.getElementById(id).innerHTML).join('|');
    for (let i = 0; i < 100; i++) { out.push(screen()); window.MOCK.step(); window.MOCK.render(); }
    const back = [];
    for (let i = 0; i < 100; i++) { window.MOCK.back(); window.MOCK.render(); back.push(screen()); }
    return { out, back: back.reverse() };
  });
  check(seen.out.slice(0, 100).every((s, i) => s === seen.back[i]), `preset ${preset}: stepping back retraces the screens`);
}
await browser.close();
check(errors.length === 0, `page errors: ${errors.join('; ')}`);
console.log(fails.length ? `${fails.length} failed:\n${[...new Set(fails)].join('\n')}` : 'all pass');
