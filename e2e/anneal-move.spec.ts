import { expect, test, type Page } from '@playwright/test';
import { annealAlgorithm, annealDefaults, type AnnealEvent, type AnnealParams, type AnnealSetup } from '../src/engine';
import { createRun } from '../src/run';
import { openAnneal } from './anneal-support';

const setup: AnnealSetup = { problem: 'datasaurus', target: 'star', start: 'dino', fit: true, drawing: [] };
const reference = (blocks: number, params: AnnealParams = annealDefaults(setup).params) => {
  const run = createRun(annealAlgorithm, { setup, params, seed: 1 });
  for (let k = 0; k < blocks; k++) run.forwardCycle();
  return run;
};

type Of<P> = Extract<AnnealEvent, { phase: P }>;
const phase = <P extends 'propose' | 'judge' | 'statistics' | 'apply'>(events: readonly AnnealEvent[], move: number, name: P) =>
  events.find((e) => 'phase' in e && e.stage === `m${move}` && e.phase === name) as Of<P>;

/** The first move of block 1 that is worse and taken: the one that uses every part of the panel. */
const takenAlthoughWorse = () => {
  const events = reference(1).events(1);
  for (let move = 1; move <= 1000; move++) if (phase(events, move, 'apply').outcome === 'worse') return { events, move };
  throw new Error('no such move');
};

const press = async (page: Page, key: string, times = 1) => {
  for (let k = 0; k < times; k++) await page.keyboard.press(key);
};

test.beforeEach(async ({ page }) => {
  await openAnneal(page);
});

test('each step reveals its part of the move, with the numbers of the engine', async ({ page }) => {
  const { events, move } = takenAlthoughWorse();
  const propose = phase(events, move, 'propose');
  const judge = phase(events, move, 'judge');
  const statistics = phase(events, move, 'statistics');
  if (propose.proposal.kind !== 'point') throw new Error('not a point move');

  const outcome = page.getByTestId('sa-outcome');
  await expect(outcome).toHaveText('Press → to propose the first move');
  await press(page, 'Shift+ArrowRight', move - 1);
  await press(page, 'ArrowRight');
  await expect(page.locator('#sa-move-title')).toHaveText(`Move ${move}`);
  await expect(page.getByTestId('sa-propose')).toContainText(`Point ${propose.proposal.index + 1} of 142`);
  await expect(page.getByTestId('sa-propose')).toContainText(`(${propose.proposal.to[0].toFixed(3)}, ${propose.proposal.to[1].toFixed(3)})`);
  await expect(page.getByTestId('sa-judge')).toHaveClass(/waiting/);
  await expect(outcome).toHaveText('Not decided yet');
  await expect(page.getByTestId('sa-mark')).toHaveCount(0);

  await press(page, 'ArrowRight');
  await expect(page.getByTestId('sa-judge')).toContainText(`${judge.before.toFixed(3)} → ${judge.after.toFixed(3)}`);
  await expect(page.getByTestId('sa-judge')).toContainText('▲ worse');
  await expect(page.getByTestId('sa-judge')).toContainText('p = T = 0.4');
  await expect(page.getByTestId('sa-judge')).toContainText(`u = ${judge.u!.toFixed(3)}`);
  await expect(page.getByTestId('sa-judge')).toContainText('u is below p: take it');
  await expect(page.getByTestId('sa-mark')).toContainText('this move: p = 0.4');
  await expect(page.getByTestId('sa-statistics')).toHaveClass(/waiting/);

  await press(page, 'ArrowRight');
  const cells = page.getByTestId('sa-statistics').locator('tbody tr').nth(1).locator('td');
  await expect(cells).toHaveCount(5);
  await expect(cells.first()).toContainText((Math.trunc(statistics.after![0] * 1e4) / 1e4).toFixed(4));
  await expect(outcome).toHaveText('Not decided yet');

  await press(page, 'ArrowRight');
  await expect(outcome).toHaveText('✓ Taken, although it is worse');
});

test('the tally counts the block as the engine does, and no part of the panel is cut off', async ({ page }) => {
  const { move } = takenAlthoughWorse();
  await press(page, 'Shift+ArrowRight', move);
  const panel = (await page.locator('.sa-move').boundingBox())!;
  const table = (await page.getByTestId('sa-statistics').boundingBox())!;
  const outcome = (await page.getByTestId('sa-outcome').boundingBox())!;
  expect(table.y + table.height).toBeLessThanOrEqual(outcome.y);
  expect(outcome.y + outcome.height).toBeLessThanOrEqual(panel.y + panel.height);

  await press(page, 'g');
  const { tally } = reference(1).snapshot(1).state;
  await expect(page.getByTestId('sa-tally').locator('li b')).toHaveText(
    [tally.better, tally.equal + tally.worse, tally.refused, tally.stats].map((n) => n.toLocaleString('en-US')),
  );
});

test('another rule waits for the next block, and only-better has no temperature', async ({ page }) => {
  const rule = page.getByTestId('sa-rule');
  await press(page, 'g');
  await press(page, 'ArrowRight');
  await rule.selectOption('greedy');
  await expect(rule).toHaveValue('greedy');
  await expect(page.locator('.sa-rule').getByRole('status')).toHaveText('Only better from the next block.');
  await expect(page.locator('#gen')).toContainText('T = 0.4');
  await expect(page.getByTestId('sa-cooling')).toHaveCount(1);

  await press(page, 'g', 2);
  await expect(page.locator('.sa-rule').getByRole('status')).toHaveCount(0);
  await expect(page.locator('#gen')).toContainText('no temperature');
  await expect(page.getByTestId('sa-cooling')).toHaveCount(0);
  await expect(page.locator('.sa-rule')).toContainText('this rule has none');
});

test('a rule chosen while looking at the past asks first, and Cancel leaves the rule as it was', async ({ page }) => {
  const rule = page.getByTestId('sa-rule');
  await press(page, 'g', 3);
  const scrub = page.getByTestId('scrub');
  await scrub.focus();
  await page.keyboard.press('Home');
  await rule.selectOption('metropolis');
  await expect(page.getByTestId('discard-notice')).toContainText('discarded');
  await expect(rule).toHaveValue('fixed');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(rule).toHaveValue('fixed');
  await rule.selectOption('metropolis');
  await page.getByRole('button', { name: 'Discard and apply' }).click();
  await expect(rule).toHaveValue('metropolis');
});
