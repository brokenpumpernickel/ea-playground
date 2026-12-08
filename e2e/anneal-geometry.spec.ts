import { expect, test, type Page } from '@playwright/test';
import { annealDefaults, type AnnealParams, type AnnealSetup } from '../src/engine';
import { annealConfigOf } from '../src/ui/anneal/link';
import { encodeConfig } from '../src/ui/run-config';
import { presetFiles, url } from './anneal-support';

const saurus = (target: string, start: 'dino' | 'cloud' = 'dino') => ({ problem: 'datasaurus', target, start, fit: true, drawing: [] }) as AnnealSetup;
const tour = (instance: string, n = 10) => ({ problem: 'tsp', map: { instance, n, seed: 4 } }) as AnnealSetup;
const short = (setup: AnnealSetup): Partial<AnnealParams> => (setup.problem === 'datasaurus' ? { stop: { generationLimit: 12 } } : {});

// every example, the extremes of its maps and functions, and each rule's wording
const cases: [string, AnnealSetup, Partial<AnnealParams>][] = [
  ['dinosaur to star', saurus('star'), {}],
  ['cloud to dots, Metropolis', saurus('dots', 'cloud'), { rule: 'metropolis' }],
  ['dinosaur to lines, only better', saurus('slantup'), { rule: 'greedy' }],
  ['two peaks', { problem: 'landscape', function: 'two-peaks' }, {}],
  ['Rastrigin, fixed chance', { problem: 'landscape', function: 'rastrigin' }, { rule: 'fixed' }],
  ['Himmelblau, only better', { problem: 'landscape', function: 'himmelblau' }, { rule: 'greedy' }],
  ['single peak, the longest run', { problem: 'landscape', function: 'single-peak' }, { stop: { generationLimit: 2000 }, movesPerBlock: 1000 }],
  ['berlin52', tour('berlin52'), {}],
  ['a circle of 5', tour('circle', 5), { tourMove: 'swap' }],
  ['15 cities at random, fixed chance', tour('random', 15), { rule: 'fixed', tourMove: 'insertion' }],
  ['ulysses16', tour('ulysses16'), {}],
];

/** Everything that leaves its panel, is cut off inside its box, or lies on another label of the same picture. */
const faults = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const name = (el: Element) => `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''} "${(el.textContent ?? '').trim().slice(0, 30)}"`;
    for (const panel of document.querySelectorAll('main section.panel')) {
      const p = panel.getBoundingClientRect();
      for (const el of panel.querySelectorAll('*')) {
        // screen-reader text is one pixel by design; what an SVG holds is judged by the SVG's own box, which clips it
        if (el.closest('.sr-only, details p') || (el.closest('svg') && el.tagName.toLowerCase() !== 'svg')) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (r.left < p.left - 1 || r.right > p.right + 1 || r.top < p.top - 1 || r.bottom > p.bottom + 1) found.push(`outside its panel: ${name(el)}`);
      }
    }
    for (const el of document.querySelectorAll<HTMLElement>('main section.panel > .ph, .sa-controls, .sa-step, .sa-outcome, .sa-stat, .sa-draw, .sa-key, #gen, #brand .s, .sa-frame')) {
      if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 4) found.push(`cut off: ${name(el)} (${el.scrollWidth - el.clientWidth} × ${el.scrollHeight - el.clientHeight})`);
    }
    // the panels do not lie on one another
    const boxes = [...document.querySelectorAll('main section.panel, #top, #hist')].map((el) => [el, el.getBoundingClientRect()] as const);
    boxes.forEach(([a, r], i) => {
      for (const [b, s] of boxes.slice(i + 1)) if (r.left < s.right - 1 && s.left < r.right - 1 && r.top < s.bottom - 1 && s.top < r.bottom - 1) found.push(`on top of each other: ${name(a)} and ${name(b)}`);
    });
    // the pictures of a plot lie on one another (the ring under the marks), so their labels are judged together
    for (const svg of document.querySelectorAll('main section.panel svg')) {
      const layers = svg.matches('.marks') ? [...svg.parentElement!.querySelectorAll(':scope > svg.marks')] : [svg];
      if (svg !== layers[0]) continue;
      const stack = layers;
      const labels = stack.flatMap((s) => [...s.querySelectorAll('text')]).map((t) => {
        const r = t.getBoundingClientRect();
        // the glyphs, not the font's whole line box
        // what a clip path hides is as good as cut off, so such a label is judged by the clip's own rectangle
        const id = t.closest('[clip-path]')?.getAttribute('clip-path')?.match(/#([\w-]+)/)?.[1];
        const own = t.closest('svg')!;
        const box = own.getBoundingClientRect();
        // a rectangle inside <defs> is not drawn and has no box of its own: it is worked out from its numbers
        const rect = id ? own.querySelector<SVGRectElement>(`#${id} rect`) : null;
        const scale = box.width / (own.viewBox.baseVal.width || box.width);
        const at = (value: SVGAnimatedLength) => value.baseVal.value * scale;
        const clip = rect ? { left: box.left + at(rect.x), top: box.top + at(rect.y), right: box.left + at(rect.x) + at(rect.width), bottom: box.top + at(rect.y) + at(rect.height) } : undefined;
        return { t, within: clip ?? box, left: r.left, right: r.right, top: r.top + r.height * 0.2, bottom: r.bottom - r.height * 0.2 };
      });
      labels.forEach((a, i) => {
        if (a.right > a.left && (a.left < a.within.left - 1 || a.right > a.within.right + 1 || a.top < a.within.top - 1 || a.bottom > a.within.bottom + 1)) found.push(`outside its picture: ${name(a.t)}`);
        for (const b of labels.slice(i + 1)) if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) found.push(`overlap in ${svg.getAttribute('data-testid') ?? svg.getAttribute('class')}: ${name(a.t)} and ${name(b.t)}`);
      });
    }
    return [...new Set(found)];
  });

const watch = (page: Page) => {
  const seen: Record<string, string[]> = {};
  return {
    seen,
    async look(where: string) {
      const now = await faults(page);
      if (now.length > 0) seen[where] = now;
    },
  };
};
const walk = async (page: Page, look: (where: string) => Promise<void>) => {
  await look('start');
  await page.keyboard.press('ArrowRight');
  await look('proposed');
  await page.keyboard.press('ArrowRight');
  await look('judged');
  await page.keyboard.press('Shift+ArrowRight');
  await look('applied');
  for (let k = 0; k < 6; k++) await page.keyboard.press('g');
  await look('block 6');
  await page.getByRole('button', { name: 'Run until stop' }).click();
  await expect(page.locator('#gen')).toContainText('complete', { timeout: 60_000 });
  await look('at the end');
};

for (const [label, setup, change] of cases) {
  for (const [size, projector] of [[{ width: 1920, height: 1080 }, false], [{ width: 1366, height: 768 }, true]] as const) {
    test(`nothing is cut off or overlaps: ${label}${projector ? ', 1366 × 768 projector' : ''}`, async ({ page }) => {
      await page.setViewportSize(size);
      const params = { ...annealDefaults(setup).params, ...short(setup), ...change };
      await page.goto(url + encodeConfig(annealConfigOf(setup, params, 5)));
      await expect(page.getByTestId('problem-button')).toHaveText(/Simulated annealing/);
      if (projector) await page.getByRole('button', { name: 'Projector mode' }).click();
      const { seen, look } = watch(page);
      await walk(page, look);
      expect(seen).toEqual({});
    });
  }
}

for (const preset of presetFiles()) {
  test(`nothing is cut off with the preset ${preset.name} named`, async ({ page }) => {
    await page.goto(url);
    await page.getByTestId('problem-button').click();
    await page.getByRole('menuitemradio', { name: /Simulated annealing/ }).click();
    await page.getByRole('button', { name: 'Restart and apply' }).click();
    await page.getByRole('button', { name: 'Projector mode' }).click();
    await page.getByRole('button', { name: /Parameters/ }).click();
    await page.getByTestId('drawer').getByLabel('Preset', { exact: true }).selectOption(preset.id);
    await page.getByTestId('load-preset').click();
    await page.getByRole('button', { name: 'Restart and apply' }).click();
    await page.getByRole('button', { name: 'Close parameters' }).click();
    const { seen, look } = watch(page);
    await look('start');
    await page.keyboard.press('g');
    await look('block 1');
    expect(seen).toEqual({});
  });
}
