import { nameBox, type Box, type NameAt } from '../anneal/names';

export interface ArrowLabel {
  readonly text: string;
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
}

const inside = (a: Box, b: Box) => a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;
const apart = (a: Box, b: Box) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

/** Where each arrow's label goes: beside the arrow, at its middle if it can, inside the picture and on no other label. */
export function placeArrowLabels(arrows: readonly ArrowLabel[], plot: Box, taken: readonly Box[] = []): NameAt[] {
  const used: Box[] = [...taken];
  return arrows.map(({ text, from: [x1, y1], to: [x2, y2] }) => {
    const d = Math.hypot(x2 - x1, y2 - y1) || 1;
    // the normal to the arrow, and where along it
    const nx = (y2 - y1) / d;
    const ny = -(x2 - x1) / d;
    const all: NameAt[] = [];
    for (const distance of [16, 30])
      for (const t of [0.5, 0.35, 0.65, 0.2, 0.8])
        for (const side of [1, -1]) {
          const sx = nx * side;
          all.push({ x: x1 + (x2 - x1) * t + sx * distance, y: y1 + (y2 - y1) * t + ny * side * distance + 5, anchor: sx < -0.3 ? 'end' : sx > 0.3 ? 'start' : 'middle' });
        }
    const free = (at: NameAt) => inside(nameBox(text, at), plot) && used.every((box) => apart(nameBox(text, at), box));
    const at = all.find(free) ?? all.find((a) => inside(nameBox(text, a), plot)) ?? all[0]!;
    used.push(nameBox(text, at));
    return at;
  });
}

/** A line as small boxes along it, so that a label placed clear of them is clear of the line. */
export function lineBoxes(from: readonly [number, number], to: readonly [number, number], half = 2.5): Box[] {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const steps = Math.max(1, Math.ceil(length / 6));
  return Array.from({ length: steps + 1 }, (_, k) => {
    const x = from[0] + ((to[0] - from[0]) * k) / steps;
    const y = from[1] + ((to[1] - from[1]) * k) / steps;
    return { left: x - half, right: x + half, top: y - half, bottom: y + half };
  });
}
