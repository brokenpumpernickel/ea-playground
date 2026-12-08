import { expect, test, type Page } from '@playwright/test';
import { annealAlgorithm, annealDefaults, applyTourMove, tourEdgeSet, type AnnealSetup } from '../src/engine';
import { createRun } from '../src/run';
import { openAnneal, restart } from './anneal-support';

const setup: AnnealSetup = { problem: 'tsp', map: { instance: 'berlin52', n: 10, seed: 1 } };
const reference = (blocks: number) => {
  const run = createRun(annealAlgorithm, { setup, params: annealDefaults(setup).params, seed: 3 });
  for (let k = 0; k < blocks; k++) run.forwardCycle();
  return run;
};
const press = async (page: Page, key: string, times = 1) => {
  for (let k = 0; k < times; k++) await page.keyboard.press(key);
};
/** The roads of one kind on screen, as pairs of cities. */
const roads = async (page: Page, kind: string) =>
  new Set(
    await page
      .getByTestId('sa-tourmap')
      .locator(`line[data-kind=${kind}]`)
      .evaluateAll((lines) => lines.map((l) => [Number(l.getAttribute('data-a')), Number(l.getAttribute('data-b'))].sort((a, b) => a - b).join('-'))),
  );
const sorted = (edges: Iterable<string>) => new Set([...edges].map((e) => e.split('-').map(Number).sort((a, b) => a - b).join('-')));

test.beforeEach(async ({ page }) => {
  await openAnneal(page, 'tsp');
});

test('opens on berlin52 with every road of the starting tour', async ({ page }) => {
  await expect(page.locator('#gen')).toContainText('Block 0 of 200');
  await expect(page.getByTestId('sa-map')).toHaveValue('berlin52');
  await expect(page.getByTestId('sa-tourmap').locator('circle.city')).toHaveCount(52);
  const start = reference(0).snapshot(0).state.solution;
  if (start.kind !== 'tour') throw new Error('not a tour');
  expect(await roads(page, 'stays')).toEqual(sorted(tourEdgeSet(start.tour)));
  await expect(page.getByTestId('sa-tour-card').nth(2)).toContainText('7,542');
});

test('marks exactly the roads the proposed move takes away and adds', async ({ page }) => {
  const run = reference(3);
  await press(page, 'g', 2);
  await press(page, 'ArrowRight');
  const propose = run.events(3)[0]!;
  const before = run.snapshot(2).state.solution;
  if (!('phase' in propose) || propose.phase !== 'propose' || propose.proposal.kind !== 'tour' || before.kind !== 'tour') throw new Error('no proposal');
  const after = applyTourMove(before.tour, propose.proposal.move, propose.proposal.first, propose.proposal.second);
  const old = tourEdgeSet(before.tour);
  const made = tourEdgeSet(after);
  expect(await roads(page, 'goes')).toEqual(sorted([...old].filter((e) => !made.has(e))));
  expect(await roads(page, 'comes')).toEqual(sorted([...made].filter((e) => !old.has(e))));
  await expect(page.getByTestId('sa-stop')).toHaveText([`stop ${propose.proposal.first + 1}`, `stop ${propose.proposal.second + 1}`]);
  await expect(page.getByTestId('sa-tour-note')).toContainText('would take away');
});

test('the figures and the last picture follow the run, and the other tours can be shown', async ({ page }) => {
  await press(page, 'g', 30);
  const state = reference(30).snapshot(30).state;
  await expect(page.getByTestId('sa-tour-card').nth(0)).toContainText(state.value.toLocaleString('en-US'));
  await expect(page.getByTestId('sa-tour-card').nth(1)).toContainText(state.best.value.toLocaleString('en-US'));
  await expect(page.getByTestId('sa-picture').last().locator('.what')).toHaveText(state.value.toLocaleString('en-US'));
  await expect(page.getByTestId('sa-optimal')).toHaveCount(0);
  await page.getByLabel('show a shortest tour').check();
  await page.getByLabel('show the best tour so far').check();
  await expect(page.getByTestId('sa-optimal')).toHaveCount(1);
  await expect(page.getByTestId('sa-bestroute')).toHaveCount(1);
});

test('the kind of move waits for the next block; another map asks first', async ({ page }) => {
  await press(page, 'ArrowRight');
  const move = page.getByTestId('sa-tourmove');
  await move.selectOption('swap');
  await expect(move).toHaveValue('swap');
  await expect(page.locator('.sa-solution').getByRole('status')).toHaveText('Swap two cities from the next block.');
  await expect(page.getByTestId('sa-propose')).toContainText('Reverse');
  await press(page, 'g');
  await press(page, 'ArrowRight');
  await expect(page.getByTestId('sa-propose')).toContainText('Swap the cities');

  await page.getByTestId('sa-map').selectOption('ulysses16');
  await expect(page.getByTestId('reset-notice')).toContainText('Changing the map');
  await restart(page);
  await expect(page.getByTestId('sa-map')).toHaveValue('ulysses16');
  await expect(page.getByTestId('sa-tourmap').locator('circle.city')).toHaveCount(16);
  await expect(page.getByTestId('sa-tour-card').nth(2)).toContainText('6,859');
});

test('the panel holds everything, in the projector size too', async ({ page }) => {
  await press(page, 'ArrowRight');
  for (const projector of [false, true]) {
    if (projector) await page.getByRole('button', { name: 'Projector mode' }).click();
    const panel = (await page.locator('.sa-solution').boundingBox())!;
    for (const part of [page.getByTestId('sa-tourmap'), page.getByTestId('sa-tourmove'), page.getByTestId('sa-tour-note'), page.getByTestId('sa-tour-card').last()]) {
      const box = (await part.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width);
      expect(box.y + box.height).toBeLessThanOrEqual(panel.y + panel.height);
    }
  }
});
