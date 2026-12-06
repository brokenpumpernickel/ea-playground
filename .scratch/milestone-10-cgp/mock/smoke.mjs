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
const screen = () => page.evaluate(() => ['graph', 'genotype', 'code', 'children', 'gentitle', 'genline'].map((id) => document.getElementById(id).innerHTML.replace(/ fresh/g, '').replace(/ +/g, ' ').replace(/ "/g, '"')).join('|'));
const text = (id) => page.locator(`#${id}`).innerText();

// forward micro by micro through three generations, remembering each screen; then back the same way
const seen = [await screen()];
for (let k = 0; k < 27; k++) { await page.keyboard.press('ArrowRight'); seen.push(await screen()); }
assert.equal(await text('gentitle'), 'Generation 3');
for (let k = 26; k >= 0; k--) { await page.keyboard.press('ArrowLeft'); assert.equal(await screen(), seen[k], `back to micro-step ${k}`); }

// the graph, the code and the genotype agree on which nodes are in use
await page.click('#toend');
const inUse = await page.locator('#graph .node:not(.idle)').count();
assert.equal(await page.locator('#genotype .gg[data-node]:not(.idle)').count(), inUse);
assert.equal(await page.locator('#code li:not(.del)').count(), inUse + 1);
assert.match(await text('genline'), /solved/);

// a thumbnail, the timeline and a child card jump to what they show
await page.locator('#film .frame').nth(3).click();
const label = await page.locator('#film .frame.cur').innerText();
assert.equal(await text('gentitle'), `Generation ${label.match(/gen (\d+)/)[1]}`);
await page.locator('#raster').click({ position: { x: 600, y: 60 } });
assert.notEqual(await text('gentitle'), `Generation ${label.match(/gen (\d+)/)[1]}`);
await page.locator('#children [data-child="1"]').click();
assert.match(await text('programtitle'), /^Child 2 of generation/);
await page.locator('#genotype .gg[data-node="3"]').hover();
assert.equal(await page.locator('#graph .node.hi').count(), 1);

// playing advances and pausing holds; mutation off makes four copies
await page.click('#reset');
await page.click('#play');
await page.waitForTimeout(1500);
await page.click('#play');
const at = await text('gentitle');
assert.notEqual(at, 'Generation 0');
await page.waitForTimeout(700);
assert.equal(await text('gentitle'), at);
await page.selectOption('#p', '0');
await page.keyboard.press('Escape');
await page.locator('#canvas').click({ position: { x: 5, y: 160 } });
await page.keyboard.press('g');
assert.equal(await page.locator('#children .badge.silent').count(), 4);

assert.deepEqual(errors, []);
console.log('mock controls behave');
await browser.close();
