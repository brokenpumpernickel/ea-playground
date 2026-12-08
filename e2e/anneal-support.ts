import { expect, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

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
