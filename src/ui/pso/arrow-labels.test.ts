import { expect, test } from 'vitest';
import { nameBox } from '../anneal/names';
import { placeArrowLabels } from './arrow-labels';

const plot = { left: 0, top: 0, right: 400, bottom: 300 };
const overlaps = (a: ReturnType<typeof nameBox>, b: ReturnType<typeof nameBox>) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);

test('a label sits beside the middle of its arrow when it can', () => {
  // a horizontal arrow from left to right: its normal points up
  expect(placeArrowLabels([{ text: 'w·v 1', from: [100, 150], to: [300, 150] }], plot)).toEqual([{ x: 200, y: 139, anchor: 'middle' }]);
});

test('two arrows along the same line do not get labels on one another', () => {
  const arrows = [
    { text: 'w·v 3.73', from: [100, 150], to: [300, 150] },
    { text: 'new v 2.8', from: [110, 150], to: [290, 150] },
  ] as const;
  const [a, b] = placeArrowLabels(arrows, plot);
  expect(overlaps(nameBox(arrows[0].text, a!), nameBox(arrows[1].text, b!))).toBe(false);
});

test('a label near the edge is kept inside the picture', () => {
  const [at] = placeArrowLabels([{ text: 'social 0.759', from: [380, 20], to: [395, 290] }], plot);
  const box = nameBox('social 0.759', at!);
  expect(box.left >= 0 && box.right <= 400 && box.top >= 0 && box.bottom <= 300).toBe(true);
});
