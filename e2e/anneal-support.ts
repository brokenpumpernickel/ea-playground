import { expect, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export const url = pathToFileURL(resolve('dist/index.html')).href;

export const openAnneal = async (page: Page) => {
  await page.goto(url);
  await page.getByTestId('problem-button').click();
  await page.getByRole('menuitemradio', { name: /Simulated annealing/ }).click();
  await page.getByRole('button', { name: 'Restart and apply' }).click();
  await expect(page.getByTestId('problem-button')).toHaveText(/Simulated annealing/);
};

export const restart = (page: Page) => page.getByRole('button', { name: 'Restart and apply' }).click();
