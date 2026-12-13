// The mock's screen. A run is followed by a cursor { k, f }: iteration k, f of its frames done.
// Frames of an iteration: one per choice of every ant, then evaporation, then one per deposit, then the clamp (MAX–MIN on).
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const num = (v, d = 0) => v.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
  const sig = (v) => (v === 0 ? '0' : Math.abs(v) >= 100 ? num(v, 0) : Math.abs(v) >= 1 ? num(v, 2) : Math.abs(v) >= 0.0001 ? v.toPrecision(3) : power(v));
  const sup = (t) => String(t).replace(/-/g, '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
  const power = (v) => { const [m, e] = v.toExponential(2).split('e'); return `${m} × 10${sup(Number(e))}`; };
  const pct = (p) => (p < 0.001 ? '<0.001' : p.toFixed(3));
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  const ui = { example: 'tsp', over: { tsp: {}, grid: {} }, playing: null, hover: null, overlay: false };
  let run, cur;

  /* ---------------------------------------------------------------- frames and the cursor */
  const buildFrames = () => run.cfg.ants * run.steps;
  const frames = (k) => { const it = run.iterations[k - 1]; return buildFrames() + 1 + it.deposits.length + (it.clamp ? 1 : 0); };
  const K = () => run.iterations.length;
  function frameAt(k, f) {
    const it = run.iterations[k - 1], B = buildFrames();
    if (f === 0) return { kind: 'start' };
    if (f <= B) return { kind: 'choice', ant: Math.floor((f - 1) / run.steps), c: (f - 1) % run.steps };
    if (f === B + 1) return { kind: 'evap' };
    if (f <= B + 1 + it.deposits.length) return { kind: 'deposit', d: f - B - 2 };
    return { kind: 'clamp' };
  }
  function restart() {
    stop();
    run = ACO.createRun(ACO.config(ui.example, ui.over[ui.example]));
    cur = { k: 1, f: 0 };
    ui.hover = null;
    syncControls();
    render();
  }
  function step() {
    if (cur.f < frames(cur.k)) cur.f++;
    else if (cur.k < K()) { cur.k++; cur.f = 1; } else return false;
    return true;
  }
  function back() {
    if (cur.f > 1 || (cur.k === 1 && cur.f === 1)) cur.f--;
    else if (cur.k > 1) { cur.k--; cur.f = frames(cur.k); }
  }
  /** To the end of this ant's tour, or of the next stage. */
  function stepAnt() {
    const B = buildFrames();
    if (cur.f === frames(cur.k)) { if (cur.k === K()) return false; cur.k++; cur.f = 0; }
    if (cur.f < B) { cur.f = (Math.floor(cur.f / run.steps) + 1) * run.steps; return true; }
    if (cur.f === B) { cur.f = B + 1; return true; }
    cur.f = frames(cur.k);
    return true;
  }
  function stepIter() {
    if (cur.f < frames(cur.k)) cur.f = frames(cur.k);
    else if (cur.k < K()) { cur.k++; cur.f = frames(cur.k); } else return false;
    return true;
  }
  const jump = (k) => { stop(); cur = { k, f: frames(k) }; render(); };

  /** The pheromone as it stands at the cursor. */
  function tauNow() {
    const it = run.iterations[cur.k - 1], fr = frameAt(cur.k, cur.f);
    if (fr.kind === 'start' || fr.kind === 'choice') return it.start;
    if (fr.kind === 'evap') return it.evap;
    if (fr.kind === 'deposit') return ACO.afterDeposits(run, it, fr.d + 1);
    return it.end;
  }
  /** One colour scale per iteration: its largest value, at the start or after the deposits, so that evaporation visibly fades and a deposit visibly brightens. */
  function scaleOf(it) {
    let m = 0;
    const pre = it.clamp ? it.clamp.before : it.end;
    for (let x = 0; x < it.start.length; x++) m = Math.max(m, it.start[x], pre[x]);
    return m;
  }
  /** The ants' paths at the cursor: complete ones, and the one being built so far. */
  function antsNow() {
    const it = run.iterations[cur.k - 1], fr = frameAt(cur.k, cur.f);
    if (fr.kind === 'start') return { done: [], current: null };
    if (fr.kind !== 'choice') return { done: it.ants, current: null };
    const a = it.ants[fr.ant];
    const first = run.problem.kind === 'tsp' ? 1 : 0;
    return { done: it.ants.slice(0, fr.ant), current: { ...a, partial: a.path.slice(0, first + fr.c + 1) } };
  }
  /** The order of the matrix's rows and columns: the best tour so far at the start of the iteration (the nearest-neighbour tour before any), from city 1. */
  function order() {
    const p = run.problem;
    const prev = cur.k > 1 ? run.iterations[cur.k - 2].best.path : p.nn.tour;
    const s = prev.indexOf(0);
    let t = [...prev.slice(s), ...prev.slice(0, s)];
    if (t[1] > t[t.length - 1]) t = [t[0], ...t.slice(1).reverse()];
    return t;
  }

  /* ---------------------------------------------------------------- drawing helpers */
  const svg = (tag, attrs, inner = '') => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}>${inner}</${tag}>`;
  function pherColour(r) {
    const css = getComputedStyle(document.documentElement);
    const p = css.getPropertyValue('--pher').split(',').map(Number);
    const dark = document.documentElement.dataset.theme === 'dark';
    const base = dark ? [27, 33, 66] : [246, 244, 255];
    const deep = dark ? [235, 228, 255] : [40, 16, 120];
    // light → the pheromone hue → deep, one hue light to dark
    const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
    const c = r < 0.6 ? mix(base, p, r / 0.6) : mix(p, deep, (r - 0.6) / 0.4);
    return `rgb(${c.join(',')})`;
  }
  function fitColour(t) {
    // a viridis-like ramp for the landscape (higher fitness is brighter)
    const stops = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
    const x = Math.max(0, Math.min(1, t)) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)), f = x - i;
    return `rgb(${stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * f)).join(',')})`;
  }

  /* ---------------------------------------------------------------- render */
  function render() {
    const it = run.iterations[cur.k - 1], fr = frameAt(cur.k, cur.f), p = run.problem;
    $('canvas').dataset.example = ui.example;
    $('subtitle').textContent = p.kind === 'tsp' ? `${p.id} · ${p.n} cities · ${run.cfg.ants} ants · ${ACO.ruleNames[run.cfg.rule]}${run.cfg.mmas ? ' + MAX–MIN' : ''}` : `${p.fn.name} · ${p.N} values per variable · ${run.cfg.ants} ants · ${ACO.ruleNames[run.cfg.rule]}${run.cfg.mmas ? ' + MAX–MIN' : ''}`;
    const stage = fr.kind === 'start' || fr.kind === 'choice' ? 0 : fr.kind === 'evap' ? 1 : 2;
    [...$('ribbon').children].forEach((li, i) => { li.className = i === stage && fr.kind !== 'start' ? 'cur' : i < stage ? 'done' : ''; });
    $('gentitle').textContent = `Iteration ${cur.k} of ${run.cfg.iterations}`;
    const bestBefore = cur.f === frames(cur.k) ? it.best : cur.k > 1 ? run.iterations[cur.k - 2].best : null;
    $('genline').textContent = bestBefore ? `best so far ${fmtValue(bestBefore.value)} · ${frameName(fr)}` : frameName(fr);
    if (p.kind === 'tsp') { renderMap(it, fr); renderMatrix(it, fr); } else { renderGrid(it, fr); renderRows(it, fr); }
    renderStep(it, fr);
    renderTime();
    $('play').textContent = ui.playing ? '❚❚ Pause' : '▶ Run';
    $('play').insertAdjacentHTML('beforeend', ' <kbd>Space</kbd>');
  }
  const fmtValue = (v) => (run.problem.kind === 'tsp' ? num(v) : `q = ${v.toFixed(3)}`);
  function frameName(fr) {
    if (fr.kind === 'start') return `${run.cfg.ants} ants about to set out`;
    if (fr.kind === 'choice') return `ant ${fr.ant + 1}, choice ${fr.c + 1} of ${run.steps}`;
    if (fr.kind === 'evap') return 'evaporation';
    if (fr.kind === 'deposit') return `deposit ${fr.d + 1} of ${run.iterations[cur.k - 1].deposits.length}`;
    return 'held between the bounds';
  }

  /* ----- the map with pheromone (TSP) */
  function mapGeometry() {
    const pl = run.problem.places;
    const xs = pl.map((q) => q[0]), ys = pl.map((q) => q[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const s = Math.min(580 / (x1 - x0), 500 / (y1 - y0));
    const ox = (636 - s * (x1 - x0)) / 2, oy = (560 - s * (y1 - y0)) / 2;
    return pl.map((q) => [ox + (q[0] - x0) * s, 560 - (oy + (q[1] - y0) * s)]);
  }
  function renderMap(it, fr) {
    const p = run.problem, n = p.n, at = mapGeometry(), tau = tauNow(), scale = scaleOf(it);
    let edges = '', hits = '';
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const r = tau[i * n + j] / scale;
      const hot = ui.hover && ((ui.hover[0] === i && ui.hover[1] === j) || (ui.hover[0] === j && ui.hover[1] === i));
      if (r >= 0.03 || hot) edges += svg('line', { class: `edge${hot ? ' hot' : ''}`, x1: at[i][0], y1: at[i][1], x2: at[j][0], y2: at[j][1], 'stroke-width': hot ? 4 : (0.6 + 9 * r).toFixed(2), 'stroke-opacity': hot ? 1 : (0.12 + 0.88 * r).toFixed(2) });
      hits += svg('line', { class: 'edgehit', 'data-e': `${i},${j}`, x1: at[i][0], y1: at[i][1], x2: at[j][0], y2: at[j][1] });
    }
    const line = (path, cls, closed) => svg('polyline', { class: cls, points: [...path, ...(closed ? [path[0]] : [])].map((c) => at[c].join(',')).join(' ') });
    let ants = '';
    const { done, current } = antsNow();
    if (fr.kind === 'choice') for (const a of done) ants += line(a.path, 'walk done', true);
    if (current) {
      ants += line(current.partial, 'walk', false);
      if (current.partial.length === n) ants += line([current.partial[n - 1], current.partial[0]], 'next', false);
    }
    if (fr.kind === 'deposit') ants += line(it.deposits[fr.d].path, 'dep', true);
    let cities = '';
    const here = current ? current.partial[current.partial.length - 1] : -1, home = current ? current.partial[0] : -1;
    at.forEach((c, i) => {
      cities += svg('circle', { class: `city${i === here ? ' here' : ''}${i === home ? ' home' : ''}`, cx: c[0], cy: c[1], r: n > 30 ? 4.5 : 8 });
      if (n <= 30 || i === here) cities += svg('text', { class: 'ctext', x: c[0] + 9, y: c[1] - 8 }, i + 1);
    });
    $('sol').innerHTML = edges + ants + hits + cities;
    $('soltitle').textContent = 'The map and its pheromone';
    $('solnote').textContent = `τ₀ = ${sig(run.tau0)} on every road at the start`;
    $('solkey').innerHTML = `<span><i style="border-color:rgb(var(--pher))"></i>pheromone: thicker and darker = more</span><span><i style="border-color:var(--s1)"></i>the ant's tour so far</span><span><i style="border-color:var(--s3)"></i>the tour depositing</span>`;
  }

  /* ----- the n × n matrix (TSP) */
  function renderMatrix(it, fr) {
    const p = run.problem, n = p.n, tau = tauNow(), scale = scaleOf(it), ord = order();
    const size = 480, cell = size / n, x0 = 72, y0 = 34;
    const depEdges = new Set();
    if (fr.kind === 'deposit') { const t = it.deposits[fr.d].path; t.forEach((c, k) => { const d = t[(k + 1) % n]; depEdges.add(`${c},${d}`); depEdges.add(`${d},${c}`); }); }
    const lo = it.clamp && (fr.kind === 'clamp' || (cur.f === frames(cur.k))) ? it.clamp : null;
    let cells = '', labels = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const i = ord[r], j = ord[c];
      const x = x0 + c * cell, y = y0 + r * cell;
      if (i === j) { cells += svg('rect', { class: 'cell self', x, y, width: cell, height: cell }); continue; }
      const v = tau[i * n + j];
      const hot = ui.hover && ((ui.hover[0] === i && ui.hover[1] === j) || (ui.hover[0] === j && ui.hover[1] === i));
      const atBound = lo && (Math.abs(v - lo.lo) < 1e-15 || Math.abs(v - lo.hi) < 1e-15);
      cells += svg('rect', { class: `cell${depEdges.has(`${i},${j}`) ? ' dep' : ''}${hot ? ' hot' : ''}${atBound && !hot ? ' bound' : ''}`, 'data-e': `${i},${j}`, x: x.toFixed(2), y: y.toFixed(2), width: cell.toFixed(2), height: cell.toFixed(2), fill: pherColour(v / scale) });
    }
    const every = n <= 22 ? 1 : 5;
    ord.forEach((c, r) => {
      if (r % every) return;
      labels += svg('text', { x: x0 + (r + 0.5) * cell, y: y0 - 6, 'text-anchor': 'middle' }, c + 1);
      labels += svg('text', { x: x0 - 6, y: y0 + (r + 0.5) * cell + 4, 'text-anchor': 'end' }, c + 1);
    });
    labels += svg('text', { x: 10, y: y0 + size / 2, transform: `rotate(-90 10 ${y0 + size / 2})`, 'text-anchor': 'middle', class: 'strong' }, 'from city');
    labels += svg('text', { x: x0 + size / 2, y: y0 + size + 22, 'text-anchor': 'middle', class: 'strong' }, 'to city · cities in the order of the best tour so far');
    $('matrix').innerHTML = cells + labels;
    const hov = ui.hover ? ` · τ(${ui.hover[0] + 1}, ${ui.hover[1] + 1}) = ${sig(tau[ui.hover[0] * n + ui.hover[1]])}` : '';
    $('phernote').textContent = `${n} × ${n}, one value per road${hov}`;
    $('matkey').innerHTML = `<span>0<span class="ramp" style="background:linear-gradient(90deg,${pherColour(0)},${pherColour(0.6)},${pherColour(1)})"></span>${sig(scale)} = the largest τ this iteration</span>` +
      (it.clamp ? `<span>dotted: held at τmin or τmax</span>` : '') + `<span>a band beside the diagonal: the best tour's roads</span>`;
  }

  /* ----- the landscape on a grid (function example) */
  const G = { x0: 132, y0: 14, size: 440, bar: 52 };
  function renderGrid(it, fr) {
    const p = run.problem, N = p.N, cell = G.size / N, tau = tauNow(), scale = scaleOf(it);
    const cx = (i) => G.x0 + (i + 0.5) * cell, cy = (j) => G.y0 + G.size - (j + 0.5) * cell;
    let cells = '';
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++)
      cells += svg('rect', { x: (G.x0 + i * cell).toFixed(2), y: (G.y0 + G.size - (j + 1) * cell).toFixed(2), width: (cell + 0.4).toFixed(2), height: (cell + 0.4).toFixed(2), fill: fitColour(p.q(i, j)) });
    let overlay = '';
    if (ui.overlay) {
      const w = (row) => { const v = Array.from({ length: N }, (_, i) => tau[row * N + i] ** run.cfg.alpha); const s = v.reduce((a, b) => a + b, 0); return v.map((x) => x / s); };
      const px = w(0), py = w(1);
      let mx = 0; for (const a of px) for (const b of py) mx = Math.max(mx, a * b);
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const r = (px[i] * py[j]) / mx;
        if (r > 0.01) overlay += svg('circle', { cx: cx(i).toFixed(2), cy: cy(j).toFixed(2), r: (1.5 * cell * Math.sqrt(r)).toFixed(2), fill: 'none', stroke: '#ff9a3d', 'stroke-width': 3 });
      }
    }
    // pheromone bars: x along the bottom, y up the left
    let bars = '';
    const dep = fr.kind === 'deposit' ? it.deposits[fr.d].path : null;
    const { done, current } = antsNow();
    const pickX = current && current.partial.length >= 1 ? current.partial[0] : -1;
    const pickY = current && current.partial.length >= 2 ? current.partial[1] : -1;
    for (let i = 0; i < N; i++) {
      const h = (G.bar - 4) * (tau[i] / scale);
      bars += svg('rect', { class: `bar${dep && dep[0] === i ? ' dep' : ''}${pickX === i && !dep ? ' pick' : ''}`, x: (G.x0 + i * cell + 0.5).toFixed(2), y: (G.y0 + G.size + 4).toFixed(2), width: Math.max(1, cell - 1).toFixed(2), height: h.toFixed(2) });
      const w = (G.bar - 4) * (tau[N + i] / scale);
      bars += svg('rect', { class: `bar${dep && dep[1] === i ? ' dep' : ''}${pickY === i && !dep ? ' pick' : ''}`, x: (G.x0 - 4 - w).toFixed(2), y: (G.y0 + G.size - (i + 1) * cell + 0.5).toFixed(2), width: w.toFixed(2), height: Math.max(1, cell - 1).toFixed(2) });
    }
    let marks = '';
    const shown = fr.kind === 'start' ? [] : done;
    for (const a of shown) marks += svg('circle', { class: 'ant', cx: cx(a.path[0]), cy: cy(a.path[1]), r: 6 });
    if (current) {
      if (current.partial.length === 1) marks += svg('line', { class: 'antx', x1: cx(pickX), x2: cx(pickX), y1: G.y0, y2: G.y0 + G.size });
      else marks += svg('circle', { class: 'ant cur', cx: cx(pickX), cy: cy(pickY), r: 8 });
    }
    if (dep) marks += svg('circle', { cx: cx(dep[0]), cy: cy(dep[1]), r: 11, fill: 'none', stroke: 'var(--s3)', 'stroke-width': 4 });
    const best = cur.f === frames(cur.k) ? it.best : cur.k > 1 ? run.iterations[cur.k - 2].best : null;
    if (best) { const [bx, by] = [cx(best.path[0]), cy(best.path[1])]; marks += `<path class="bestmark" d="M${bx - 8} ${by - 8}L${bx + 8} ${by + 8}M${bx - 8} ${by + 8}L${bx + 8} ${by - 8}"/><path class="bestmark2" d="M${bx - 8} ${by - 8}L${bx + 8} ${by + 8}M${bx - 8} ${by + 8}L${bx + 8} ${by - 8}"/>`; }
    let axes = '';
    const ticks = [0, Math.round((N - 1) / 4), Math.round((N - 1) / 2), Math.round((3 * (N - 1)) / 4), N - 1];
    for (const t of ticks) {
      axes += svg('text', { x: cx(t), y: G.y0 + G.size + G.bar + 20, 'text-anchor': 'middle' }, p.values[t].toFixed(2).replace('-', '−'));
      axes += svg('text', { x: G.x0 - G.bar - 10, y: cy(t) + 4, 'text-anchor': 'end' }, p.values[t].toFixed(2).replace('-', '−'));
    }
    axes += svg('text', { x: G.x0 + G.size / 2, y: 554, 'text-anchor': 'middle', class: 'strong' }, 'x  (bars below: pheromone on each value of x)');
    axes += svg('text', { x: 16, y: G.y0 + G.size / 2, transform: `rotate(-90 16 ${G.y0 + G.size / 2})`, 'text-anchor': 'middle', class: 'strong' }, 'y  (bars left: pheromone on each value of y)');
    $('sol').innerHTML = cells + bars + marks + overlay + axes + svg('rect', { x: G.x0, y: G.y0, width: G.size, height: G.size, fill: 'none', stroke: 'var(--axis)' });
    $('soltitle').textContent = `${p.fn.name} on a grid of ${N} × ${N} points`;
    $('solnote').textContent = `${p.fn.goal === 'maximise' ? 'fitness = f' : 'fitness = −f'} · brighter is better`;
    $('solkey').innerHTML = `<label><input type="checkbox" id="overlay" ${ui.overlay ? 'checked' : ''}> <span style="color:#d46a00;font-weight:700">◯</span> where the next ants land, p(x)·p(y)</label><span>○ this iteration's ants</span><span>× best so far</span><span style="color:var(--s3)">■ depositing</span>`;
    $('overlay').onchange = (e) => { ui.overlay = e.target.checked; render(); };
  }

  /* ----- the 2 × N matrix (function example) */
  function renderRows(it, fr) {
    const p = run.problem, N = p.N, tau = tauNow(), scale = scaleOf(it);
    const x0 = 40, w = 520 / N, h = 70;
    const dep = fr.kind === 'deposit' ? it.deposits[fr.d].path : null;
    const { current } = antsNow();
    let out = '';
    const lo = it.clamp && cur.f === frames(cur.k) ? it.clamp : null;
    ['x', 'y'].forEach((name, row) => {
      const y = 60 + row * 150;
      out += svg('text', { x: x0, y: y - 10, class: 'strong' }, `pheromone on the values of ${name}`);
      for (let i = 0; i < N; i++) {
        const v = tau[row * N + i];
        const pick = current && current.partial.length > row && current.partial[row] === i;
        const atBound = lo && (Math.abs(v - lo.lo) < 1e-15 || Math.abs(v - lo.hi) < 1e-15);
        out += svg('rect', { class: `cell${dep && dep[row] === i ? ' dep' : ''}${pick ? ' hot' : ''}${atBound ? ' bound' : ''}`, x: (x0 + i * w).toFixed(2), y, width: w.toFixed(2), height: h, fill: pherColour(v / scale) });
      }
      for (const t of [0, (N - 1) / 2, N - 1]) out += svg('text', { x: x0 + (t + 0.5) * w, y: y + h + 16, 'text-anchor': 'middle' }, p.values[Math.round(t)].toFixed(2).replace('-', '−'));
    });
    const q = run.problem;
    out += svg('text', { x: x0, y: 380, class: 'strong' }, 'What a deposit adds');
    const lines = [`Q × q, q = (fitness − lowest) / (highest − lowest)`, `over all ${N * N} grid points: lowest ${sig(q.lowest)}, highest ${sig(q.highest)}.`, `An ant at (x, y) adds it to x's cell and to y's cell:`, `x and y are learned apart, not as a pair.`];
    lines.forEach((t, i) => (out += svg('text', { x: x0, y: 406 + i * 22, style: 'font-size:16px' }, esc(t))));
    $('matrix').innerHTML = out;
    $('phernote').textContent = `2 × ${N}: a row per variable, a cell per value`;
    $('matkey').innerHTML = `<span>0<span class="ramp" style="background:linear-gradient(90deg,${pherColour(0)},${pherColour(0.6)},${pherColour(1)})"></span>${sig(scale)} = the largest τ this iteration</span>`;
  }

  /* ----- the step panel */
  function strip(w, pickIdx, u, label) {
    const total = w.weights.reduce((a, b) => a + b, 0);
    let acc = 0, html = '<div class="stripwrap"><div class="strip">';
    w.candidates.forEach((c, k) => {
      const share = w.weights[k] / total;
      html += `<i class="${k === pickIdx ? 'pick' : ''}" style="width:${(share * 100).toFixed(3)}%" title="${label(c)}: ${pct(share)}">${share > 0.06 ? label(c) : ''}</i>`;
      acc += share;
    });
    html += '</div>';
    if (u !== null) html += `<b class="u" style="left:${(u * 100).toFixed(2)}%"></b><span class="ul" style="left:${Math.min(94, Math.max(6, u * 100)).toFixed(2)}%">u = ${u.toFixed(3)}</span>`;
    return html + '</div>';
  }
  function renderStep(it, fr) {
    const p = run.problem, cfg = run.cfg;
    let h = '';
    const tsp = p.kind === 'tsp';
    if (fr.kind === 'start') {
      $('steptitle').textContent = `Iteration ${cur.k} begins`;
      $('stepnote').textContent = '';
      h += `<p>${cfg.ants} ants will each build a ${tsp ? 'tour' : 'point'} from the pheromone shown, ${tsp ? `ant k starting at city k${cfg.ants > p.n ? ' (wrapping round)' : ''}` : 'choosing a value of x, then one of y'}.</p>`;
      h += `<p class="muted">The pheromone does not change while they build. Then it <b>evaporates</b> (every τ × (1 − ρ) = × ${num(1 - cfg.rho, 2)}) and the chosen ${tsp ? 'tours' : 'points'} <b>deposit</b>: ${depositRuleText()}</p>`;
      h += formula();
    } else if (fr.kind === 'choice') {
      const a = it.ants[fr.ant];
      const first = tsp ? 1 : 0;
      const partial = a.path.slice(0, first + fr.c);
      const w = ACO.choiceWeights(p, cfg, it.start, partial);
      const chosen = a.path[first + fr.c], u = a.draws[fr.c], idx = w.candidates.indexOf(chosen);
      const total = w.weights.reduce((s, v) => s + v, 0);
      const label = tsp ? (c) => c + 1 : (i) => p.values[i].toFixed(2).replace('-', '−');
      $('steptitle').textContent = tsp ? `Ant ${fr.ant + 1}: from city ${w.from + 1}, where next?` : `Ant ${fr.ant + 1}: which value of ${fr.c === 0 ? 'x' : 'y'}?`;
      $('stepnote').textContent = tsp ? `choice ${fr.c + 1} of ${run.steps} · ${w.candidates.length} cities not yet visited` : `choice ${fr.c + 1} of 2`;
      h += formula();
      if (u === null) {
        h += `<div class="outcome quiet">Only city ${chosen + 1} is left: the ant goes there without a draw, and then home to city ${a.path[0] + 1}.</div>`;
      } else {
        h += strip(w, idx, u, label);
        const order = w.candidates.map((_, k) => k).sort((x, y) => w.weights[y] - w.weights[x]);
        const top = order.slice(0, 7);
        if (!top.includes(idx)) top.push(idx);
        h += `<table class="t"><tr><th>${tsp ? 'city' : fr.c === 0 ? 'x' : 'y'}</th>${tsp ? '<th>distance</th>' : ''}<th>τ</th>${tsp ? '<th>η = 1/d</th>' : ''}<th>${tsp ? 'τ<sup>α</sup>·η<sup>β</sup>' : 'τ<sup>α</sup>'}</th><th>p</th></tr>`;
        for (const k of top) {
          const c = w.candidates[k];
          h += `<tr class="${k === idx ? 'pick' : ''}"><td>${label(c)}${k === idx ? ' ◀' : ''}</td>${tsp ? `<td>${num(p.d[w.from * p.n + c])}</td>` : ''}<td>${sig(w.tau[k])}</td>${tsp ? `<td>${sig(w.eta[k])}</td>` : ''}<td>${sig(w.weights[k])}</td><td>${pct(w.weights[k] / total)}</td></tr>`;
        }
        const rest = w.candidates.length - top.length;
        if (rest > 0) h += `<tr class="more"><td colspan="6">and ${rest} more, together p = ${pct(order.slice(7).filter((k) => k !== idx).reduce((s, k) => s + w.weights[k], 0) / total)}</td></tr>`;
        h += '</table>';
        let lo = 0; for (let k = 0; k < idx; k++) lo += w.weights[k] / total;
        const rank = order.indexOf(idx) + 1;
        h += `<div class="outcome">u = ${u.toFixed(3)} falls in ${tsp ? `city ${chosen + 1}` : `${label(chosen)}`}'s share (${lo.toFixed(3)} to ${(lo + w.weights[idx] / total).toFixed(3)}, counting in ${tsp ? 'city' : 'value'} order): ${rank === 1 ? 'the most likely choice' : `the ${ordinal(rank)} most likely`}.</div>`;
      }
      if (!tsp && fr.c === 1) h += `<p class="muted">The ant lands on (${label(a.path[0])}, ${label(a.path[1])}): q = ${a.value.toFixed(3)}.</p>`;
      if (tsp && fr.c === run.steps - 1) h += `<p class="muted">Tour complete: length ${num(a.value)}${a.value === p.optimum ? ' — the optimum' : ''}.</p>`;
    } else if (fr.kind === 'evap') {
      $('steptitle').textContent = 'Evaporation';
      $('stepnote').textContent = `ρ = ${cfg.rho}`;
      const sum = (t) => t.reduce((s, v) => s + v, 0) / (tsp ? 2 : 1);
      const mx = (t) => Math.max(...t);
      h += `<div class="formula">τ ← (1 − ρ) · τ = ${num(1 - cfg.rho, 2)} · τ, on every ${tsp ? 'road' : 'value'}</div>`;
      h += `<div class="pair"><div class="box"><div class="n">largest τ</div><div class="v">${sig(mx(it.start))} → ${sig(mx(it.evap))}</div></div><div class="box"><div class="n">all the pheromone</div><div class="v">${sig(sum(it.start))} → ${sig(sum(it.evap))}</div></div></div>`;
      h += `<p>Every value shrinks by the same share, so the ${tsp ? 'roads' : 'values'} keep their order. What evaporation changes is the weight of the past: the deposits that follow count for more against what is left.</p>`;
      h += `<p class="muted">The ants of this iteration already chose with the pheromone as it was; this is for the next iteration.</p>`;
    } else if (fr.kind === 'deposit') {
      const d = it.deposits[fr.d];
      $('steptitle').textContent = `Deposit: ${d.who}`;
      $('stepnote').textContent = `${ACO.ruleNames[cfg.rule]} · ${fr.d + 1} of ${it.deposits.length}`;
      h += `<p class="muted">${depositRuleText()}</p>`;
      h += `<table class="t"><tr><th>who</th><th>${tsp ? 'length' : 'q'}</th><th>weight</th><th>adds to each ${tsp ? 'road' : 'value'}</th></tr>`;
      const lim = 9, from = Math.max(0, Math.min(fr.d - 4, it.deposits.length - lim));
      it.deposits.slice(from, from + lim).forEach((x, k) => {
        const i = from + k;
        h += `<tr class="${i === fr.d ? 'now' : i < fr.d ? 'done' : ''}"><td>${x.who}${x.who === 'best so far' ? ` (iteration ${x.iteration}, ant ${x.ant})` : ''}</td><td>${tsp ? num(x.value) : x.value.toFixed(3)}</td><td>${x.weight}</td><td>${sig(x.amount)}</td></tr>`;
      });
      if (it.deposits.length > lim) h += `<tr class="more"><td colspan="4">${it.deposits.length} deposits in all</td></tr>`;
      h += '</table>';
      h += `<div class="outcome dep">${tsp ? `${d.weight} × Q / L = ${d.weight} × 1 / ${num(d.value)} = ${sig(d.amount)}, added to each of its ${p.n} roads (both ways).` : `${d.weight} × Q × q = ${d.weight} × ${d.value.toFixed(3)} = ${sig(d.amount)}, added to x = ${p.values[d.path[0]].toFixed(2)} and to y = ${p.values[d.path[1]].toFixed(2)}.`}</div>`;
    } else {
      const c = it.clamp;
      $('steptitle').textContent = 'MAX–MIN: held between the bounds';
      $('stepnote').textContent = '';
      h += `<div class="formula">τ<sub>max</sub> = ${tsp ? `Q / (ρ · L<sub>best</sub>) = 1 / (${cfg.rho} × ${num(it.best.value)})` : `Q · q<sub>best</sub> / ρ = ${it.best.value.toFixed(3)} / ${cfg.rho}`} = ${sig(c.hi)}<br>τ<sub>min</sub> = τ<sub>max</sub> / (2 × ${tsp ? p.n : p.N}) = ${sig(c.lo)}</div>`;
      h += `<div class="pair"><div class="box"><div class="n">raised to τmin</div><div class="v">${c.raised}</div></div><div class="box"><div class="n">lowered to τmax</div><div class="v">${c.lowered}</div></div></div>`;
      h += `<p>No ${tsp ? 'road' : 'value'} can fade below τmin, so every one keeps a chance of being chosen, and none can grow past τmax.</p>`;
    }
    $('stepbody').innerHTML = h;
  }
  const ordinal = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
  function formula() {
    const cfg = run.cfg;
    return run.problem.kind === 'tsp'
      ? `<div class="formula">p(j) = τ<sub>ij</sub><sup>α</sup> · η<sub>ij</sub><sup>β</sup> / Σ over the cities not yet visited · α = ${cfg.alpha}, β = ${cfg.beta}, η = 1 / distance</div>`
      : `<div class="formula">p(value) = τ<sup>α</sup> / Σ over the ${run.problem.N} values · α = ${cfg.alpha} · no η: a grid point has no distance to go by</div>`;
  }
  function depositRuleText() {
    const cfg = run.cfg, what = run.problem.kind === 'tsp' ? 'Q / L' : 'Q × q';
    return {
      all: `every ant adds ${what} (All ants: Ant System).`,
      elitist: `every ant adds ${what}, and the best so far adds e = ${cfg.e} times that (Elitist).`,
      rank: `the ${cfg.nBest} best ants of the iteration add ${cfg.nBest}, ${cfg.nBest - 1}, …, 1 times ${what}, and the best so far ${cfg.nBest + 1} times (n best, ranked).`,
      ib: `only the best ant of this iteration adds ${what} (Iteration best).`,
      bs: `only the best so far adds ${what} (Best so far).`,
    }[cfg.rule] + (cfg.mmas ? ' Then every value is held between τmin and τmax.' : '');
  }

  /* ----- over time */
  function renderTime() {
    const its = run.iterations, p = run.problem, tsp = p.kind === 'tsp';
    const W = 900, H = 226, l = 64, r = 16, t = 34, b = 30;
    const vals = its.flatMap((i) => [i.best.value, i.ibest, i.mean]);
    const refs = tsp ? [p.nn.length, p.optimum].filter((v) => v) : [1];
    let lo = Math.min(...vals, ...refs), hi = Math.max(...vals, ...refs);
    if (!tsp) { lo = Math.min(lo, 0); hi = 1; }
    const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
    const X = (k) => l + ((k - 0.5) / run.cfg.iterations) * (W - l - r), Y = (v) => t + (H - t - b) * (1 - (v - lo) / (hi - lo));
    const path = (f) => its.map((i, n) => `${n ? 'L' : 'M'}${X(i.k).toFixed(1)} ${Y(f(i)).toFixed(1)}`).join('');
    let s = '';
    for (let g = 0; g <= 4; g++) { const v = lo + ((hi - lo) * g) / 4; s += svg('line', { class: 'gridline', x1: l, x2: W - r, y1: Y(v), y2: Y(v) }) + svg('text', { x: l - 6, y: Y(v) + 4, 'text-anchor': 'end' }, tsp ? num(v) : v.toFixed(2)); }
    if (tsp) {
      s += svg('line', { class: 'ref', x1: l, x2: W - r, y1: Y(p.nn.length), y2: Y(p.nn.length) });
      if (p.optimum) s += svg('line', { class: 'opt', x1: l, x2: W - r, y1: Y(p.optimum), y2: Y(p.optimum) });
    } else s += svg('line', { class: 'opt', x1: l, x2: W - r, y1: Y(1), y2: Y(1) });
    s += svg('path', { class: 'smean', d: path((i) => i.mean) }) + svg('path', { class: 'sib', d: path((i) => i.ibest) }) + svg('path', { class: 'sbest', d: path((i) => i.best.value) });
    if (tsp) {
      s += svg('text', { class: 'lab', x: W - r - 4, y: Y(p.nn.length) - 6, 'text-anchor': 'end' }, `nearest neighbour ${num(p.nn.length)}`);
      if (p.optimum) s += svg('text', { class: 'lab', x: W - r - 4, y: Y(p.optimum) + 16, 'text-anchor': 'end', style: 'fill:var(--good)' }, `optimum ${num(p.optimum)}`);
    } else s += svg('text', { class: 'lab', x: W - r - 4, y: Y(1) - 6, 'text-anchor': 'end', style: 'fill:var(--good)' }, 'best grid point (q = 1)');
    s += svg('line', { class: 'cursor', x1: X(cur.k), x2: X(cur.k), y1: t, y2: H - b });
    s += svg('text', { x: l, y: H - 8 }, 'iteration 1') + svg('text', { x: W - r, y: H - 8, 'text-anchor': 'end' }, run.cfg.iterations);
    s += svg('text', { x: l, y: 16, class: 'strong' }, tsp ? 'tour length · shorter is better' : 'q of the point · higher is better');
    s += svg('text', { x: l + 290, y: 16, style: 'fill:var(--ink);font-weight:700' }, '━ best so far') + svg('text', { x: l + 410, y: 16, style: 'fill:var(--s1)' }, '— iteration best') + svg('text', { x: l + 540, y: 16, style: 'fill:var(--s1)' }, '- - iteration mean');
    s += svg('rect', { x: l, y: t, width: W - l - r, height: H - t - b, fill: 'transparent', id: 'serieshit', style: 'cursor:pointer' });
    $('series').innerHTML = s;
    $('serieshit').onclick = (e) => { const bx = $('series').getBoundingClientRect(); const k = Math.round(((e.clientX - bx.left) * (W / bx.width) - l) / ((W - l - r) / run.cfg.iterations) + 0.5); jump(Math.max(1, Math.min(K(), k))); };

    // the λ-branching factor
    const LW = 380, maxL = tsp ? p.n - 1 : p.N, LX = (k) => 48 + (k / run.cfg.iterations) * (LW - 60), LY = (v) => 34 + (H - 34 - b) * (1 - (v - 1) / (maxL - 1));
    let q = '';
    for (const v of [tsp ? 2 : 1, Math.round((maxL + 1) / 2), maxL]) q += svg('line', { class: 'gridline', x1: 48, x2: LW - 12, y1: LY(v), y2: LY(v) }) + svg('text', { x: 42, y: LY(v) + 4, 'text-anchor': 'end' }, v);
    q += svg('path', { class: 'slam', d: `M${LX(0)} ${LY(run.lambda0)}` + its.map((i) => `L${LX(i.k).toFixed(1)} ${LY(i.lambda).toFixed(1)}`).join('') });
    q += svg('line', { class: 'cursor', x1: LX(cur.k), x2: LX(cur.k), y1: 34, y2: H - b });
    q += svg('text', { x: 48, y: 16, class: 'strong' }, tsp ? 'λ-branching: roads per city still in play' : 'λ-branching: values per variable in play');
    q += svg('text', { x: 54, y: H - 8 }, `${tsp ? 2 : 1} = settled on one ${tsp ? 'tour' : 'point'} · now ${its[cur.k - 1].lambda.toFixed(2)}`);
    $('lambda').innerHTML = q;
    $('timenote').textContent = `click a chart or a picture to go to the end of that iteration`;

    // pictures of the pheromone
    const picks = [...new Set([1, 5, 10, 25, K()].filter((k) => k <= K()))];
    $('film').innerHTML = picks.map((k) => `<div class="frame${k === cur.k ? ' cur' : ''}" data-k="${k}"><svg viewBox="0 0 110 110">${thumb(k)}</svg>iteration ${k}<small>${fmtValue(its[k - 1].best.value)}</small></div>`).join('');
    for (const f of $('film').children) f.onclick = () => jump(Number(f.dataset.k));
  }
  function thumb(k) {
    const it = run.iterations[k - 1], p = run.problem, mx = Math.max(...it.end);
    if (p.kind === 'tsp') {
      const at = mapGeometry().map(([x, y]) => [5 + (x / 636) * 100, 5 + (y / 560) * 100]);
      let s = '';
      for (let i = 0; i < p.n; i++) for (let j = i + 1; j < p.n; j++) { const r = it.end[i * p.n + j] / mx; if (r > 0.05) s += svg('line', { class: 'edge', x1: at[i][0], y1: at[i][1], x2: at[j][0], y2: at[j][1], 'stroke-width': (0.3 + 3 * r).toFixed(2), 'stroke-opacity': (0.15 + 0.85 * r).toFixed(2) }); }
      return s + at.map((c) => svg('circle', { cx: c[0], cy: c[1], r: 1.6, fill: 'var(--ink)' })).join('');
    }
    const N = p.N, w = 100 / N;
    let s = '';
    for (let row = 0; row < 2; row++) for (let i = 0; i < N; i++) s += svg('rect', { x: (5 + i * w).toFixed(2), y: 20 + row * 40, width: (w + 0.2).toFixed(2), height: 30, fill: pherColour(it.end[row * N + i] / mx) });
    return s + svg('text', { x: 5, y: 16, style: 'font-size:11px' }, 'x') + svg('text', { x: 5, y: 56, style: 'font-size:11px' }, 'y');
  }

  /* ---------------------------------------------------------------- controls */
  function syncControls() {
    const c = run.cfg;
    $('example').value = ui.example;
    $('seed').value = c.seed;
    $('rule').innerHTML = Object.entries(ACO.ruleNames).map(([k, v]) => `<option value="${k}" ${k === c.rule ? 'selected' : ''}>${v}</option>`).join('');
    $('nbest').value = c.nBest; $('ebest').value = c.e;
    $('nfield').hidden = c.rule !== 'rank'; $('efield').hidden = c.rule !== 'elitist';
    $('mmas').checked = c.mmas; $('alpha').value = c.alpha; $('beta').value = c.beta; $('rho').value = c.rho;
    if (c.example === 'tsp') $('map').value = c.map; else { $('fn').value = c.fn; $('N').value = String(c.N); }
  }
  const set = (key, value) => { ui.over[ui.example][key] = value; restart(); };
  $('example').onchange = (e) => { ui.example = e.target.value; restart(); };
  $('seed').onchange = (e) => set('seed', Number(e.target.value));
  $('rule').onchange = (e) => set('rule', e.target.value);
  $('nbest').onchange = (e) => set('nBest', Number(e.target.value));
  $('ebest').onchange = (e) => set('e', Number(e.target.value));
  $('mmas').onchange = (e) => set('mmas', e.target.checked);
  $('alpha').onchange = (e) => set('alpha', Number(e.target.value));
  $('beta').onchange = (e) => set('beta', Number(e.target.value));
  $('rho').onchange = (e) => set('rho', Number(e.target.value));
  $('map').onchange = (e) => { ui.over.tsp = { map: e.target.value }; restart(); };
  $('fn').onchange = (e) => set('fn', e.target.value);
  $('N').onchange = (e) => set('N', Number(e.target.value));
  $('reset').onclick = restart;
  $('back').onclick = () => { stop(); back(); render(); };
  $('step').onclick = () => { stop(); step(); render(); };
  $('antbtn').onclick = () => { stop(); stepAnt(); render(); };
  $('iterbtn').onclick = () => { stop(); stepIter(); render(); };
  $('toend').onclick = () => { stop(); cur = { k: K(), f: frames(K()) }; render(); };
  $('play').onclick = () => (ui.playing ? stop() : play());
  $('theme').onclick = () => { document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? '' : 'dark'; render(); };
  function play() {
    const speed = Number($('speed').value);
    if (speed === 3) { cur = { k: K(), f: frames(K()) }; render(); return; }
    const advance = [step, stepAnt, stepIter][speed];
    ui.playing = setInterval(() => { if (!advance()) stop(); render(); }, [350, 160, 140][speed]);
    render();
  }
  function stop() { if (ui.playing) { clearInterval(ui.playing); ui.playing = null; if (run) render(); } }
  // pointing at a road on the map or a cell of the matrix lights both
  const hover = (e) => { const t = e.target.closest('[data-e]'); const h = t ? t.dataset.e.split(',').map(Number) : null; if (String(h) !== String(ui.hover)) { ui.hover = h; if (run.problem.kind === 'tsp') render(); } };
  $('sol').addEventListener('mousemove', hover); $('matrix').addEventListener('mousemove', hover);
  $('sol').addEventListener('mouseleave', hover); $('matrix').addEventListener('mouseleave', hover);
  document.addEventListener('keydown', (e) => {
    if (['INPUT', 'SELECT'].includes(document.activeElement.tagName)) return;
    if (e.key === 'ArrowRight' && e.shiftKey) $('antbtn').click();
    else if (e.key === 'ArrowRight') $('step').click();
    else if (e.key === 'ArrowLeft') $('back').click();
    else if (e.key === 'g' || e.key === 'G') $('iterbtn').click();
    else if (e.key === ' ') { e.preventDefault(); $('play').click(); }
    else return;
    e.preventDefault();
  });
  function fit() { const s = Math.min(innerWidth / 1920, innerHeight / 1080); $('canvas').style.transform = `translate(-50%,-50%) scale(${s})`; }
  addEventListener('resize', fit);
  fit();
  restart();
  window.MOCK = { get cur() { return cur; }, get run() { return run; }, frames, frameAt, tauNow };
})();
