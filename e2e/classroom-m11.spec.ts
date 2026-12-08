import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { annealAlgorithm, type JudgeEvent, type AnnealEvent } from '../src/engine';
import { createRun } from '../src/run';
import { chanceText } from '../src/ui/anneal/words';
import { presetFiles, restart, url } from './anneal-support';

const shots = resolve('.scratch/milestone-11-annealing/screenshots');
test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

const preset = (name: string) => presetFiles().find((p) => p.name === name)!;
const engine = (name: string) => {
  const p = preset(name);
  return createRun(annealAlgorithm, { setup: p.setup, params: p.params, seed: p.seed });
};
const load = async (page: Page, name: string) => {
  if (!(await page.getByTestId('drawer').count())) await page.getByRole('button', { name: /Parameters/ }).click();
  await page.getByTestId('drawer').getByLabel('Preset', { exact: true }).selectOption({ label: name });
  await page.getByTestId('load-preset').click();
  await restart(page);
  await page.getByRole('button', { name: 'Close parameters' }).click();
  await expect(page.getByTitle(/started from this preset/)).toHaveText(`Preset: ${name}`);
};
const toEnd = async (page: Page) => {
  await page.getByRole('button', { name: 'Run until stop' }).click();
  await expect(page.locator('#gen')).toContainText('complete', { timeout: 60_000 });
};
const shot = (page: Page, name: string) => page.screenshot({ path: resolve(shots, `${name}.png`) });
const first = (page: Page, id: string) => page.getByTestId(id).first();

test('the eleventh classroom scenario: hill climbing, annealing, a tour and the Datasaurus', async ({ page }) => {
  test.setTimeout(180_000);
  mkdirSync(shots, { recursive: true });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(url);
  await page.getByRole('button', { name: 'Projector mode' }).click();
  await page.getByTestId('problem-button').click();
  await page.getByRole('menuitemradio', { name: /Simulated annealing/ }).click();
  await restart(page);

  // "what if we only ever go uphill?"
  await load(page, 'Two peaks: only better');
  await toEnd(page);
  await expect(first(page, 'sa-walker-card')).toContainText('0.600');
  await shot(page, 'classroom-1-only-better');

  // one move at a time, with annealing: find the first worse move that was taken
  await load(page, 'Two peaks: annealing');
  const run = engine('Two peaks: annealing');
  run.forwardCycle();
  const events = run.events(1) as AnnealEvent[];
  const judged = events.filter((e): e is AnnealEvent & JudgeEvent => 'phase' in e && e.phase === 'judge');
  const at = judged.findIndex((e) => e.delta > 0 && e.passed);
  expect(at).toBeGreaterThanOrEqual(0);
  await page.keyboard.press('ArrowRight');
  for (let k = 0; k < at; k++) await page.keyboard.press('Shift+ArrowRight');
  // the move after the one just finished: propose, then judge
  if (at > 0) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText(`move ${at + 1} of 20`);
  await expect(page.locator('.sa-move')).toContainText(chanceText(judged[at]!.p));
  await shot(page, 'classroom-2-a-worse-move');

  await toEnd(page);
  await expect(first(page, 'sa-walker-card')).toContainText('0.991');
  await shot(page, 'classroom-3-annealed');

  await load(page, 'Two peaks: never cooled');
  await toEnd(page);
  await expect(first(page, 'sa-walker-card')).toContainText('0.195');
  await expect(page.getByTestId('sa-walker-card').nth(1)).toContainText('0.994');
  await shot(page, 'classroom-4-never-cooled');

  // the same idea on a tour
  await load(page, 'berlin52: only better');
  await toEnd(page);
  await expect(first(page, 'sa-tour-card')).toContainText('8,055');
  await shot(page, 'classroom-5-tour-only-better');
  await load(page, 'berlin52: annealing');
  await toEnd(page);
  await expect(first(page, 'sa-tour-card')).toContainText('7,542');
  await shot(page, 'classroom-6-tour-annealed');

  // the Datasaurus
  await load(page, 'Dino to star');
  await shot(page, 'classroom-7-dinosaur');
  await toEnd(page);
  await expect(page.getByTestId('sa-average')).toHaveText('0.009');
  await shot(page, 'classroom-8-star');
  await load(page, 'Dino: only better');
  await toEnd(page);
  await expect(page.getByTestId('sa-average')).toHaveText('0.653');
  await shot(page, 'classroom-9-left-behind');

  // a student draws a shape and sends it to the class (with the paper's rule again: the preset above set only better)
  await load(page, 'Dino to star');
  await page.getByTestId('sa-target').selectOption('draw');
  const box = (await page.getByTestId('sa-plot').boundingBox())!;
  const scale = box.width / 510;
  const to = (x: number, y: number) => [box.x + (1 + ((x + 9) / 118) * 508) * scale, box.y + (1 + 508 - ((y + 9) / 118) * 508) * scale] as const;
  const stroke = async (points: readonly (readonly [number, number])[]) => {
    await page.mouse.move(...to(...points[0]!));
    await page.mouse.down();
    for (const point of points.slice(1)) await page.mouse.move(...to(...point), { steps: 3 });
    await page.mouse.up();
  };
  const circle = Array.from({ length: 37 }, (_, k): [number, number] => [50 + 42 * Math.cos((k * Math.PI) / 18), 50 + 42 * Math.sin((k * Math.PI) / 18)]);
  await stroke(circle);
  await stroke([[33, 66], [35, 60]]);
  await stroke([[65, 66], [67, 60]]);
  await stroke(Array.from({ length: 11 }, (_, k): [number, number] => [30 + 4 * k, 38 - 12 * Math.sin((k * Math.PI) / 10)]));
  await shot(page, 'classroom-10-drawing');
  await page.getByRole('button', { name: 'Use this shape' }).click();
  await restart(page);
  await toEnd(page);
  const average = (await page.getByTestId('sa-average').textContent())!;
  // a face is harder than one outline: a few points stay between its parts (0.537 here; a circle or a house ends near 0.01)
  expect(Number(average)).toBeGreaterThan(0.3);
  expect(Number(average)).toBeLessThan(0.7);
  await shot(page, 'classroom-11-drawing-reached');

  const shape = await page.getByTestId('sa-shape').getAttribute('d');
  await page.getByRole('button', { name: /Parameters/ }).click();
  await page.getByTestId('copy-link').click();
  await expect(page.getByTestId('share-status')).toBeVisible();
  const field = page.getByTestId('share-field');
  const link = (await field.count()) ? await field.inputValue() : await page.evaluate(() => navigator.clipboard.readText());
  await page.goto('about:blank');
  await page.goto(link);
  expect(await page.getByTestId('sa-shape').getAttribute('d')).toBe(shape);
  await toEnd(page);
  await expect(page.getByTestId('sa-average')).toHaveText(average);

  // and at the size of a student's laptop, in the dark
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole('button', { name: 'Dark theme' }).click();
  await shot(page, 'classroom-12-1366x768-dark');
});
