import { render } from 'svelte/server';
import { describe, expect, test } from 'vitest';
import { coolingCurves, temperatureAt, type CoolingCurve } from '../../engine';
import CoolingEquation from './CoolingEquation.svelte';

/** The panel as read aloud, with subscripts as `_x` and superscripts as `^x`. */
const text = (curve: CoolingCurve) =>
  render(CoolingEquation, { props: { curve } })
    .body.replace(/<!--.*?-->/g, '')
    .replace(/<sub[^>]*>/g, '_')
    .replace(/<sup[^>]*>/g, '^')
    .replace(/<\/(p|div)>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/\s+/g, ' ')
    .trim();

const along = 'u = (k − 1) / (B − 1) goes from 0 in block k = 1 to 1 in block k = B (the number of blocks, below), and stays 1 after it.';

describe('the equation of the chosen cooling curve', () => {
  test('geometric', () => {
    expect(text('geometric')).toBe(`T = T_start × (T_end / T_start)^u ${along}`);
  });

  test('linear', () => {
    expect(text('linear')).toBe(`T = T_start + (T_end − T_start) × u ${along}`);
  });

  test('smooth, with its S-shaped step', () => {
    expect(text('smooth')).toBe(`T = T_start + (T_end − T_start) × s(u) s(u) = 2u² if u < ½, otherwise 1 − 2(1 − u)² ${along}`);
  });

  test('constant, which has no use for the end value or the block number', () => {
    expect(text('constant')).toBe('T = T_start The end value is not used.');
  });

  test('says what the run does', () => {
    const [start, end, blocks] = [8, 0.5, 11];
    const s = (u: number) => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2);
    const shown: Record<CoolingCurve, (u: number) => number> = {
      geometric: (u) => start * (end / start) ** u,
      linear: (u) => start + (end - start) * u,
      smooth: (u) => start + (end - start) * s(u),
      constant: () => start,
    };
    for (const curve of coolingCurves) {
      for (let k = 1; k <= blocks + 3; k++) {
        const u = Math.min(1, (k - 1) / (blocks - 1));
        expect(temperatureAt({ curve, start, end }, k, blocks)).toBeCloseTo(shown[curve](u), 12);
      }
    }
  });
});
