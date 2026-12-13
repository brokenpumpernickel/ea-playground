import { colourAt } from './landscape-grid';
import { landscapeOf } from './anneal/walker-model';
import type { LandscapeFunction } from '../engine';

/** A landscape function as a small square picture, with a margin of `inset` pixels, as a data URL. */
export function landscapeThumbnail(fn: LandscapeFunction, side: number, inset = 3): string {
  const info = landscapeOf(fn);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(side, side);
  const at = (pixel: number) => info.bounds.lo + ((pixel - inset) / (side - 2 * inset)) * (info.bounds.hi - info.bounds.lo);
  for (let py = 0; py < side; py++) {
    for (let px = 0; px < side; px++) {
      const [r, g, b] = colourAt(info.fitnessAt(at(px), at(side - py)), info.fitnessRange.min, info.fitnessRange.max);
      image.data.set([r, g, b, 255], 4 * (py * side + px));
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}
