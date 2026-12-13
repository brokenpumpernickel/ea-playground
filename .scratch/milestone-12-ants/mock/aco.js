// A small seeded ant colony for the mock (throwaway; nothing here is app code). Works in the browser and in node.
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

  /* ------------------------------------------------------------ maps (TSPLIB distance rules, as src/engine/tsp.ts) */
  const nint = (x) => Math.floor(x + 0.5);
  const geoRad = (x) => { const d = Math.trunc(x); return (3.141592 * (d + (5 * (x - d)) / 3)) / 180; };
  const geoDeg = (x) => { const d = Math.trunc(x); return d + (5 * (x - d)) / 3; };
  function distance(rule, a, b) {
    if (rule === 'EUC_2D') return nint(Math.hypot(a[0] - b[0], a[1] - b[1]));
    if (rule === 'ATT') { const r = Math.sqrt(((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) / 10); const t = nint(r); return t < r ? t + 1 : t; }
    const la = geoRad(a[0]), lo = geoRad(a[1]), lb = geoRad(b[0]), mb = geoRad(b[1]);
    const q1 = Math.cos(lo - mb), q2 = Math.cos(la - lb), q3 = Math.cos(la + lb);
    return Math.trunc(6378.388 * Math.acos(0.5 * ((1 + q1) * q2 - (1 - q1) * q3)) + 1);
  }

  function tspProblem(mapId) {
    const map = root.MAPS.find((m) => m.id === mapId);
    const n = map.coordinates.length;
    const d = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) d[i * n + j] = i === j ? 0 : distance(map.rule, map.coordinates[i], map.coordinates[j]);
    const places = map.rule === 'GEO' ? map.coordinates.map((c) => [geoDeg(c[1]), geoDeg(c[0])]) : map.coordinates.map((c) => [c[0], -c[1]]);
    const length = (tour) => { let t = 0; for (let k = 0; k < tour.length; k++) t += d[tour[k] * n + tour[(k + 1) % tour.length]]; return t; };
    // the best nearest-neighbour tour over every start (milestone 8)
    let nn = null;
    for (let start = 0; start < n; start++) {
      const tour = [start], seen = new Set(tour);
      while (tour.length < n) {
        const from = tour[tour.length - 1];
        let next = -1, best = Infinity;
        for (let c = 0; c < n; c++) if (!seen.has(c) && d[from * n + c] < best) { best = d[from * n + c]; next = c; }
        tour.push(next); seen.add(next);
      }
      const L = length(tour);
      if (!nn || L < nn.length) nn = { tour, length: L };
    }
    return { kind: 'tsp', id: mapId, n, d, places, length, nn, optimum: map.optimum, rule: map.rule };
  }

  /* ------------------------------------------------------------ functions on a grid of values */
  const functions = {
    'two-peaks': { name: 'Two peaks', goal: 'maximise', lo: -5, hi: 5, f: (x, y) => 0.6 * Math.exp(-((x + 2.5) ** 2 + (y + 2.5) ** 2) / 8) + Math.exp(-((x - 3) ** 2 + (y - 3) ** 2) / 0.5) },
    rastrigin: { name: 'Rastrigin', goal: 'minimise', lo: -5.12, hi: 5.12, f: (x, y) => 20 + (x * x - 10 * Math.cos(2 * Math.PI * x)) + (y * y - 10 * Math.cos(2 * Math.PI * y)) },
    himmelblau: { name: 'Himmelblau', goal: 'minimise', lo: -5, hi: 5, f: (x, y) => (x * x + y - 11) ** 2 + (x + y * y - 7) ** 2 },
  };

  function gridProblem(fnId, N) {
    const fn = functions[fnId];
    const values = Array.from({ length: N }, (_, i) => fn.lo + ((fn.hi - fn.lo) * i) / (N - 1));
    const fit = new Float64Array(N * N); // [i (x) * N + j (y)], fitness: f or −f
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const f = fn.f(values[i], values[j]);
      const F = fn.goal === 'maximise' ? f : -f;
      fit[i * N + j] = F;
      lo = Math.min(lo, F); hi = Math.max(hi, F);
    }
    const q = (i, j) => (fit[i * N + j] - lo) / (hi - lo);
    return { kind: 'grid', id: fnId, fn, N, values, fit, lowest: lo, highest: hi, q };
  }

  /* ------------------------------------------------------------ configuration */
  const ruleNames = { all: 'All ants', elitist: 'Elitist', rank: 'n best, ranked', ib: 'Iteration best', bs: 'Best so far' };

  function config(example, over) {
    const o = over || {};
    if (example === 'tsp') {
      const map = o.map || 'burma14';
      const p = tspProblem(map);
      const ants = o.ants ?? p.n;
      return { example, map, ants, alpha: o.alpha ?? 1, beta: o.beta ?? 2, rho: o.rho ?? 0.5, Q: 1, tau0: o.tau0 ?? ants / p.nn.length, rule: o.rule || 'all', e: o.e ?? p.n, nBest: o.nBest ?? 6, mmas: !!o.mmas, iterations: o.iterations ?? (p.n > 30 ? 200 : 100), seed: o.seed ?? 1, stopAtOptimum: o.stopAtOptimum ?? false };
    }
    return { example, fn: o.fn || 'two-peaks', N: o.N ?? 41, ants: o.ants ?? 20, alpha: o.alpha ?? 1, beta: 0, rho: o.rho ?? 0.1, Q: 1, tau0: o.tau0 ?? 1, rule: o.rule || 'all', e: o.e ?? 5, nBest: o.nBest ?? 6, mmas: !!o.mmas, iterations: o.iterations ?? 50, seed: o.seed ?? 1, stopAtOptimum: o.stopAtOptimum ?? false };
  }

  /* ------------------------------------------------------------ the run */
  /** Picks a candidate in proportion to its weight with the draw u: the first whose share the cumulated sum passes. */
  function pick(weights, u) {
    let total = 0;
    for (const w of weights) total += w;
    let acc = 0;
    for (let k = 0; k < weights.length; k++) { acc += weights[k] / total; if (u < acc) return k; }
    return weights.length - 1;
  }

  /** The weights an ant gives the candidates of a choice, from the pheromone at the start of the iteration. */
  function choiceWeights(problem, cfg, tau, partial) {
    if (problem.kind === 'tsp') {
      const n = problem.n, from = partial[partial.length - 1], seen = new Set(partial);
      const candidates = [];
      for (let c = 0; c < n; c++) if (!seen.has(c)) candidates.push(c);
      const t = candidates.map((c) => tau[from * n + c]);
      const eta = candidates.map((c) => 1 / problem.d[from * n + c]);
      const w = candidates.map((_, k) => t[k] ** cfg.alpha * eta[k] ** cfg.beta);
      return { candidates, tau: t, eta, weights: w, from };
    }
    const row = partial.length; // 0: choosing x, 1: choosing y
    const N = problem.N;
    const candidates = Array.from({ length: N }, (_, i) => i);
    const t = candidates.map((i) => tau[row * N + i]);
    return { candidates, tau: t, eta: null, weights: t.map((v) => v ** cfg.alpha), row };
  }

  const better = (problem, a, b) => (problem.kind === 'tsp' ? a.value < b.value : a.value > b.value);

  function lambdaBranching(problem, tau) {
    const rows = [];
    if (problem.kind === 'tsp') {
      const n = problem.n;
      for (let i = 0; i < n; i++) rows.push(Array.from({ length: n - 1 }, (_, k) => tau[i * n + (k < i ? k : k + 1)]));
    } else {
      const N = problem.N;
      rows.push(Array.from(tau.subarray(0, N)), Array.from(tau.subarray(N)));
    }
    let sum = 0;
    for (const r of rows) {
      const lo = Math.min(...r), hi = Math.max(...r), at = lo + 0.05 * (hi - lo);
      sum += r.filter((v) => v >= at - 1e-15).length;
    }
    return sum / rows.length;
  }

  function addDeposit(problem, tau, solution, amount) {
    if (problem.kind === 'tsp') {
      const n = problem.n, t = solution.path;
      for (let k = 0; k < t.length; k++) { const a = t[k], b = t[(k + 1) % t.length]; tau[a * n + b] += amount; tau[b * n + a] += amount; }
    } else {
      tau[solution.path[0]] += amount;
      tau[problem.N + solution.path[1]] += amount;
    }
  }

  function createRun(cfg) {
    const problem = cfg.example === 'tsp' ? tspProblem(cfg.map) : gridProblem(cfg.fn, cfg.N);
    const rng = createRng(cfg.seed);
    const size = problem.kind === 'tsp' ? problem.n * problem.n : 2 * problem.N;
    let tau = new Float64Array(size).fill(cfg.tau0);
    if (problem.kind === 'tsp') for (let i = 0; i < problem.n; i++) tau[i * problem.n + i] = 0;
    const steps = problem.kind === 'tsp' ? problem.n - 1 : 2;
    // reached: the TSPLIB optimum exactly; on the grid within ε, a thousandth of the fitness range (the app's tolerance)
    const reached = (v) => (problem.kind === 'tsp' ? v === problem.optimum : v >= 1 - 0.001);
    const iterations = [];
    let bestSoFar = null;
    const lambda0 = lambdaBranching(problem, tau);

    for (let k = 1; k <= cfg.iterations; k++) {
      const start = tau;
      const ants = [];
      for (let a = 0; a < cfg.ants; a++) {
        const path = problem.kind === 'tsp' ? [a % problem.n] : [];
        const draws = [];
        for (let c = 0; c < steps; c++) {
          const w = choiceWeights(problem, cfg, start, path);
          if (w.candidates.length === 1) { draws.push(null); path.push(w.candidates[0]); continue; }
          const u = rng.next();
          draws.push(u);
          path.push(w.candidates[pick(w.weights, u)]);
        }
        const value = problem.kind === 'tsp' ? problem.length(path) : problem.q(path[0], path[1]);
        ants.push({ ant: a + 1, path, draws, value });
      }
      const ranked = [...ants].sort((x, y) => (better(problem, x, y) ? -1 : better(problem, y, x) ? 1 : x.ant - y.ant));
      const ibest = ranked[0];
      if (!bestSoFar || better(problem, ibest, bestSoFar)) bestSoFar = { ...ibest, iteration: k };
      const evap = start.map((v) => v * (1 - cfg.rho));
      const unit = (s) => (problem.kind === 'tsp' ? cfg.Q / s.value : cfg.Q * s.value);
      const bsf = { who: 'best so far', ant: bestSoFar.ant, iteration: bestSoFar.iteration, path: bestSoFar.path, value: bestSoFar.value };
      let deposits;
      if (cfg.rule === 'all' || cfg.rule === 'elitist') deposits = ants.map((s) => ({ who: `ant ${s.ant}`, ...s, weight: 1 }));
      if (cfg.rule === 'elitist') deposits.push({ ...bsf, weight: cfg.e });
      if (cfg.rule === 'rank') deposits = [{ ...bsf, weight: cfg.nBest + 1 }, ...ranked.slice(0, cfg.nBest).map((s, r) => ({ who: `ant ${s.ant}`, ...s, rank: r + 1, weight: cfg.nBest - r }))];
      if (cfg.rule === 'ib') deposits = [{ who: `ant ${ibest.ant}`, ...ibest, rank: 1, weight: 1 }];
      if (cfg.rule === 'bs') deposits = [{ ...bsf, weight: 1 }];
      for (const dep of deposits) dep.amount = dep.weight * unit(dep);
      const end = Float64Array.from(evap);
      for (const dep of deposits) addDeposit(problem, end, dep, dep.amount);
      let clamp = null;
      if (cfg.mmas) {
        const hi = problem.kind === 'tsp' ? cfg.Q / (cfg.rho * bestSoFar.value) : (cfg.Q * bestSoFar.value) / cfg.rho;
        const lo = hi / (2 * (problem.kind === 'tsp' ? problem.n : problem.N));
        const before = Float64Array.from(end);
        let raised = 0, lowered = 0;
        for (let x = 0; x < end.length; x++) {
          if (problem.kind === 'tsp' && x % (problem.n + 1) === 0) continue;
          if (end[x] < lo) { end[x] = lo; raised++; } else if (end[x] > hi) { end[x] = hi; lowered++; }
        }
        clamp = { lo, hi, raised, lowered, before };
      }
      tau = end;
      const values = ants.map((s) => s.value);
      iterations.push({
        k, start, ants, ranked, evap, deposits, clamp, end,
        best: bestSoFar, ibest: ibest.value, mean: values.reduce((s, v) => s + v, 0) / values.length,
        lambda: lambdaBranching(problem, end),
      });
      if (cfg.stopAtOptimum && reached(bestSoFar.value)) break;
    }
    return { cfg, problem, iterations, steps, lambda0, reached, tau0: cfg.tau0 };
  }

  /** The pheromone after the first `count` deposits of an iteration (before any clamp). */
  function afterDeposits(run, it, count) {
    const t = Float64Array.from(it.evap);
    for (let d = 0; d < count; d++) addDeposit(run.problem, t, it.deposits[d], it.deposits[d].amount);
    return t;
  }

  root.ACO = { createRng, config, createRun, choiceWeights, afterDeposits, lambdaBranching, functions, ruleNames, tspProblem, gridProblem };
})(typeof window !== 'undefined' ? window : globalThis);
