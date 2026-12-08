import { describe, expect, test } from 'vitest';
import { annealDefaults } from '../../engine';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { presetFromData, presets } from './presets';
import { ends, mentions, movesOf, play, preset } from './presets-support';
import { createAnnealSession } from './session.svelte';

const annealing = preset('01-peaks-annealing');
const better = preset('02-peaks-only-better');
const hot = preset('03-peaks-never-cooled');
/** The broad hill reaches 0.6, so anything above 0.65 is the narrow high peak. */
const high = (value: number) => value > 0.65;

describe('the presets as files', () => {
  test('are seven, in order, with short names', () => {
    expect(presets.map((p) => p.id)).toEqual(['01-peaks-annealing', '02-peaks-only-better', '03-peaks-never-cooled', '04-tour-annealing', '05-tour-only-better', '06-dino-star', '07-dino-only-better']);
    for (const p of presets) expect(p.name.length).toBeLessThanOrEqual(24);
  });

  test('change one thing from the example’s usual settings, so that two can be compared', () => {
    for (const p of presets) {
      const usual = annealDefaults(p.setup).params;
      const different = (Object.keys(usual) as (keyof typeof usual)[]).filter((key) => JSON.stringify(usual[key]) !== JSON.stringify(p.params[key]));
      expect(different, p.id).toEqual(p.id.endsWith('only-better') ? ['rule'] : p === hot ? ['cooling'] : []);
    }
    expect(annealing.seed).toBe(better.seed);
    expect(preset('04-tour-annealing').seed).toBe(preset('05-tour-only-better').seed);
    expect(preset('06-dino-star').seed).toBe(preset('07-dino-only-better').seed);
  });

  test('a file with something wrong in it says which and what', () => {
    expect(() => presetFromData('x', { v: 1, problem: 'cgp' })).toThrow('Preset "x": "problem" must be "anneal".');
    expect(() => presetFromData('x', { v: 1, problem: 'anneal', name: 'n', lesson: '', lookFor: 'l' })).toThrow('"lesson" must be a non-empty text.');
    expect(() => presetFromData('x', { v: 1, problem: 'anneal', name: 'n', lesson: 'l', lookFor: 'l' })).toThrow('"configuration" is missing "setup".');
  });

  test('loads whole, after the usual question', () => {
    const session = createAnnealSession({ scheduler: createFakeScheduler() });
    session.requestPreset(hot);
    expect(session.resetNotice).toMatch(/^Loading the preset “Two peaks: never cooled” restarts the run from block 0./);
    session.confirmReset();
    expect(session.run.setup).toEqual(hot.setup);
    expect(session.parameters).toEqual(hot.params);
    expect(session.run.seed).toBe(2);
    expect(session.presetName).toBe('Two peaks: never cooled');
    // the preset's name goes under the algorithm's, where there is room for it
    expect(session.brand).toMatchObject({ chip: 'Landscape', subtitle: 'Preset: Two peaks: never cooled', namesPreset: true });
    session.setRule('greedy');
    expect(session.presetName).toBeUndefined();
    expect(session.brand.subtitle).toBe('One walker looks for the best place');
    expect(session.brand.namesPreset).toBeUndefined();
  });
});

describe('two peaks, with annealing', () => {
  test('reaches the high peak and stays', () => {
    const { run, end } = play(annealing);
    const atEnd = Array.from({ length: 101 }, (_, k) => run.snapshot(k).state.value);
    expect(atEnd.findIndex(high)).toBe(27);
    expect(atEnd.slice(34).every(high)).toBe(true);
    expect(high(atEnd[33]!)).toBe(false);
    expect(end.value.toFixed(3)).toBe('0.991');
    const there = ends(annealing, 100).filter((s) => high(s.value)).length;
    expect(there).toBe(40);
    mentions(annealing.lookFor, ['block 27', 'from the 34th on', 'f = 0.991', 'seeds 1 to 100, 40 end', '60 do not']);
  });
});

describe('two peaks, only better', () => {
  test('climbs the broad hill and stops', () => {
    const { run, end } = play(better);
    expect(end.value.toFixed(3)).toBe('0.600');
    const last = Math.max(...Array.from({ length: 100 }, (_, k) => movesOf(run, k + 1, 20)).flat().filter((m) => m.outcome !== 'refused').map((m) => m.number));
    expect(last).toBe(414);
    expect(run.snapshot(0).state.solution).toEqual(play(annealing).run.snapshot(0).state.solution);
    expect(ends(better, 100).filter((s) => high(s.value))).toHaveLength(14);
    mentions(better.lookFor, ['f = 0.600', 'move 414 of 2,000', 'only 14 end']);
  });
});

describe('two peaks, never cooled', () => {
  test('visits the high peak and wanders off again', () => {
    const { end } = play(hot);
    expect(end.best.value.toFixed(3)).toBe('0.994');
    expect(end.best.move).toBe(436);
    expect(end.value.toFixed(3)).toBe('0.195');
    const all = ends(hot, 100);
    expect(all.filter((s) => high(s.best.value))).toHaveLength(99);
    expect(all.filter((s) => high(s.value))).toHaveLength(5);
    mentions(hot.lookFor, ['T = 0.3', 'f = 0.994 on move 436', 'f = 0.195', '99 visit', '5 end']);
  });
});

