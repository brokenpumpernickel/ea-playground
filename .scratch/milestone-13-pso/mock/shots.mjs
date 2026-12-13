// Takes the mock's screenshots. Run from the repository root: node .scratch/milestone-13-pso/mock/shots.mjs
import { chromium } from '@playwright/test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(pathToFileURL(`${here}index.html`).href);
const shot = (name) => page.screenshot({ path: `${here}screenshots/${name}.png` });
const press = async (key, times = 1) => { for (let i = 0; i < times; i++) await page.keyboard.press(key); };
const preset = (k) => page.evaluate((k) => window.MOCK.setPreset(k), k);
const go = (k, f) => page.evaluate(([k, f]) => { window.MOCK.cur.k = k; window.MOCK.cur.f = f; window.MOCK.render(); }, [k, f]);
/** Steps on until a move with a wall (or the speed limit) acting. */
const toEvent = () => page.evaluate(() => {
  const M = window.MOCK;
  for (let i = 0; i < 20000; i++) { M.step(); const fr = M.frameAt(M.cur.k, M.cur.f); if (fr.kind === 'move') { const m = M.run.iterations[M.cur.k - 1].moves[fr.i]; if (m.walls.some(Boolean) || m.limited.some(Boolean)) break; } }
  M.render();
});
const toImproved = () => page.evaluate(() => {
  const M = window.MOCK;
  for (let i = 0; i < 20000; i++) { M.step(); const fr = M.frameAt(M.cur.k, M.cur.f); if (fr.kind === 'eval' && M.run.iterations[M.cur.k - 1].evals[fr.i].improved && M.cur.k > 1) break; }
  M.render();
});

await preset(1);
await shot('01-start');
await press('ArrowRight');
await shot('02-move-first');
await go(4, 7);
await shot('03-move-iteration-4');
await toImproved();
await shot('04-evaluate-better');
await go(4, 41);
await shot('05-share');
await page.click('#trails');
await go(12, 41);
await shot('06-iteration-12-trails');
await page.click('#trails');
await page.click('#toend');
await shot('07-standard-swarm-end-broad-hill');
await preset(2);
await go(6, 41);
await shot('08-ring-share');
await page.click('#toend');
await shot('09-ring-end-narrow-hill');
await preset(3);
await go(12, 41);
await shot('10-w1-let-fly-iteration-12');
await page.selectOption('#boundary', 'absorb');
await page.evaluate(() => document.activeElement.blur());
await toEvent();
await shot('11-w1-absorbed');
await page.fill('#vmax', '0.2');
await page.press('#vmax', 'Enter');
await page.evaluate(() => document.activeElement.blur());
await toEvent();
await shot('12-w1-speed-limit');
await preset(4);
await page.click('#toend');
await shot('13-falling-inertia-end');
await preset(5);
await page.click('#toend');
await shot('14-himmelblau-cognitive-only');
await preset(6);
await go(20, 41);
await shot('15-himmelblau-ring-iteration-20');
await preset(7);
await page.click('#toend');
await shot('16-rastrigin-social-only');
await preset(8);
await page.click('#toend');
await shot('17-rastrigin-standard');
await preset(1);
await go(3, 5);
await page.click('#theme');
await shot('18-dark');
await page.click('#theme');
await page.setViewportSize({ width: 1366, height: 768 });
await shot('19-1366x768');
await browser.close();
console.log(errors.length ? errors.join('\n') : 'no page errors');
