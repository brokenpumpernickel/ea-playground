import { expect, test } from '@playwright/test';
import { psoAlgorithm, psoDefaults, psoSetupOf, type PsoMoveEvent } from '../src/engine';
import { createRun } from '../src/run';
import { openPso } from './pso-support';

test("stepping reaches every kind of picture, and a move's arrows end at the engine's sums", async ({ page }) => {
  await openPso(page);
  const focus = page.getByTestId('pso-focus');
  await expect(focus).toHaveAttribute('data-kind', 'followers');
  await expect(page.getByRole('heading', { name: 'Who follows whose best' })).toBeVisible();
  await expect(page.getByTestId('pso-node')).toHaveCount(20);
  await page.keyboard.press('ArrowRight');
  await expect(focus).toHaveAttribute('data-kind', 'followers');
  await page.keyboard.press('ArrowRight');
  await expect(focus).toHaveAttribute('data-kind', 'move');
  await expect(page.getByRole('heading', { name: "Particle 1's new velocity" })).toBeVisible();

  const setup = psoSetupOf('two-peaks');
  const run = createRun(psoAlgorithm, { setup, params: psoDefaults(setup).params, seed: 1 });
  run.forwardCycle();
  const m = run.events(1)[0] as PsoMoveEvent;
  const ends = await page.getByTestId('pso-arrow').evaluateAll((els) => els.map((el) => [el.getAttribute('data-part'), el.getAttribute('data-to')]));
  const sum = [m.x[0] + m.raw[0], m.x[1] + m.raw[1]];
  // head to tail adds the parts to x one at a time, so the last bit may differ from x + their sum
  const near = (part: string, want: number[]) => {
    const got = ends.find(([p]) => p === part)![1]!.split(',').map(Number);
    got.forEach((v, d) => expect(v).toBeCloseTo(want[d]!, 12));
  };
  near('social', sum);
  near('velocity', [m.x[0] + m.velocity[0], m.x[1] + m.velocity[1]]);
  await expect(page.getByTestId('pso-scale')).toContainText('=');

  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(focus).toHaveAttribute('data-kind', 'followers');
  await page.keyboard.press('ArrowRight');
  await expect(focus).toHaveAttribute('data-kind', 'evaluate');
  await expect(page.getByRole('heading', { name: 'Particle 1: better than its personal best?' })).toBeVisible();
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(focus).toHaveAttribute('data-kind', 'followers');
  await expect(focus.locator(".ph .r")).toHaveText(/^\d+ followed · \d+ changed$/);
});
