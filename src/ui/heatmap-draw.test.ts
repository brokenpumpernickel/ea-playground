import { describe, expect, test } from 'vitest';
import { heatLayout, pixelOf, pointAt, ringLabelAt } from './heatmap-draw';
import { canvasSize } from './landscape-canvas';

describe('the heatmap’s layout and pixel mapping', () => {
  const layout = heatLayout(canvasSize.width, canvasSize.height);
  const region = { x0: -5, x1: 5, y0: -5, y1: 5 };

  test('the plot sits inside the canvas with room on the left for the y axis and on the right for the colour scale', () => {
    expect(layout.L).toBeGreaterThanOrEqual(40);
    expect(canvasSize.width - layout.R).toBeGreaterThanOrEqual(70);
    expect(layout.B).toBeLessThan(canvasSize.height - 30);
    expect(layout.T).toBeGreaterThan(0);
  });

  test('there is a row above the plot for the colour scale title (12 px type, baseline at 16), clear of the top label of the scale (12 px type, baseline 4 below the top of the plot)', () => {
    // the title's baseline is 16 and its descenders reach about 3 below it; the top label's baseline is 4 below the top of the plot and its capitals rise about 9 above it
    expect(layout.T + 4 - 9).toBeGreaterThanOrEqual(16 + 3 + 2);
    for (const [w, h] of [[520, 270], [725, 410], [892, 620]] as const) expect(heatLayout(w, h).T).toBe(layout.T);
  });

  test('the corners of the region are the corners of the plot, y growing upward in the plane and downward on the canvas', () => {
    const lowLeft = pixelOf(layout, region, -5, -5);
    const highRight = pixelOf(layout, region, 5, 5);
    expect(lowLeft.px).toBe(layout.L);
    expect(highRight.px).toBeCloseTo(layout.L + Math.round(layout.R - layout.L) - 1, 9);
    expect(lowLeft.py).toBeGreaterThan(highRight.py);
    expect(highRight.py).toBe(layout.T);
  });

  test('pointAt is the inverse of pixelOf', () => {
    for (const [x, y] of [[-3.3, 4.1], [0, 0], [4.9, -4.9], [1.25, 2.5]] as const) {
      const { px, py } = pixelOf(layout, region, x, y);
      const p = pointAt(layout, region, px, py);
      expect(p.x).toBeCloseTo(x, 9);
      expect(p.y).toBeCloseTo(y, 9);
    }
  });

  test('a zoomed region maps its own corners to the corners of the plot', () => {
    const zoomed = { x0: 1, x1: 3, y0: -2, y1: 0 };
    expect(pixelOf(layout, zoomed, 1, 0)).toEqual({ px: layout.L, py: layout.T });
  });
});

describe('the radius written by a ring', () => {
  const layout = heatLayout(418, 376); // the plot is 48…340 across and 30…338 down

  test('stands above the ring where there is room', () => {
    expect(ringLabelAt(layout, { cx: 190, cy: 180, ry: 31 })).toEqual({ x: 190, y: 144 });
  });

  test('stands below it at the top edge, and is kept off the sides', () => {
    expect(ringLabelAt(layout, { cx: 50, cy: 40, ry: 31 })).toEqual({ x: 74, y: 85 });
    expect(ringLabelAt(layout, { cx: 338, cy: 180, ry: 31 })).toEqual({ x: 316, y: 144 });
  });

  test('stands inside the top of the plot when the ring is as tall as the plot', () => {
    expect(ringLabelAt(layout, { cx: 190, cy: 180, ry: 400 })).toEqual({ x: 190, y: 44 });
  });
});
