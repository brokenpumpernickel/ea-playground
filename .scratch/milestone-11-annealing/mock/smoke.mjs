// Drives the mock's controls and checks that what is on screen agrees with itself. Run from the repository root.
import { chromium } from '@playwright/test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const here = fileURLToPath(new URL('.', import.meta.url));
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(pathToFileURL(`${here}index.html`).href);
const screen = () => page.evaluate(() => ['plot', 'readout', 'steps', 'outcome', 'tally', 'gen', 'ribbon'].map((id) => document.getElementById(id).innerHTML).join('|'));
const text = (id) => page.locator(`#${id}`).innerText();
const blur = () => page.evaluate(() => document.activeElement?.blur());
const choose = async (id, value) => { await page.selectOption(`#${id}`, value); await blur(); };

for (const problem of ['saurus', 'landscape', 'tsp']) {
  await choose('problem', problem);
  const phases = problem === 'saurus' ? 4 : 3;
  // forward step by step across moves, remembering each screen; then back the same way
  const seen = [await screen()];
  for (let k = 0; k < 8 * phases; k++) { await page.keyboard.press('ArrowRight'); seen.push(await screen()); }
  for (let k = 8 * phases - 1; k >= 0; k--) { await page.keyboard.press('ArrowLeft'); assert.equal(await screen(), seen[k], `${problem}: back to step ${k}`); }
  // across the boundary between two blocks
  await page.keyboard.press('g');
  const end = await screen();
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowLeft');
  for (let k = 0; k < phases - 1; k++) await page.keyboard.press('ArrowLeft');
  assert.equal(await screen(), end, `${problem}: back over a block boundary`);
  // a picture of a block shows the same as stepping there
  await page.keyboard.press('g');
  await page.keyboard.press('g');
  const third = await screen();
  await page.click('#toend');
  await page.locator('#series').click({ position: { x: 64 + (3 / (problem === 'saurus' ? 300 : problem === 'tsp' ? 200 : 100)) * 960, y: 60 } });
  assert.equal(await screen(), third, `${problem}: jump to block 3`);
}

// the statistics shown never differ from the start, wherever the run is, under every rule and every shape
await choose('problem', 'saurus');
const targets = await page.locator('#target option').evaluateAll((els) => els.map((e) => e.value).filter((v) => v !== 'drawing'));
for (const target of targets) {
  await choose('target', target);
  for (const rule of ['fixed', 'metropolis', 'greedy']) {
    await choose('rule', rule);
    await page.click('#toend');
    assert.deepEqual(await page.locator('#readout .stat:not(.big) .ok').allInnerTexts(), Array(5).fill('✓'), `${target} ${rule}`);
  }
}

// playing advances and pausing holds
await choose('rule', 'fixed');
await page.click('#reset');
await page.click('#play');
await page.waitForTimeout(900);
await page.click('#play');
const at = await text('genline');
assert.doesNotMatch(at, /^0 moves/);
await page.waitForTimeout(500);
assert.equal(await text('genline'), at);

// drawing: cancel leaves the target alone; using a stroke makes it the target; the cloud start works
const before = await page.inputValue('#target');
await page.click('#draw');
const box = await page.locator('#plot').boundingBox();
const stroke = async () => { await page.mouse.move(box.x + 150, box.y + 150); await page.mouse.down(); await page.mouse.move(box.x + 400, box.y + 400, { steps: 10 }); await page.mouse.up(); };
await stroke();
assert.match(await text('drawnote'), /cannot all reach/);
await page.click('#cancel');
assert.equal(await page.inputValue('#target'), before);
await page.click('#draw');
await stroke();
await page.click('#done');
assert.equal(await page.inputValue('#target'), 'drawing');
await choose('start', 'cloud');
await page.click('#toend');
assert.deepEqual(await page.locator('#readout .stat:not(.big) .ok').allInnerTexts(), Array(5).fill('✓'));

assert.deepEqual(errors, []);
console.log('mock controls behave');
await browser.close();
