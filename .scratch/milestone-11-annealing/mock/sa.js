// A small seeded simulated annealing for the mock: three problems, three acceptance rules. Nothing here is app code.
(function (root) {
  'use strict';
  const data = typeof module !== 'undefined' ? require('./data.js') : { DINO, BERLIN52 };

  /* mulberry32, as the app */
  function rng(seed) {
    let a = seed >>> 0;
    const next = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.state = () => a;
    next.restore = (s) => (a = s >>> 0);
    return next;
  }
  const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

  /* ------------------------------------------------------------------ statistics */
  const sumsOf = (p) => p.reduce((s, [x, y]) => [s[0] + x, s[1] + y, s[2] + x * x, s[3] + y * y, s[4] + x * y], [0, 0, 0, 0, 0]);
  const statsOf = (s, n) => {
    const mx = s[0] / n, my = s[1] / n;
    const vx = (s[2] - n * mx * mx) / (n - 1), vy = (s[3] - n * my * my) / (n - 1);
    return [mx, my, Math.sqrt(vx), Math.sqrt(vy), (s[4] - n * mx * my) / (n - 1) / Math.sqrt(vx * vy)];
  };
  /** "Equal to two decimal places" as the paper prints its numbers: the digits after the second are cut off. */
  const cut = (v) => Math.trunc(v * 100) / 100;

  /* ------------------------------------------------------------------ target shapes */
  const poly = (pts) => pts.slice(1).map((q, i) => [...pts[i], ...q]);
  const ring = (cx, cy, r) => poly(Array.from({ length: 49 }, (_, i) => [cx + r * Math.cos((i / 48) * 2 * Math.PI), cy + r * Math.sin((i / 48) * 2 * Math.PI)]));
  const raw = {
    circle: ['Circle', ring(50, 50, 30)],
    bullseye: ['Bullseye', [...ring(50, 50, 16), ...ring(50, 50, 38)]],
    star: ['Star', poly(Array.from({ length: 11 }, (_, i) => { const r = i % 2 ? 17 : 42, a = Math.PI / 2 + (i * Math.PI) / 5; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]; }))],
    x: ['X', [[20, 10, 80, 90], [20, 90, 80, 10]]],
    dots: ['Dots', [20, 50, 80].flatMap((x) => [20, 50, 80].map((y) => [x, y, x, y]))],
    hlines: ['Horizontal lines', [10, 30, 50, 70, 90].map((y) => [20, y, 80, y])],
    vlines: ['Vertical lines', [20, 35, 50, 65, 80].map((x) => [x, 10, x, 90])],
    highlines: ['Two horizontal lines', [[15, 30, 85, 30], [15, 70, 85, 70]]],
    widelines: ['Two vertical lines', [[30, 10, 30, 90], [70, 10, 70, 90]]],
    slantup: ['Slanted lines, up', [-1, 0, 1].map((k) => [29 - 15 * k, 29 + 15 * k, 71 - 15 * k, 71 + 15 * k])],
    slantdown: ['Slanted lines, down', [-1, 0, 1].map((k) => [29 - 15 * k, 71 - 15 * k, 71 - 15 * k, 29 - 15 * k])],
  };
  /** Points spread evenly along a shape (a dot counts as one point's worth of length). */
  function spread(segs) {
    const pts = [];
    for (const [ax, ay, bx, by] of segs) {
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay)));
      for (let i = 0; i < n; i++) pts.push([ax + ((bx - ax) * (i + 0.5)) / n, ay + ((by - ay) * (i + 0.5)) / n]);
    }
    return pts;
  }
  const shapeStats = (segs) => { const p = spread(segs); return statsOf(sumsOf(p), p.length); };
  /** Moves and stretches a shape (no turning or shearing) so that it has the data's means and standard deviations. */
  function fitShape(segs, want) {
    const have = shapeStats(segs);
    const f = (v, k) => want[k] + (have[k + 2] > 1e-9 ? ((v - have[k]) / have[k + 2]) * want[k + 2] : 0);
    return segs.map(([ax, ay, bx, by]) => [f(ax, 0), f(ay, 1), f(bx, 0), f(by, 1)]);
  }
  const segmentDistance = (px, py, s) => {
    const dx = s[2] - s[0], dy = s[3] - s[1], len = dx * dx + dy * dy;
    const t = len > 0 ? Math.max(0, Math.min(1, ((px - s[0]) * dx + (py - s[1]) * dy) / len)) : 0;
    return { d: Math.hypot(px - s[0] - t * dx, py - s[1] - t * dy), x: s[0] + t * dx, y: s[1] + t * dy };
  };
  const nearest = (x, y, segs) => {
    let best = null;
    for (const s of segs) { const c = segmentDistance(x, y, s); if (!best || c.d < best.d) best = c; }
    return best;
  };
  /** A shapeless cloud with the dinosaur's five statistics. Far-out draws are drawn again, point by point, so that it fits. */
  function cloud(seed) {
    const r = rng(seed ^ 0x5f3759df), want = statsOf(sumsOf(data.DINO), data.DINO.length), n = data.DINO.length;
    const unit = (v) => { const m = v.reduce((a, b) => a + b) / n, s = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)); return v.map((q) => (q - m) / s); };
    const near = () => { let g; do g = gauss(r); while (Math.abs(g) > 1.7); return g; };
    for (;;) {
      const x = unit(Array.from({ length: n }, near));
      let y = unit(Array.from({ length: n }, near));
      const c = x.reduce((a, v, i) => a + v * y[i], 0) / (n - 1);
      y = unit(y.map((v, i) => v - c * x[i]));
      const pts = x.map((v, i) => [want[0] + want[2] * v, want[1] + want[3] * (want[4] * v + Math.sqrt(1 - want[4] ** 2) * y[i])]).map(([a, b]) => [Math.round(a * 1e4) / 1e4, Math.round(b * 1e4) / 1e4]);
      const same = statsOf(sumsOf(pts), n).every((v, k) => cut(v) === cut(want[k]));
      if (same && pts.every(([a, b]) => a >= -8 && a <= 108 && b >= -8 && b <= 108)) return pts;
    }
  }

  /* ------------------------------------------------------------------ landscapes (as the app's) */
  const landscapes = {
    'two-peaks': { name: 'Two peaks', goal: 'maximise', lo: -5, hi: 5, f: (x, y) => 0.6 * Math.exp(-((x + 2.5) ** 2 + (y + 2.5) ** 2) / 8) + Math.exp(-((x - 3) ** 2 + (y - 3) ** 2) / 0.5) },
    rastrigin: { name: 'Rastrigin', goal: 'minimise', lo: -5.12, hi: 5.12, f: (x, y) => 20 + (x * x - 10 * Math.cos(2 * Math.PI * x)) + (y * y - 10 * Math.cos(2 * Math.PI * y)) },
    himmelblau: { name: 'Himmelblau', goal: 'minimise', lo: -5, hi: 5, f: (x, y) => (x * x + y - 11) ** 2 + (x + y * y - 7) ** 2 },
  };
  const cityDistance = (a, b) => Math.floor(Math.hypot(a[0] - b[0], a[1] - b[1]) + 0.5);
  const tourLength = (tour, c) => tour.reduce((s, city, i) => s + cityDistance(c[city], c[tour[(i + 1) % tour.length]]), 0);

  /* ------------------------------------------------------------------ defaults */
  const rules = ['metropolis', 'fixed', 'greedy'];
  /** Start and end temperature, and the cooling curve, for each problem under each rule. */
  const cooling = {
    saurus: { metropolis: { T0: 2, T1: 0.005, schedule: 'geometric' }, fixed: { T0: 0.4, T1: 0.01, schedule: 'smooth' }, greedy: { T0: 0, T1: 0, schedule: 'constant' } },
    landscape: { metropolis: { T0: 0.3, T1: 0.005, schedule: 'geometric' }, fixed: { T0: 0.4, T1: 0.01, schedule: 'smooth' }, greedy: { T0: 0, T1: 0, schedule: 'constant' } },
    tsp: { metropolis: { T0: 200, T1: 2, schedule: 'geometric' }, fixed: { T0: 0.4, T1: 0.0001, schedule: 'geometric' }, greedy: { T0: 0, T1: 0, schedule: 'constant' } },
  };
  const defaults = {
    saurus: { rule: 'fixed', blocks: 300, perBlock: 1000, seed: 1, target: 'star', start: 'dino', step: 0.1, fit: true, drawing: [] },
    landscape: { rule: 'metropolis', perBlock: 20, seed: 7, fn: 'two-peaks' },
    tsp: { rule: 'metropolis', blocks: 200, perBlock: 1000, seed: 3, move: 'inversion' },
  };
  /** Settings that depend on the function of a landscape: the step, the length and the textbook temperatures. */
  const perFunction = {
    'two-peaks': { step: 1, blocks: 100, metropolis: { T0: 0.3, T1: 0.01 } },
    rastrigin: { step: 0.3, blocks: 200, metropolis: { T0: 10, T1: 0.1 } },
    himmelblau: { step: 0.5, blocks: 100, metropolis: { T0: 20, T1: 0.1 } },
  };
  const config = (problem, over = {}) => {
    const c = { problem, ...defaults[problem], ...over };
    const f = problem === 'landscape' ? perFunction[c.fn] : null;
    const own = f ? { step: f.step, blocks: f.blocks } : {};
    return { ...c, ...own, ...cooling[problem][c.rule], ...(f && c.rule === 'metropolis' ? f.metropolis : {}), ...over };
  };
  function temperature(c, block) {
    const u = c.blocks > 1 ? Math.min(1, block / (c.blocks - 1)) : 1;
    if (c.schedule === 'constant') return c.T0;
    if (c.schedule === 'linear') return c.T0 + (c.T1 - c.T0) * u;
    if (c.schedule === 'geometric') return c.T0 * (c.T1 / c.T0) ** u;
    return c.T0 + (c.T1 - c.T0) * (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
  }
  /** The chance of taking a move that changes the cost by delta (positive is worse). */
  function chance(rule, delta, T) {
    if (rule === 'metropolis') return delta <= 0 ? 1 : T > 0 ? Math.exp(-delta / T) : 0;
    if (delta < 0) return 1;
    return rule === 'fixed' ? T : 0;
  }

  /* ------------------------------------------------------------------ the three problems */
  function problemOf(c) {
    if (c.problem === 'saurus') {
      const initial = c.start === 'cloud' ? cloud(c.seed) : data.DINO;
      const n = initial.length;
      const want = statsOf(sumsOf(initial), n);
      const drawn = c.drawing.flatMap((stroke) => (stroke.length > 1 ? poly(stroke) : [[...stroke[0], ...stroke[0]]]));
      const shape = c.target === 'drawing' ? drawn : raw[c.target][1];
      const target = shape.length === 0 ? [[want[0], want[1], want[0], want[1]]] : c.fit ? fitShape(shape, want) : shape;
      const wanted = want.map(cut);
      return {
        n, want, target, drawn: shape,
        start: () => { const d = initial.map(([x, y]) => nearest(x, y, target).d); return { points: initial.map((p) => p.slice()), sums: sumsOf(initial), d, cost: d.reduce((a, b) => a + b, 0) }; },
        copy: (s) => ({ points: s.points.map((p) => p.slice()), sums: s.sums.slice(), d: s.d.slice(), cost: s.cost }),
        propose(s, r) {
          for (;;) {
            const i = Math.floor(r() * n), from = s.points[i];
            const to = [from[0] + c.step * gauss(r), from[1] + c.step * gauss(r)];
            // the points stay inside the picture, which reaches a little beyond 0 to 100 so that fitted shapes fit
            if (to[0] < -8 || to[0] > 108 || to[1] < -8 || to[1] > 108) continue;
            const dist = nearest(to[0], to[1], target).d;
            return { i, from: from.slice(), to, dFrom: s.d[i], dTo: dist, delta: dist - s.d[i] };
          }
        },
        /** The statistics the data would have after the move, and which of the five would change. */
        check(s, m) {
          const [x, y] = m.to, [ox, oy] = m.from, q = s.sums;
          const sums = [q[0] + x - ox, q[1] + y - oy, q[2] + x * x - ox * ox, q[3] + y * y - oy * oy, q[4] + x * y - ox * oy];
          const stats = statsOf(sums, n);
          const broken = stats.map((v, k) => cut(v) !== wanted[k]);
          return { sums, stats, broken, ok: !broken.some(Boolean) };
        },
        apply(s, m) { s.points[m.i] = m.to.slice(); s.sums = m.check.sums; s.d[m.i] = m.dTo; s.cost += m.delta; },
        stats: (s) => statsOf(s.sums, n),
      };
    }
    if (c.problem === 'landscape') {
      const L = landscapes[c.fn];
      const cost = (x, y) => (L.goal === 'maximise' ? -L.f(x, y) : L.f(x, y));
      const clip = (v) => Math.min(L.hi, Math.max(L.lo, v));
      return {
        L, cost,
        start: (r) => { const at = [L.lo + r() * (L.hi - L.lo), L.lo + r() * (L.hi - L.lo)]; return { at, cost: cost(...at) }; },
        copy: (s) => ({ at: s.at.slice(), cost: s.cost }),
        propose(s, r) {
          const to = [clip(s.at[0] + c.step * gauss(r)), clip(s.at[1] + c.step * gauss(r))];
          return { from: s.at.slice(), to, delta: cost(...to) - s.cost };
        },
        apply(s, m) { s.at = m.to.slice(); s.cost = cost(...m.to); },
      };
    }
    const cities = data.BERLIN52, n = cities.length;
    return {
      cities, n,
      start: (r) => { const tour = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [tour[i], tour[j]] = [tour[j], tour[i]]; } return { tour, cost: tourLength(tour, cities) }; },
      copy: (s) => ({ tour: s.tour.slice(), cost: s.cost }),
      propose(s, r) {
        let i, j;
        do { i = Math.floor(r() * n); j = Math.floor(r() * n); } while (i === j || Math.abs(i - j) === n - 1);
        if (i > j) [i, j] = [j, i];
        const next = s.tour.slice();
        if (c.move === 'swap') [next[i], next[j]] = [next[j], next[i]];
        else if (c.move === 'insertion') { const [v] = next.splice(j, 1); next.splice(i, 0, v); }
        else next.splice(i, j - i + 1, ...next.slice(i, j + 1).reverse());
        const edges = (t) => new Set(t.map((a, k) => { const b = t[(k + 1) % n]; return a < b ? `${a}-${b}` : `${b}-${a}`; }));
        const had = edges(s.tour), has = edges(next);
        const cost = tourLength(next, cities);
        return { i, j, next, delta: cost - s.cost, removed: [...had].filter((e) => !has.has(e)), added: [...has].filter((e) => !had.has(e)) };
      },
      apply(s, m) { s.tour = m.next.slice(); s.cost += m.delta; },
    };
  }

  /* ------------------------------------------------------------------ the run */
  function createRun(c) {
    const P = problemOf(c), r = rng(c.seed);
    const first = P.start(r);
    const empty = () => ({ better: 0, worse: 0, refused: 0, stats: 0 });
    // the state at the start of every block, so that any move can be reached again by playing one block
    const blocks = [{ state: P.copy(first), rng: r.state(), best: first.cost, bestState: P.copy(first), counts: empty() }];
    function move(s, T) {
      const m = P.propose(s, r);
      m.T = T;
      m.p = chance(c.rule, m.delta, T);
      m.u = m.p > 0 && m.p < 1 ? r() : null;
      m.passed = m.p >= 1 || (m.u !== null && m.u < m.p);
      if (m.passed && P.check) m.check = P.check(s, m);
      m.outcome = !m.passed ? 'refused' : m.check && !m.check.ok ? 'stats' : m.delta > 0 ? 'worse' : 'better';
      return m;
    }
    const taken = (m) => m.outcome === 'better' || m.outcome === 'worse';
    function playBlock(k) {
      const b = blocks[k], s = P.copy(b.state), counts = empty(), T = temperature(c, k);
      r.restore(b.rng);
      let best = b.best, bestState = b.bestState;
      const path = [];
      for (let i = 0; i < c.perBlock; i++) {
        const m = move(s, T);
        counts[m.outcome]++;
        if (taken(m)) { P.apply(s, m); if (s.at) path.push(s.at.slice()); if (s.cost < best) { best = s.cost; bestState = P.copy(s); } }
      }
      blocks[k + 1] = { state: s, rng: r.state(), best, bestState, counts, path };
    }
    /** The run as it stands after `done` moves of block k, with the next move proposed if asked for. */
    let memo = null;
    function at(k, done, withNext) {
      while (blocks.length <= k) playBlock(blocks.length - 1);
      const b = blocks[k], T = temperature(c, k);
      if (!memo || memo.k !== k || memo.done > done) memo = { k, done: 0, state: P.copy(b.state), rng: b.rng, counts: empty(), last: null, best: b.best, bestState: b.bestState };
      r.restore(memo.rng);
      while (memo.done < done) {
        const m = move(memo.state, T);
        memo.counts[m.outcome]++;
        if (taken(m)) { P.apply(memo.state, m); if (memo.state.cost < memo.best) { memo.best = memo.state.cost; memo.bestState = P.copy(memo.state); } }
        memo.last = m;
        memo.done++;
      }
      memo.rng = r.state();
      const next = withNext ? move(memo.state, T) : null;
      return { T, state: memo.state, last: memo.last, next, counts: memo.counts, best: memo.best, bestState: memo.bestState };
    }
    return {
      config: c, problem: P,
      temperature: (k) => temperature(c, k),
      at,
      block: (k) => { while (blocks.length <= k) playBlock(blocks.length - 1); return blocks[k]; },
      played: () => blocks.length - 1,
    };
  }

  const api = { createRun, config, cooling, defaults, rules, shapes: raw, landscapes, chance, statsOf, sumsOf, cut, nearest, fitShape, shapeStats, tourLength, DINO: data.DINO, BERLIN52: data.BERLIN52 };
  if (typeof module !== 'undefined') module.exports = api; else root.SA = api;
})(typeof window !== 'undefined' ? window : globalThis);
