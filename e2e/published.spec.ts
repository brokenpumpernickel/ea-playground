import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { acoAlgorithm, acoDefaults, acoSetupOf, psoAlgorithm, psoDefaults, psoSetupOf, type PsoState, annealAlgorithm, annealDefaults, cgpAlgorithm, cgpDefaultParams, cgpShape, nodesInUse, formatGenes, formatTour, gaAlgorithm, landscapeDefaults, landscapeFunctionInfo, landscapeProblem, metricsOfProblem, trapProblem, tspDefaults, tspProblem, type AnnealSetup, type GaParams, type KnapsackOptions, type LandscapeOptions, type TrapOptions, type TspOptions } from '../src/engine';
import { createRun } from '../src/run';
import { acoConfigOf } from '../src/ui/aco/link';
import { psoConfigOf } from '../src/ui/pso/link';
import { annealConfigOf } from '../src/ui/anneal/link';
import { fixed, lengthText } from '../src/ui/anneal/words';
import { cgpConfigOf } from '../src/ui/cgp/link';
import { errorText, lineOf } from '../src/ui/cgp/lines';
import { entryOf } from '../src/ui/problems';
import { configOf, encodeConfig } from '../src/ui/run-config';
import { statsLines } from '../src/ui/spread-model';
import { tourInfoOf, tourStatsLines } from '../src/ui/tour-cells';

// Run against the deployed site: PUBLISHED_URL=https://brokenpumpernickel.github.io/ea-playground/ npx playwright test e2e/published.spec.ts
const published = process.env.PUBLISHED_URL;
test.skip(!published, 'set PUBLISHED_URL to check the deployed site');

const entry = entryOf('knapsack')!;
const base = entry.defaultOptions() as KnapsackOptions;

for (const handling of ['decoder', 'penalty', 'repair-lamarckian', 'repair-baldwinian'] as const) {
  test(`the published site opens a ${handling} knapsack link (9 items, capacity 30) as the same run`, async ({ page }) => {
    const options: KnapsackOptions = { items: base.items.slice(0, 9), capacity: 30, handling, rho: 3.5 };
    const params: GaParams = { ...entry.defaults.params, mutation: { enabled: true, mode: 'per-gene', probability: 0.1 }, elites: 1 };
    const setup = { problem: entry.create(options), init: { kind: 'random' as const, size: 8 } };
    await page.goto(published! + encodeConfig(configOf(setup, params, 31, 'knapsack', options)));
    await expect(page.getByTestId('link-notice')).toHaveCount(0);
    await expect(page.locator('#brand .s')).toHaveText(/^9 items · capacity 30 · optimum \d+$/);
    const run = createRun(gaAlgorithm, { setup, params, seed: 31 });
    const rows = () => page.getByRole('table', { name: /^(Population|Parents) · generation \d+$/ }).locator('tbody tr [data-bits]').evaluateAll((els) => els.map((el) => el.getAttribute('data-bits')));
    const shown = (g: number) => run.snapshot(g).state.population.map((i) => formatGenes(i.chromosome, setup.problem.alphabet));
    expect(await rows()).toEqual(shown(0));
    for (let g = 1; g <= 4; g++) {
      await page.keyboard.press('g');
      run.forwardCycle();
    }
    await expect(page.locator('#pop-heading')).toHaveText('Population · generation 4');
    expect(await rows()).toEqual(shown(4));
  });
}

const trap = entryOf('trap')!;
for (const linkage of ['tight', 'loose'] as const) {
  test(`the published site opens a ${linkage} trap link (3 blocks of 5, a hand-edited population) as the same run`, async ({ page }) => {
    const options: TrapOptions = { blockSize: 5, blocks: 3, linkage };
    const params: GaParams = { ...trap.defaults.params, mutation: { enabled: true, mode: 'per-gene', probability: 0.1 }, elites: 1 };
    const chromosomes = ['111111111111111', '000000000000000', '110101010011001', '000111000111000'];
    const setup = { problem: trapProblem(options), init: { kind: 'explicit' as const, chromosomes } };
    await page.goto(published! + encodeConfig(configOf(setup, params, 31, 'trap', options)));
    await expect(page.getByTestId('link-notice')).toHaveCount(0);
    await expect(page.locator('#brand .s')).toHaveText(`3 blocks of 5 · ${linkage} · optimum 15`);
    const run = createRun(gaAlgorithm, { setup, params, seed: 31 });
    const rows = () => page.getByRole('table', { name: /^(Population|Parents) · generation \d+$/ }).locator('tbody tr [data-bits]').evaluateAll((els) => els.map((el) => el.getAttribute('data-bits')));
    const shown = (g: number) => run.snapshot(g).state.population.map((i) => formatGenes(i.chromosome, setup.problem.alphabet));
    expect(await rows()).toEqual(shown(0));
    for (let g = 1; g <= 4; g++) {
      await page.keyboard.press('g');
      run.forwardCycle();
    }
    await expect(page.locator('#pop-heading')).toHaveText('Population · generation 4');
    expect(await rows()).toEqual(shown(4));
    await expect(page.getByTestId('block-states')).toBeVisible();
  });
}

const landscape = entryOf('landscape')!;
for (const options of [
  { function: 'himmelblau', representation: 'real', bitsPerVariable: 10 },
  { function: 'rastrigin', representation: 'gray', bitsPerVariable: 8 },
  { function: 'two-peaks', representation: 'plain', bitsPerVariable: 6 },
] as const satisfies readonly LandscapeOptions[]) {
  test(`the published site opens a ${options.function} landscape link (${options.representation}, a hand-edited population) as the same run`, async ({ page }) => {
    const defaults = landscapeDefaults(options);
    const params: GaParams = { ...defaults.params, elites: 2 };
    const chromosomes = options.representation === 'real' ? ['-5 -5', '5 5', '0 0', '2.5 -3.75', '-1 1', '3 2'] : ['0'.repeat(2 * options.bitsPerVariable), '1'.repeat(2 * options.bitsPerVariable), '10'.repeat(options.bitsPerVariable), '01'.repeat(options.bitsPerVariable)];
    const setup = { problem: landscape.create(options), init: { kind: 'explicit' as const, chromosomes } };
    await page.goto(published! + encodeConfig(configOf(setup, params, 31, 'landscape', options)));
    await expect(page.getByTestId('link-notice')).toHaveCount(0);
    await expect(page.getByTestId('problem-button')).toHaveText(/Landscape/);
    const run = createRun(gaAlgorithm, { setup, params, seed: 31 });
    const summary = async () => (await page.getByTestId('summary').innerText()).split('\n')[0]!.trim();
    const numbers = /-?\d+(\.\d+)?(e-?\d+)?/g;
    const expectSame = async (g: number) => {
      const want = statsLines(metricsOfProblem(run.snapshot(g).state, setup.problem))[0];
      const got = await summary();
      expect(got.replace(numbers, '#')).toBe(want.replace(numbers, '#'));
      got.match(numbers)!.map(Number).forEach((v, k) => expect(v).toBeCloseTo(want.match(numbers)!.map(Number)[k]!, 2));
    };
    await expectSame(0);
    for (let g = 1; g <= 4; g++) {
      await page.keyboard.press('g');
      run.forwardCycle();
    }
    await expect(page.locator('#pop-heading')).toHaveText('Population · generation 4');
    await expectSame(4);
    await page.getByTestId('show-landscape').click();
    await expect(page.getByTestId('heat-marks')).toBeVisible();
    await expect(page.getByTestId('heatmap')).toBeVisible();
    await expect(page.getByTestId('surface')).toBeVisible();
  });
}

const tsp = entryOf('tsp')!;
for (const [label, options, size] of [
  ['berlin52 (a TSPLIB instance, EUC_2D)', { instance: 'berlin52', n: 10, seed: 1 }, 20],
  ['ulysses16 (GEO)', { instance: 'ulysses16', n: 10, seed: 1 }, 12],
  ['a circle of 9 cities with a hand-edited population', { instance: 'circle', n: 9, seed: 1 }, 0],
  ['a random instance of 12 cities', { instance: 'random', n: 12, seed: 5 }, 16],
] as [string, TspOptions, number][]) {
  test(`the published site opens a TSP link for ${label} as the same run`, async ({ page }) => {
    const defaults = tspDefaults(options);
    const params: GaParams = { ...defaults.params, crossover: { ...defaults.params.crossover, operator: 'pmx' }, mutation: { ...defaults.params.mutation, operator: 'insertion' }, elites: 1 };
    const init = size === 0 ? { kind: 'explicit' as const, chromosomes: ['1 2 3 4 5 6 7 8 9', '9 8 7 6 5 4 3 2 1', '3 1 2 4 5 6 9 7 8', '1 3 5 7 9 2 4 6 8'] } : { kind: 'random' as const, size };
    const setup = { problem: tspProblem(options), init };
    await page.goto(published! + encodeConfig(configOf(setup, params, 31, 'tsp', options)));
    await expect(page.getByTestId('link-notice')).toHaveCount(0);
    await expect(page.getByTestId('problem-button')).toHaveText(/TSP/);
    const run = createRun(gaAlgorithm, { setup, params, seed: 31 });
    const info = tourInfoOf(setup.problem);
    const summary = async () => (await page.getByTestId('summary').innerText()).replace(/\s*\n\s*/g, '');
    const rows = () => page.getByRole('table', { name: /^(Population|Parents) · generation \d+$/ }).locator('tbody tr [data-bits]').evaluateAll((els) => els.map((el) => el.getAttribute('data-bits')));
    const same = async (g: number) => {
      expect(await summary()).toBe(tourStatsLines(info, metricsOfProblem(run.snapshot(g).state, setup.problem)).join(''));
      expect(await rows()).toEqual(run.snapshot(g).state.population.map((i) => formatTour(i.chromosome)));
    };
    await same(0);
    for (let g = 1; g <= 4; g++) {
      await page.keyboard.press('g');
      run.forwardCycle();
    }
    await expect(page.locator('#pop-heading')).toHaveText('Population · generation 4');
    await same(4);
    await page.getByTestId('show-map').click();
    await expect(page.getByTestId('route-map')).toBeVisible();
    await expect(page.getByTestId('route-sentence')).toContainText(`${options.instance === 'berlin52' ? 'berlin52' : ''}`);
    await expect(page.locator('svg[data-plot="fitness"] text[data-label="nearest"]')).toBeVisible();
  });
}

test('the published site gives the route map the whole centre (E), zooms it with the wheel and leaves with Esc', async ({ page }) => {
  const options: TspOptions = { instance: 'berlin52', n: 10, seed: 1 };
  const defaults = tspDefaults(options);
  const setup = { problem: tspProblem(options), init: { kind: 'random' as const, size: 20 } };
  await page.goto(published! + encodeConfig(configOf(setup, defaults.params, 31, 'tsp', options)));
  await page.getByTestId('show-map').click();
  await page.keyboard.press('e');
  await expect(page.getByTestId('stage-panel')).toHaveAttribute('data-focus', 'true');
  await expect(page.locator('svg[data-plot="fitness-mini"]')).toBeVisible();
  await expect(page.getByTestId('focus-card')).toContainText('Generation 0');
  const box = (await page.getByTestId('route-map').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -400);
  expect(Number(await page.getByTestId('route-map').getAttribute('data-zoom'))).toBeGreaterThan(2);
  await page.keyboard.press('g');
  await expect(page.locator('svg[data-plot="fitness-mini"]')).toHaveAttribute('data-now', '1');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('stage-panel')).not.toHaveAttribute('data-focus', 'true');
});

test('the published site gives the landscape the whole centre and zooms the heatmap and the surface', async ({ page }) => {
  const options: LandscapeOptions = { function: 'himmelblau', representation: 'real', bitsPerVariable: 10 };
  const defaults = landscapeDefaults(options);
  const setup = { problem: landscape.create(options), init: { kind: 'random' as const, size: 12 } };
  await page.goto(published! + encodeConfig(configOf(setup, defaults.params, 31, 'landscape', options)));
  await page.getByTestId('show-landscape').click();
  await page.keyboard.press('e');
  await expect(page.getByTestId('stage-panel')).toHaveAttribute('data-focus', 'true');
  const heat = (await page.getByTestId('heatmap').boundingBox())!;
  await page.mouse.move(heat.x + heat.width / 2, heat.y + heat.height / 2);
  await page.mouse.wheel(0, -300);
  expect(Number(await page.getByTestId('heatmap').getAttribute('data-zoom'))).toBeGreaterThan(1);
  const surface = (await page.getByTestId('surface').boundingBox())!;
  await page.mouse.move(surface.x + surface.width / 2, surface.y + surface.height / 2);
  await page.mouse.wheel(0, -300);
  expect(Number(await page.getByTestId('surface').getAttribute('data-zoom'))).toBeGreaterThan(1);
  await page.getByTestId('reset-view').click();
  await expect(page.getByTestId('heatmap')).toHaveAttribute('data-region', '-5,5,-5,5');
});

for (const [name, method] of [['sa-landscape-two-peaks-sharing', 'sharing'], ['sb-landscape-two-peaks-crowding', 'crowding']] as const) {
  test(`the published site opens the ${method} preset's link as the same run, with the peak counts and the niching views of the engine`, async ({ page }) => {
    const file = JSON.parse(readFileSync(resolve('src/ui/presets', `${name}.json`), 'utf8')) as { seed: number; options: LandscapeOptions; setup: { init: { kind: 'random'; size: number } }; params: GaParams };
    const setup = { problem: landscape.create(file.options), init: file.setup.init };
    await page.goto(published! + encodeConfig(configOf(setup, file.params, file.seed, 'landscape', file.options)));
    await expect(page.getByTestId('link-notice')).toHaveCount(0);
    await expect(page.getByTestId('seed')).toHaveText(String(file.seed));
    const run = createRun(gaAlgorithm, { setup, params: file.params, seed: file.seed });
    const numbers = /-?\d+(\.\d+)?(e-?\d+)?/g;
    const peaks = (g: number) => {
      const pts = run.snapshot(g).state.population.map((i) => (setup.problem as ReturnType<typeof landscapeProblem>).pointOf(i.chromosome));
      return landscapeFunctionInfo['two-peaks'].peaks!.map((p) => `${p.name} ${pts.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) <= 1.5).length}`).join(' · ');
    };
    await expect(page.getByTestId('peak-readout')).toHaveText(`near: ${peaks(0)}`);
    for (let g = 1; g <= 5; g++) {
      await page.keyboard.press('g');
      run.forwardCycle();
    }
    await expect(page.locator('#pop-heading')).toHaveText('Population · generation 5');
    const want = statsLines(metricsOfProblem(run.snapshot(5).state, setup.problem))[0];
    const got = (await page.getByTestId('summary').innerText()).split('\n')[0]!.trim();
    expect(got.replace(numbers, '#')).toBe(want.replace(numbers, '#'));
    await expect(page.getByTestId('peak-readout')).toHaveText(`near: ${peaks(5)}`);
    await page.getByRole('button', { name: /Parameters/ }).click();
    await expect(page.locator('#niching-method')).toHaveValue(method);
  });
}

for (const [label, setup, children] of [
  ['formula', { task: 'sextic', rows: 4, cols: 8, xor: true }, 6],
  ['circuit', { task: 'full-adder', rows: 3, cols: 6, xor: false }, 8],
] as const) {
  test(`the published site opens a Cartesian GP ${label} link as the same run`, async ({ page }) => {
    const params = { ...cgpDefaultParams, children };
    await page.goto(published! + encodeConfig(cgpConfigOf(setup, params, 31)));
    await expect(page.getByTestId('link-notice')).toHaveCount(0);
    await expect(page.getByTestId('problem-button')).toHaveText(/Cartesian GP/);
    const run = createRun(cgpAlgorithm, { setup, params, seed: 31 });
    const shape = cgpShape(setup);
    const expectSame = async (g: number) => {
      const parent = run.snapshot(g).state.parent;
      await expect(page.getByTestId('cgp-error').locator('b')).toHaveText(errorText(shape, parent.error));
      const lines = await page.getByTestId('cgp-code').locator('li:not(.removed) .t').allInnerTexts();
      nodesInUse(shape, parent.genes).forEach((used, node) => used && expect(lines).toContain(lineOf(shape, parent.genes, node)));
    };
    await expectSame(0);
    for (let g = 1; g <= 4; g++) {
      await page.keyboard.press('g');
      run.forwardCycle();
    }
    await expect(page.locator('[data-child]')).toHaveCount(children);
    await expectSame(4);
  });
}


const annealLinks: [string, AnnealSetup][] = [
  ['Datasaurus drawing', { problem: 'datasaurus', target: 'drawing', start: 'dino', fit: true, drawing: [[[10, 20], [30, 80], [50, 20], [70, 80], [90, 20]]] }],
  ['landscape', { problem: 'landscape', function: 'himmelblau' }],
  ['tour', { problem: 'tsp', map: { instance: 'random', n: 12, seed: 9 } }],
];
for (const [label, setup] of annealLinks) {
  test(`the published site opens a simulated annealing ${label} link as the same run`, async ({ page }) => {
    const params = { ...annealDefaults(setup).params, movesPerBlock: 200 };
    await page.goto(published! + encodeConfig(annealConfigOf(setup, params, 31)));
    await expect(page.getByTestId('link-notice')).toHaveCount(0);
    await expect(page.getByTestId('problem-button')).toHaveText(/Simulated annealing/);
    const run = createRun(annealAlgorithm, { setup, params, seed: 31 });
    for (let g = 1; g <= 4; g++) {
      await page.keyboard.press('g');
      run.forwardCycle();
    }
    const { value } = run.snapshot(4).state;
    const shown = setup.problem === 'datasaurus' ? page.getByTestId('sa-average') : page.getByTestId(setup.problem === 'tsp' ? 'sa-tour-card' : 'sa-walker-card').first().locator('.v');
    await expect(shown).toHaveText(setup.problem === 'tsp' ? lengthText(value) : fixed(value, 3));
  });
}

const acoLinks = [
  ['tour, ranked with the bounds', acoSetupOf('tsp', { instance: 'random', n: 12, seed: 9 }), { rule: 'ranked', bounds: true }],
  ['grid', acoSetupOf('grid', 'himmelblau'), { rule: 'iteration-best' }],
] as const;
for (const [label, setup, change] of acoLinks) {
  test(`the published site opens an ant colony ${label} link as the same run`, async ({ page }) => {
    const params = { ...acoDefaults(setup).params, ...change };
    await page.goto(published! + encodeConfig(acoConfigOf(setup, params, 31)));
    await expect(page.getByTestId('link-notice')).toHaveCount(0);
    await expect(page.getByTestId('problem-button')).toHaveText(/Ant colony optimisation/);
    const run = createRun(acoAlgorithm, { setup, params, seed: 31 });
    for (let g = 1; g <= 4; g++) {
      await page.keyboard.press('g');
      run.forwardCycle();
    }
    const best = run.snapshot(4).state.best!.value;
    await expect(page.locator('#gen')).toContainText(`best so far ${setup.problem === 'tsp' ? lengthText(best) : `q = ${Number(best.toPrecision(3))}`}`);
  });
}

const psoLinks = [
  ['two peaks, ring, reflecting walls', psoSetupOf('two-peaks'), { topology: 'ring', boundary: 'reflect' }],
  ['Rastrigin, w falling, flying out with a speed limit', { ...psoSetupOf('rastrigin'), particles: 30, velocities: 'zero' }, { fall: true, boundary: 'fly', vmax: 0.1 }],
] as const;
for (const [label, setup, change] of psoLinks) {
  test(`the published site opens a particle swarm ${label} link as the same run`, async ({ page }) => {
    const params = { ...psoDefaults(setup).params, ...change };
    await page.goto(published! + encodeConfig(psoConfigOf(setup, params, 31)));
    await expect(page.getByTestId('link-notice')).toHaveCount(0);
    await expect(page.getByTestId('problem-button')).toHaveText(/Particle swarm optimisation/);
    const run = createRun(psoAlgorithm, { setup, params, seed: 31 });
    for (let g = 1; g <= 4; g++) {
      await page.keyboard.press('g');
      run.forwardCycle();
    }
    const fitness = (run.snapshot(4).state as PsoState).best.fitness;
    const f = landscapeFunctionInfo[setup.function].goal === 'minimise' ? -fitness : fitness;
    await expect(page.locator('#gen')).toContainText(`best so far f = ${String(Number(f.toPrecision(3))).replace('-', '−')}`);
  });
}
