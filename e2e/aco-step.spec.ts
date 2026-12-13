import { expect, test } from '@playwright/test';
import { openAco } from './aco-support';

test('stepping through an iteration shows a start, choices, evaporation and deposits in the step panel', async ({ page }) => {
  await openAco(page);
  const panel = page.getByTestId('aco-step');
  await expect(panel).toHaveAttribute('data-kind', 'start');
  await page.keyboard.press('ArrowRight');
  await expect(panel).toHaveAttribute('data-kind', 'ant');
  await expect(panel.locator('h2')).toHaveText('Ant 1 of 14');
  await page.keyboard.press('ArrowRight');
  await expect(panel).toHaveAttribute('data-kind', 'choice');
  await expect(panel.locator('h2')).toHaveText('Ant 1: from city 1, where next?');
  await expect(page.getByTestId('aco-choice-table').locator('tbody tr.pick')).toHaveCount(1);
  await expect(page.getByTestId('aco-outcome')).toHaveText(/^u = 0\.\d{3} falls in city \d+'s share \(0\.\d{3} to [01]\.\d{3}, counting in city order\): the (most likely choice|\d+(st|nd|rd|th) most likely)\.$/);
  // the last choice of an ant has no draw
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page.getByTestId('aco-outcome')).toHaveText(/^Only city \d+ is left: the ant goes there without a draw, and then home to city 1\.$/);
  await expect(panel).toContainText(/Tour complete: length [\d,]+\./);
  for (let k = 0; k < 13; k++) await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(panel).toHaveAttribute('data-kind', 'evaporate');
  await expect(panel).toContainText('τ ← (1 − ρ) · τ = 0.5 · τ, on every road');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(panel).toHaveAttribute('data-kind', 'deposit');
  await expect(page.getByTestId('aco-deposit-table').locator('tbody tr.now')).toHaveCount(1);
  await expect(page.getByTestId('aco-outcome')).toHaveText(/^1 × Q \/ L = 1 × 1 \/ [\d,]+ = [\d.]+(e-\d+)?.*, added to each of its 14 roads \(both ways\)\.$/);
});
