// Checks the mock against itself. Run from the repository root: node .scratch/milestone-12-ants/mock/smoke.mjs
import { chromium } from '@playwright/test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(pathToFileURL(`${here}index.html`).href);
const check = (name, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) process.exitCode = 1; };
const screen = () => page.evaluate(() => ['sol', 'matrix', 'stepbody', 'gentitle', 'genline'].map((id) => document.getElementById(id).innerHTML).join('|'));
const key = async (k, n = 1) => { for (let i = 0; i < n; i++) await page.keyboard.press(k); };

for (const example of ['tsp', 'grid']) {
  await page.selectOption('#example', example);
  await page.evaluate(() => document.activeElement.blur());
  // stepping back shows the same screens, within an iteration and across one
  const seen = [];
  for (let i = 0; i < 260; i++) { seen.push(await screen()); await key('ArrowRight'); }
  let same = true;
  for (let i = 259; i >= 0; i--) { await key('ArrowLeft'); if ((await screen()) !== seen[i]) { same = false; break; } }
  check(`${example}: back retraces 260 steps`, same);
  // the engine's books balance: evaporation then the deposits give the next iteration's pheromone; probabilities sum to 1
  const books = await page.evaluate(() => {
    const run = window.MOCK.run, out = [];
    for (const it of run.iterations) {
      const after = ACO.afterDeposits(run, it, it.deposits.length);
      const target = it.clamp ? it.clamp.before : it.end;
      out.push(Math.max(...after.map((v, x) => Math.abs(v - target[x]))));
      for (let x = 0; x < it.start.length; x++) if (Math.abs(it.evap[x] - it.start[x] * (1 - run.cfg.rho)) > 1e-15) out.push(1);
    }
    const w = ACO.choiceWeights(run.problem, run.cfg, run.iterations[0].start, run.problem.kind === 'tsp' ? [0] : []);
    const total = w.weights.reduce((a, b) => a + b, 0);
    return { worst: Math.max(...out), sum: w.weights.reduce((a, b) => a + b / total, 0) };
  });
  check(`${example}: evaporation and deposits add up (worst ${books.worst.toExponential(1)})`, books.worst < 1e-12);
  check(`${example}: choice probabilities sum to 1`, Math.abs(books.sum - 1) < 1e-12);
  // the bounds hold
  await page.check('#mmas');
  await page.evaluate(() => document.activeElement.blur());
  const held = await page.evaluate(() => {
    const run = window.MOCK.run, n = run.problem.n;
    return run.iterations.every((it) => it.end.every((v, x) => (n && x % (n + 1) === 0) || (v >= it.clamp.lo - 1e-15 && v <= it.clamp.hi + 1e-15)));
  });
  check(`${example}: MAX–MIN keeps every value between the bounds`, held);
  await page.uncheck('#mmas');
  await page.evaluate(() => document.activeElement.blur());
}
// play and pause
await page.selectOption('#speed', '0');
await page.click('#play');
await page.waitForTimeout(1200);
await page.click('#play');
const a = await screen();
await page.waitForTimeout(600);
check('pause stops playback', a === (await screen()));
check('no page errors', errors.length === 0);
if (errors.length) console.log(errors);
await browser.close();
