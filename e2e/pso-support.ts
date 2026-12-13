import { expect, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';
import { presetFromData } from '../src/ui/pso/presets-file';

export const url = pathToFileURL(resolve('dist/index.html')).href;

export const restart = (page: Page) => page.getByRole('button', { name: 'Restart and apply' }).click();

/** Opens particle swarm optimisation from the menu (which starts on two peaks). */
export const openPso = async (page: Page) => {
  await page.goto(url);
  await page.getByTestId('problem-button').click();
  await page.getByRole('menuitemradio', { name: /Particle swarm optimisation/ }).click();
  await restart(page);
  await expect(page.getByTestId('problem-button')).toHaveText(/Particle swarm optimisation/);
};

/** The preset files, read as the app reads them. */
export const presetFiles = () =>
  readdirSync(resolve('src/ui/pso/presets'))
    .sort()
    .map((file) => presetFromData(file.replace(/\.json$/, ''), JSON.parse(readFileSync(resolve('src/ui/pso/presets', file), 'utf8'))));
