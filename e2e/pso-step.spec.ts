import { expect, test } from '@playwright/test';
import { psoAlgorithm, psoDefaults, psoSetupOf, type PsoMoveEvent } from '../src/engine';
import { createRun } from '../src/run';
import { openPso } from './pso-support';

const sig = (v: number) => String(Number(v.toPrecision(3))).replace('-', '−');

test('stepping through a whole iteration shows every kind of step, with the engine’s numbers', async ({ page }) => {
  await openPso(page);
  const step = page.getByTestId('pso-step');
  const kinds: string[] = [];
  const seen = async () => kinds.push((await step.getAttribute('data-kind'))!);
  await seen();
  await page.keyboard.press('ArrowRight');
  await seen();
  await page.keyboard.press('ArrowRight');
  await seen();

  const setup = psoSetupOf('two-peaks');
  const run = createRun(psoAlgorithm, { setup, params: psoDefaults(setup).params, seed: 1 });
  run.forwardCycle();
  const m = run.events(1)[0] as PsoMoveEvent;
  const newV = page.getByTestId('pso-move-table').locator('tr.now td');
  await expect(newV).toHaveText(['new v', sig(m.velocity[0]), sig(m.velocity[1])]);
  await expect(page.getByTestId('pso-outcome')).toContainText('Particle 1 goes from');

  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowRight');
  await seen();
  await page.keyboard.press('ArrowRight');
  await seen();
  await expect(page.getByTestId('pso-eval-table')).toBeVisible();
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowRight');
  await seen();
  expect(kinds).toEqual(['start', 'moves', 'move', 'moved', 'evaluate', 'share']);
  await expect(page.getByTestId('pso-outcome')).toHaveText(/^(A new best so far|The best so far stays)/);
});
