import { describe, expect, test } from 'vitest';
import { cgpAlgorithm, cgpDefaultParams, cgpDefaultSeed, cgpDefaultSetup, cgpShape, nodeAt, nodesInUse, outputAddresses, type CgpSetup } from '../../engine';
import { createRun } from '../../run';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { genotypeModel } from './genotype-model';
import { graphModel, nodeSentence } from './graph-model';
import { errorText, lineOf, nameOf } from './lines';
import { createCgpSession } from './session.svelte';
import { shownProgram } from './shown';

// the quartic on one row of two nodes: functions + − × ÷; addresses 0 = x, 1 = 1, 2 and 3 = the nodes
const setup: CgpSetup = { task: 'quartic', rows: 1, cols: 2, xor: true };
const shape = cgpShape(setup);
const genes = [2, 0, 0, 0, 2, 0, 3]; // n2 = x × x; n3 = n2 + x; y = n3

describe('words', () => {
  test('addresses are inputs, then nodes', () => {
    expect([0, 1, 2, 3].map((a) => nameOf(shape, a))).toEqual(['x', '1', 'n2', 'n3']);
    expect([lineOf(shape, genes, 0), lineOf(shape, genes, 1)]).toEqual(['n2 = x × x', 'n3 = n2 + x']);
  });

  test('a gate is written as a call', () => {
    const circuit = cgpShape({ task: 'half-adder', rows: 1, cols: 1, xor: true });
    expect(lineOf(circuit, [2, 0, 1, 2, 2], 0)).toBe('n2 = XOR(a, b)');
  });

  test('errors', () => {
    const circuit = cgpShape({ task: 'half-adder', rows: 1, cols: 1, xor: true });
    expect([1.3e-15, 0.00004, 0.5, 12.345].map((e) => errorText(shape, e))).toEqual(['error 0', 'error 4.0e-5', 'error 0.500', 'error 12.3']);
    expect([0, 1, 3].map((e) => errorText(circuit, e))).toEqual(['0 wrong bits', '1 wrong bit', '3 wrong bits']);
  });
});

describe('the graph', () => {
  test('without a parent to compare with, it is the program itself', () => {
    const graph = graphModel(shape, genes, null);
    expect(graph.nodes.map((n) => [n.address, n.symbol, n.used, n.changed, n.joined, n.left])).toEqual([
      [2, '×', true, false, false, false],
      [3, '+', true, false, false, false],
    ]);
    expect(graph.inputs.map((i) => i.name)).toEqual(['x', '1']);
    expect(graph.outputs.map((o) => [o.name, o.changed])).toEqual([['y', false]]);
    expect(graph.wires.map((w) => `${w.from}>${w.to}:${w.kind}`).sort()).toEqual(['0>n2:used', '0>n2:used', '0>n3:used', '2>n3:used', '3>o0:used']);
    expect(new Set(graph.wires.map((w) => w.key)).size).toBe(graph.wires.length);
    expect(graph.inUse).toBe(2);
  });

  test('a changed connection shows the new wire and the removed one', () => {
    const child = [2, 0, 0, 0, 2, 1, 3]; // n3 = n2 + 1
    const graph = graphModel(shape, child, genes);
    expect(graph.nodes.map((n) => n.changed)).toEqual([false, true]);
    expect(graph.wires.filter((w) => w.into === 1).map((w) => `${w.from}>${w.to}:${w.kind}`).sort()).toEqual(['0>n3:removed', '1>n3:new', '2>n3:used']);
  });

  test('an output moved: the node that is dropped says so, and its wires are shown as removed', () => {
    const child = [2, 0, 0, 0, 2, 0, 2]; // y = n2
    const graph = graphModel(shape, child, genes);
    expect(graph.nodes.map((n) => [n.used, n.left, n.joined])).toEqual([[true, false, false], [false, true, false]]);
    expect(graph.outputs[0]!.changed).toBe(true);
    expect(graph.wires.map((w) => `${w.from}>${w.to}:${w.kind}`).sort()).toEqual(['0>n2:used', '0>n2:used', '0>n3:removed', '2>n3:removed', '2>o0:new', '3>o0:removed']);
    expect(graphModel(shape, genes, child).nodes[1]).toMatchObject({ used: true, joined: true });
  });

  test('a node that is rewired as it drops out shows what it was wired to', () => {
    const child = [2, 0, 0, 0, 2, 1, 2]; // n3 = n2 + 1, and y = n2
    const into = graphModel(shape, child, genes).wires.filter((w) => w.into === 1);
    expect(into.map((w) => `${w.from}>${w.to}:${w.kind}`).sort()).toEqual(['0>n3:removed', '2>n3:removed']);
  });

  test('a node that joins as it is rewired shows no removed wire: the parent never used that connection', () => {
    const parent = [2, 0, 0, 0, 2, 0, 2]; // y = n2; n3 = n2 + x is not in use
    const child = [2, 0, 0, 0, 2, 1, 3]; // n3 = n2 + 1, and y = n3
    const graph = graphModel(shape, child, parent);
    expect(graph.nodes[1]).toMatchObject({ joined: true, changed: true });
    expect(graph.wires.filter((w) => w.into === 1).map((w) => `${w.from}>${w.to}:${w.kind}`).sort()).toEqual(['1>n3:new', '2>n3:used']);
  });

  test('over many mutations, the removed wires are exactly the connections only the parent’s program had', () => {
    const run = createRun(cgpAlgorithm, { setup: cgpDefaultSetup, params: cgpDefaultParams, seed: cgpDefaultSeed });
    const full = cgpShape(cgpDefaultSetup);
    /** Every connection of the program as "from>to.port". */
    const connections = (genes: readonly number[]) => [
      ...nodesInUse(full, genes).flatMap((used, node) => (used ? [`${nodeAt(full, genes, node).a}>n${node}.a`, `${nodeAt(full, genes, node).b}>n${node}.b`] : [])),
      ...outputAddresses(full, genes).map((from, k) => `${from}>o${k}.out`),
    ];
    let removed = 0;
    for (let g = 1; g <= 200; g++) {
      run.forwardCycle();
      const parent = run.snapshot(g - 1).state.parent.genes;
      for (const event of run.events(g)) {
        if (event.stage !== 'mutation') continue;
        const had = connections(parent);
        const has = new Set(connections(event.after));
        const drawn = graphModel(full, event.after, parent).wires.filter((w) => w.kind === 'removed');
        const keys = drawn.map((w) => `${w.from}>${w.into === null ? w.to : `n${w.into}`}.${w.key.split('.')[1]}`);
        expect(keys.sort()).toEqual(had.filter((c) => !has.has(c)).sort());
        removed += drawn.length;
      }
    }
    expect(removed).toBeGreaterThan(100);
  });

  test('a new function alone marks the node changed', () => {
    expect(graphModel(shape, [0, 0, 0, 0, 2, 0, 3], genes).nodes.map((n) => n.changed)).toEqual([true, false]);
  });

  test('unused wiring is drawn only when asked for', () => {
    const idle = [2, 0, 0, 0, 2, 0, 0]; // y = x
    expect(graphModel(shape, idle, null).wires).toHaveLength(1);
    expect(graphModel(shape, idle, null, { unused: true }).wires.filter((w) => w.kind === 'idle')).toHaveLength(4);
  });

  test('every grid fits its box and no two nodes overlap', () => {
    for (let rows = 1; rows <= 5; rows++)
      for (let cols = 1; cols <= 10; cols++) {
        const s = cgpShape({ task: 'full-adder', rows, cols, xor: true });
        const graph = graphModel(s, new Array(s.length).fill(0), null);
        const boxes = [...graph.nodes, ...graph.inputs, ...graph.outputs];
        for (const b of boxes) {
          expect(b.x - b.w / 2, `${rows}×${cols}`).toBeGreaterThanOrEqual(0);
          expect(b.x + b.w / 2).toBeLessThanOrEqual(graph.width);
          expect(b.y - b.h / 2).toBeGreaterThanOrEqual(0);
          expect(b.y + b.h / 2).toBeLessThanOrEqual(graph.height);
          expect(Math.min(b.w, b.h)).toBeGreaterThanOrEqual(32);
        }
        boxes.forEach((p, i) =>
          boxes.slice(i + 1).forEach((q) => expect(Math.abs(p.x - q.x) >= (p.w + q.w) / 2 || Math.abs(p.y - q.y) >= (p.h + q.h) / 2, `${rows}×${cols}`).toBe(true)),
        );
      }
  });

  test('the text alternative says every node', () => {
    const graph = graphModel(shape, [2, 0, 0, 0, 2, 1, 2], genes);
    expect(graph.nodes.map(nodeSentence)).toEqual(['n2 = x × x, in use', 'n3 = n2 + 1, not in use, genes changed, dropped from the program']);
  });
});

describe('the genotype', () => {
  test('one group per node and one per output, with what changed and what it was', () => {
    const groups = genotypeModel(shape, [3, 0, 0, 0, 2, 1, 2], genes);
    expect(groups.map((g) => [g.header, g.node, g.used])).toEqual([['2', 0, true], ['3', 1, false], ['y', null, true]]);
    expect(groups[0]!.cells).toEqual([{ text: '÷', was: '×' }, { text: '0' }, { text: '0' }]);
    expect(groups[1]!.cells).toEqual([{ text: '+' }, { text: '2' }, { text: '1', was: '0' }]);
    expect(groups[2]!.cells).toEqual([{ text: '2', was: '3' }]);
    expect(groups[0]!.label).toBe('Node 2: ÷, connects 0 and 0, in use. Changed: function was ×.');
    expect(groups[1]!.label).toBe('Node 3: +, connects 2 and 1, not in use. Changed: second connection was 0.');
    expect(groups[2]!.label).toBe('Output y: taken from address 2. Changed: it was 3.');
  });
});

describe('the program on show', () => {
  const session = () => createCgpSession({ scheduler: createFakeScheduler() });

  test('follows the cursor through a generation', () => {
    const s = session();
    const first = shownProgram(s.view);
    expect(first).toMatchObject({ who: 'Initial parent', child: null, base: null, evaluated: true });
    expect(first.genes).toEqual(s.run.snapshot(0).state.parent.genes);

    s.stepMicro(); // mutation entered: nothing made yet
    expect(shownProgram(s.view)).toMatchObject({ who: 'Initial parent', child: null, base: null });
    s.stepMicro();
    expect(shownProgram(s.view)).toMatchObject({ who: 'Child 1 of generation 1', child: 1, evaluated: false, base: first.genes });
    s.stepStage(); // all four made
    expect(shownProgram(s.view)).toMatchObject({ child: 4, evaluated: false });
    s.stepMicro(); // evaluation entered
    expect(shownProgram(s.view)).toMatchObject({ child: 4, evaluated: false });
    s.stepMicro();
    expect(shownProgram(s.view)).toMatchObject({ child: 1, evaluated: true });
    s.stepStage();
    s.stepMicro(); // selection entered
    expect(shownProgram(s.view)).toMatchObject({ child: 4, evaluated: true });
    s.stepMicro();
    const end = shownProgram(s.view);
    expect(end.child).toBeNull();
    expect(end.genes).toEqual(s.run.snapshot(1).state.parent.genes);
    const selection = s.run.events(1).find((e) => e.stage === 'selection')!;
    if (selection.stage !== 'selection') throw new Error('no selection');
    expect(end.who).toBe(selection.accepted ? `New parent (child ${selection.chosen} of generation 1)` : 'Parent, kept in generation 1');
    s.stepGeneration();
    s.stepStage();
    s.backStage();
    expect(shownProgram(s.view).who).toMatch(/^(New parent|Parent, kept)/);
  });

  test('a picked child is shown once it exists', () => {
    const s = session();
    s.stepGeneration();
    expect(shownProgram(s.view, 2)).toMatchObject({ who: 'Child 2 of generation 1', child: 2, evaluated: true });
    s.backStage();
    s.backStage(); // end of mutation
    s.backMicro(); // three made
    expect(shownProgram(s.view, 4)).toMatchObject({ child: 3 });
    expect(shownProgram(s.view, 2)).toMatchObject({ child: 2, evaluated: false });
  });

  test('during evaluation only the scored children count as evaluated', () => {
    const s = session();
    s.stepStage(); // all four made
    s.stepMicro(); // evaluation entered
    s.stepMicro(); // child 1 scored
    expect(shownProgram(s.view, 1)).toMatchObject({ child: 1, evaluated: true });
    expect(shownProgram(s.view, 2)).toMatchObject({ child: 2, evaluated: false });
  });

  test('a kept parent is shown without marks, and the picture matches the engine', () => {
    const s = session();
    for (let g = 0; g < 60; g++) {
      s.stepGeneration();
      const shown = shownProgram(s.view);
      expect(shown.genes).toEqual(s.run.snapshot(g + 1).state.parent.genes);
      expect(shown.base).toEqual(s.run.snapshot(g).state.parent.genes);
      const graph = graphModel(cgpShape(s.run.setup), shown.genes, shown.base);
      expect(graph.nodes.map((n) => n.used)).toEqual(nodesInUse(cgpShape(s.run.setup), shown.genes));
      if (shown.who.startsWith('Parent, kept')) expect(graph.nodes.every((n) => !n.changed)).toBe(true);
    }
  });
});

describe('room for the labels in a node', () => {
  const grids: CgpSetup[] = [];
  for (let rows = 1; rows <= 5; rows++) for (let cols = 1; cols <= 10; cols++) grids.push({ task: 'full-adder', rows, cols, xor: true });

  test('the function’s name stays clear of the address above it and inside the box, on every grid', () => {
    for (const setup of grids) {
      const shape = cgpShape(setup);
      const [node] = graphModel(shape, Array(shape.length).fill(0), null).nodes;
      const middle = node!.h / 2 + node!.labelDy;
      // capitals reach about 0.36 of the size above and below the middle; the address's baseline is 13 below the top
      expect(middle - 0.36 * node!.labelSize, `${setup.rows}×${setup.cols} top`).toBeGreaterThanOrEqual(17);
      expect(middle + 0.36 * node!.labelSize, `${setup.rows}×${setup.cols} bottom`).toBeLessThanOrEqual(node!.h - 3);
    }
  });
});
