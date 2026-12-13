// A small seeded particle swarm for the mock (throwaway; nothing here is app code). Works in the browser and in node.
(function (root) {
  'use strict';

  /* ------------------------------------------------------------ random numbers (mulberry32, as the app) */
  function createRng(seed) {
    let s = seed | 0;
    return {
      next() {
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
    };
  }

  /* ------------------------------------------------------------ the landscape functions (as src/engine/landscape.ts) */
  const twoPeaks = (x, y) => 0.6 * Math.exp(-((x + 2.5) ** 2 + (y + 2.5) ** 2) / 8) + Math.exp(-((x - 3) ** 2 + (y - 3) ** 2) / 0.5);
  const FUNCTIONS = {
    'single-peak': { name: 'Single peak', goal: 'maximise', formula: 'f(x, y) = exp(−((x − 2)² + (y + 1)²) / 8)', lo: -5, hi: 5, optima: [[2, -1]], f: (x, y) => Math.exp(-((x - 2) ** 2 + (y + 1) ** 2) / 8) },
    'two-peaks': { name: 'Two peaks', goal: 'maximise', formula: 'f(x, y) = 0.6·exp(−((x + 2.5)² + (y + 2.5)²) / 8) + exp(−((x − 3)² + (y − 3)²) / 0.5)', lo: -5, hi: 5, optima: [[2.999892804, 2.999892804]], f: twoPeaks },
    rastrigin: { name: 'Rastrigin', goal: 'minimise', formula: 'f(x, y) = 20 + (x² − 10·cos 2πx) + (y² − 10·cos 2πy)', lo: -5.12, hi: 5.12, optima: [[0, 0]], f: (x, y) => 20 + (x * x - 10 * Math.cos(2 * Math.PI * x)) + (y * y - 10 * Math.cos(2 * Math.PI * y)) },
    himmelblau: {
      name: 'Himmelblau', goal: 'minimise', formula: 'f(x, y) = (x² + y − 11)² + (x + y² − 7)²', lo: -5, hi: 5,
      optima: [[3, 2], [-2.805118086952745, 3.131312518250573], [-3.779310253377747, -3.2831859912861696], [3.5844283403304917, -1.8481265269644036]],
      f: (x, y) => (x * x + y - 11) ** 2 + (x + y * y - 7) ** 2,
    },
  };
  const ranges = {};
  /** Fitness: f where f is maximised, −f where it is minimised; higher is always better. Its range over the bounds, and ε = a thousandth of it. */
  function landscape(id) {
    const info = FUNCTIONS[id];
    const fit = info.goal === 'maximise' ? info.f : (x, y) => -info.f(x, y);
    if (!ranges[id]) {
      const top = fit(...info.optima[0]);
      let low = Infinity;
      for (let i = 0; i <= 400; i++) for (let j = 0; j <= 400; j++) low = Math.min(low, fit(info.lo + ((info.hi - info.lo) * i) / 400, info.lo + ((info.hi - info.lo) * j) / 400));
      ranges[id] = { min: low, max: top };
    }
    const range = ranges[id];
    return { id, ...info, fit, range, epsilon: 1e-3 * (range.max - range.min) };
  }

  const DEFAULTS = { fn: 'two-peaks', n: 20, w: 0.7298, wEnd: 0.4, wMode: 'constant', c1: 1.49618, c2: 1.49618, topology: 'swarm', boundary: 'absorb', vmax: 0, v0: 'uniform', iterations: 100, stopAtTarget: true, seed: 1 };

  /* ------------------------------------------------------------ the swarm */
  const better = (a, b) => a > b; // strictly
  function neighbourhoodBests(pf, topology) {
    const n = pf.length;
    let swarm = 0;
    for (let i = 1; i < n; i++) if (better(pf[i], pf[swarm])) swarm = i;
    if (topology === 'swarm') return { nb: pf.map(() => swarm), swarm };
    // the ring: itself and its two neighbours by number; a tie goes to the lowest-numbered
    const nb = pf.map((_, i) => {
      const three = [...new Set([(i - 1 + n) % n, i, (i + 1) % n])].sort((a, b) => a - b);
      return three.reduce((best, k) => (better(pf[k], pf[best]) ? k : best));
    });
    return { nb, swarm };
  }

  function wAt(cfg, t) {
    if (cfg.wMode !== 'linear' || cfg.iterations <= 1) return cfg.w;
    return cfg.w + ((cfg.wEnd - cfg.w) * (t - 1)) / (cfg.iterations - 1);
  }

  /**
   * Runs the swarm. Iteration 0 places the particles; iteration t ≥ 1 has three stages:
   * move (each particle, in order), evaluate (each particle), share (the neighbourhood bests, once).
   */
  function run(options) {
    const cfg = { ...DEFAULTS, ...options };
    const land = landscape(cfg.fn);
    const { lo, hi } = land;
    const range = hi - lo;
    const rng = createRng(cfg.seed);
    const n = cfg.n;
    const inside = (v) => v >= lo && v <= hi;
    // iteration 0
    const x = [], v = [];
    for (let i = 0; i < n; i++) x.push([lo + range * rng.next(), lo + range * rng.next()]);
    for (let i = 0; i < n; i++) v.push(cfg.v0 === 'zero' ? [0, 0] : [(rng.next() - 0.5) * (range / 2), (rng.next() - 0.5) * (range / 2)]);
    const f = x.map(([a, b]) => land.fit(a, b));
    const p = x.map((pt) => [...pt]);
    const pf = [...f];
    let { nb, swarm } = neighbourhoodBests(pf, cfg.topology);
    let best = { x: [...p[swarm]], f: pf[swarm], iteration: 0, particle: swarm };
    const snap = () => ({ x: x.map((q) => [...q]), v: v.map((q) => [...q]), f: [...f], p: p.map((q) => [...q]), pf: [...pf], nb: [...nb], swarm, best: { ...best, x: [...best.x] } });
    const states = [snap()];
    const iterations = [];
    const metrics = [measure(0)];
    let stopped = null;
    if (cfg.stopAtTarget && best.f >= land.range.max - land.epsilon) stopped = { at: 0, why: 'target' };

    function measure(t) {
      const cx = x.reduce((s, q) => s + q[0], 0) / n, cy = x.reduce((s, q) => s + q[1], 0) / n;
      const evaluated = f.filter((q) => q !== null);
      return {
        t,
        best: best.f,
        mean: evaluated.length ? evaluated.reduce((s, q) => s + q, 0) / evaluated.length : null,
        meanP: pf.reduce((s, q) => s + q, 0) / n,
        spread: x.reduce((s, q) => s + Math.hypot(q[0] - cx, q[1] - cy), 0) / n,
        speed: v.reduce((s, q) => s + Math.hypot(q[0], q[1]), 0) / n,
        outside: x.filter((q) => !inside(q[0]) || !inside(q[1])).length,
      };
    }

    for (let t = 1; t <= cfg.iterations && !stopped; t++) {
      const w = wAt(cfg, t);
      const moves = [], evals = [];
      const gIndex = [...nb];
      // stage 1: move, every particle from the bests as they stood at the start of the iteration
      for (let i = 0; i < n; i++) {
        const r1 = [rng.next(), rng.next()], r2 = [rng.next(), rng.next()];
        const g = p[gIndex[i]];
        const inertia = [0, 1].map((d) => w * v[i][d]);
        const cog = [0, 1].map((d) => cfg.c1 * r1[d] * (p[i][d] - x[i][d]));
        const soc = [0, 1].map((d) => cfg.c2 * r2[d] * (g[d] - x[i][d]));
        const raw = [0, 1].map((d) => inertia[d] + cog[d] + soc[d]);
        const limit = cfg.vmax > 0 ? cfg.vmax * range : Infinity;
        const vNew = raw.map((q) => Math.max(-limit, Math.min(limit, q)));
        const limited = raw.map((q, d) => q !== vNew[d]);
        const xRaw = [0, 1].map((d) => x[i][d] + vNew[d]);
        const xNew = [...xRaw], vAfter = [...vNew];
        const walls = [null, null];
        for (let d = 0; d < 2; d++) {
          if (inside(xRaw[d]) || cfg.boundary === 'fly') continue;
          const wall = xRaw[d] < lo ? lo : hi;
          if (cfg.boundary === 'absorb') { xNew[d] = wall; vAfter[d] = 0; walls[d] = { kind: 'absorb', wall }; }
          else {
            // reflect: the overshoot comes back off the wall; an overshoot of more than the whole range stops at the far wall
            const bounced = 2 * wall - xRaw[d];
            xNew[d] = Math.max(lo, Math.min(hi, bounced));
            vAfter[d] = -vNew[d];
            walls[d] = { kind: 'reflect', wall, past: inside(bounced) ? null : 'far wall' };
          }
        }
        moves.push({ kind: 'move', i, w, x: [...x[i]], v: [...v[i]], p: [...p[i]], g: [...g], gi: gIndex[i], r1, r2, inertia, cog, soc, raw, limited, limit, vNew, xRaw, xNew, vAfter, walls });
        x[i] = xNew;
        v[i] = vAfter;
      }
      // stage 2: evaluate, and keep or replace each personal best
      for (let i = 0; i < n; i++) {
        const isIn = inside(x[i][0]) && inside(x[i][1]);
        const fit = isIn ? land.fit(x[i][0], x[i][1]) : null;
        f[i] = fit;
        const improved = fit !== null && better(fit, pf[i]);
        evals.push({ kind: 'eval', i, x: [...x[i]], fit, pOld: [...p[i]], pfOld: pf[i], improved, inside: isIn });
        if (improved) { p[i] = [...x[i]]; pf[i] = fit; }
      }
      // stage 3: share
      const before = { nb: [...nb], swarm };
      ({ nb, swarm } = neighbourhoodBests(pf, cfg.topology));
      const improvedBest = better(pf[swarm], best.f);
      if (improvedBest) best = { x: [...p[swarm]], f: pf[swarm], iteration: t, particle: swarm };
      const share = { kind: 'share', before, nb: [...nb], swarm, improvedBest, best: { ...best, x: [...best.x] } };
      iterations.push({ t, w, moves, evals, share });
      states.push(snap());
      metrics.push(measure(t));
      if (cfg.stopAtTarget && best.f >= land.range.max - land.epsilon) stopped = { at: t, why: 'target' };
    }
    if (!stopped) stopped = { at: cfg.iterations, why: 'limit' };
    return { cfg, land, states, iterations, metrics, stopped };
  }

  root.PSO = { run, landscape, FUNCTIONS, DEFAULTS, createRng, neighbourhoodBests };
  if (typeof module !== 'undefined') module.exports = root.PSO;
})(typeof window !== 'undefined' ? window : globalThis);
