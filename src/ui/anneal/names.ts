/** Where the names of the marks on the walker's plots are written: inside the plot, and never on one another. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface Named {
  readonly text: string;
  readonly px: number;
  readonly py: number;
  readonly wish: 'above' | 'below';
}

export interface NameAt {
  readonly x: number;
  readonly y: number;
  readonly anchor: 'start' | 'middle' | 'end';
}

/** The room a name takes at 13 px bold, a little generously. */
export function nameBox(text: string, { x, y, anchor }: NameAt): Box {
  const width = text.length * 8;
  const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
  return { left, right: left + width, top: y - 12, bottom: y + 4 };
}

const inside = (a: Box, b: Box) => a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;
const apart = (a: Box, b: Box) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

/** Where a name may go, as offsets from its mark, best first. */
function choices(wish: Named['wish']): readonly [number, number, NameAt['anchor']][] {
  const above: [number, number, NameAt['anchor']] = [0, -14, 'middle'];
  const below: [number, number, NameAt['anchor']] = [0, 24, 'middle'];
  return [
    ...(wish === 'above' ? [above, below] : [below, above]),
    // then beside it, further and further up and down
    ...[5, -12, 22, -28, 38, -46, 56, -64, 74].flatMap((dy): [number, number, NameAt['anchor']][] => [
      [14, dy, 'start'],
      [-14, dy, 'end'],
    ]),
    [0, -32, 'middle'],
    [0, 42, 'middle'],
  ];
}

/** The names are placed in the order given, so the first has the first choice. */
export function placeNames(marks: readonly Named[], plot: Box, taken: readonly Box[] = []): NameAt[] {
  const used: Box[] = [...taken];
  // the marks themselves, which a name should rather not cover
  const dots = marks.map(({ px, py }) => ({ left: px - 7, right: px + 7, top: py - 7, bottom: py + 7 }));
  return marks.map(({ text, px, py, wish }) => {
    const all = choices(wish).map(([dx, dy, anchor]): NameAt => ({ x: px + dx, y: py + dy, anchor }));
    const free = (at: NameAt) => inside(nameBox(text, at), plot) && used.every((box) => apart(nameBox(text, at), box));
    const at = all.find((a) => free(a) && dots.every((dot) => apart(nameBox(text, a), dot))) ?? all.find(free) ?? all.find((a) => inside(nameBox(text, a), plot)) ?? all[0]!;
    used.push(nameBox(text, at));
    return at;
  });
}
