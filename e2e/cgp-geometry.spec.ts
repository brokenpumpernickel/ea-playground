import { expect, test, type Page } from '@playwright/test';
import { cgpDefaultParams, cgpTaskIds, type CgpParams, type CgpSetup } from '../src/engine';
import { encodeConfig } from '../src/ui/run-config';
import { url } from './cgp-support';

// every task on the usual grid, and the extreme grids, with the most children and the longest narrations
const cases: [string, CgpSetup, Partial<CgpParams>, seed?: number][] = [
  ...cgpTaskIds.map((task): [string, CgpSetup, Partial<CgpParams>] => [`${task}, 3 × 6`, { task, rows: 3, cols: 6, xor: true }, {}]),
  // ten or more improvements, so that the strip of them scrolls
  ['full adder with a long film', { task: 'full-adder', rows: 3, cols: 6, xor: true }, {}, 4],
  ['full adder, 5 × 10, 8 children', { task: 'full-adder', rows: 5, cols: 10, xor: true }, { children: 8 }],
  ['sextic, 5 × 10, 8 children, only better', { task: 'sextic', rows: 5, cols: 10, xor: true }, { children: 8, acceptEqual: false }],
  ['half adder, 1 × 10', { task: 'half-adder', rows: 1, cols: 10, xor: false }, {}],
  ['quadratic, 5 × 1', { task: 'quadratic', rows: 5, cols: 1, xor: true }, {}],
  ['parity, 1 × 1, 1 child, no mutation', { task: 'parity', rows: 1, cols: 1, xor: true }, { children: 1, mutation: { enabled: false, probability: 0 } }],
];

/** Everything that leaves its panel, is cut off inside its box, or lies on another label of the same plot. */
const faults = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const name = (el: Element) => `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''} "${(el.textContent ?? '').trim().slice(0, 30)}"`;
    const panels = [...document.querySelectorAll('main section.panel')];
    for (const panel of panels) {
      const p = panel.getBoundingClientRect();
      for (const el of panel.querySelectorAll('*')) {
        // the strip of improvements and the code listing scroll
        if (el.closest('.sr-only, .cgp-code ol') || (el.closest('.cgp-film') && !el.classList.contains('cgp-film'))) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (r.left < p.left - 1 || r.right > p.right + 1 || r.top < p.top - 1 || r.bottom > p.bottom + 1) found.push(`outside its panel: ${name(el)}`);
      }
    }
    for (const el of document.querySelectorAll('main .child, #narr, .cgp-show, .cgp-genotype, .cgp-genotype .gg, .cgp-codehead, main section.panel > .ph, .cgp-film .frame')) {
      if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 4) found.push(`cut off: ${name(el)} (${el.scrollWidth - el.clientWidth} × ${el.scrollHeight - el.clientHeight})`);
    }
    // each frame's caption inside the frame's border, and the frames inside the strip, scrollbar or not
    const strip = document.querySelector<HTMLElement>('.cgp-film')!;
    const stripBottom = strip.getBoundingClientRect().top + (strip.clientHeight * strip.getBoundingClientRect().height) / strip.offsetHeight;
    for (const frame of strip.querySelectorAll('.frame')) {
      const box = frame.getBoundingClientRect();
      const border = parseFloat(getComputedStyle(frame).borderBottomWidth);
      if (frame.querySelector('span')!.getBoundingClientRect().bottom > box.bottom - border * 0.5) found.push(`caption on the border: ${name(frame)}`);
      if (box.bottom > stripBottom + 1) found.push(`below the strip: ${name(frame)}`);
    }
    for (const plot of document.querySelectorAll('.cgp-timeline, [data-testid=cgp-curve]')) {
      const boxes = [...plot.querySelectorAll('text')].map((t) => {
        const r = t.getBoundingClientRect();
        // the glyphs, not the font's whole line box
        return { t, left: r.left, right: r.right, top: r.top + r.height * 0.2, bottom: r.bottom - r.height * 0.2 };
      });
      boxes.forEach((a, i) => {
        // an SVG cuts off what leaves it
        const outer = a.t.closest('svg')!.getBoundingClientRect();
        if (a.left < outer.left - 1 || a.right > outer.right + 1) found.push(`outside its plot: ${name(a.t)}`);
        for (const b of boxes.slice(i + 1)) if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) found.push(`overlap: ${name(a.t)} and ${name(b.t)}`);
      });
    }
    return [...new Set(found)];
  });

for (const [label, setup, change, seed = 5] of cases) {
  for (const projector of [false, true]) {
    test(`nothing is cut off or overlaps: ${label}${projector ? ', projector' : ''}`, async ({ page }) => {
      await page.setViewportSize(projector ? { width: 1366, height: 768 } : { width: 1920, height: 1080 });
      await page.goto(url + encodeConfig({ v: 1, problem: 'cgp', setup, params: { ...cgpDefaultParams, ...change }, seed } as never));
      await expect(page.getByTestId('cgp-graph')).toBeVisible();
      if (projector) await page.getByRole('button', { name: 'Projector mode' }).click();
      const seen: Record<string, string[]> = {};
      const look = async (where: string) => {
        const now = await faults(page);
        if (now.length > 0) seen[where] = now;
      };
      await look('start');
      await page.keyboard.press('ArrowRight');
      await look('first child made');
      await page.keyboard.press('Shift+ArrowRight');
      await page.keyboard.press('Shift+ArrowRight');
      await look('evaluated');
      for (let g = 0; g < 12; g++) await page.keyboard.press('g');
      await look('generation 12');
      await page.getByRole('button', { name: 'Run until stop' }).click();
      await expect(page.getByText('stop crit', { exact: false })).toBeVisible({ timeout: 30_000 });
      await look('at the stop');
      expect(seen).toEqual({});
    });
  }
}
