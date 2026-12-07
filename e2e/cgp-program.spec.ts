import { expect, test } from '@playwright/test';
import { nodesInUse } from '../src/engine';
import { genotypeModel } from '../src/ui/cgp/genotype-model';
import { graphModel } from '../src/ui/cgp/graph-model';
import { defaultRun, openCgp, shape } from './cgp-support';

test.beforeEach(async ({ page }) => {
  await openCgp(page);
});

test('the graph and the genotype show the engine\'s program, generation after generation', async ({ page }) => {
  const run = defaultRun(12);
  const used = () => page.locator('.cgp-graph .node').evaluateAll((els) => els.map((el) => el.getAttribute('data-used') === 'true'));
  const labels = () => page.locator('.cgp-genotype .gg').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
  expect(await used()).toEqual(nodesInUse(shape, run.snapshot(0).state.parent.genes));
  await expect(page.getByTestId('cgp-who')).toContainText('Initial parent');
  for (let g = 1; g <= 12; g++) {
    await page.keyboard.press('g');
    await expect(page.locator('#gen')).toContainText(`Generation ${g}`);
    const genes = run.snapshot(g).state.parent.genes;
    const before = run.snapshot(g - 1).state.parent.genes;
    expect(await used()).toEqual(nodesInUse(shape, genes));
    expect(await labels()).toEqual(genotypeModel(shape, genes, before).map((group) => group.label));
    const model = graphModel(shape, genes, before);
    await expect(page.locator('.cgp-graph .wire')).toHaveCount(model.wires.length);
    await expect(page.locator('.cgp-graph .node[data-changed="true"]')).toHaveCount(model.nodes.filter((n) => n.changed).length);
  }
});

test('a child is shown as it is made, with its changed genes marked', async ({ page }) => {
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('cgp-who')).toContainText('Child 1 of generation 1');
  const run = defaultRun(1);
  const made = run.events(1).find((e) => e.stage === 'mutation')!;
  if (made.stage !== 'mutation') throw new Error('no mutation');
  await expect(page.locator('.cgp-genotype .c.mut')).toHaveCount(made.changes.length);
});

test('hovering or focusing a genotype group lights its node, and the arrows move along the strip without stepping', async ({ page }) => {
  await page.locator('.cgp-genotype .gg[data-group="n4"]').hover();
  await expect(page.locator('.cgp-graph .node.hi')).toHaveAttribute('data-node', '4');
  await page.locator('.cgp-graph .node[data-node="7"]').hover();
  await expect(page.locator('.cgp-genotype .gg.hi')).toHaveAttribute('data-group', 'n7');
  await page.locator('.cgp-genotype .gg[data-group="n0"]').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.cgp-genotype .gg[data-group="n2"]')).toBeFocused();
  await expect(page.locator('.cgp-graph .node.hi')).toHaveAttribute('data-node', '2');
  await expect(page.locator('#gen')).toContainText('Generation 0');
  await expect(page.locator('.cgp-genotype .gg[tabindex="0"]')).toHaveCount(1);
});

test('unused wiring appears when asked for, and the text alternative lists every node', async ({ page }) => {
  const genes = defaultRun(0).snapshot(0).state.parent.genes;
  await expect(page.locator('.cgp-graph .wire')).toHaveCount(graphModel(shape, genes, null).wires.length);
  await page.getByRole('checkbox', { name: 'show unused wiring' }).check();
  await expect(page.locator('.cgp-graph .wire')).toHaveCount(graphModel(shape, genes, null, { unused: true }).wires.length);
  await expect(page.getByRole('list', { name: 'The program, node by node' }).getByRole('listitem')).toHaveCount(shape.nodes + 1);
});

test('a node that drops out looks unlike the nodes that were never in use', async ({ page }) => {
  const run = defaultRun(200);
  const modelAt = (g: number) => graphModel(shape, run.snapshot(g).state.parent.genes, run.snapshot(g - 1).state.parent.genes);
  // the first generation that drops a node without changing any of its own genes
  let g = 1;
  while (!modelAt(g).nodes.some((n) => n.left && !n.changed)) g++;
  for (let k = 0; k < g; k++) await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText(`Generation ${g}`);

  const dropped = modelAt(g).nodes.find((n) => n.left && !n.changed)!;
  const never = modelAt(g).nodes.find((n) => !n.used && !n.left && !n.changed)!;
  const look = (node: number) =>
    page.locator(`.cgp-graph .node[data-node="${node}"]`).evaluate((el) => {
      const rect = getComputedStyle(el.querySelector('rect')!);
      return { fill: rect.fill, stroke: rect.stroke, label: getComputedStyle(el.querySelector('.fn')!).opacity };
    });
  const [gone, idle] = [await look(dropped.node), await look(never.node)];
  expect(gone.fill).toContain('cgp-dropped');
  expect(idle.fill).not.toContain('cgp-dropped');
  expect(gone.stroke).not.toBe(idle.stroke);
  expect([gone.label, idle.label]).toEqual(['1', '0.6']);
  await expect(page.locator('#cgp-dropped')).toHaveCount(1);
});

