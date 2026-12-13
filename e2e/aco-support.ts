import { expect, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { decodeAco } from '../src/ui/aco/link';

export const url = pathToFileURL(resolve('dist/index.html')).href;

export const restart = (page: Page) => page.getByRole('button', { name: 'Restart and apply' }).click();

/** Opens ant colony optimisation from the menu (which starts on the tour) and chooses the example. */
export const openAco = async (page: Page, example: 'tsp' | 'grid' = 'tsp') => {
  await page.goto(url);
  await page.getByTestId('problem-button').click();
  await page.getByRole('menuitemradio', { name: /Ant colony optimisation/ }).click();
  await restart(page);
  await expect(page.getByTestId('problem-button')).toHaveText(/Ant colony optimisation/);
  if (example === 'grid') {
    await page.getByTestId('aco-example').selectOption('grid');
    await restart(page);
    await expect(page.getByTestId('problem-chip')).toHaveText('Grid');
  }
};

/** The preset files, read as the app reads them (the browser tests cannot use the bundler's file list). */
export const presetFiles = () =>
  readdirSync(resolve('src/ui/aco/presets'))
    .sort()
    .map((file) => {
      const { name, lesson: _lesson, lookFor: _lookFor, ...config } = JSON.parse(readFileSync(resolve('src/ui/aco/presets', file), 'utf8')) as Record<string, unknown>;
      const decoded = decodeAco(config);
      if (!decoded.ok) throw new Error(`${file}: ${decoded.problems.join(' ')}`);
      return { id: file.replace(/\.json$/, ''), name: name as string, ...decoded.config };
    });
