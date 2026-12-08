import { annealLimits, dinoStatistics, drawnSegments, saurusBounds, spreadAlong, statisticsOf, targetOf, type AnnealSetup, type Segment, type XY } from '../../engine';
import { count, fixed } from './words';

export type SaurusSetup = Extract<AnnealSetup, { problem: 'datasaurus' }>;

/** The most points a drawing may have: more would not make a better target, only a longer link. */
export const maxDrawingPoints = annealLimits.drawingPoints;
/** A dragged line keeps a point each time the pointer has moved this far. */
const SPACING = 2;

/** A drawing in the making. The pen is the keyboard's: it moves with the arrows and draws while it is down. */
export interface Draft {
  readonly strokes: readonly (readonly XY[])[];
  readonly fit: boolean;
  readonly pen: { readonly at: XY; readonly down: boolean };
}

export const startDraft = (setup: SaurusSetup): Draft => ({ strokes: setup.drawing, fit: setup.fit, pen: { at: [50, 50], down: false } });

/** Whole units, which is about four pixels on the picture: finer would only make a longer link. */
const inside = (v: number) => Math.round(Math.min(saurusBounds.hi, Math.max(saurusBounds.lo, v))) + 0; // + 0: never −0
const clamp = ([x, y]: XY): XY => [inside(x), inside(y)];
const pointsIn = (draft: Draft) => draft.strokes.reduce((sum, stroke) => sum + stroke.length, 0);

export function startStroke(draft: Draft, at: XY): Draft {
  if (pointsIn(draft) >= maxDrawingPoints) return draft;
  return { ...draft, strokes: [...draft.strokes, [clamp(at)]] };
}

/** Lengthens the last stroke, if the point is far enough from its end. */
export function addPoint(draft: Draft, at: XY): Draft {
  const stroke = draft.strokes.at(-1);
  if (!stroke || pointsIn(draft) >= maxDrawingPoints) return draft;
  const point = clamp(at);
  const end = stroke.at(-1)!;
  if (Math.hypot(point[0] - end[0], point[1] - end[1]) < SPACING) return draft;
  return { ...draft, strokes: [...draft.strokes.slice(0, -1), [...stroke, point]] };
}

export function movePen(draft: Draft, dx: number, dy: number): Draft {
  const at = clamp([draft.pen.at[0] + dx, draft.pen.at[1] + dy]);
  const moved = { ...draft, pen: { ...draft.pen, at } };
  return draft.pen.down ? addPoint(moved, at) : moved;
}

export function togglePen(draft: Draft): Draft {
  const down = !draft.pen.down;
  const turned = { ...draft, pen: { ...draft.pen, down } };
  return down ? startStroke(turned, draft.pen.at) : turned;
}

export const undoStroke = (draft: Draft): Draft => ({ ...draft, strokes: draft.strokes.slice(0, -1), pen: { ...draft.pen, down: false } });
export const clearStrokes = (draft: Draft): Draft => ({ ...draft, strokes: [], pen: { ...draft.pen, down: false } });

export const withDrawing = (setup: SaurusSetup, draft: Draft): SaurusSetup => ({ ...setup, target: 'drawing', fit: draft.fit, drawing: draft.strokes });

export interface DrawingView {
  readonly asDrawn: readonly Segment[];
  /** What the points would be judged against. */
  readonly target: readonly Segment[];
  readonly usable: boolean;
  readonly count: string;
  readonly notes: readonly string[];
}

export function drawingView(draft: Draft): DrawingView {
  const asDrawn = drawnSegments(draft.strokes);
  const points = pointsIn(draft);
  const full = points >= maxDrawingPoints;
  const usable = asDrawn.length > 0;
  const notes: string[] = [];
  if (!usable) notes.push('Dotted: what you draw. Thick orange: what the points will aim for.');
  else {
    const spread = spreadAlong(asDrawn);
    const have = statisticsOf(spread.length > 1 ? spread : [spread[0]!, spread[0]!]);
    const r = Number.isFinite(have[4]) ? have[4] : 0;
    if (draft.fit) notes.push('Fitting matches the data’s average and spread, not its height or width.');
    notes.push(`Your shape’s correlation is ${fixed(r)}; the data’s is ${fixed(dinoStatistics[4])}.`);
    if (Math.abs(r - dinoStatistics[4]) > 0.25) notes.push('Too slanted for these statistics: expect points that miss it.');
    if (!draft.fit && ([0, 1, 2, 3] as const).some((k) => Math.abs(have[k] - dinoStatistics[k]) > 5))
      notes.push('Its place or size does not suit the statistics: expect points that miss it.');
  }
  return {
    asDrawn,
    target: usable ? targetOf({ target: 'drawing', fit: draft.fit, drawing: draft.strokes }) : [],
    usable,
    count: `${count(points)} of ${count(maxDrawingPoints)} points${full ? ': the drawing is full.' : '.'}`,
    notes,
  };
}
