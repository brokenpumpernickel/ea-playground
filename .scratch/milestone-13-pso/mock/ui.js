// The mock's screen. A run is followed by a cursor { k, f }: iteration k, f of its frames done.
// Iteration 0 has one frame (the start). Iteration k ≥ 1 has 2n + 1: n moves, n evaluations, then the share.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const num = (v, d = 2) => (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
  const sig = (v) => (v === 0 ? '0' : Math.abs(v) >= 1000 ? num(v, 0) : Math.abs(v) >= 1 ? num(v, 2) : (v < 0 ? '−' : '') + Math.abs(v).toPrecision(3));
  const pt = (p) => `(${num(p[0])}, ${num(p[1])})`;
  const vec = (p) => `(${sig(p[0])}, ${sig(p[1])})`;
  const len = (p) => Math.hypot(p[0], p[1]);
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];

  const PRESETS = [
    { name: 'Defaults', o: {} },
    { name: '1 Two peaks: the standard swarm', o: { fn: 'two-peaks', seed: 1 } },
    { name: '2 Two peaks: the ring', o: { fn: 'two-peaks', topology: 'ring', seed: 3 } },
    { name: '3 Two peaks: w = 1, let it fly', o: { fn: 'two-peaks', w: 1, boundary: 'fly', seed: 1 } },
    { name: '4 Two peaks: inertia falling 0.9 → 0.4', o: { fn: 'two-peaks', w: 0.9, wEnd: 0.4, wMode: 'linear', c1: 2, c2: 2, seed: 7 } },
    { name: '5 Himmelblau: cognitive only', o: { fn: 'himmelblau', c2: 0, seed: 1 } },
    { name: '6 Himmelblau: the ring', o: { fn: 'himmelblau', topology: 'ring', seed: 1 } },
    { name: '7 Rastrigin: social only', o: { fn: 'rastrigin', c1: 0, seed: 1 } },
    { name: '8 Rastrigin: the standard swarm', o: { fn: 'rastrigin', seed: 1 } },
  ];

  const ui = { o: { stopAtTarget: false }, trails: false, playing: null };
  let run, cur;

  /* ---------------------------------------------------------------- frames and the cursor */
  const n = () => run.cfg.n;
  const F = () => 2 * n() + 1;
  const K = () => run.iterations.length;
  const frames = (k) => (k === 0 ? 0 : F());
  function frameAt(k, f) {
    if (k === 0) return { kind: 'start' };
    if (f === 0) return { kind: 'between' };
    if (f <= n()) return { kind: 'move', i: f - 1 };
    if (f <= 2 * n()) return { kind: 'eval', i: f - n() - 1 };
    return { kind: 'share' };
  }
  function restart() {
    stop();
    run = PSO.run(ui.o);
    cur = { k: 0, f: 0 };
    syncControls();
    render();
  }
  function step() {
    if (cur.k > 0 && cur.f < F()) cur.f++;
    else if (cur.k < K()) { cur.k++; cur.f = 1; } else return false;
    return true;
  }
  function back() {
    if (cur.k === 0) return;
    if (cur.f > 1) cur.f--;
    else if (cur.k === 1) cur = { k: 0, f: 0 };
    else { cur.k--; cur.f = F(); }
  }
  /** To the end of this stage, or of the next one. */
  function stepStage() {
    const ends = [n(), 2 * n(), F()];
    if (cur.k === 0 || cur.f === F()) { if (cur.k === K()) return false; cur.k++; cur.f = n(); return true; }
    cur.f = ends.find((e) => e > cur.f);
    return true;
  }
  function stepIter() {
    if (cur.k > 0 && cur.f < F()) cur.f = F();
    else if (cur.k < K()) { cur.k++; cur.f = F(); } else return false;
    return true;
  }
  const jump = (k) => { stop(); cur = k === 0 ? { k: 0, f: 0 } : { k, f: F() }; render(); };

  /** The swarm as it stands at the cursor. */
  function swarmAt(k, f) {
    if (k === 0) return { ...run.states[0], fresh: null };
    if (f === F()) return { ...run.states[k], fresh: null };
    const it = run.iterations[k - 1], base = run.states[k - 1];
    const s = { x: base.x.map((q) => [...q]), v: base.v.map((q) => [...q]), f: [...base.f], p: base.p.map((q) => [...q]), pf: [...base.pf], nb: [...base.nb], swarm: base.swarm, best: base.best };
    for (let j = 0; j < Math.min(f, n()); j++) { s.x[j] = it.moves[j].xNew; s.v[j] = it.moves[j].vAfter; s.f[j] = null; }
    for (let j = 0; j < Math.max(0, f - n()); j++) { const e = it.evals[j]; s.f[j] = e.fit; if (e.improved) { s.p[j] = e.x; s.pf[j] = e.fit; } }
    return s;
  }
  /** The positions of the last few iterations, for the trails. */
  const trailOf = (k, i, s) => { const out = []; for (let t = Math.max(0, k - 5); t < k; t++) out.push(run.states[t].x[i]); out.push(s.x[i]); return out; };

  /* ---------------------------------------------------------------- the landscape */
  const VIRIDIS = [[68, 1, 84], [72, 40, 120], [62, 74, 137], [49, 104, 142], [38, 130, 142], [31, 158, 137], [53, 183, 121], [109, 205, 89], [180, 222, 44], [253, 231, 37]];
  const ramp = (t) => { const u = Math.max(0, Math.min(1, t)) * (VIRIDIS.length - 1); const a = Math.floor(u), b = Math.min(VIRIDIS.length - 1, a + 1), r = u - a; return VIRIDIS[a].map((c, k) => Math.round(c + (VIRIDIS[b][k] - c) * r)); };
  const heat = {};
  function heatImage(land) {
    if (heat[land.id]) return heat[land.id];
    const N = 160, c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d'), img = g.createImageData(N, N);
    for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
      const x = land.lo + ((q + 0.5) / N) * (land.hi - land.lo), y = land.hi - ((r + 0.5) / N) * (land.hi - land.lo);
      // brighter = better, linear in fitness as the GA's heatmap
      const t = (land.fit(x, y) - land.range.min) / (land.range.max - land.range.min);
      const [R, G, B] = ramp(t), o = (r * N + q) * 4;
      img.data[o] = R; img.data[o + 1] = G; img.data[o + 2] = B; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return (heat[land.id] = c.toDataURL());
  }
  const L = { x0: 64, y0: 12, size: 470 };
  function drawLandscape(fr, s) {
    const land = run.land, { lo, hi } = land, S = L.size;
    const sx = (x) => L.x0 + ((x - lo) / (hi - lo)) * S, sy = (y) => L.y0 + ((hi - y) / (hi - lo)) * S;
    const inside = (p) => p[0] >= lo && p[0] <= hi && p[1] >= lo && p[1] <= hi;
    const edge = (p) => [Math.max(lo, Math.min(hi, p[0])), Math.max(lo, Math.min(hi, p[1]))];
    const focus = fr.kind === 'move' || fr.kind === 'eval' ? fr.i : null;
    let h = `<image href="${heatImage(land)}" x="${L.x0}" y="${L.y0}" width="${S}" height="${S}" preserveAspectRatio="none" style="image-rendering:pixelated"/>`;
    h += `<rect x="${L.x0}" y="${L.y0}" width="${S}" height="${S}" fill="none" stroke="var(--axis)" stroke-width="1.5"/>`;
    [lo, (lo + hi) / 2, hi].forEach((v) => { h += `<text x="${sx(v)}" y="${L.y0 + S + 20}" text-anchor="middle">${num(v)}</text><text x="${L.x0 - 8}" y="${sy(v) + 5}" text-anchor="end">${num(v)}</text>`; });
    h += `<text class="strong" x="${L.x0 + S / 2}" y="${L.y0 + S + 42}" text-anchor="middle">x</text><text class="strong" x="16" y="${L.y0 + S / 2}">y</text>`;
    // the bar of colours
    const bx = L.x0 + S + 22;
    for (let k = 0; k < 40; k++) { const [R, G, B] = ramp(1 - k / 39); h += `<rect x="${bx}" y="${L.y0 + (k * S) / 40}" width="18" height="${S / 40 + 0.5}" fill="rgb(${R},${G},${B})"/>`; }
    h += `<text x="${bx + 24}" y="${L.y0 + 12}">${land.goal === 'maximise' ? 'high f' : 'low f'}</text><text x="${bx + 24}" y="${L.y0 + S}">${land.goal === 'maximise' ? 'low f' : 'high f'}</text><text x="${bx + 24}" y="${L.y0 + S / 2}" class="strong">better ↑</text>`;
    // the optima
    land.optima.forEach((o) => { h += `<circle cx="${sx(o[0])}" cy="${sy(o[1])}" r="11" fill="none" stroke="#fff" stroke-width="4"/><circle cx="${sx(o[0])}" cy="${sy(o[1])}" r="11" fill="none" stroke="#111" stroke-width="1.8" stroke-dasharray="3 3"/>`; });
    const N = n();
    if (ui.trails && cur.k > 0) for (let i = 0; i < N; i++) h += `<polyline class="trail" points="${trailOf(cur.k, i, s).filter(inside).map((p) => `${sx(p[0])},${sy(p[1])}`).join(' ')}"/>`;
    // the ring's listening lines: each particle to the personal best it follows
    if (run.cfg.topology === 'ring') for (let i = 0; i < N; i++) { const g = s.p[s.nb[i]]; if (s.nb[i] !== i && inside(s.x[i])) h += `<line class="nbl" x1="${sx(s.x[i][0])}" y1="${sy(s.x[i][1])}" x2="${sx(g[0])}" y2="${sy(g[1])}"/>`; }
    for (let i = 0; i < N; i++) {
      const p = s.p[i], x = s.x[i];
      if (inside(x)) h += `<line class="pbl" x1="${sx(x[0])}" y1="${sy(x[1])}" x2="${sx(p[0])}" y2="${sy(p[1])}"/>`;
      h += `<circle class="pb" cx="${sx(p[0])}" cy="${sy(p[1])}" r="${i === focus ? 8 : 6}"/>`;
    }
    for (let i = 0; i < N; i++) {
      const x = s.x[i], v = s.v[i];
      if (!inside(x)) {
        // outside: an arrowhead on the frame's edge, pointing where it is, with how far out
        const e = edge(x), ex = sx(e[0]), ey = sy(e[1]), a = Math.atan2(-(x[1] - e[1]), x[0] - e[0]);
        const tri = [[0, 0], [-16, -8], [-16, 8]].map(([u, w]) => `${ex + u * Math.cos(a) - w * Math.sin(a)},${ey + u * Math.sin(a) + w * Math.cos(a)}`).join(' ');
        h += `<polygon class="pt out" points="${tri}"/>`;
        if (i === focus || s.x.filter((q) => !inside(q)).length <= 3) h += `<text class="outlab" x="${Math.min(L.x0 + S - 4, Math.max(L.x0 + 4, ex))}" y="${Math.min(L.y0 + S - 6, Math.max(L.y0 + 16, ey + 18))}" text-anchor="middle">${sig(Math.hypot(x[0] - e[0], x[1] - e[1]))} out</text>`;
        continue;
      }
      const tip = [x[0] + v[0], x[1] + v[1]];
      h += `<line class="vel" x1="${sx(x[0])}" y1="${sy(x[1])}" x2="${sx(tip[0])}" y2="${sy(tip[1])}" marker-end="url(#ah)"/>`;
      h += `<circle class="pt${i === focus ? ' cur' : ''}" cx="${sx(x[0])}" cy="${sy(x[1])}" r="${i === focus ? 8 : 6}"/>`;
    }
    const b = s.best.x;
    h += `<path d="M${sx(b[0]) - 9},${sy(b[1]) - 9}l18,18m0,-18l-18,18" stroke="#111" stroke-width="5"/><path d="M${sx(b[0]) - 9},${sy(b[1]) - 9}l18,18m0,-18l-18,18" stroke="#fff" stroke-width="2"/>`;
    $('land').innerHTML = `<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0L10,5L0,10z" fill="#fff"/></marker></defs>` + h;
    const outside = s.x.filter((q) => !inside(q)).length;
    $('landkey').innerHTML = `<span><i style="border-color:#fff;background:#111;height:4px"></i>particle, its line = velocity</span><span><i style="border-color:var(--s3)"></i>personal best ○, joined to its particle</span>${run.cfg.topology === 'ring' ? '<span><i style="border-color:var(--flip);border-top-style:dashed"></i>follows this best</span>' : ''}<span>× best so far</span><span>◌ optimum</span>${outside ? `<span style="color:var(--flip-ink);font-weight:700">▶ ${outside} outside the bounds, not evaluated</span>` : ''}<span>${land.formula}${land.goal === 'minimise' ? ' · minimised: fitness = −f' : ''}</span>`;
  }

  /* ---------------------------------------------------------------- the middle panel: one particle's move, or who listens to whom */
  const ARROW = (cls, a, b, T, id) => `<line class="arr ${cls}" x1="${T(a)[0]}" y1="${T(a)[1]}" x2="${T(b)[0]}" y2="${T(b)[1]}" marker-end="url(#${id})"/>`;
  function frameFor(points, W, H, pad) {
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    let span = Math.max(x1 - x0, y1 - y0, 1e-6) * (1 + pad);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const scale = Math.min(W, H) / span;
    return { scale, T: (p) => [W / 2 + (p[0] - cx) * scale + 20, H / 2 - (p[1] - cy) * scale + 18], span };
  }
  function scaleBar(scale, x, y) {
    const raw = 120 / scale, mag = 10 ** Math.floor(Math.log10(raw)), unit = [1, 2, 5, 10].map((m) => m * mag).filter((u) => u <= raw).pop();
    return `<line x1="${x}" y1="${y}" x2="${x + unit * scale}" y2="${y}" stroke="var(--ink)" stroke-width="3"/><text x="${x}" y="${y - 7}">${sig(unit)}</text>`;
  }
  const markers = `<defs>${['in', 'cog', 'soc', 'new', 'moved'].map((c) => `<marker id="m-${c}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0L10,5L0,10z" class="mk-${c}" style="fill:var(${{ in: '--ink2', cog: '--s3', soc: '--flip', new: '--acc', moved: '--s1' }[c]})"/></marker>`).join('')}</defs>`;
  function drawMove(m) {
    const X = m.x, A = add(X, m.inertia), B = add(A, m.cog), C = add(B, m.soc), V = add(X, m.vNew), Xn = m.xNew;
    const { T, scale } = frameFor([X, A, B, C, m.p, m.g, Xn], 520, 430, 0.25);
    let h = markers;
    // the walls, where in view
    const lo = run.land.lo, hi = run.land.hi;
    [lo, hi].forEach((wv) => {
      const a = T([wv, 0])[0], b = T([0, wv])[1];
      if (a > 0 && a < 584) h += `<line class="wall" x1="${a}" y1="0" x2="${a}" y2="470"/><text class="outlab" x="${a + (wv === lo ? 6 : -6)}" y="462" text-anchor="${wv === lo ? 'start' : 'end'}">x = ${num(wv)}</text>`;
      if (b > 0 && b < 470) h += `<line class="wall" x1="0" y1="${b}" x2="584" y2="${b}"/><text class="outlab" x="8" y="${b + (wv === lo ? -6 : 16)}">y = ${num(wv)}</text>`;
    });
    h += `<line class="full cog" x1="${T(X)[0]}" y1="${T(X)[1]}" x2="${T(m.p)[0]}" y2="${T(m.p)[1]}"/><line class="full soc" x1="${T(X)[0]}" y1="${T(X)[1]}" x2="${T(m.g)[0]}" y2="${T(m.g)[1]}"/>`;
    if (len(m.inertia) > 1e-9) h += ARROW('in', X, A, T, 'm-in');
    if (len(m.cog) > 1e-9) h += ARROW('cog', A, B, T, 'm-cog');
    if (len(m.soc) > 1e-9) h += ARROW('soc', B, C, T, 'm-soc');
    h += ARROW('new', X, V, T, 'm-new');
    if (m.limited.some(Boolean)) h += `<circle class="ghost" cx="${T(C)[0]}" cy="${T(C)[1]}" r="7"/><text class="outlab" x="${T(C)[0] + 10}" y="${T(C)[1] - 8}">without the limit</text>`;
    if (m.walls.some(Boolean)) h += `<circle class="ghost" cx="${T(m.xRaw)[0]}" cy="${T(m.xRaw)[1]}" r="7"/><line class="full soc" x1="${T(m.xRaw)[0]}" y1="${T(m.xRaw)[1]}" x2="${T(Xn)[0]}" y2="${T(Xn)[1]}"/>`;
    const lab = (p, text, dx, dy, cls = '') => `<text class="lab ${cls}" x="${T(p)[0] + dx}" y="${T(p)[1] + dy}">${text}</text>`;
    const pAtX = len(sub(m.p, X)) * scale < 14;
    h += `<circle class="pb" cx="${T(m.p)[0]}" cy="${T(m.p)[1]}" r="${pAtX ? 15 : 10}"/>${lab(m.p, pAtX ? 'p = x' : 'p', pAtX ? 18 : 12, pAtX ? 20 : -8, 'strong')}`;
    if (m.gi !== null) h += `<path d="M${T(m.g)[0] - 8},${T(m.g)[1] - 8}l16,16m0,-16l-16,16" stroke="var(--flip)" stroke-width="4"/>${lab(m.g, `g (particle ${m.gi + 1}'s p)`, 12, 18, 'strong')}`;
    h += `<circle class="pt cur" cx="${T(X)[0]}" cy="${T(X)[1]}" r="9"/>${pAtX ? '' : lab(X, 'x', -22, -8, 'strong')}`;
    h += `<circle class="pt" cx="${T(Xn)[0]}" cy="${T(Xn)[1]}" r="9" style="fill:none;stroke:var(--s1);stroke-width:3"/>${lab(Xn, 'new x', 12, 18, 'strong')}`;
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const side = (a, b, text) => { const [x1, y1] = T(a), [x2, y2] = T(b), d = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / d, ny = (x2 - x1) / d; const [mx, my] = [(x1 + x2) / 2 + nx * 16, (y1 + y2) / 2 + ny * 16]; return `<text class="lab" x="${mx}" y="${my + 5}" text-anchor="${nx < -0.3 ? 'end' : nx > 0.3 ? 'start' : 'middle'}">${text}</text>`; };
    if (len(m.inertia) > 1e-9) h += side(X, A, `w·v ${sig(len(m.inertia))}`);
    if (len(m.cog) > 1e-9) h += side(A, B, `cognitive ${sig(len(m.cog))}`);
    if (len(m.soc) > 1e-9) h += side(B, C, `social ${sig(len(m.soc))}`);
    h += side(V, X, `new v ${sig(len(m.vNew))}`);
    h += scaleBar(scale, 24, 500);
    $('vec').innerHTML = h;
    $('vectitle').textContent = `Particle ${m.i + 1}'s new velocity`;
    $('vecnote').textContent = 'zoomed in on this particle · the bar shows the scale';
    $('veckey').innerHTML = `<span><i style="border-color:var(--ink2)"></i>inertia w·v</span><span><i style="border-color:var(--s3)"></i>cognitive c₁r₁(p − x)</span><span><i style="border-color:var(--flip)"></i>social c₂r₂(g − x)</span><span><i style="border-color:var(--acc)"></i>new v</span><span>dashed: all the way to p and to g</span>`;
  }
  function drawEval(e, m) {
    const pts = [m.x, e.x, e.pOld].concat(e.improved ? [] : []);
    const { T, scale } = frameFor(pts, 520, 430, 0.6);
    let h = markers + ARROW('moved', m.x, e.x, T, 'm-moved');
    const lab = (p, text, dx, dy) => `<text class="lab strong" x="${T(p)[0] + dx}" y="${T(p)[1] + dy}">${text}</text>`;
    h += `<circle class="pt" cx="${T(m.x)[0]}" cy="${T(m.x)[1]}" r="7" style="opacity:.5"/>${lab(m.x, 'was here', -70, -10)}`;
    h += `<circle class="pb" cx="${T(e.pOld)[0]}" cy="${T(e.pOld)[1]}" r="11" ${e.improved ? 'style="opacity:.45"' : ''}/>${lab(e.pOld, e.improved ? 'old p' : 'p (kept)', 14, -8)}`;
    if (e.improved) h += `<circle class="pb" cx="${T(e.x)[0]}" cy="${T(e.x)[1]}" r="15" style="stroke-width:4"/>`;
    h += `<circle class="pt cur" cx="${T(e.x)[0]}" cy="${T(e.x)[1]}" r="9"/>${lab(e.x, e.improved ? 'x = new p' : 'x', 14, 22)}`;
    h += scaleBar(scale, 24, 500);
    $('vec').innerHTML = h;
    $('vectitle').textContent = `Particle ${e.i + 1}: better than its personal best?`;
    $('vecnote').textContent = '';
    $('veckey').innerHTML = `<span><i style="border-color:var(--s1)"></i>this iteration's move</span><span><i style="border-color:var(--s3)"></i>personal best</span>`;
  }
  /** Who listens to whom: the particles round a circle, each with an arrow to the particle whose personal best it follows. */
  function drawListen(s, before) {
    const N = n(), R = 190, cx = 292, cy = 250;
    const at = (i) => [cx + R * Math.sin((2 * Math.PI * i) / N), cy - R * Math.cos((2 * Math.PI * i) / N)];
    let h = `<defs><marker id="m-l" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0L10,5L0,10z" style="fill:var(--ink2)"/></marker><marker id="m-lc" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0L10,5L0,10z" style="fill:var(--acc)"/></marker></defs>`;
    const changed = (i) => before && before.nb[i] !== s.nb[i];
    for (let i = 0; i < N; i++) {
      const j = s.nb[i];
      if (j === i) continue;
      const a = at(i), b = at(j), d = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
      h += `<line class="listen${changed(i) ? ' changed' : ''}" x1="${a[0] + u[0] * 14}" y1="${a[1] + u[1] * 14}" x2="${b[0] - u[0] * 16}" y2="${b[1] - u[1] * 16}" marker-end="url(#${changed(i) ? 'm-lc' : 'm-l'})"/>`;
    }
    const leads = new Set(s.nb);
    for (let i = 0; i < N; i++) {
      const [x, y] = at(i);
      h += `<circle class="node${leads.has(i) ? ' lead' : ''}${changed(i) ? ' changed' : ''}" cx="${x}" cy="${y}" r="13"/><text class="strong" x="${x}" y="${y + 5}" text-anchor="middle" style="font-size:12px;${leads.has(i) ? 'fill:#fff' : ''}">${i + 1}</text>`;
    }
    h += `<text x="${cx}" y="${cy - 8}" text-anchor="middle" class="strong" style="font-size:16px">${run.cfg.topology === 'ring' ? 'the ring' : 'the swarm'}</text><text x="${cx}" y="${cy + 14}" text-anchor="middle">${run.cfg.topology === 'ring' ? 'each listens to itself and its two neighbours' : 'everyone listens to everyone'}</text>`;
    $('vec').innerHTML = h;
    $('vectitle').textContent = 'Who follows whose personal best';
    $('vecnote').textContent = `${leads.size} ${leads.size === 1 ? 'best is' : 'bests are'} followed`;
    $('veckey').innerHTML = `<span><i style="border-color:var(--flip);border-top-width:12px;border-radius:6px;width:12px"></i>followed (a neighbourhood best)</span><span><i style="border-color:var(--ink2)"></i>arrow: follows</span>${before ? '<span><i style="border-color:var(--acc)"></i>changed in this share</span>' : ''}`;
  }

  /* ---------------------------------------------------------------- the step panel */
  function stepPanel(fr, s) {
    const c = run.cfg;
    const formula = `<div class="formula">v ← w·v + c₁·r₁·(p − x) + c₂·r₂·(g − x) · x ← x + v · w = ${num(fr.w ?? 0, 4)}, c₁ = ${sig(c.c1)}, c₂ = ${sig(c.c2)}</div>`;
    if (fr.kind === 'start' || fr.kind === 'between') {
      $('steptitle').textContent = 'Before the first iteration';
      $('stepnote').textContent = `${c.n} particles`;
      return `<p>${c.n} particles are placed uniformly at random over ${num(run.land.lo)} … ${num(run.land.hi)} in x and in y, each with a random velocity of up to a quarter of the range in each direction${c.v0 === 'zero' ? ' (here: none)' : ''}.</p><p>Each is evaluated; where it starts is its first personal best. The best of them, particle ${s.swarm + 1} with fitness ${sig(s.pf[s.swarm])}, is ${c.topology === 'ring' ? 'the best its two neighbours can see' : 'the swarm best everyone will follow'}.</p>
        <p>Each iteration then has three stages: every particle <b>moves</b> using the bests as they stand now; every particle is <b>evaluated</b> and keeps or replaces its personal best; the bests are <b>shared</b>.</p>${formula.replace(/w = [^,]*, /, `w = ${num(c.w, 4)}${c.wMode === 'linear' ? ` falling to ${num(c.wEnd, 2)}` : ''}, `)}`;
    }
    const it = run.iterations[cur.k - 1];
    if (fr.kind === 'move') {
      const m = it.moves[fr.i];
      $('steptitle').textContent = `Particle ${m.i + 1} moves`;
      $('stepnote').textContent = `${m.i + 1} of ${c.n} · it follows particle ${m.gi + 1}'s best`;
      const row = (name, a, cls = '') => `<tr class="${cls}"><td>${name}</td><td>${sig(a[0])}</td><td>${sig(a[1])}</td></tr>`;
      let h = formula.replace(/w = [^,]*/, `w = ${num(m.w, 4)}`);
      h += `<table class="t"><thead><tr><th></th><th>x</th><th>y</th></tr></thead><tbody>
        ${row('position x', m.x)}${row('velocity v', m.v)}${row('personal best p', m.p)}${row(`g: particle ${m.gi + 1}'s p`, m.g)}
        ${row('r₁ (drawn now)', m.r1)}${row('r₂ (drawn now)', m.r2)}
        ${row('inertia w·v', m.inertia)}${row('cognitive c₁·r₁·(p − x)', m.cog)}${row('social c₂·r₂·(g − x)', m.soc)}
        ${row('new v', m.vNew, 'now')}${row('new x = x + v', m.xRaw)}</tbody></table>`;
      const events = [];
      m.limited.forEach((l, d) => l && events.push(`The speed limit cut v${'xy'[d]} from ${sig(m.raw[d])} to ${sig(m.vNew[d])} (vmax = ${sig(m.limit)}).`));
      m.walls.forEach((wl, d) => {
        if (!wl) return;
        if (wl.kind === 'absorb') events.push(`${'xy'[d]} would be ${sig(m.xRaw[d])}, past the wall at ${num(wl.wall)}: absorbed. It stops at the wall and v${'xy'[d]} becomes 0.`);
        else events.push(`${'xy'[d]} would be ${sig(m.xRaw[d])}, past the wall at ${num(wl.wall)}: reflected to ${sig(m.xNew[d])}${wl.past ? ' (so far out it stops at the far wall)' : ''}, and v${'xy'[d]} reverses.`);
      });
      if (c.boundary === 'fly' && (m.xNew[0] < run.land.lo || m.xNew[0] > run.land.hi || m.xNew[1] < run.land.lo || m.xNew[1] > run.land.hi)) events.push('It is now outside the bounds and flies on: it will not be evaluated there.');
      h += events.map((e) => `<div class="event">${e}</div>`).join('');
      const r = m.r1[0] !== m.r1[1] ? `<p class="muted">r₁ is drawn separately for x and for y (${num(m.r1[0], 3)} and ${num(m.r1[1], 3)}), so the cognitive pull is not aimed straight at p.</p>` : '';
      return h + r + `<div class="outcome">Particle ${m.i + 1} goes from ${pt(m.x)} to ${pt(m.xNew)}: a step of ${sig(len(sub(m.xNew, m.x)))}.</div>`;
    }
    if (fr.kind === 'eval') {
      const e = it.evals[fr.i];
      $('steptitle').textContent = `Particle ${e.i + 1}: evaluated`;
      $('stepnote').textContent = `${e.i + 1} of ${c.n}`;
      const fx = (q) => (run.land.goal === 'minimise' ? `f = ${sig(-q)}, fitness ${sig(q)}` : `f = ${sig(q)}`);
      let h = `<table class="t"><thead><tr><th></th><th>place</th><th>fitness</th></tr></thead><tbody><tr><td>now</td><td>${pt(e.x)}</td><td>${e.inside ? fx(e.fit) : 'outside: not evaluated'}</td></tr><tr><td>personal best</td><td>${pt(e.pOld)}</td><td>${fx(e.pfOld)}</td></tr></tbody></table>`;
      h += `<p class="muted">A personal best moves only to a strictly better place.${run.land.goal === 'minimise' ? ' f is minimised, so fitness = −f: higher is better.' : ''}</p>`;
      return h + `<div class="outcome ${e.improved ? 'dep' : 'quiet'}">${!e.inside ? 'Outside the bounds: not evaluated, so the personal best stays.' : e.improved ? `Better: ${sig(e.fit)} > ${sig(e.pfOld)}. Its personal best moves here.` : `Not better (${sig(e.fit)} ≤ ${sig(e.pfOld)}): the personal best stays.`}</div>`;
    }
    const sh = it.share;
    $('steptitle').textContent = 'Share: the neighbourhood bests';
    $('stepnote').textContent = c.topology === 'ring' ? 'ring' : 'swarm';
    const changes = sh.nb.map((j, i) => [i, sh.before.nb[i], j]).filter(([, a, b]) => a !== b);
    let h = `<p>Each particle now follows the best personal best ${c.topology === 'ring' ? 'among itself and its two neighbours' : 'in the whole swarm'}; a tie goes to the lowest-numbered.</p>`;
    if (c.topology === 'swarm') h += `<p>The swarm best is particle ${sh.swarm + 1}'s, fitness ${sig(s.pf[sh.swarm])}${sh.before.swarm !== sh.swarm ? ` (it was particle ${sh.before.swarm + 1}'s)` : ''}.</p>`;
    else h += changes.length ? `<table class="t"><thead><tr><th>particle</th><th>followed</th><th>now follows</th></tr></thead><tbody>${changes.slice(0, 9).map(([i, a, b]) => `<tr><td>${i + 1}</td><td>${a + 1}</td><td>${b + 1}</td></tr>`).join('')}${changes.length > 9 ? `<tr class="more"><td colspan="3">and ${changes.length - 9} more</td></tr>` : ''}</tbody></table>` : '<p>No particle changes whom it follows.</p>';
    return h + `<div class="outcome ${sh.improvedBest ? 'dep' : 'quiet'}">${sh.improvedBest ? `A new best so far: ${sig(sh.best.f)} at ${pt(sh.best.x)}, particle ${sh.best.particle + 1}.` : `The best so far stays ${sig(sh.best.f)}, from iteration ${sh.best.iteration}.`}</div>`;
  }

  /* ---------------------------------------------------------------- over time */
  function chart(id, W, H, series, yLabel, refs, upto) {
    const T = run.cfg.iterations, M = { l: 62, r: 16, t: 26, b: 34 };
    const all = series.flatMap((s) => s.values.slice(0, upto + 1)).filter((v) => v !== null && Number.isFinite(v)).concat(refs.map((r) => r.v));
    let lo = Math.min(...all), hi = Math.max(...all);
    if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
    const X = (t) => M.l + (t / T) * (W - M.l - M.r), Y = (v) => H - M.b - ((v - lo) / (hi - lo)) * (H - M.t - M.b);
    let h = `<text class="strong" x="${M.l}" y="16">${yLabel}</text>`;
    [lo, (lo + hi) / 2, hi].forEach((v) => { h += `<line class="gridline" x1="${M.l}" x2="${W - M.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${M.l - 6}" y="${Y(v) + 4}" text-anchor="end">${sig(v)}</text>`; });
    h += `<line class="axis" x1="${M.l}" x2="${W - M.r}" y1="${H - M.b}" y2="${H - M.b}"/><text x="${M.l}" y="${H - 12}">0</text><text x="${W - M.r}" y="${H - 12}" text-anchor="end">${T}</text><text x="${(M.l + W) / 2}" y="${H - 12}" text-anchor="middle">iteration</text>`;
    refs.forEach((r) => { h += `<line class="opt" x1="${M.l}" x2="${W - M.r}" y1="${Y(r.v)}" y2="${Y(r.v)}"/><text x="${W - M.r - 4}" y="${Y(r.v) - 5}" text-anchor="end" style="fill:var(--good);font-weight:700">${r.label}</text>`; });
    let lx = M.l + (W > 600 ? 300 : 90);
    series.forEach((s) => {
      const pts = s.values.slice(0, upto + 1).map((v, t) => (v === null ? null : `${X(t)},${Y(v)}`)).filter(Boolean).join(' ');
      h += `<polyline class="${s.cls}" points="${pts}"/>`;
      h += `<line class="${s.cls}" x1="${lx}" x2="${lx + 22}" y1="12" y2="12"/><text x="${lx + 27}" y="16">${s.label}</text>`;
      lx += 36 + s.label.length * 7;
    });
    const k = cur.k;
    h += `<line class="cursor" x1="${X(k)}" x2="${X(k)}" y1="${M.t}" y2="${H - M.b}"/>`;
    const el = $(id);
    el.innerHTML = h;
    el.onclick = (ev) => { const r = el.getBoundingClientRect(); const t = Math.round(((ev.clientX - r.left - M.l) / (W - M.l - M.r)) * T); jump(Math.max(0, Math.min(K(), t))); };
  }
  function overTime() {
    const ms = run.metrics, upto = cur.f === F() || cur.k === 0 ? cur.k : cur.k - 1;
    const goal = run.land.goal, show = (v) => (v === null ? null : goal === 'minimise' ? -v : v);
    chart('series', 820, 226, [
      { label: 'best so far', cls: 'sbest', values: ms.map((m) => show(m.best)) },
      { label: 'mean now', cls: 'smean', values: ms.map((m) => show(m.mean)) },
      { label: 'mean personal best', cls: 'sib', values: ms.map((m) => show(m.meanP)) },
    ], `f · ${goal === 'minimise' ? 'lower' : 'higher'} is better`, [{ v: show(run.land.range.max), label: `optimum ${sig(show(run.land.range.max))}` }], upto);
    chart('spread', 460, 226, [
      { label: 'spread', cls: 'sbest', values: ms.map((m) => m.spread) },
      { label: 'mean speed', cls: 'sib', values: ms.map((m) => m.speed) },
    ], 'distance', [], upto);
    const picks = [...new Set([1, 5, 10, 25, K()].filter((t) => t <= K() && t >= 1))];
    $('film').innerHTML = picks.map((t) => {
      const s = run.states[t], land = run.land, S = 104, sx = (x) => ((x - land.lo) / (land.hi - land.lo)) * S, sy = (y) => ((land.hi - y) / (land.hi - land.lo)) * S;
      const dots = s.x.filter((q) => q[0] >= land.lo && q[0] <= land.hi && q[1] >= land.lo && q[1] <= land.hi).map((q) => `<circle cx="${sx(q[0])}" cy="${sy(q[1])}" r="2.6" fill="#fff" stroke="#111" stroke-width="1"/>`).join('');
      const m = run.metrics[t];
      return `<button class="frame${cur.k === t && cur.f === F() ? ' cur' : ''}" data-t="${t}"><svg viewBox="0 0 ${S} ${S}"><image href="${heatImage(land)}" width="${S}" height="${S}" preserveAspectRatio="none"/>${dots}</svg>iteration ${t}<small>spread ${sig(m.spread)}</small></button>`;
    }).join('');
    $('film').querySelectorAll('.frame').forEach((b) => (b.onclick = () => jump(Number(b.dataset.t))));
  }

  /* ---------------------------------------------------------------- the whole screen */
  function render() {
    const fr = frameAt(cur.k, cur.f);
    if (cur.k > 0) fr.w = run.iterations[cur.k - 1].w;
    const s = swarmAt(cur.k, cur.f);
    const stageOf = { move: 0, eval: 1, share: 2 };
    $('ribbon').querySelectorAll('li').forEach((li, k) => {
      const st = stageOf[fr.kind];
      li.className = cur.k === 0 ? '' : st === k ? 'cur' : st > k || cur.f === F() ? 'done' : '';
    });
    $('gentitle').textContent = `Iteration ${cur.k} of ${K()}`;
    const best = s.best;
    $('genline').textContent = cur.k === 0 ? 'the swarm placed' : `${cur.f === F() ? 'complete' : ['moving', 'evaluating', 'sharing'][stageOf[fr.kind]]} · best so far ${sig(run.land.goal === 'minimise' ? -best.f : best.f)}`;
    $('subtitle').textContent = `${run.land.name} · ${run.cfg.topology === 'ring' ? 'ring' : 'swarm'} · ${{ absorb: 'walls absorb', reflect: 'walls reflect', fly: 'particles may fly out' }[run.cfg.boundary]}${run.stopped.why === 'target' ? ` · stops within ε at ${run.stopped.at}` : ''}`;
    drawLandscape(fr, s);
    if (fr.kind === 'move') drawMove(run.iterations[cur.k - 1].moves[fr.i]);
    else if (fr.kind === 'eval') drawEval(run.iterations[cur.k - 1].evals[fr.i], run.iterations[cur.k - 1].moves[fr.i]);
    else drawListen(s, fr.kind === 'share' ? run.iterations[cur.k - 1].share.before : null);
    $('stepbody').innerHTML = stepPanel(fr, s);
    overTime();
    window.MOCK.cur = cur;
  }

  /* ---------------------------------------------------------------- controls */
  function stop() { if (ui.playing) { clearInterval(ui.playing); ui.playing = null; $('play').innerHTML = '▶ Run <kbd>Space</kbd>'; } }
  function play() {
    if (ui.playing) return stop();
    $('play').innerHTML = '⏸ Pause <kbd>Space</kbd>';
    ui.playing = setInterval(() => { if (!stepIter()) stop(); render(); }, 120);
  }
  function syncControls() {
    const c = run.cfg;
    $('seed').value = c.seed; $('topology').value = c.topology; $('boundary').value = c.boundary; $('w').value = c.w; $('wMode').value = c.wMode; $('wEnd').value = c.wEnd;
    $('c1').value = c.c1; $('c2').value = c.c2; $('vmax').value = c.vmax; $('n').value = c.n; $('fn').value = c.fn; $('trails').checked = ui.trails; $('target').checked = c.stopAtTarget;
    $('wEndField').hidden = c.wMode !== 'linear';
  }
  const read = { seed: Number, topology: String, boundary: String, w: Number, wMode: String, wEnd: Number, c1: Number, c2: Number, vmax: Number, n: Number, fn: String };
  Object.entries(read).forEach(([id, as]) => ($(id).onchange = () => { ui.o[id] = as($(id).value); restart(); }));
  $('target').onchange = () => { ui.o.stopAtTarget = $('target').checked; restart(); };
  $('trails').onchange = () => { ui.trails = $('trails').checked; render(); };
  $('preset').innerHTML = PRESETS.map((p, k) => `<option value="${k}">${p.name}</option>`).join('');
  $('preset').onchange = () => { ui.o = { stopAtTarget: false, ...PRESETS[Number($('preset').value)].o }; restart(); };
  $('reset').onclick = () => { cur = { k: 0, f: 0 }; stop(); render(); };
  $('back').onclick = () => { stop(); back(); render(); };
  $('step').onclick = () => { stop(); step(); render(); };
  $('stagebtn').onclick = () => { stop(); stepStage(); render(); };
  $('iterbtn').onclick = () => { stop(); stepIter(); render(); };
  $('play').onclick = play;
  $('toend').onclick = () => { stop(); cur = { k: K(), f: F() }; render(); };
  $('theme').onclick = () => { document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? '' : 'dark'; render(); };
  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, select')) return;
    if (e.key === 'ArrowRight' && e.shiftKey) { stop(); stepStage(); render(); }
    else if (e.key === 'ArrowRight') { stop(); step(); render(); }
    else if (e.key === 'ArrowLeft') { stop(); back(); render(); }
    else if (e.key === 'g' || e.key === 'G') { stop(); stepIter(); render(); }
    else if (e.key === ' ') { e.preventDefault(); play(); }
    else return;
    e.preventDefault();
  });
  function fit() { const c = $('canvas'), s = Math.min(innerWidth / 1920, innerHeight / 1080); c.style.transform = `translate(-50%, -50%) scale(${s})`; }
  addEventListener('resize', fit);
  fit();
  window.MOCK = { frameAt, swarmAt, get run() { return run; }, cur: null, step, back, stepStage, stepIter, render, setPreset: (k) => { $('preset').value = String(k); $('preset').onchange(); } };
  restart();
})();
