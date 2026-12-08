import { describe, expect, it } from 'vitest';
import { nameBox, placeNames, type Box } from './names';

const plot: Box = { left: 48, top: 30, right: 340, bottom: 338 };
const inside = (a: Box, b: Box) => a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;
const apart = (a: Box, b: Box) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
const boxes = (marks: Parameters<typeof placeNames>[0], taken: readonly Box[] = []) => placeNames(marks, plot, taken).map((at, k) => nameBox(marks[k]!.text, at));

describe('the names of the walker’s marks', () => {
  it('stand above or below the mark as wished where there is room', () => {
    const [walker, best] = placeNames(
      [
        { text: 'walker', px: 190, py: 180, wish: 'below' },
        { text: 'best', px: 100, py: 100, wish: 'above' },
      ],
      plot,
    );
    expect(walker).toEqual({ x: 190, y: 204, anchor: 'middle' });
    expect(best).toEqual({ x: 100, y: 86, anchor: 'middle' });
  });

  it('stay inside the plot at every edge and corner', () => {
    for (const px of [48, 52, 194, 336, 340]) {
      for (const py of [30, 34, 184, 334, 338]) {
        for (const wish of ['above', 'below'] as const) {
          const [box] = boxes([{ text: 'proposed', px, py, wish }]);
          expect(inside(box!, plot), `${px},${py} ${wish}`).toBe(true);
        }
      }
    }
  });

  it('do not lie on one another, however close the marks are', () => {
    for (const dx of [-30, -8, 0, 8, 30]) {
      for (const dy of [-30, -8, 0, 8, 30]) {
        for (const [px, py] of [[190, 180], [50, 336], [338, 32]] as const) {
          // a place never leaves the plot: the walker is kept inside the bounds
          const to = { px: Math.min(340, Math.max(48, px + dx)), py: Math.min(338, Math.max(30, py + dy)) };
          const all = boxes([
            { text: 'proposed', ...to, wish: 'above' },
            { text: 'walker', px, py, wish: 'below' },
            { text: 'best', px, py, wish: 'above' },
          ]);
          for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(apart(all[i]!, all[j]!), `${px},${py} ${dx},${dy} ${i}/${j}`).toBe(true);
        }
      }
    }
  });

  it('keep off what is already written there', () => {
    const taken: Box = { left: 170, right: 210, top: 140, bottom: 158 };
    const [box] = boxes([{ text: 'best', px: 190, py: 165, wish: 'above' }], [taken]);
    expect(apart(box!, taken)).toBe(true);
  });

  it('go out of sight with a mark that has been zoomed out of the plot, and leave its room free', () => {
    const [gone, walker] = placeNames(
      [
        { text: 'proposed', px: -200, py: 180, wish: 'above' },
        { text: 'walker', px: 190, py: 180, wish: 'below' },
      ],
      plot,
    );
    expect(gone).toEqual({ x: -200, y: 166, anchor: 'middle' });
    expect(walker).toEqual({ x: 190, y: 204, anchor: 'middle' });
  });
});
