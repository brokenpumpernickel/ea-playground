// Screenshots of the mock, and the errors the page logged. Run from the repository root: node .scratch/milestone-10-cgp/mock/shots.mjs
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const shots = `${here}screenshots`;
mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(pathToFileURL(`${here}index.html`).href);
const shot = async (name) => {
  await page.waitForTimeout(600); // let the wire animation finish
  await page.screenshot({ path: `${shots}/${name}.png` });
};
const choose = async (id, value) => page.selectOption(`#${id}`, value);

await shot('01-start');
// the first generation whose selection takes a better child, seen first in its mutation stage
const better = await page.evaluate(() => window.mock.find((gen, before) => gen.score.error < before.score.error - 1e-9 && before.score.error < 8 && gen.children[0].changes.length > 1 && gen.children[0].kind !== 'silent'));
await page.evaluate((g) => window.mock.go(g - 1), better);
await page.evaluate((g) => window.mock.go(g, 0, 1), better);
await shot('02-mutation-child');
const chosen = better;
await page.evaluate((g) => window.mock.go(g, 1, 4), chosen);
await shot('03-evaluation');
await page.evaluate((g) => window.mock.go(g), chosen);
await shot('04-new-parent');
await page.evaluate(() => window.mock.end());
await shot('05-solved-history');
await page.check('#unused');
await shot('06-unused-wiring');
await page.uncheck('#unused');

await choose('task', 'fulladder');
await page.evaluate(() => window.mock.end());
await shot('07-full-adder');
await choose('task', 'parity');
await page.evaluate(() => window.mock.end());
await page.click('#theme');
await shot('08-parity-dark');
await page.click('#theme');

await choose('task', 'quartic');
await choose('grid', '5x10');
await page.evaluate(() => window.mock.end());
await shot('09-grid-5x10');
await choose('grid', '1x18');
await page.evaluate(() => window.mock.end());
await shot('10-grid-1x18');
await choose('grid', '3x6');
await choose('lambda', '8');
await page.evaluate(() => window.mock.go(3));
await shot('11-eight-children');

await choose('lambda', '4');
await page.setViewportSize({ width: 1366, height: 768 });
await page.evaluate(() => window.mock.end());
await shot('12-1366x768');
console.log(errors.length ? errors.join('\n') : 'no page errors');
console.log('generation shown in shots 2 to 4:', better, '· quartic solved at', await page.evaluate(() => window.mock.last()));
await browser.close();
