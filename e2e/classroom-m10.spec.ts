import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { cgpAlgorithm, cgpShape, nodesInUse, type CgpEvent, type CgpParams, type CgpSetup } from '../src/engine';
import { createRun } from '../src/run';
import { errorText, lineOf } from '../src/ui/cgp/lines';

const url = pathToFileURL(resolve('dist/index.html')).href;
const shots = resolve('.scratch/milestone-10-cgp/screenshots');
test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

interface PresetFile { name: string; seed: number; setup: CgpSetup; params: CgpParams }
const presetFile = (name: string) => JSON.parse(readFileSync(resolve(`src/ui/cgp/presets/${name}.json`), 'utf8')) as PresetFile;
const engineOf = (p: PresetFile) => {
  const run = createRun(cgpAlgorithm, { setup: p.setup, params: p.params, seed: p.seed }, { eventCacheSize: 3000 });
  const shape = cgpShape(p.setup);
  const to = (g: number) => {
    while (run.lastCycle < g) run.forwardCycle();
    return run.snapshot(g).state.parent;
  };
  /** The lines of the parent's nodes in use after generation g. */
  const code = (g: number) => {
    const genes = to(g).genes;
    return nodesInUse(shape, genes).flatMap((used, node) => (used ? [lineOf(shape, genes, node)] : []));
  };
  return { run, shape, to, code };
};
const loadPreset = async (page: Page, name: string) => {
  if (!(await page.getByTestId('drawer').count())) await page.getByRole('button', { name: /Parameters/ }).click();
  await page.getByLabel('Preset').selectOption({ label: name });
  await page.getByTestId('load-preset').click();
  await page.getByRole('button', { name: 'Restart and apply' }).click();
  if (await page.getByTestId('drawer').count()) await page.keyboard.press('Escape');
};
const code = (page: Page) => page.getByTestId('cgp-code').locator('li:not(.removed) .t');
const expectProgram = async (page: Page, e: ReturnType<typeof engineOf>, g: number) => {
  await expect(page.getByTestId('cgp-error').locator('b')).toHaveText(errorText(e.shape, e.to(g).error));
  const lines = await code(page).allInnerTexts();
  for (const line of e.code(g)) expect(lines).toContain(line);
};

test('the tenth classroom scenario: a formula and a circuit', async ({ page, context }) => {
  mkdirSync(shots, { recursive: true });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(url);
  await page.getByRole('button', { name: 'Projector mode' }).click();
  await page.getByTestId('problem-button').click();
  await page.getByRole('menuitemradio', { name: /Cartesian GP/ }).click();
  await page.getByRole('button', { name: 'Restart and apply' }).click();

  // 1. the formula preset: its text, then generation 0
  const formulaFile = presetFile('01-formula-grows');
  const formula = engineOf(formulaFile);
  await page.getByRole('button', { name: /Parameters/ }).click();
  await expect(page.getByTestId('preset-lookfor')).toContainText('33.8');
  await page.screenshot({ path: `${shots}/classroom-1-preset.png`, animations: 'disabled' });
  await loadPreset(page, formulaFile.name);
  await expectProgram(page, formula, 0);

  // 2. generation 1, one decision at a time: four children, their errors, the choice
  const events = (formula.to(1), formula.run.events(1));
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('being made · stage entered')).toBeVisible();
  await expect(page.locator('[data-state="not-made"]')).toHaveCount(4);
  for (let child = 1; child <= 4; child++) {
    await page.keyboard.press('ArrowRight');
    await expect(page.locator(`[data-child="${child}"]`)).toHaveAttribute('data-state', 'made');
  }
  await page.screenshot({ path: `${shots}/classroom-2-children-made.png`, animations: 'disabled' });
  await page.keyboard.press('ArrowRight'); // into evaluation
  for (let child = 1; child <= 4; child++) {
    await page.keyboard.press('ArrowRight');
    const scored = events.find((x): x is Extract<CgpEvent, { stage: 'evaluation' }> => x.stage === 'evaluation' && x.child === child)!;
    await expect(page.locator(`[data-child="${child}"]`)).toContainText(errorText(formula.shape, scored.individual.error));
  }
  await page.keyboard.press('ArrowRight'); // into selection
  await page.keyboard.press('ArrowRight');
  const selection = events.find((x): x is Extract<CgpEvent, { stage: 'selection' }> => x.stage === 'selection')!;
  await expect(page.getByTestId('narration')).toContainText(`Child ${selection.chosen}`);
  await page.screenshot({ path: `${shots}/classroom-3-selection.png`, animations: 'disabled' });
  await expectProgram(page, formula, 1);

  // 3. run to the stop: solved at 229, and the road there
  await page.getByRole('button', { name: 'Run until stop' }).click();
  await expect(page.getByText('Generation 229').first()).toBeVisible();
  await expectProgram(page, formula, 229);
  await expect(page.getByTestId('narration')).toContainText('Solved');
  await page.screenshot({ path: `${shots}/classroom-4-solved.png`, animations: 'disabled' });
  await page.getByTestId('cgp-film').locator('[data-generation="131"]').click();
  await expect(page.getByText('Generation 131').first()).toBeVisible();
  await expectProgram(page, formula, 131);
  await page.screenshot({ path: `${shots}/classroom-5-back-at-131.png`, animations: 'disabled' });

  // 4. a circuit, with equals accepted and then refused
  const on = engineOf(presetFile('02-drift-accept-equal'));
  await loadPreset(page, 'Drift on: accept equals');
  await expectProgram(page, on, 0);
  await page.getByRole('button', { name: 'Run until stop' }).click();
  await expect(page.getByText('Generation 71').first()).toBeVisible();
  await expectProgram(page, on, 71);
  await page.screenshot({ path: `${shots}/classroom-6-drift-on.png`, animations: 'disabled' });
  const off = engineOf(presetFile('03-drift-only-better'));
  await loadPreset(page, 'Drift off: only better');
  await page.getByRole('button', { name: 'Run until stop' }).click();
  await expect(page.getByText('Generation 2000').first()).toBeVisible({ timeout: 30_000 });
  await expectProgram(page, off, 2000);
  await page.screenshot({ path: `${shots}/classroom-7-drift-off.png`, animations: 'disabled' });

  // 5. a change waits for the next generation
  await loadPreset(page, 'Parity with XOR');
  await page.keyboard.press('g');
  await page.getByRole('button', { name: /Parameters/ }).click();
  await page.getByLabel(/Children per generation/).fill('8');
  await page.getByLabel(/Children per generation/).press('Tab');
  await expect(page.getByTestId('pending-cgp-children')).toHaveText('pending · 4 → 8');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-child]')).toHaveCount(4);
  await page.keyboard.press('g');
  await expect(page.locator('[data-child]')).toHaveCount(8);
  await page.screenshot({ path: `${shots}/classroom-8-eight-children.png`, animations: 'disabled' });

  // 6. the link opens the same run elsewhere
  await page.getByRole('button', { name: /Parameters/ }).click();
  await page.getByTestId('copy-link').click();
  await expect(page.getByTestId('share-status')).toBeVisible();
  const field = page.getByTestId('share-field');
  const link = (await field.count()) ? await field.inputValue() : await page.evaluate(() => navigator.clipboard.readText());
  const fresh = await context.newPage();
  await fresh.setViewportSize({ width: 1366, height: 768 });
  await fresh.goto(link);
  await expect(fresh.getByTestId('link-notice')).toHaveCount(0);
  await expect(fresh.getByTestId('cgp-graph')).toBeVisible();
  await fresh.getByRole('button', { name: /Parameters/ }).click();
  await expect(fresh.getByLabel(/Children per generation/)).toHaveValue('8');
  await fresh.keyboard.press('Escape');
  for (let k = 0; k < 3; k++) await fresh.keyboard.press('g');
  await fresh.screenshot({ path: `${shots}/classroom-9-1366x768.png`, animations: 'disabled' });
});
