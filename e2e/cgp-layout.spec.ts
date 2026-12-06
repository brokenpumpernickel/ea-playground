import { expect, test } from '@playwright/test';
import { cgpDefaultParams } from '../src/engine';
import { encodeConfig } from '../src/ui/run-config';
import { url } from './cgp-support';

// one genotype row or two, at every width of group
for (const [rows, cols, task] of [[3, 6, 'quartic'], [4, 5, 'half-adder'], [3, 7, 'full-adder'], [5, 10, 'full-adder'], [1, 10, 'parity']] as const) {
  for (const projector of [false, true]) {
    test(`the whole genotype of a ${rows} × ${cols} grid is inside its panel${projector ? ' in projector mode' : ''}`, async ({ page }) => {
      await page.goto(url + encodeConfig({ v: 1, problem: 'cgp', setup: { task, rows, cols, xor: true }, params: cgpDefaultParams, seed: 5 } as never));
      if (projector) await page.getByRole('button', { name: 'Projector mode' }).click();
      // a generation with changed genes, so that the "was" lines are there
      await page.getByRole('button', { name: 'Stage', exact: false }).first().click();
      const outside = await page.getByTestId('cgp-genotype').evaluate((strip) => {
        const panel = strip.closest('section')!.getBoundingClientRect();
        const above = strip.previousElementSibling!.getBoundingClientRect();
        return [...strip.children].flatMap((group) => {
          const box = group.getBoundingClientRect();
          const clipped = box.top < above.bottom - 0.5 || box.bottom > panel.bottom + 0.5 || box.left < panel.left || box.right > panel.right;
          const spills = group.scrollWidth > group.clientWidth + 1;
          return clipped || spills ? [`${group.getAttribute('data-group')}: ${Math.round(box.top - above.bottom)} from the legend, ${Math.round(panel.bottom - box.bottom)} from the bottom${spills ? ', spills' : ''}`] : [];
        });
      });
      expect(outside).toEqual([]);
    });
  }
}
