import { expect, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { decodeAnneal } from '../src/ui/anneal/link';

export const url = pathToFileURL(resolve('dist/index.html')).href;

/** Opens simulated annealing from the menu (which starts on the landscape) and chooses the example. */
export const openAnneal = async (page: Page, example: 'datasaurus' | 'landscape' | 'tsp' = 'datasaurus') => {
  await page.goto(url);
  await page.getByTestId('problem-button').click();
  await page.getByRole('menuitemradio', { name: /Simulated annealing/ }).click();
  await page.getByRole('button', { name: 'Restart and apply' }).click();
  await expect(page.getByTestId('problem-button')).toHaveText(/Simulated annealing/);
  if (example !== 'landscape') {
    await page.getByTestId('sa-example').selectOption(example);
    await restart(page);
    await expect(page.getByTestId('problem-chip')).toHaveText(example === 'tsp' ? 'TSP' : 'Datasaurus');
  }
};

export const restart = (page: Page) => page.getByRole('button', { name: 'Restart and apply' }).click();

/** The preset files, read from disk: the app's own list is made by Vite, which the browser tests do not run under. */
export const presetFiles = () =>
  readdirSync(resolve('src/ui/anneal/presets'))
    .sort()
    .map((file) => {
      const { name, lesson: _lesson, lookFor: _lookFor, ...config } = JSON.parse(readFileSync(resolve('src/ui/anneal/presets', file), 'utf8')) as Record<string, unknown>;
      const decoded = decodeAnneal(config);
      if (!decoded.ok) throw new Error(`${file}: ${decoded.problems.join(' ')}`);
      return { id: file.replace(/\.json$/, ''), name: name as string, ...decoded.config };
    });
