import { expect, test } from '@playwright/test';
import { openPso } from './pso-support';

test('a picture or a click on a chart goes to the end of that iteration', async ({ page }) => {
  await openPso(page);
  for (let k = 0; k < 12; k++) await page.keyboard.press('g');
  await expect(page.locator('#gen')).toHaveText(/Iteration 12 of 100\s*complete/);
  const pictures = page.getByTestId('pso-picture');
  await expect(pictures).toHaveText([/iteration 1\b/, /iteration 5\b/, /iteration 10\b/, /iteration 12\b/]);
  await expect(pictures.nth(3)).toHaveAttribute('aria-current', 'true');

  await pictures.nth(1).click();
  await expect(page.locator('#gen')).toHaveText(/Iteration 5 of 100\s*complete/);
  await expect(pictures.nth(1)).toHaveAttribute('aria-current', 'true');
  // the charts stop at the cursor: six points, iterations 0 to 5
  await expect(page.getByTestId('pso-best-line')).toHaveAttribute('d', /^M[^M]*$/);
  expect(((await page.getByTestId('pso-best-line').getAttribute('d'))!.match(/[ML]/g) ?? []).length).toBe(6);

  // the f chart runs from x = 62 to 806 over iterations 0 to 100
  await page.getByTestId("pso-f-chart").click({ position: { x: 62 + 0.08 * 744, y: 120 } });
  await expect(page.locator('#gen')).toHaveText(/Iteration 8 of 100\s*complete/);
  // and a click past the newest iteration goes to the newest
  await page.getByTestId('pso-d-chart').click({ position: { x: 400, y: 120 } });
  await expect(page.locator('#gen')).toHaveText(/Iteration 12 of 100\s*complete/);
});
