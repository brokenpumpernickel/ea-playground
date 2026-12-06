// Throwaway mini CGP for the milestone 10 mock (not app code). Plain script: sets globalThis.CGP.
(function () {
  'use strict';

  // mulberry32, as the app's src/run/rng.ts
  const rngOf = (seed) => {
    let s = seed | 0;
    return () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const funcs = {
    add: { sym: '+', f: (a, b) => a + b },
    sub: { sym: '−', f: (a, b) => a - b },
    mul: { sym: '×', f: (a, b) => a * b },
    div: { sym: '÷', f: (a, b) => (Math.abs(b) < 1e-6 ? 1 : a / b) }, // protected division
    and: { sym: 'AND', f: (a, b) => a & b },
    or: { sym: 'OR', f: (a, b) => a | b },
    nand: { sym: 'NAND', f: (a, b) => 1 - (a & b) },
    nor: { sym: 'NOR', f: (a, b) => 1 - (a | b) },
    xor: { sym: 'XOR', f: (a, b) => a ^ b },
  };

  const xs = Array.from({ length: 21 }, (_, i) => (i - 10) / 10);
  const bitRows = (n) => Array.from({ length: 1 << n }, (_, r) => Array.from({ length: n }, (_, k) => (r >> (n - 1 - k)) & 1));

  const curve = (id, name, t) => ({
    id, name, kind: 'curve', inputs: ['x', '1'], outputs: ['y'], funcs: ['add', 'sub', 'mul', 'div'],
    cases: xs.map((x) => [x, 1]), targets: xs.map((x) => [t(x)]), target: t,
  });
  const circuit = (id, name, n, outputs, t) => ({
    id, name, kind: 'circuit', inputs: ['a', 'b', 'c'].slice(0, n), outputs, funcs: ['and', 'or', 'xor', 'nand', 'nor'],
    cases: bitRows(n), targets: bitRows(n).map(t),
  });

  const tasks = {
    quadratic: curve('quadratic', 'x² + x', (x) => x * x + x),
    quartic: curve('quartic', 'x⁴ + x³ + x² + x', (x) => x ** 4 + x ** 3 + x ** 2 + x),
    sextic: curve('sextic', 'x⁶ − 2x⁴ + x²', (x) => x ** 6 - 2 * x ** 4 + x ** 2),
    halfadder: circuit('halfadder', 'Half adder', 2, ['sum', 'carry'], ([a, b]) => [a ^ b, a & b]),
    parity: circuit('parity', '3-bit even parity', 3, ['even'], ([a, b, c]) => [1 - (a ^ b ^ c)]),
    fulladder: circuit('fulladder', 'Full adder', 3, ['sum', 'carry'], ([a, b, c]) => [a ^ b ^ c, (a & b) | (a & c) | (b & c)]),
  };

  const pick = (rnd, k) => Math.floor(rnd() * k);

  // A genome: nodes in column order (index = column * rows + row), each { f, a, b }, and one address per output.
  // Addresses: 0 .. inputs-1 are the program inputs, then one per node.
  function randomGenome(task, rows, cols, rnd) {
    const ni = task.inputs.length;
    const nodes = [];
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) nodes.push({ f: pick(rnd, task.funcs.length), a: pick(rnd, ni + c * rows), b: pick(rnd, ni + c * rows) });
    }
    const outs = task.outputs.map(() => pick(rnd, ni + rows * cols));
    return { rows, cols, nodes, outs };
  }

  function activeNodes(task, g) {
    const ni = task.inputs.length;
    const used = new Set();
    const stack = [...g.outs];
    while (stack.length) {
      const address = stack.pop();
      const n = address - ni;
      if (n < 0 || used.has(n)) continue;
      used.add(n);
      stack.push(g.nodes[n].a, g.nodes[n].b);
    }
    return used;
  }

  function outputsOf(task, g) {
    const ni = task.inputs.length;
    const used = [...activeNodes(task, g)].sort((p, q) => p - q);
    return task.cases.map((input) => {
      const v = input.slice();
      for (const n of used) {
        const node = g.nodes[n];
        v[ni + n] = funcs[task.funcs[node.f]].f(v[node.a], v[node.b]);
      }
      return g.outs.map((address) => v[address]);
    });
  }

  // error: lower is better. Curves: sum of |y - target| over the samples. Circuits: wrong output bits.
  function score(task, g) {
    const out = outputsOf(task, g);
    let error = 0;
    let worst = 0;
    out.forEach((row, i) => row.forEach((y, k) => {
      const d = Math.abs(y - task.targets[i][k]);
      error += d;
      worst = Math.max(worst, d);
    }));
    return { error, solved: task.kind === 'curve' ? worst <= 0.01 : error === 0, out };
  }

  // Point mutation: every gene independently with probability p gets a different valid value.
  function mutate(task, g, p, rnd) {
    const ni = task.inputs.length;
    const child = { rows: g.rows, cols: g.cols, nodes: g.nodes.map((n) => ({ ...n })), outs: g.outs.slice() };
    const changes = [];
    const gene = (current, valid, apply, where) => {
      if (!(rnd() < p) || valid < 2) return;
      let value = pick(rnd, valid - 1);
      if (value >= current) value++;
      apply(value);
      changes.push({ ...where, from: current, to: value });
    };
    child.nodes.forEach((node, n) => {
      const earlier = ni + Math.floor(n / g.rows) * g.rows;
      gene(node.f, task.funcs.length, (v) => (node.f = v), { node: n, gene: 'f' });
      gene(node.a, earlier, (v) => (node.a = v), { node: n, gene: 'a' });
      gene(node.b, earlier, (v) => (node.b = v), { node: n, gene: 'b' });
    });
    child.outs.forEach((address, k) => gene(address, ni + g.nodes.length, (v) => (child.outs[k] = v), { out: k, gene: 'out' }));
    return { genome: child, changes };
  }

  const programKey = (task, g) => JSON.stringify([[...activeNodes(task, g)].sort((p, q) => p - q).map((n) => [n, g.nodes[n].f, g.nodes[n].a, g.nodes[n].b]), g.outs]);
  const same = (a, b) => Math.abs(a - b) < 1e-9;

  // A whole run of the (1 + λ) strategy. gens[0] is the initial parent; gens[g] holds its children and the parent after it.
  function evolve({ task, rows, cols, lambda, p, neutral, seed, limit, noXor }) {
    const t = noXor && tasks[task].kind === 'circuit' ? { ...tasks[task], funcs: tasks[task].funcs.filter((f) => f !== 'xor') } : tasks[task];
    const rnd = rngOf(seed);
    let parent = randomGenome(t, rows, cols, rnd);
    let parentScore = score(t, parent);
    const gens = [{ parent, score: parentScore, children: [], chosen: null, accepted: false }];
    for (let g = 1; g <= limit && !parentScore.solved; g++) {
      const parentKey = programKey(t, parent);
      const children = Array.from({ length: lambda }, () => {
        const { genome, changes } = mutate(t, parent, p, rnd);
        const s = score(t, genome);
        const kind = programKey(t, genome) === parentKey ? 'silent' : same(s.error, parentScore.error) ? 'equal' : s.error < parentScore.error ? 'better' : 'worse';
        return { genome, changes, score: s, kind };
      });
      const best = Math.min(...children.map((c) => c.score.error));
      const tied = children.map((c, k) => k).filter((k) => same(children[k].score.error, best));
      const chosen = tied.length > 1 ? tied[pick(rnd, tied.length)] : tied[0];
      const accepted = children[chosen].score.error < parentScore.error - 1e-9 || (neutral && same(best, parentScore.error));
      if (accepted) {
        parent = children[chosen].genome;
        parentScore = children[chosen].score;
      }
      gens.push({ parent, score: parentScore, children, chosen, accepted, tied: tied.length });
    }
    return { task: t, gens };
  }

  globalThis.CGP = { tasks, funcs, activeNodes, outputsOf, score, evolve, xs };
})();
