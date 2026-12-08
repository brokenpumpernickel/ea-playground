// Takes the mock's screenshots. Run from the repository root: node .scratch/milestone-11-annealing/mock/shots.mjs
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
const outcome = () => page.locator('#outcome').getAttribute('class');
const blur = () => page.evaluate(() => document.activeElement?.blur());
const choose = async (id, value) => { await page.selectOption(`#${id}`, value); await blur(); };

await shot('01-datasaurus-start');
// the first move that is taken although it is not better
for (let i = 0; i < 400; i++) { await press('Shift+ArrowRight'); if ((await outcome()) === 'worse') break; }
await press('ArrowLeft', 3);
await shot('02-move-proposed');
await press('ArrowRight');
await shot('03-move-judged');
await press('ArrowRight');
await shot('04-move-statistics');
await press('ArrowRight');
await shot('05-move-taken-although-worse');
await press('g', 60);
await shot('06-after-60-blocks');
await page.click('#toend');
await shot('07-star-reached');
await choose('rule', 'greedy');
await page.click('#toend');
await shot('08-only-better-strands-points');

// a drawing of our own: a heart
await choose('rule', 'fixed');
await page.click('#draw');
const box = await page.locator('#plot').boundingBox();
const at = (t) => {
  const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [box.x + box.width * (0.5 + x / 44), box.y + box.height * (0.58 - y / 44)];
};
await page.mouse.move(...at(0));
await page.mouse.down();
for (let k = 1; k <= 60; k++) await page.mouse.move(...at((k / 60) * 2 * Math.PI));
await page.mouse.up();
await shot('09-drawing');
await page.click('#done');
await blur();
await page.click('#toend');
await shot('10-drawing-reached');

await choose('problem', 'landscape');
await press('g', 4);
await press('ArrowRight', 2);
await shot('11-landscape-move');
await page.click('#toend');
await shot('12-landscape-annealed');
await choose('rule', 'greedy');
await page.click('#toend');
await shot('13-landscape-only-better-stuck');

await choose('problem', 'tsp');
await press('g', 90);
await press('ArrowRight', 2);
await shot('14-tsp-move');
await page.click('#toend');
await shot('15-tsp-end');

await choose('problem', 'saurus');
await choose('target', 'circle');
await press('g', 100);
await page.click('#theme');
await shot('16-dark-circle');
await page.click('#theme');
await page.setViewportSize({ width: 1366, height: 768 });
await shot('17-1366x768');

console.log(errors.length ? errors : 'no page errors');
await browser.close();
