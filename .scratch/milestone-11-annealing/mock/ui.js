// The mock's screen. A run is followed by a cursor: block k, m moves of it made, and ph steps of the next move shown.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const el = (tag, attrs, ...kids) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
    node.append(...kids);
    return node;
  };
  const fmt = (v, d = 2) => v.toFixed(d).replace(/^-(?=0\.?0*$)/, '').replace('-', '−');
  const odds = (p) => (p > 0 && p < 0.001 ? 'less than 0.001' : small(p));
  const count = (v) => v.toLocaleString('en-GB');
  const small = (v) => (v === 0 ? '0' : Math.abs(v) >= 100 ? fmt(v, 0) : Math.abs(v) >= 1 ? fmt(v, 2) : Math.abs(v) >= 0.001 ? fmt(v, 3) : v.toExponential(1).replace('-', '−'));
  const statNames = ['mean of x', 'mean of y', 'spread of x (sd)', 'spread of y (sd)', 'correlation'];
  const statShort = ['mean x', 'mean y', 'sd x', 'sd y', 'correlation'];

  const ui = { problem: 'saurus', over: { saurus: {}, landscape: {}, tsp: {} }, drawing: null, playing: null };
  let run, cur;

  const phases = () => (run.config.problem === 'saurus' ? ['Propose', 'Judge', 'Statistics', 'Apply'] : ['Propose', 'Judge', 'Apply']);
  const lastPhase = () => phases().length - 1;

  function restart() {
    stop();
    run = SA.createRun(SA.config(ui.problem, ui.over[ui.problem]));
    cur = { k: 0, m: 0, ph: 0 };
    render();
  }

  /* ---------------------------------------------------------------- the cursor */
  function stepMicro() {
    const { perBlock, blocks } = run.config;
    if (cur.ph === 0) {
      if (cur.m === perBlock) { if (cur.k === blocks - 1) return false; cur.k++; cur.m = 0; }
      cur.ph = 1;
    } else if (cur.ph < lastPhase()) cur.ph++;
    else { cur.m++; cur.ph = 0; }
    return true;
  }
  function stepMove() {
    if (cur.ph > 0) { cur.m++; cur.ph = 0; return true; }
    const { perBlock, blocks } = run.config;
    if (cur.m === perBlock) { if (cur.k === blocks - 1) return false; cur.k++; cur.m = 0; }
    cur.m++;
    return true;
  }
  function stepBlock() {
    const { perBlock, blocks } = run.config;
    cur.ph = 0;
    if (cur.m < perBlock) cur.m = perBlock;
    else if (cur.k < blocks - 1) cur.k++;
    else return false;
    return true;
  }
  function back() {
    if (cur.ph > 0) cur.ph--;
    else if (cur.m > 0) { cur.m--; cur.ph = lastPhase(); }
    else return;
    if (cur.ph === 0 && cur.m === 0 && cur.k > 0) { cur.k--; cur.m = run.config.perBlock; }
  }
  const jump = (k) => { stop(); cur = k === 0 ? { k: 0, m: 0, ph: 0 } : { k: k - 1, m: run.config.perBlock, ph: 0 }; render(); };

  /** What the screen shows: the state of the solution, and the move being looked at. */
  function view() {
    if (cur.ph > 0) { const a = run.at(cur.k, cur.m, true); return { ...a, move: a.next, state: a.state }; }
    const a = run.at(cur.k, cur.m, false);
    return { ...a, move: cur.m > 0 ? a.last : null };
  }

  /* ---------------------------------------------------------------- words */
  const costName = () => ({ saurus: 'average distance to the shape', landscape: `f(x, y), to be made ${run.problem.L?.goal === 'maximise' ? 'large' : 'small'}`, tsp: 'length of the tour' })[run.config.problem];
  const shown = (cost) => {
    const p = run.config.problem;
    if (p === 'saurus') return cost / run.problem.n;
    if (p === 'landscape') return run.problem.L.goal === 'maximise' ? -cost : cost;
    return cost;
  };
  const shownText = (cost) => (run.config.problem === 'tsp' ? count(cost) : fmt(shown(cost), 3));
  const temperatureText = (T) => {
    if (run.config.rule === 'greedy') return 'no temperature';
    return `T = ${small(T)}`;
  };

  /* ---------------------------------------------------------------- the solution */
  const S = 560;
  const sx = (x) => ((x + 8) / 116) * S;
  const sy = (y) => S - ((y + 8) / 116) * S;
  const segPath = (segs, X, Y) => segs.map(([a, b, c, d]) => `M${X(a).toFixed(1)},${Y(b).toFixed(1)}L${X(c).toFixed(1)},${Y(d).toFixed(1)}${a === c && b === d ? 'h0.1' : ''}`).join('');

  let heatFor = null;
  function drawHeat(canvas, L) {
    const ctx = canvas.getContext('2d'), n = canvas.width, img = ctx.createImageData(n, n);
    const values = new Float64Array(n * n);
    let min = Infinity, max = -Infinity;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const v = L.f(L.lo + ((i + 0.5) / n) * (L.hi - L.lo), L.hi - ((j + 0.5) / n) * (L.hi - L.lo));
        const fitness = L.goal === 'maximise' ? v : -v;
        values[j * n + i] = fitness;
        min = Math.min(min, fitness);
        max = Math.max(max, fitness);
      }
    const stops = [[236, 230, 255], [165, 144, 250], [112, 68, 220], [55, 28, 130], [20, 10, 60]];
    for (let k = 0; k < n * n; k++) {
      let t = (values[k] - min) / (max - min);
      if (L.goal === 'minimise') t = t ** 3;
      const u = Math.min(0.999, t) * (stops.length - 1), a = stops[Math.floor(u)], b = stops[Math.floor(u) + 1], f = u % 1;
      for (let c = 0; c < 3; c++) img.data[4 * k + c] = a[c] + (b[c] - a[c]) * f;
      img.data[4 * k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }

  /** Every place the walker has stood: where it started and where each taken move led. */
  function trail() {
    const pts = [run.block(0).state.at];
    for (let j = 1; j <= cur.k; j++) pts.push(...run.block(j).path);
    for (let i = 1; i <= cur.m; i++) {
      const a = run.at(cur.k, i, false);
      if (a.last.outcome === 'better' || a.last.outcome === 'worse') pts.push(a.last.to);
    }
    return pts;
  }

  function drawSolution(v) {
    const plot = $('plot'), heat = $('heat'), P = run.problem, c = run.config, m = v.move;
    plot.replaceChildren();
    heat.hidden = c.problem !== 'landscape';
    const read = $('readout');
    if (c.problem === 'saurus') {
      $('solutiontitle').textContent = 'The data';
      const drawing = ui.drawing;
      $('solutionnote').textContent = drawing ? 'drawing a target' : `${P.n} points · thick orange: the shape they aim for`;
      const strokes = drawing ? drawing.strokes : null;
      if (drawing) {
        const raw = strokes.flatMap((s) => (s.length > 1 ? s.slice(1).map((q, i) => [...s[i], ...q]) : [[...s[0], ...s[0]]]));
        plot.append(el('path', { class: 'asdrawn', d: segPath(raw, sx, sy) }));
        if (raw.length > 0 && drawing.fit) plot.append(el('path', { class: 'shape', d: segPath(SA.fitShape(raw, P.want), sx, sy) }));
      } else plot.append(el('path', { class: 'shape', d: segPath(P.target, sx, sy) }));
      for (const [x, y] of v.state.points) plot.append(el('circle', { class: 'pt', cx: sx(x), cy: sy(y), r: 4 }));
      if (m && !drawing) {
        const shownAt = cur.ph > 0 ? m.from : m.outcome === 'better' || m.outcome === 'worse' ? m.to : m.from;
        const near = SA.nearest(shownAt[0], shownAt[1], P.target);
        plot.append(
          el('line', { class: 'tonear', x1: sx(shownAt[0]), y1: sy(shownAt[1]), x2: sx(near.x), y2: sy(near.y) }),
          el('circle', { class: 'selpt', cx: sx(shownAt[0]), cy: sy(shownAt[1]), r: 5 }),
          el('circle', { class: 'sel', cx: sx(shownAt[0]), cy: sy(shownAt[1]), r: 13 }),
        );
      }
      const now = P.stats(v.state);
      const hit = m && cur.ph >= 3 && m.check ? m.check.broken : [];
      read.innerHTML = drawing ? '' :
        now.map((value, k) => `<div class="stat${hit[k] ? ' hit' : ''}"><div class="n">${statNames[k]}</div><div class="v">${fmt(SA.cut(value))}<span class="ok">${SA.cut(value) === SA.cut(P.want[k]) ? '✓' : '✗'}</span></div></div>`).join('') +
        `<div class="stat big"><div class="n">${costName()}</div><div class="v">${shownText(v.state.cost)}</div></div>` +
        `<div style="font-size:15px">✓ same as at the start, to two decimals</div>`;
    } else if (c.problem === 'landscape') {
      const L = P.L, X = (x) => ((x - L.lo) / (L.hi - L.lo)) * S, Y = (y) => S - ((y - L.lo) / (L.hi - L.lo)) * S;
      $('solutiontitle').textContent = L.name;
      $('solutionnote').textContent = `one walker · darker is ${L.goal === 'maximise' ? 'higher (better)' : 'lower (better)'}`;
      if (heatFor !== c.fn) { drawHeat(heat, L); heatFor = c.fn; }
      const places = trail();
      const path = places.slice(-12).map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join('');
      places.forEach(([x, y], i) => plot.append(el('circle', { class: 'visit', cx: X(x).toFixed(1), cy: Y(y).toFixed(1), r: 3.5, opacity: (0.25 + 0.75 * ((i + 1) / places.length) ** 2).toFixed(2) })));
      plot.append(el('path', { class: 'trailbg', d: path }), el('path', { class: 'trail', d: path }));
      const best = v.bestState.at;
      plot.append(el('path', { class: 'bestmark', d: `M${X(best[0]) - 9},${Y(best[1])}h18M${X(best[0])},${Y(best[1]) - 9}v18` }), el('text', { x: X(best[0]) + 12, y: Y(best[1]) - 8 }, 'best so far'));
      plot.append(el('circle', { class: 'walker', cx: X(v.state.at[0]), cy: Y(v.state.at[1]), r: 9 }));
      if (m && cur.ph > 0) plot.append(el('circle', { class: 'try', cx: X(m.to[0]), cy: Y(m.to[1]), r: 9 }), el('circle', { class: 'try2', cx: X(m.to[0]), cy: Y(m.to[1]), r: 9 }), el('text', { x: X(m.to[0]) + 13, y: Y(m.to[1]) + 18 }, 'proposed'));
      read.innerHTML =
        `<div class="stat big"><div class="n">${costName()}</div><div class="v">${shownText(v.state.cost)}</div></div>` +
        `<div class="stat"><div class="n">best so far</div><div class="v">${shownText(v.best)}</div></div>` +
        `<div class="stat"><div class="n">position</div><div class="v">${fmt(v.state.at[0])}, ${fmt(v.state.at[1])}</div></div>` +
        `<div>Dots: every place the walker has stood, fainter with age.<br>Line: its last 11 moves.<br>Step size: ${c.step} (a normal draw for x and for y).</div>`;
    } else {
      const cities = P.cities, xs = cities.map((p) => p[0]), ys = cities.map((p) => p[1]);
      const lx = Math.min(...xs), ly = Math.min(...ys), span = Math.max(Math.max(...xs) - lx, Math.max(...ys) - ly);
      const unit = (S - 48) / span, left = (S - (Math.max(...xs) - lx) * unit) / 2, foot = (S - (Math.max(...ys) - ly) * unit) / 2;
      const X = (x) => left + (x - lx) * unit, Y = (y) => S - foot - (y - ly) * unit;
      $('solutiontitle').textContent = 'berlin52';
      $('solutionnote').textContent = m ? 'dashed: roads the move removes · thick: roads it adds' : '52 places in Berlin';
      const tour = v.state.tour;
      const key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
      const taken = m && (m.outcome === 'better' || m.outcome === 'worse');
      const gone = new Set(m && cur.ph > 0 ? m.removed : []), fresh = new Set(m && cur.ph === 0 && taken ? m.added : []);
      tour.forEach((a, i) => {
        const b = tour[(i + 1) % tour.length], k = key(a, b);
        plot.append(el('line', { class: `road${gone.has(k) ? ' gone' : fresh.has(k) ? ' add' : ''}`, x1: X(cities[a][0]), y1: Y(cities[a][1]), x2: X(cities[b][0]), y2: Y(cities[b][1]) }));
      });
      if (m && cur.ph > 0) for (const k of m.added) { const [a, b] = k.split('-').map(Number); plot.append(el('line', { class: 'road add', x1: X(cities[a][0]), y1: Y(cities[a][1]), x2: X(cities[b][0]), y2: Y(cities[b][1]) })); }
      for (const [x, y] of cities) plot.append(el('circle', { class: 'city', cx: X(x), cy: Y(y), r: 5 }));
      read.innerHTML =
        `<div class="stat big"><div class="n">${costName()}</div><div class="v">${count(v.state.cost)}</div></div>` +
        `<div class="stat"><div class="n">best so far</div><div class="v">${count(v.best)}</div></div>` +
        `<div class="stat"><div class="n">best known tour</div><div class="v">${count(7542)}</div></div>` +
        `<div class="stat"><div class="n">best so far is longer by</div><div class="v">${fmt((v.best / 7542 - 1) * 100, 1)}%</div></div>`;
    }
  }

  /* ---------------------------------------------------------------- the move */
  function proposal(m) {
    const c = run.config;
    if (c.problem === 'saurus') {
      const near = SA.nearest(m.from[0], m.from[1], run.problem.target);
      const angle = (dx, dy) => Math.atan2(-dy, dx);
      const toShape = angle(near.x - m.from[0], near.y - m.from[1]), moved = angle(m.to[0] - m.from[0], m.to[1] - m.from[1]);
      const arrow = (a, len, cls) => `<path class="${cls}" d="M45,45 l${(Math.cos(a) * len).toFixed(1)},${(Math.sin(a) * len).toFixed(1)}"/><circle class="dot" cx="${(45 + Math.cos(a) * len).toFixed(1)}" cy="${(45 + Math.sin(a) * len).toFixed(1)}" r="4"/>`;
      return `<div class="row"><svg width="90" height="90" viewBox="0 0 90 90" aria-hidden="true"><circle class="axis" cx="45" cy="45" r="40" fill="none"/>${arrow(toShape, 38, 'other')}${arrow(moved, 30, 'curve')}</svg>
        <div>Point ${m.i + 1} of ${run.problem.n}, picked at random:<br><span class="mono">(${fmt(m.from[0])}, ${fmt(m.from[1])}) → (${fmt(m.to[0])}, ${fmt(m.to[1])})</span><br><span style="font-size:15px">solid: the move · dashed: the way to the shape</span></div></div>`;
    }
    if (c.problem === 'landscape') return `A step from <span class="mono">(${fmt(m.from[0])}, ${fmt(m.from[1])})</span> to <span class="mono">(${fmt(m.to[0])}, ${fmt(m.to[1])})</span>, drawn from a normal distribution around where the walker stands.`;
    const what = { inversion: `Reverse the part of the tour from stop ${m.i + 1} to stop ${m.j + 1}`, swap: `Swap the places at stops ${m.i + 1} and ${m.j + 1}`, insertion: `Move the place at stop ${m.j + 1} to stop ${m.i + 1}` }[c.move];
    return `${what}. ${m.removed.length} roads go, ${m.added.length} are new.`;
  }

  function comparison(m, v) {
    const c = run.config, better = m.delta < 0;
    const badge = better ? '<span class="badge good">▼ better</span>' : m.delta === 0 ? '<span class="badge">= no change</span>' : '<span class="badge bad">▲ worse</span>';
    if (c.problem === 'saurus') {
      // enough decimals that a better or worse move never reads as two equal numbers
      let d = 3;
      while (d < 8 && m.dFrom !== m.dTo && fmt(m.dFrom, d) === fmt(m.dTo, d)) d++;
      return `Distance of this point to the shape: <span class="mono">${fmt(m.dFrom, d)} → ${fmt(m.dTo, d)}</span> ${badge}`;
    }
    if (c.problem === 'tsp') { const before = cur.ph > 0 ? v.state.cost : v.state.cost - (m.outcome === 'refused' ? 0 : m.delta); return `Tour length: <span class="mono">${count(before)} → ${count(before + m.delta)}</span> ${badge}`; }
    const f = (p) => run.problem.L.f(p[0], p[1]);
    return `f: <span class="mono">${fmt(f(m.from), 3)} → ${fmt(f(m.to), 3)}</span> ${badge}`;
  }

  function decision(m) {
    const rule = run.config.rule;
    const worse = `worse by ${small(m.delta)}`;
    let why;
    if (m.delta < 0) why = 'A better move is always taken.';
    else if (rule === 'metropolis') why = m.delta === 0 ? 'No worse, so it is taken.' : `Metropolis: ${worse}, so p = exp(−${small(m.delta)} / ${small(m.T)}) = <b>${odds(m.p)}</b>`;
    else if (rule === 'fixed') why = `The paper’s rule: not better, so p = T = <b>${odds(m.p)}</b>, however much worse.`;
    else why = 'Only better moves are taken: p = 0.';
    const bar = m.u === null ? '' : `<div class="pbar"><i style="width:${m.p * 100}%"></i><b style="left:${m.u * 100}%"></b><span style="left:${Math.min(88, Math.max(12, m.u * 100))}%">drawn u = ${fmt(m.u, 3)}</span></div><div>${m.passed ? `u is below p: <span class="badge good">take it</span>` : `u is not below p: <span class="badge bad">refuse</span>`}</div>`;
    return `<div>${why}</div>${bar}`;
  }

  function statistics(m) {
    if (!m.passed) return 'Not needed: the move is already refused.';
    const P = run.problem;
    const rows = m.check.stats.map((value, k) => `<tr class="${m.check.broken[k] ? 'hit' : ''}"><td>${statShort[k]}</td><td>${fmt(SA.cut(P.want[k]))}</td><td>${fmt(value, 4)}</td><td>${m.check.broken[k] ? '✗' : '✓'}</td></tr>`).join('');
    return `<table class="stats"><tr><th></th><th>must read</th><th>after the move</th><th></th></tr>${rows}</table>`;
  }

  function outcomeText(m) {
    if (m.outcome === 'better') return '✓ Taken: it is better';
    if (m.outcome === 'worse') return m.delta === 0 ? '✓ Taken: no worse' : '✓ Taken, although it is worse';
    if (m.outcome === 'stats') return `✗ Refused: ${m.check.broken.map((b, k) => (b ? statShort[k] : null)).filter(Boolean).join(' and ')} would change`;
    return '✗ Refused: the solution stays as it was';
  }

  function drawMove(v) {
    const m = v.move, names = phases();
    const shownUpTo = cur.ph === 0 ? names.length : cur.ph;
    $('movetitle').textContent = m ? `Move ${count(cur.k * run.config.perBlock + cur.m + (cur.ph > 0 ? 1 : 0))}` : 'This move';
    $('movenote').textContent = temperatureText(run.temperature(cur.k));
    const titles = { Propose: '1 · A small change is proposed', Judge: '2 · Is it better? The rule decides', Statistics: '3 · Do the five statistics stay the same?', Apply: '' };
    const parts = names.slice(0, -1).map((name, i) => {
      const reveal = m && i < shownUpTo;
      const body = !reveal ? '' : name === 'Propose' ? proposal(m) : name === 'Judge' ? `<div>${comparison(m, v)}</div>${decision(m)}` : statistics(m);
      return `<div class="step${!reveal ? ' pending' : cur.ph === i + 1 ? ' cur' : ''}"><h4>${titles[name]}</h4>${body}</div>`;
    });
    $('steps').innerHTML = parts.join('');
    const box = $('outcome');
    if (m && cur.ph === 0) { box.className = m.outcome; box.textContent = outcomeText(m); }
    else { box.className = 'none'; box.textContent = m ? 'Not decided yet' : 'Press → to propose the first move'; }
    $('ribbon').innerHTML = names.map((name, i) => `<li class="${m && cur.ph === i + 1 ? 'cur' : m && (cur.ph === 0 || i < cur.ph) ? 'done' : ''}">${name}</li>`).join('');
    if (m && cur.ph === 0) $('ribbon').lastElementChild.className = 'cur';
  }

  /* ---------------------------------------------------------------- the rule and the temperature */
  function line(svg, pts, cls) { svg.append(el('path', { class: cls, d: pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('') })); }
  function frame(svg, x0, y0, x1, y1, yTicks, Y, labels) {
    for (const [k, t] of yTicks.entries()) svg.append(el('line', { class: 'gridline', x1: x0, y1: Y(t), x2: x1, y2: Y(t) }), el('text', { x: x0 - 6, y: Y(t) + 4, 'text-anchor': 'end' }, labels[k]));
    svg.append(el('line', { class: 'axis', x1: x0, y1: y1, x2: x1, y2: y1 }), el('line', { class: 'axis', x1: x0, y1: y0, x2: x0, y2: y1 }));
  }

  /** How much worse the moves of this problem typically are, to set the width of the chart. */
  const worstShown = () => {
    const c = run.config;
    if (c.problem === 'saurus') return 0.25;
    if (c.problem === 'tsp') return 600;
    return c.fn === 'two-peaks' ? 0.5 : c.fn === 'rastrigin' ? 30 : 100;
  };

  function drawChance(v) {
    const svg = $('chance'), c = run.config, T = run.temperature(cur.k), m = v.move;
    svg.replaceChildren();
    const max = worstShown(), X = (d) => 46 + (d / max) * 460, Y = (p) => 190 - p * 150;
    frame(svg, 46, 40, 506, 190, [0, 0.5, 1], Y, ['0', '0.5', '1']);
    for (const f of [0, 0.5, 1]) svg.append(el('text', { x: X(f * max), y: 206, 'text-anchor': f === 0 ? 'start' : f === 1 ? 'end' : 'middle' }, f === 0 ? '0' : small(f * max)));
    svg.append(el('text', { x: 276, y: 224, 'text-anchor': 'middle' }, 'how much worse the move is'));
    const own = (rule) => (rule === c.rule ? T : null);
    const temp = (rule) => {
      if (own(rule) !== null) return T;
      const cool = SA.cooling[c.problem][rule];
      return SA.createRun(SA.config(c.problem, { ...ui.over[c.problem], rule, ...(c.problem === 'landscape' ? {} : cool) })).temperature(cur.k);
    };
    const names = { metropolis: 'Metropolis', fixed: 'Fixed chance', greedy: 'Only better' };
    SA.rules.forEach((rule, i) => {
      const t = temp(rule);
      const pts = Array.from({ length: 101 }, (_, k) => [X((k / 100) * max), Y(SA.chance(rule, k === 0 ? max / 1000 : (k / 100) * max, t))]);
      line(svg, pts, rule === c.rule ? 'curve' : 'other');
      svg.append(el('text', { x: 46 + i * 160, y: 16, class: rule === c.rule ? 'strong' : '' }, `${rule === c.rule ? '━ ' : '┄ '}${names[rule]}`));
    });
    if (m && m.delta > 0 && (cur.ph === 0 || cur.ph >= 2)) {
      const x = X(Math.min(max, m.delta));
      svg.append(el('line', { class: 'markline', x1: x, y1: Y(0), x2: x, y2: Y(m.p) }), el('circle', { class: 'dot', cx: x, cy: Y(m.p), r: 6 }), el('text', { x: x > 300 ? x - 8 : x + 8, 'text-anchor': x > 300 ? 'end' : 'start', y: Math.max(34, Y(m.p) - 8), class: 'strong' }, `this move${m.delta > max ? ' (further right)' : ''}: p ${m.p > 0 && m.p < 0.001 ? '' : '= '}${odds(m.p)}`));
    }
  }

  function drawCooling() {
    const svg = $('cool'), c = run.config, T = run.temperature(cur.k), moves = c.blocks * c.perBlock;
    svg.replaceChildren();
    $('cooltitle').textContent = c.rule === 'greedy' ? 'Temperature: not used by this rule' : `Temperature: ${small(T)}, ${c.rule === 'fixed' ? 'a chance (0 to 1)' : { saurus: 'in units of distance', landscape: 'in units of f', tsp: 'in units of tour length' }[c.problem]}`;
    if (c.rule === 'greedy') return;
    const top = c.T0, X = (k) => 46 + (k / (c.blocks - 1)) * 460, Y = (t) => 120 - (t / top) * 108;
    frame(svg, 46, 8, 506, 120, [0, top / 2, top], Y, ['0', small(top / 2), small(top)]);
    line(svg, Array.from({ length: c.blocks }, (_, k) => [X(k), Y(run.temperature(k))]), 'curve');
    svg.append(el('line', { class: 'markline', x1: X(cur.k), y1: 8, x2: X(cur.k), y2: 120 }), el('circle', { class: 'dot', cx: X(cur.k), cy: Y(T), r: 5 }));
    svg.append(el('text', { x: 46, y: 136 }, '0'), el('text', { x: 506, y: 136, 'text-anchor': 'end' }, `${count(moves)} moves`), el('text', { x: 276, y: 136, 'text-anchor': 'middle' }, `${c.schedule} cooling, one level per ${count(c.perBlock)} moves`));
  }

  const outcomeNames = { better: 'better, taken', worse: 'not better, taken', refused: 'refused by the rule', stats: 'refused by statistics' };
  const outcomeKeys = () => (run.config.problem === 'saurus' ? ['better', 'worse', 'refused', 'stats'] : ['better', 'worse', 'refused']);
  function drawTally(v) {
    const total = outcomeKeys().reduce((s, k) => s + v.counts[k], 0);
    $('tally').innerHTML =
      `<div class="stack">${outcomeKeys().map((k) => `<i class="o-${k}" style="width:${total ? (v.counts[k] / total) * 100 : 0}%"></i>`).join('')}</div>` +
      `<div class="keys">${outcomeKeys().map((k) => `<span><i class="o-${k}"></i>${outcomeNames[k]}<b>${count(v.counts[k])}</b></span>`).join('')}</div>`;
  }

  /* ---------------------------------------------------------------- over time */
  function drawSeries(v) {
    const svg = $('series'), c = run.config;
    svg.replaceChildren();
    const X = (moves) => 64 + (moves / (c.blocks * c.perBlock)) * 960;
    const nowMoves = cur.k * c.perBlock + cur.m;
    const points = [], bests = [];
    for (let j = 0; j <= cur.k; j++) { const b = run.block(j); points.push([j * c.perBlock, shown(b.state.cost)]); bests.push([j * c.perBlock, shown(b.best)]); }
    points.push([nowMoves, shown(v.state.cost)]);
    bests.push([nowMoves, shown(v.best)]);
    const values = points.concat(bests).map((p) => p[1]);
    const start = shown(run.block(0).state.cost);
    const lo = c.problem === 'saurus' ? 0 : Math.min(...values, c.problem === 'tsp' ? 7542 : 0), hi = Math.max(...values, start);
    const Y = (value) => 116 - ((value - lo) / (hi - lo || 1)) * 94;
    const label = (t) => (c.problem === 'tsp' ? count(Math.round(t)) : small(t));
    frame(svg, 64, 22, 1024, 116, [lo, (lo + hi) / 2, hi], Y, [label(lo), label((lo + hi) / 2), label(hi)]);
    line(svg, points.map(([m, value]) => [X(m), Y(value)]), 'now');
    if (c.problem !== 'saurus') line(svg, bests.map(([m, value]) => [X(m), Y(value)]), 'best');
    svg.append(el('text', { x: 72, y: 12, class: 'strong' }, `${costName()}${c.problem === 'saurus' ? '' : ' · solid: now · dashed: best so far'}`));
    // what became of the proposals, block by block
    const top = 140, height = 64;
    const width = Math.max(1, 960 / c.blocks);
    for (let j = 1; j <= cur.k + (cur.m === c.perBlock ? 1 : 0); j++) {
      const counts = run.block(j).counts;
      let y = top + height;
      for (const key of ['better', 'worse', 'stats']) {
        const h = (counts[key] / c.perBlock) * height * 1;
        if (h > 0) svg.append(el('rect', { class: `o-${key}`, x: X((j - 1) * c.perBlock), y: y - h, width, height: h }));
        y -= h;
      }
    }
    svg.append(el('line', { class: 'axis', x1: 64, y1: top + height, x2: 1024, y2: top + height }));
    svg.append(el('text', { x: 58, y: top + 10, 'text-anchor': 'end' }, '100%'), el('text', { x: 58, y: top + height, 'text-anchor': 'end' }, '0'));
    svg.append(el('text', { x: 72, y: top - 7, class: 'strong' }, `share of proposals in each block: green better · purple not better but taken${c.problem === 'saurus' ? ' · orange refused by statistics' : ''}`));
    svg.append(el('line', { class: 'markline', x1: X(nowMoves), y1: 8, x2: X(nowMoves), y2: top + height }));
    for (const f of [0, 0.25, 0.5, 0.75, 1]) svg.append(el('text', { x: X(f * c.blocks * c.perBlock), y: 220, 'text-anchor': f === 1 ? 'end' : 'middle' }, `${count(f * c.blocks * c.perBlock)}${f === 1 ? ' moves' : ''}`));
    svg.onclick = (e) => {
      const box = svg.getBoundingClientRect();
      const x = ((e.clientX - box.left) / box.width) * 1040;
      jump(Math.max(0, Math.min(c.blocks, Math.round(((x - 64) / 960) * c.blocks))));
    };
    $('timenote').textContent = 'click the chart or a picture to go there';
  }

  function drawFilm(v) {
    const c = run.config, film = $('film');
    film.replaceChildren();
    const here = cur.m === c.perBlock ? cur.k + 1 : cur.k;
    const marks = [0, 0.1, 0.25, 0.5, 1].map((f) => Math.round(f * c.blocks)).filter((j) => j < here);
    marks.push(here);
    for (const j of [...new Set(marks)]) {
      const live = j === here;
      const state = live ? v.state : run.block(j).state;
      const button = document.createElement('button');
      button.className = `frame${live ? ' cur' : ''}`;
      const caption = `${count(live ? cur.k * c.perBlock + cur.m : j * c.perBlock)} moves<small>${shownText(state.cost)}</small>`;
      if (c.problem === 'saurus') {
        button.innerHTML = `<svg viewBox="0 0 560 560">${`<path class="shape" style="stroke-width:6" d="${segPath(run.problem.target, sx, sy)}"/>`}${state.points.map(([x, y]) => `<circle class="pt" cx="${sx(x).toFixed(0)}" cy="${sy(y).toFixed(0)}" r="7"/>`).join('')}</svg>${caption}`;
      } else if (c.problem === 'tsp') {
        const cities = run.problem.cities;
        button.innerHTML = `<svg viewBox="0 -20 1760 1760">${state.tour.map((a, i) => { const b = state.tour[(i + 1) % state.tour.length]; return `<line class="road" style="stroke-width:12" x1="${cities[a][0]}" y1="${1700 - cities[a][1]}" x2="${cities[b][0]}" y2="${1700 - cities[b][1]}"/>`; }).join('')}</svg>${caption}`;
      } else {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 126;
        const ctx = canvas.getContext('2d'), L = run.problem.L;
        ctx.drawImage($('heat'), 0, 0, 126, 126);
        const X = (x) => ((x - L.lo) / (L.hi - L.lo)) * 126, Y = (y) => 126 - ((y - L.lo) / (L.hi - L.lo)) * 126;
        ctx.beginPath();
        ctx.arc(X(state.at[0]), Y(state.at[1]), 5, 0, 2 * Math.PI);
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 2.5;
        ctx.fill();
        ctx.stroke();
        button.append(canvas);
        button.insertAdjacentHTML('beforeend', caption);
      }
      button.onclick = () => jump(j);
      film.append(button);
    }
  }

  /* ---------------------------------------------------------------- the whole screen */
  function render() {
    const c = run.config;
    $('canvas').dataset.problem = c.problem;
    $('problem').value = c.problem;
    $('seed').value = c.seed;
    $('rule').value = c.rule;
    if (c.problem === 'saurus') { $('target').value = c.target; $('start').value = c.start; }
    if (c.problem === 'landscape') $('fn').value = c.fn;
    if (c.problem === 'tsp') $('movekind').value = c.move;
    $('blockbtn').innerHTML = `${count(c.perBlock)} moves ⏭ <kbd>G</kbd>`;
    $('subtitle').textContent = { saurus: 'Move the points into a shape without changing their statistics', landscape: 'One walker looks for the best place', tsp: 'Find a short tour of 52 places' }[c.problem];
    const v = view();
    $('gentitle').textContent = `Block ${cur.k + 1} of ${c.blocks}`;
    $('genline').textContent = `${count(cur.k * c.perBlock + cur.m)} moves made · ${temperatureText(run.temperature(cur.k))}`;
    drawSolution(v);
    drawMove(v);
    drawChance(v);
    drawCooling();
    drawTally(v);
    // drawn last: these walk through other blocks, which moves the shared state
    drawSeries({ state: { cost: v.state.cost }, best: v.best });
    drawFilm({ state: c.problem === 'saurus' ? { points: v.state.points, cost: v.state.cost } : c.problem === 'tsp' ? { tour: v.state.tour, cost: v.state.cost } : { at: v.state.at, cost: v.state.cost } });
  }

  /* ---------------------------------------------------------------- playing */
  function stop() {
    if (ui.playing) clearInterval(ui.playing);
    ui.playing = null;
    $('play').innerHTML = '▶ Run <kbd>Space</kbd>';
  }
  function play() {
    if (ui.playing) return stop();
    const speed = +$('speed').value;
    const tick = () => {
      let on = true;
      if (speed === 0) on = stepMicro();
      else if (speed === 1) on = stepMove();
      else for (let i = 0; i < (speed === 2 ? 1 : 6) && on; i++) on = stepBlock();
      render();
      if (!on) stop();
    };
    ui.playing = setInterval(tick, [600, 120, 90, 90][speed]);
    $('play').innerHTML = '❚❚ Pause <kbd>Space</kbd>';
  }

  /* ---------------------------------------------------------------- drawing a target */
  function drawNote() {
    const d = ui.drawing;
    const raw = d.strokes.flatMap((s) => (s.length > 1 ? s.slice(1).map((q, i) => [...s[i], ...q]) : []));
    const have = raw.length ? SA.shapeStats(raw) : null;
    const want = run.problem.want;
    if (!have) return ($('drawnote').textContent = 'Dotted: what you draw. Thick orange: what the points will aim for.');
    const parts = [`Your shape’s correlation is ${fmt(have[4])}; the data’s is ${fmt(want[4])}.`];
    if (Math.abs(have[4] - want[4]) > 0.25) parts.push('The points cannot all reach a shape this slanted.');
    if (!d.fit && (Math.abs(have[0] - want[0]) > 5 || Math.abs(have[1] - want[1]) > 5 || Math.abs(have[2] - want[2]) > 5 || Math.abs(have[3] - want[3]) > 5)) parts.push('Unfitted, its place and size do not match the statistics: expect failure.');
    $('drawnote').textContent = parts.join(' ');
  }
  function startDrawing() {
    stop();
    const c = run.config;
    ui.drawing = { strokes: c.drawing.map((s) => s.map((p) => p.slice())), fit: c.fit };
    $('fit').checked = c.fit;
    $('drawbar').hidden = false;
    $('plotbox').classList.add('drawing');
    cur = { k: 0, m: 0, ph: 0 };
    drawNote();
    render();
  }
  function endDrawing(use) {
    const d = ui.drawing;
    ui.drawing = null;
    $('drawbar').hidden = true;
    $('plotbox').classList.remove('drawing');
    if (use && d.strokes.length > 0) { Object.assign(ui.over.saurus, { target: 'drawing', drawing: d.strokes, fit: d.fit }); restart(); }
    else render();
  }
  const dataPoint = (e) => {
    const box = $('plot').getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * S, py = ((e.clientY - box.top) / box.height) * S;
    const clamp = (v) => Math.round(Math.max(-8, Math.min(108, v)) * 10) / 10;
    return [clamp((px / S) * 116 - 8), clamp(((S - py) / S) * 116 - 8)];
  };
  let stroke = null;
  $('plot').addEventListener('pointerdown', (e) => {
    if (!ui.drawing) return;
    $('plot').setPointerCapture(e.pointerId);
    stroke = [dataPoint(e)];
    ui.drawing.strokes.push(stroke);
    render();
  });
  $('plot').addEventListener('pointermove', (e) => {
    if (!stroke) return;
    const p = dataPoint(e), last = stroke[stroke.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 2) { stroke.push(p); render(); }
  });
  for (const type of ['pointerup', 'pointercancel']) $('plot').addEventListener(type, () => { if (stroke) { stroke = null; drawNote(); render(); } });

  /* ---------------------------------------------------------------- controls */
  const set = (key, value) => { ui.over[ui.problem][key] = value; restart(); };
  $('target').innerHTML = Object.entries(SA.shapes).map(([id, [name]]) => `<option value="${id}">${name}</option>`).join('') + '<option value="drawing">Your drawing</option>';
  $('problem').onchange = (e) => { if (ui.drawing) endDrawing(false); ui.problem = e.target.value; restart(); };
  $('target').onchange = (e) => { if (e.target.value === 'drawing' && !(ui.over.saurus.drawing || []).length) startDrawing(); else set('target', e.target.value); };
  $('start').onchange = (e) => set('start', e.target.value);
  $('fn').onchange = (e) => set('fn', e.target.value);
  $('movekind').onchange = (e) => set('move', e.target.value);
  $('rule').onchange = (e) => set('rule', e.target.value);
  $('seed').onchange = (e) => set('seed', Math.max(0, Math.floor(+e.target.value || 0)));
  $('draw').onclick = () => (ui.drawing ? endDrawing(false) : startDrawing());
  $('fit').onchange = (e) => { ui.drawing.fit = e.target.checked; drawNote(); render(); };
  $('undo').onclick = () => { ui.drawing.strokes.pop(); drawNote(); render(); };
  $('clear').onclick = () => { ui.drawing.strokes = []; drawNote(); render(); };
  $('cancel').onclick = () => endDrawing(false);
  $('done').onclick = () => endDrawing(true);
  const act = (f) => () => { stop(); f(); render(); };
  $('reset').onclick = restart;
  $('back').onclick = act(back);
  $('step').onclick = act(stepMicro);
  $('move').onclick = act(stepMove);
  $('blockbtn').onclick = act(stepBlock);
  $('toend').onclick = act(() => (cur = { k: run.config.blocks - 1, m: run.config.perBlock, ph: 0 }));
  $('play').onclick = play;
  $('speed').onchange = () => { if (ui.playing) { stop(); play(); } };
  $('theme').onclick = () => { document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; render(); };
  document.addEventListener('keydown', (e) => {
    if (ui.drawing || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === 'ArrowRight') (e.shiftKey ? $('move') : $('step')).onclick();
    else if (e.key === 'ArrowLeft') $('back').onclick();
    else if (e.key === 'g' || e.key === 'G') $('blockbtn').onclick();
    else if (e.key === ' ') play();
    else return;
    e.preventDefault();
  });
  const fitCanvas = () => { const s = Math.min(innerWidth / 1920, innerHeight / 1080); $('canvas').style.transform = `translate(-50%, -50%) scale(${s})`; };
  addEventListener('resize', fitCanvas);
  fitCanvas();
  restart();
})();
