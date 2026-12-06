import { expect, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { cgpAlgorithm, cgpDefaultParams, cgpDefaultSeed, cgpDefaultSetup, cgpShape } from '../src/engine';
import { createRun } from '../src/run';

export const url = pathToFileURL(resolve('dist/index.html')).href;

export const openCgp = async (page: Page) => {
  await page.goto(url);
  await page.getByTestId('problem-button').click();
  await page.getByRole('menuitemradio', { name: /Cartesian GP/ }).click();
  await page.getByRole('button', { name: 'Restart and apply' }).click();
  await expect(page.getByTestId('cgp-graph')).toBeVisible();
};

/** The same run as the screen's, to check the screen against. */
export const defaultRun = (generations: number) => {
  const run = createRun(cgpAlgorithm, { setup: cgpDefaultSetup, params: cgpDefaultParams, seed: cgpDefaultSeed });
  for (let g = 0; g < generations; g++) run.forwardCycle();
  return run;
};
export const shape = cgpShape(cgpDefaultSetup);
