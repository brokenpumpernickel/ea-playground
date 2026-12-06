import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { cgpDefaultParams, cgpTask, type CgpTaskId } from '../src/engine';
import { encodeConfig } from '../src/ui/run-config';
import { openCgp, url } from './cgp-support';

const folder = 'src/ui/cgp/presets';
const presets = readdirSync(folder).map((file) => JSON.parse(readFileSync(`${folder}/${file}`, 'utf-8')) as { name: string; setup: { task: CgpTaskId } });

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

for (const preset of presets) {
  test(`the top bar shows the whole name of the preset “${preset.name}” and its task`, async ({ page }) => {
    await openCgp(page);
    await page.getByRole('button', { name: /Parameters/ }).click();
    await page.getByLabel('Preset').selectOption({ label: preset.name });
    await page.getByTestId('load-preset').click();
    await page.getByRole('button', { name: 'Restart and apply' }).click();
    for (const projector of [false, true]) {
      if (projector) await page.getByRole('button', { name: 'Projector mode' }).click();
      const chip = page.locator('#brand .presetchip');
      await expect(chip).toHaveCount(1);
      await expect(chip).toHaveText(`preset: ${preset.name}`);
      expect(await chip.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
      const subtitle = page.locator('#brand .s');
      await expect(subtitle).toContainText(cgpTask(preset.setup.task).name);
      // a hidden line would be some 20 px; a single line's glyphs can reach a pixel or two past its line box
      expect(await subtitle.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(4);
    }
  });
}
