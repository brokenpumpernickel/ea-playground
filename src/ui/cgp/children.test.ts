import { describe, expect, test } from 'vitest';
import { cgpDefaultParams, cgpShape, type CgpEvent, type CgpParams } from '../../engine';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { childCards, narration, verdictWords } from './children-model';
import { createCgpSession, type CgpSession } from './session.svelte';
import { thumbModel } from './thumb-model';

const make = (params: Partial<CgpParams> = {}, seed = 42) =>
  createCgpSession({ scheduler: createFakeScheduler(), config: { setup: { task: 'quartic', rows: 3, cols: 6, xor: true }, params: { ...cgpDefaultParams, ...params }, seed } });
const shapeOf = (s: CgpSession) => cgpShape(s.run.setup);
const say = (s: CgpSession) => narration(shapeOf(s), s.run, s.view);
const cards = (s: CgpSession, viewing: number | null = null) => childCards(shapeOf(s), s.run, s.view, viewing);
const eventsOf = <T extends CgpEvent['stage']>(s: CgpSession, g: number, stage: T) => s.run.events(g).filter((e): e is Extract<CgpEvent, { stage: T }> => e.stage === stage);
/** The first generation, in a run of `s`, whose events fit; the cursor is left at its end. */
const find = (s: CgpSession, fits: (events: readonly CgpEvent[]) => boolean): number => {
  for (let g = 1; g <= 600; g++) {
    s.stepGeneration();
    if (fits(s.run.events(g))) return g;
  }
  throw new Error('no such generation in 600');
};
const selectionFits = (test: (e: Extract<CgpEvent, { stage: 'selection' }>) => boolean) => (events: readonly CgpEvent[]) => events.some((e) => e.stage === 'selection' && test(e));
/** Moves the cursor to micro-step `micro` of stage `stage` (0 mutation, 1 evaluation, 2 selection) of generation g. */
const at = (s: CgpSession, g: number, stage: number, micro: number) => s.scrubTo({ cycle: g, stage, micro });

describe('the cards', () => {
  test('before the first generation they are empty places', () => {
    const s = make();
    expect(cards(s)).toMatchObject({ title: 'Children', from: '' });
    expect(cards(s).cards.map((c) => [c.number, c.state])).toEqual([[1, 'not-made'], [2, 'not-made'], [3, 'not-made'], [4, 'not-made']]);
  });

  test('a child appears when it is made, gets its error when it is evaluated, and the winner is named at selection', () => {
    const s = make();
    s.stepGeneration();
    const mutations = eventsOf(s, 1, 'mutation');
    const evaluations = eventsOf(s, 1, 'evaluation');
    const [selection] = eventsOf(s, 1, 'selection');
    at(s, 1, 0, 2);
    expect(cards(s).cards.map((c) => c.state)).toEqual(['made', 'made', 'not-made', 'not-made']);
    expect(cards(s).cards[0]).toMatchObject({ changed: mutations[0]!.changes.length, wins: false });
    expect([cards(s).cards[0]!.error, cards(s).cards[0]!.verdict]).toEqual([undefined, undefined]);
    at(s, 1, 1, 1);
    expect(cards(s).cards.map((c) => c.state)).toEqual(['scored', 'made', 'made', 'made']);
    expect(cards(s).cards[0]!.verdict).toBe(evaluations[0]!.verdict);
    at(s, 1, 2, 1);
    const end = cards(s);
    expect(end.title).toBe('Children of generation 1');
    expect(end.from).toMatch(/^parent: error /);
    expect(end.cards.map((c) => c.wins)).toEqual([1, 2, 3, 4].map((n) => selection!.accepted && selection!.chosen === n));
  });

  test('when the parent is kept, no card wins', () => {
    const s = make();
    find(s, selectionFits((e) => !e.accepted));
    expect(cards(s).cards.map((c) => c.wins)).toEqual([false, false, false, false]);
  });

  test('the viewed one is marked, and each card says itself in words', () => {
    const s = make();
    s.stepGeneration();
    const card = cards(s, 2).cards;
    expect(card.map((c) => c.viewing)).toEqual([false, true, false, false]);
    expect(card[1]!.label).toMatch(/^Child 2: \d+ genes? changed, error [\d.]+, (better|worse|same program|new program, same error)/);
  });

  test('an equally good new program is said in full, though its badge has room only for the short words', () => {
    const s = make();
    const g = find(s, (events) => events.some((e) => e.stage === 'evaluation' && e.verdict === 'equal'));
    const child = eventsOf(s, g, 'evaluation').find((e) => e.verdict === 'equal')!.child;
    expect(cards(s).cards[child - 1]!.label).toContain(', new program, same error');
    expect(verdictWords.equal.text).toBe('same error');
  });

  test('as many cards as the generation had children, also when the setting has changed since', () => {
    const s = make({ children: 2 });
    s.stepGeneration();
    s.changeParameters({ ...cgpDefaultParams, children: 6 });
    expect(cards(s).cards).toHaveLength(2);
    expect(s.pending).toEqual(['children']);
    s.stepGeneration();
    expect(cards(s).cards).toHaveLength(6);
    expect(s.pending).toEqual([]);
  });

  test('every waiting setting is named', () => {
    const s = make();
    s.changeParameters({ children: 2, mutation: { enabled: false, probability: 0.1 }, acceptEqual: false, stop: { generationLimit: 50 } });
    expect(s.pending).toEqual(['children', 'mutation on/off', 'mutation probability', 'accept equal', 'generation limit']);
  });
});

describe('the narration', () => {
  test('the start', () => {
    const s = make();
    expect(say(s)).toEqual({ label: 'Start', text: expect.stringMatching(/^A random program, error [\d.]+\. Each generation makes 4 mutated copies of it, and the best may take its place\.$/) });
  });

  test('mutation: the stage, and each child with what changed', () => {
    const s = make();
    s.stepMicro();
    expect(say(s)).toEqual({ label: 'Mutation', text: '4 children will be copied from the parent. Each of the 55 genes of a copy mutates with probability 0.05.' });
    const g = find(s, (events) => events.some((e) => e.stage === 'mutation' && e.child === 1 && e.changes.length > 3));
    at(s, g, 0, 1);
    const [first] = eventsOf(s, g, 'mutation');
    expect(say(s).text).toMatch(new RegExp(`^Child 1 is a copy of the parent with ${first!.changes.length} of 55 genes changed: .+ and ${first!.changes.length - 3} more\\.$`));
  });

  test('a past generation is said with the settings it was made with', () => {
    const s = make();
    s.stepGeneration();
    s.changeParameters({ ...cgpDefaultParams, acceptEqual: false, mutation: { enabled: false, probability: 0.05 } });
    s.stepGeneration();
    at(s, 1, 2, 0);
    expect(say(s).text).toBe('The best child may replace the parent: if it is better, or equally good.');
    at(s, 1, 0, 0);
    expect(say(s).text).toContain('mutates with probability 0.05');
    at(s, 2, 0, 0);
    expect(say(s).text).toBe('Mutation is switched off: every child will be an exact copy of the parent.');
  });

  test('mutation: four changes are three and one more', () => {
    const s = make();
    const g = find(s, (events) => events.some((e) => e.stage === 'mutation' && e.child === 1 && e.changes.length === 4));
    at(s, g, 0, 1);
    expect(say(s).text).toMatch(/ and 1 more\.$/);
  });

  test('mutation: a single change is written out', () => {
    const s = make();
    const g = find(s, (events) => events.some((e) => e.stage === 'mutation' && e.child === 1 && e.changes.length === 1));
    at(s, g, 0, 1);
    expect(say(s).text).toMatch(/^Child 1 is a copy of the parent with 1 of 55 genes changed: (node \d+’s (function|first connection|second connection)|output y) \S+ → \S+\.$/);
  });

  test('mutation: a copy that drew no mutation, and mutation switched off', () => {
    const s = make({ mutation: { enabled: true, probability: 0.001 } });
    s.stepMicro();
    s.stepMicro();
    expect(say(s).text).toBe('Child 1 is an exact copy of the parent: none of its 55 draws fell below 0.001.');
    const off = make({ mutation: { enabled: false, probability: 0.05 } });
    off.stepMicro();
    expect(say(off).text).toBe('Mutation is switched off: every child will be an exact copy of the parent.');
    off.stepMicro();
    expect(say(off).text).toBe('Child 1 is an exact copy of the parent: mutation is switched off.');
    off.stepStage();
    off.stepMicro();
    off.stepMicro();
    expect(say(off).text).toMatch(/^Child 1 has error [\d.]+: it is an exact copy of the parent\.$/);
  });

  test('evaluation: every verdict', () => {
    const seen = new Set<string>();
    const s = make();
    for (let g = 1; g <= 600 && seen.size < 4; g++) {
      s.stepGeneration();
      for (const e of eventsOf(s, g, 'evaluation')) {
        const changes = eventsOf(s, g, 'mutation')[e.child - 1]!.changes.length;
        if (seen.has(e.verdict) || (e.verdict === 'silent' && changes === 0)) continue;
        seen.add(e.verdict);
        at(s, g, 1, e.child);
        const expected = {
          better: /^Child \d has error [\d.]+: better than the parent’s [\d.]+\.$/,
          worse: /^Child \d has error [\d.]+: worse than the parent’s [\d.]+\.$/,
          equal: /^Child \d has error [\d.]+: the same as the parent’s, from a different program\.$/,
          silent: /^Child \d has error [\d.]+: only genes of unused nodes changed, so it is the same program as the parent\.$/,
        }[e.verdict];
        expect(say(s).text).toMatch(expected);
        at(s, g, 2, 1);
      }
    }
    expect([...seen].sort()).toEqual(['better', 'equal', 'silent', 'worse']);
  });

  test('selection: a better child, an equal one (new program or same), a worse one', () => {
    const better = make();
    const g = find(better, selectionFits((e) => e.reason === 'better' && e.draw === undefined));
    const [e] = eventsOf(better, g, 'selection');
    expect(say(better).text).toMatch(new RegExp(`^Child ${e!.chosen} is better \\(error [\\d.]+ against [\\d.]+\\) and replaces the parent\\.`));
    at(better, g, 2, 0);
    expect(say(better).text).toBe('The best child may replace the parent: if it is better, or equally good.');

    const drift = make();
    find(drift, (events) =>
      events.some((s) => s.stage === 'selection' && s.reason === 'equal' && events.some((v) => v.stage === 'evaluation' && v.child === s.chosen && v.verdict === 'silent')),
    );
    expect(say(drift).text).toMatch(/is as good as the parent \(error [\d.]+\) and replaces it\. The program is the same; only genes of unused nodes differ now \(neutral drift\)\.$/);

    const other = make();
    find(other, (events) =>
      events.some((s) => s.stage === 'selection' && s.reason === 'equal' && events.some((v) => v.stage === 'evaluation' && v.child === s.chosen && v.verdict === 'equal')),
    );
    expect(say(other).text).toMatch(/is as good as the parent \(error [\d.]+\) and replaces it: a different program with the same error\.$/);

    const worse = make();
    find(worse, selectionFits((s) => s.reason === 'worse'));
    expect(say(worse).text).toMatch(/The best child, \d, has error [\d.]+, worse than the parent’s [\d.]+: the parent is kept\.$/);
  });

  test('selection: equals refused', () => {
    const s = make({ acceptEqual: false });
    s.stepStage();
    s.stepStage();
    s.stepMicro();
    expect(say(s).text).toBe('The best child may replace the parent: only if it is better.');
    find(s, selectionFits((e) => e.reason === 'equal-refused'));
    expect(say(s).text).toMatch(/The best child, \d, is only as good as the parent \(error [\d.]+\), and equally good children are not accepted: the parent is kept\.$/);
  });

  test('selection: a tie says who tied and who was drawn', () => {
    const s = make();
    const g = find(s, selectionFits((e) => e.draw !== undefined));
    const [e] = eventsOf(s, g, 'selection');
    expect(say(s).text.startsWith(`Children ${e!.best.slice(0, -1).join(', ')} and ${e!.best.at(-1)} tie for best; a draw picks child ${e!.chosen}. `)).toBe(true);
  });

  test('selection: solved is said', () => {
    const s = make();
    for (let g = 1; g <= 229; g++) s.stepGeneration();
    expect(say(s).text).toMatch(/ Solved: every point is within 0\.01 of the target\.$/);
    const circuit = createCgpSession({ scheduler: createFakeScheduler(), config: { setup: { task: 'half-adder', rows: 3, cols: 6, xor: true }, params: cgpDefaultParams, seed: 14 } });
    for (let g = 1; g <= 79; g++) circuit.stepGeneration();
    expect(say(circuit).text).toMatch(/ Solved: every bit is right\.$/);
  });
});

describe('the thumbnail', () => {
  const shape = cgpShape({ task: 'quartic', rows: 1, cols: 2, xor: true });
  test('squares for the nodes, lines for the wiring in use, changed nodes marked', () => {
    const thumb = thumbModel(shape, [2, 0, 0, 0, 2, 1, 3], [2, 0, 0, 0, 2, 0, 3], 120, 80);
    expect(thumb.nodes.map((n) => [n.used, n.changed])).toEqual([[true, false], [true, true]]);
    expect(thumb.lines).toHaveLength(5);
    expect(thumb.dots).toHaveLength(3);
    for (const n of thumb.nodes) {
      expect(n.x - thumb.size / 2).toBeGreaterThanOrEqual(0);
      expect(n.x + thumb.size / 2).toBeLessThanOrEqual(120);
    }
  });

  test('every grid fits', () => {
    for (const [rows, cols] of [[1, 1], [1, 10], [5, 1], [5, 10]] as const) {
      const s = cgpShape({ task: 'full-adder', rows, cols, xor: true });
      const thumb = thumbModel(s, new Array(s.length).fill(0), null, 100, 48);
      expect(thumb.size).toBeGreaterThanOrEqual(4);
      for (const n of thumb.nodes) {
        expect(n.y - thumb.size / 2).toBeGreaterThanOrEqual(0);
        expect(n.y + thumb.size / 2).toBeLessThanOrEqual(48);
        expect(n.x + thumb.size / 2).toBeLessThanOrEqual(100);
      }
    }
  });
});
