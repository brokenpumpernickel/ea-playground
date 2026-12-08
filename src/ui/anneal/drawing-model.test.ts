import { describe, expect, test } from 'vitest';
import { dinoStatistics, drawnSegments, targetOf, type AnnealSetup, type XY } from '../../engine';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { addPoint, clearStrokes, drawingView, maxDrawingPoints, movePen, startDraft, startStroke, togglePen, undoStroke, withDrawing, type Draft } from './drawing-model';
import { createAnnealSession } from './session.svelte';

const saurus = { problem: 'datasaurus', target: 'star', start: 'dino', fit: true, drawing: [] } as const satisfies AnnealSetup;
const empty = startDraft(saurus);
/** A draft with these strokes drawn by dragging. */
const drawn = (...strokes: XY[][]): Draft => strokes.reduce((draft, [first, ...rest]) => rest.reduce(addPoint, startStroke(draft, first!)), empty);
const square: XY[] = [[20, 20], [80, 20], [80, 80], [20, 80], [20, 20]];

describe('drawing by dragging', () => {
  test('starts from the drawing the run has, if any', () => {
    expect(empty).toEqual({ strokes: [], fit: true, pen: { at: [50, 50], down: false } });
    const own = { ...saurus, target: 'drawing', fit: false, drawing: [[[1, 2], [30, 40]]] } as const;
    expect(startDraft(own)).toMatchObject({ strokes: [[[1, 2], [30, 40]]], fit: false });
  });

  test('collects strokes, keeping a point each time the pointer has moved two units', () => {
    const draft = drawn([[10, 10], [11, 10], [12, 10], [13, 11], [20, 10]], [[50, 50]]);
    expect(draft.strokes).toEqual([[[10, 10], [12, 10], [20, 10]], [[50, 50]]]);
  });

  test('keeps points inside the square the points may move in, to whole units', () => {
    expect(drawn([[-50, 300], [33.3333, 66.6666], [-0.2, 0.4]]).strokes).toEqual([[[-9, 109], [33, 67], [0, 0]]]);
  });

  test('stops at the most points a link can carry', () => {
    let draft = startStroke(empty, [0, 0]);
    for (let k = 1; k <= maxDrawingPoints + 20; k++) draft = addPoint(draft, [k % 2 ? 50 : 0, 0]);
    expect(draft.strokes[0]).toHaveLength(maxDrawingPoints);
    expect(startStroke(draft, [5, 5]).strokes).toHaveLength(1);
    expect(drawingView(draft).count).toBe(`${maxDrawingPoints} of ${maxDrawingPoints} points: the drawing is full.`);
  });

  test('takes back the last stroke, or all of them', () => {
    const draft = drawn(square, [[1, 1], [9, 9]]);
    expect(undoStroke(draft).strokes).toEqual([square]);
    expect(clearStrokes(draft).strokes).toEqual([]);
    expect(undoStroke(empty).strokes).toEqual([]);
    expect(draft.strokes).toHaveLength(2);
  });
});

describe('drawing with the keyboard', () => {
  test('moves the pen, and draws while it is down', () => {
    let draft = movePen(empty, 4, 0);
    expect(draft.pen).toEqual({ at: [54, 50], down: false });
    expect(draft.strokes).toEqual([]);
    draft = togglePen(draft);
    draft = movePen(movePen(draft, 4, 0), 0, 4);
    expect(draft.strokes).toEqual([[[54, 50], [58, 50], [58, 54]]]);
    draft = movePen(togglePen(draft), 4, 0);
    expect(draft.pen).toEqual({ at: [62, 54], down: false });
    expect(draft.strokes[0]).toHaveLength(3);
    expect(movePen(empty, 1000, -1000).pen.at).toEqual([109, -9]);
  });
});

describe('what the drawing will be', () => {
  test('is judged against exactly the outline shown', () => {
    const view = drawingView(drawn(square));
    expect(view.asDrawn).toEqual(drawnSegments([square]));
    expect(view.target).toEqual(targetOf({ target: 'drawing', fit: true, drawing: [square] }));
    expect(view.target).not.toEqual(view.asDrawn);
    expect(drawingView({ ...drawn(square), fit: false }).target).toEqual(view.asDrawn);
    expect(view.usable).toBe(true);
    expect(view.count).toBe('5 of 400 points.');
  });

  test('has nothing to use before a line is drawn', () => {
    const view = drawingView(empty);
    expect(view).toMatchObject({ asDrawn: [], target: [], usable: false });
    expect(view.notes).toEqual(['Dotted: what you draw. Thick orange: what the points will aim for.']);
  });

  const fitting = 'Fitting matches the data’s average and spread, not its height or width.';

  test('says what fitting matches, while the box is ticked', () => {
    expect(drawingView(drawn(square)).notes[0]).toBe(fitting);
    expect(drawingView({ ...drawn(square), fit: false }).notes).not.toContain(fitting);
  });

  test('warns of a slant the data cannot have', () => {
    expect(drawingView(drawn(square)).notes).toEqual([fitting, `Your shape’s correlation is 0.00; the data’s is −0.06.`]);
    const slope = drawingView(drawn([[10, 10], [90, 90]]));
    expect(slope.notes).toEqual([fitting, `Your shape’s correlation is 1.00; the data’s is −0.06.`, 'Too slanted for these statistics: expect points that miss it.']);
  });

  test('warns that an unfitted shape in the wrong place will not be reached', () => {
    const small: XY[] = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
    const warning = 'Its place or size does not suit the statistics: expect points that miss it.';
    expect(drawingView({ ...drawn(small), fit: false }).notes).toContain(warning);
    expect(drawingView(drawn(small)).notes).not.toContain(warning);
    // a shape that already has the statistics' place and size needs no fitting
    const [meanX, meanY, sdX, sdY] = dinoStatistics;
    const a = sdX * Math.SQRT2;
    const b = sdY * Math.SQRT2;
    const round: XY[] = Array.from({ length: 41 }, (_, k) => [meanX + a * Math.cos((k * Math.PI) / 20), meanY + b * Math.sin((k * Math.PI) / 20)]);
    expect(drawingView({ ...drawn(round), fit: false }).notes).not.toContain(warning);
  });
});

describe('using the drawing', () => {
  const session = () => createAnnealSession({ scheduler: createFakeScheduler(), config: { setup: saurus, params: { rule: 'fixed', cooling: { metropolis: { curve: 'geometric', start: 2, end: 0.005 }, fixed: { curve: 'smooth', start: 0.4, end: 0.01 } }, movesPerBlock: 100, step: 0.1, tourMove: 'inversion', stop: { generationLimit: 300 } }, seed: 1 } });

  test('is a restart, announced as usual, and the drawing is remembered', () => {
    const made = withDrawing(saurus, drawn(square));
    expect(made).toEqual({ ...saurus, target: 'drawing', fit: true, drawing: [square] });
    const s = session();
    s.stepGeneration();
    s.requestSetup(made);
    expect(s.resetNotice).toMatch(/^Changing the target restarts the run from block 0/);
    s.confirmReset();
    expect(s.run.setup).toEqual(made);
    // another target, and another example and back: the drawing is still there to choose
    s.requestSetup({ ...made, target: 'circle' });
    s.confirmReset();
    expect(s.drawing).toEqual({ strokes: [square], fit: true });
    s.requestExample('landscape');
    s.confirmReset();
    s.requestExample('datasaurus');
    s.confirmReset();
    expect(s.run.setup).toEqual({ ...saurus, drawing: [square] });
    expect(s.drawing).toEqual({ strokes: [square], fit: true });
  });
});
