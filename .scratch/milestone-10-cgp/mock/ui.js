// Throwaway view code for the CGP mock.
(function () {
  'use strict';
  const { tasks, funcs, activeNodes, evolve, outputsOf, xs } = globalThis.CGP;
  const $ = (id) => document.getElementById(id);
  const demoSeed = { quadratic: 42, quartic: 42, sextic: 42, halfadder: 14, parity: 7, fulladder: 5 };

  let cfg, run, task;
  let pos = { g: 0, s: 0, m: 0 }; // s: 0 mutation, 1 evaluation, 2 selection; g = 0 is the initial parent
  let reached = 0;
  let picked = null; // a child the student clicked
  let playing = null;
  let lastWires = new Set();

  const readConfig = () => {
    const [rows, cols] = $('grid').value.split('x').map(Number);
    return { task: $('task').value, rows, cols, lambda: Number($('lambda').value), p: Number($('p').value), neutral: $('neutral').checked, seed: Number($('seed').value) || 0, limit: 2000, noXor: !$('xor').checked };
  };
  function restart() {
    stop();
    cfg = readConfig();
    run = evolve(cfg);
    task = run.task;
    pos = { g: 0, s: 0, m: 0 };
    reached = 0;
    picked = null;
    lastWires = new Set();
    $('xorfield').style.display = task.kind === 'circuit' ? '' : 'none';
    render();
  }

  /* ------------------------------------------------------------ stepping */
  const last = () => run.gens.length - 1;
  const complete = () => pos.g === 0 || pos.s === 2;
  const endOf = (g) => ({ g, s: g === 0 ? 0 : 2, m: g === 0 ? 0 : 1 });
  const go = (next) => {
    pos = next;
    reached = Math.max(reached, complete() ? pos.g : pos.g - 1);
    picked = null;
    render();
  };
  const microForward = () => {
    const l = cfg.lambda;
    if (pos.g === 0) return last() >= 1 && go({ g: 1, s: 0, m: 1 });
    if (pos.s < 2 && pos.m < l) return go({ ...pos, m: pos.m + 1 });
    if (pos.s < 2) return go({ ...pos, s: pos.s + 1, m: 1 });
    if (pos.g < last()) return go({ g: pos.g + 1, s: 0, m: 1 });
  };
  const microBack = () => {
    if (pos.g === 0) return;
    if (pos.m > 1 && pos.s < 2) return go({ ...pos, m: pos.m - 1 });
    if (pos.s > 0) return go({ ...pos, s: pos.s - 1, m: cfg.lambda });
    return go(endOf(pos.g - 1));
  };
  const stageForward = () => {
    if (pos.g === 0) return last() >= 1 && go({ g: 1, s: 0, m: cfg.lambda });
    if (pos.s < 2 && pos.m < cfg.lambda) return go({ ...pos, m: cfg.lambda });
    if (pos.s === 0) return go({ ...pos, s: 1, m: cfg.lambda });
    if (pos.s === 1) return go({ ...pos, s: 2, m: 1 });
    if (pos.g < last()) return go({ g: pos.g + 1, s: 0, m: cfg.lambda });
  };
  const generationForward = (n = 1) => {
    const g = Math.min(last(), complete() ? pos.g + n : pos.g + n - 1);
    go(endOf(g));
  };
  function stop() {
    if (playing) clearInterval(playing);
    playing = null;
    $('play').innerHTML = '▶ Run <kbd>Space</kbd>';
  }
  function toggle() {
    if (playing) return stop();
    const speed = Number($('speed').value);
    const tick = [microForward, stageForward, () => generationForward(1), () => generationForward(8)][speed];
    playing = setInterval(() => {
      tick();
      if (pos.g >= last() && complete()) stop();
    }, [900, 800, 280, 80][speed]);
    $('play').innerHTML = '⏸ Pause <kbd>Space</kbd>';
  }

  /* ------------------------------------------------------------ what is on show */
  function viewState() {
    if (pos.g === 0) return { genome: run.gens[0].parent, base: null, who: 'Initial parent', child: null };
    const gen = run.gens[pos.g];
    const before = run.gens[pos.g - 1].parent;
    const made = pos.s === 0 ? pos.m : cfg.lambda;
    if (picked !== null && picked < made) return { genome: gen.children[picked].genome, base: before, who: `Child ${picked + 1} of generation ${pos.g}`, child: picked };
    if (pos.s === 2) return { genome: gen.parent, base: before, who: gen.accepted ? `New parent (was child ${gen.chosen + 1})` : 'Parent, kept', child: null };
    return { genome: gen.children[pos.m - 1].genome, base: before, who: `Child ${pos.m} of generation ${pos.g}`, child: pos.m - 1 };
  }
  const changedNodes = (genome, base) => {
    const set = new Set();
    if (base) genome.nodes.forEach((n, i) => { const o = base.nodes[i]; if (n.f !== o.f || n.a !== o.a || n.b !== o.b) set.add(i); });
    return set;
  };

  /* ------------------------------------------------------------ formatting */
  const nameOf = (address) => (address < task.inputs.length ? task.inputs[address] : `n${address}`);
  const symOf = (node) => funcs[task.funcs[node.f]].sym;
  const lineOf = (genome, i) => {
    const node = genome.nodes[i];
    const address = i + task.inputs.length;
    return task.kind === 'curve' ? `n${address} = ${nameOf(node.a)} ${symOf(node)} ${nameOf(node.b)}` : `n${address} = ${symOf(node)}(${nameOf(node.a)}, ${nameOf(node.b)})`;
  };
  const fmtError = (e) => (task.kind === 'circuit' ? String(e) : e < 1e-9 ? '0' : e < 0.001 ? e.toExponential(1) : e.toFixed(e >= 10 ? 1 : 3));
  const errorText = (e) => (task.kind === 'circuit' ? `${e} wrong bit${e === 1 ? '' : 's'}` : `error ${fmtError(e)}`);
  const svg = (tag, attrs, text) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}>${text ?? ''}</${tag}>`;

  /* ------------------------------------------------------------ program graph */
  function layout(genome) {
    const W = 1200, H = 350, ni = task.inputs.length;
    const colW = 960 / genome.cols;
    const rowH = H / genome.rows;
    // with one row, neighbours sit at different heights, so a node may be wider than its column
    const w = Math.min(96, genome.rows === 1 ? 2 * colW - 26 : colW - 26);
    const h = Math.min(72, rowH - 22, w * 0.9);
    const rows1 = genome.rows === 1;
    const at = (address) => {
      if (address < ni) return { x: 46, y: (H / ni) * (address + 0.5), w: 56, h: 48, col: -1 };
      const i = address - ni;
      const c = Math.floor(i / genome.rows), r = i % genome.rows;
      // one row: zig-zag a little so that long wires can be told apart
      const zig = rows1 ? (c % 2 ? 56 : -56) : 0;
      return { x: 130 + colW * (c + 0.5), y: rowH * (r + 0.5) + zig, w, h, col: c };
    };
    const out = (k) => ({ x: W - 44, y: (H / genome.outs.length) * (k + 0.5), w: 68, h: 48 });
    return { at, out, colW };
  }
  const curvePath = (from, to, port, bend) => {
    const x1 = from.x + from.w / 2, y1 = from.y, x2 = to.x - to.w / 2, y2 = to.y + port;
    const dx = Math.max(36, (x2 - x1) * 0.45);
    return { d: `M${x1},${y1} C${x1 + dx},${y1 + bend} ${x2 - dx},${y2 + bend} ${x2},${y2}`, mx: (x1 + x2) / 2, my: (y1 + y2) / 2 + bend * 0.75 };
  };
  function renderGraph(view) {
    const { genome, base } = view;
    const ni = task.inputs.length;
    const L = layout(genome);
    const used = activeNodes(task, genome);
    const usedBefore = base ? activeNodes(task, base) : used;
    const changed = changedNodes(genome, base);
    const showUnused = $('unused').checked;

    const wires = [];
    const addWire = (key, from, to, port, cls, into) => {
      const bend = to.x - from.x > L.colW * 1.6 && Math.abs(to.y - from.y) < 20 ? (from.y < 175 ? -30 : 30) : 0;
      wires.push({ key, cls, into, ...curvePath(from, to, port, bend) });
    };
    const port = (box, k) => (k === 0 ? -box.h / 4 : box.h / 4);
    genome.nodes.forEach((node, i) => {
      const to = L.at(i + ni);
      ['a', 'b'].forEach((g, k) => {
        const isNew = base && base.nodes[i][g] !== node[g];
        if (used.has(i)) addWire(`${i}${g}${node[g]}`, L.at(node[g]), to, port(to, k), isNew ? 'new' : '', i);
        else if (showUnused) addWire(`${i}${g}${node[g]}`, L.at(node[g]), to, port(to, k), isNew ? 'new' : 'idle', i);
        if (isNew && (used.has(i) || usedBefore.has(i))) addWire(`${i}${g}old`, L.at(base.nodes[i][g]), to, port(to, k), 'old');
      });
      // a node that dropped out of use keeps its wires only as removed ones
      if (base && usedBefore.has(i) && !used.has(i)) ['a', 'b'].forEach((g, k) => { if (base.nodes[i][g] === node[g]) addWire(`${i}${g}gone`, L.at(node[g]), to, port(to, k), 'old'); });
    });
    genome.outs.forEach((address, k) => {
      const isNew = base && base.outs[k] !== address;
      addWire(`o${k}-${address}`, L.at(address), L.out(k), 0, isNew ? 'new' : '');
      if (isNew) addWire(`o${k}old`, L.at(base.outs[k]), L.out(k), 0, 'old');
    });

    const order = { idle: 0, old: 1, '': 2, new: 3 };
    wires.sort((p, q) => order[p.cls] - order[q.cls]);
    let html = wires.map((w) => svg('path', { d: w.d, class: `wire ${w.cls} ${lastWires.size && !lastWires.has(w.key + w.cls) && w.cls !== 'idle' ? 'fresh' : ''}`, 'data-into': w.into ?? '' })).join('');
    html += wires.filter((w) => w.cls === 'old').map((w) => svg('text', { x: w.mx, y: w.my + 7, class: 'xmark' }, '✕')).join('');
    lastWires = new Set(wires.map((w) => w.key + w.cls));

    task.inputs.forEach((name, k) => {
      const b = L.at(k);
      html += `<g class="io">${svg('rect', { x: b.x - 28, y: b.y - 24, width: 56, height: 48, rx: 10 })}${svg('text', { x: b.x, y: b.y }, name)}${svg('text', { x: b.x, y: b.y + 38, class: 'addr' }, `input ${k}`)}</g>`;
    });
    genome.nodes.forEach((node, i) => {
      const b = L.at(i + ni);
      const isUsed = used.has(i);
      const cls = `node ${isUsed ? '' : 'idle'} ${changed.has(i) ? 'changed' : ''}`;
      const sym = symOf(node);
      const size = sym.length > 1 ? Math.min(22, b.w / 3.2) : Math.min(34, b.h * 0.55);
      let g = svg('rect', { x: b.x - b.w / 2, y: b.y - b.h / 2, width: b.w, height: b.h, rx: 10 });
      g += svg('text', { x: b.x, y: b.y + 2, class: 'fn', 'font-size': size }, sym);
      g += svg('text', { x: b.x - b.w / 2 + 6, y: b.y - b.h / 2 + 14, class: 'addr' }, i + ni);
      if (changed.has(i)) g += svg('text', { x: b.x + b.w / 2 - 2, y: b.y - b.h / 2 + 4, class: 'star' }, '✱');
      if (base && isUsed && !usedBefore.has(i)) g += svg('text', { x: b.x + b.w / 2, y: b.y + b.h / 2 + 6, class: 'tag plus' }, '＋');
      if (base && !isUsed && usedBefore.has(i)) g += svg('text', { x: b.x + b.w / 2, y: b.y + b.h / 2 + 6, class: 'tag minus' }, '−');
      html += `<g class="${cls}" data-node="${i}"><title>${lineOf(genome, i)}${isUsed ? '' : ' (not in use)'}</title>${g}</g>`;
    });
    genome.outs.forEach((address, k) => {
      const b = L.out(k);
      const isNew = base && base.outs[k] !== address;
      html += `<g class="io out ${isNew ? 'changed' : ''}">${svg('rect', { x: b.x - 34, y: b.y - 24, width: 68, height: 48, rx: 10 })}${svg('text', { x: b.x, y: b.y, 'font-size': 18 }, task.outputs[k])}${svg('text', { x: b.x, y: b.y + 38, class: 'addr' }, 'output')}</g>`;
    });
    $('graph').innerHTML = html;
    $('graph').setAttribute('aria-label', `${view.who}: ${used.size} of ${genome.nodes.length} nodes in use`);
    $('programtitle').innerHTML = `${view.who} <span class="muted">· ${used.size} of ${genome.nodes.length} nodes in use</span>`;
  }

  /* ------------------------------------------------------------ genotype */
  function renderGenotype(view) {
    const { genome, base } = view;
    const ni = task.inputs.length;
    const used = activeNodes(task, genome);
    const cell = (value, old, shown, shownOld, extra = '') => ({ html: `<span class="c ${extra} ${old !== undefined && old !== value ? 'mut' : ''}">${shown}</span>`, was: old !== undefined && old !== value ? shownOld : null });
    const groups = genome.nodes.map((node, i) => {
      const o = base?.nodes[i];
      const cells = [cell(node.f, o?.f, symOf(node), o && funcs[task.funcs[o.f]].sym, 'fnc'), cell(node.a, o?.a, node.a, o?.a), cell(node.b, o?.b, node.b, o?.b)];
      const was = cells.filter((c) => c.was !== null && c.was !== undefined).map((c) => c.was);
      return `<div class="gg ${used.has(i) ? '' : 'idle'}" data-node="${i}"><div class="h">${i + ni}</div><div class="cells">${cells.map((c) => c.html).join('')}</div><div class="was">${was.length ? `was ${was.join(' ')}` : ''}</div></div>`;
    });
    genome.outs.forEach((address, k) => {
      const c = cell(address, base?.outs[k], address, base?.outs[k]);
      groups.push(`<div class="gg"><div class="h">${task.outputs[k]}</div><div class="cells">${c.html}</div><div class="was">${c.was !== null ? `was ${c.was}` : ''}</div></div>`);
    });
    $('genotype').innerHTML = groups.join('');
  }
  const highlight = (i, on) => {
    document.querySelectorAll(`[data-node="${i}"], [data-into="${i}"]`).forEach((el) => el.classList.toggle('hi', on));
  };

  /* ------------------------------------------------------------ behaviour */
  function renderBehaviour(view) {
    const { genome, base } = view;
    const out = outputsOf(task, genome);
    const outBase = base ? outputsOf(task, base) : null;
    const errorOf = (rows) => rows.reduce((s, row, i) => s + row.reduce((t, y, k) => t + Math.abs(y - task.targets[i][k]), 0), 0);
    const e = errorOf(out);
    const hidden = view.child !== null && !(pos.s > 1 || (pos.s === 1 && view.child < pos.m));
    $('errline').innerHTML = hidden ? 'not evaluated yet' : `<b>${errorText(e)}</b>${outBase ? ` · parent before: ${fmtError(errorOf(outBase))}` : ''}`;

    if (task.kind === 'curve') {
      const W = 656, H = 268, left = 44, bottom = 24, top = 8;
      const t = task.targets.map((r) => r[0]);
      const lo = Math.min(-0.5, ...t) - 0.25, hi = Math.max(1, ...t) + 0.35;
      const X = (x) => left + ((x + 1) / 2) * (W - left - 10);
      const Y = (y) => top + ((hi - Math.max(lo, Math.min(hi, y))) / (hi - lo)) * (H - top - bottom);
      const path = (values) => values.map((y, i) => `${i ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(y).toFixed(1)}`).join('');
      let html = '';
      for (let y = Math.ceil(lo); y <= hi; y++) html += svg('line', { x1: left, x2: W - 10, y1: Y(y), y2: Y(y), class: y === 0 ? 'axis' : 'gridline' }) + svg('text', { x: left - 8, y: Y(y) + 5, class: 'tick', 'text-anchor': 'end' }, String(y).replace('-', '−'));
      for (const x of [-1, -0.5, 0, 0.5, 1]) html += svg('text', { x: X(x), y: H - 6, class: 'tick', 'text-anchor': 'middle' }, String(x).replace('-', '−'));
      if (!hidden) html += out.map((row, i) => svg('line', { x1: X(xs[i]), x2: X(xs[i]), y1: Y(row[0]), y2: Y(t[i]), class: 'gap' })).join('');
      if (outBase) html += svg('path', { d: path(outBase.map((r) => r[0])), class: 'basecurve' });
      html += svg('path', { d: path(t), class: 'target' }) + t.map((y, i) => svg('circle', { cx: X(xs[i]), cy: Y(y), r: 3, class: 'dot' })).join('');
      if (!hidden) html += svg('path', { d: path(out.map((r) => r[0])), class: `prog ${view.child !== null ? 'child' : ''}` });
      html += svg('text', { x: left + 10, y: top + 16, class: 'tick' }, `dashed: target · ${hidden ? 'this child: not evaluated yet' : `solid: ${view.child !== null ? 'this child' : 'parent'}`}${outBase ? ' · faint: parent before' : ''}`);
      $('behaviour').innerHTML = svg('svg', { width: W, height: H, role: 'img', 'aria-label': `Target curve and the program's curve, ${errorText(e)}` }, html);
    } else {
      const head = `<tr>${task.inputs.map((n) => `<th>${n}</th>`).join('')}${task.outputs.map((n) => `<th class="sep">${n} wanted</th><th>gives</th>`).join('')}</tr>`;
      const rows = task.cases.map((input, i) => `<tr>${input.map((v) => `<td>${v}</td>`).join('')}${task.outputs.map((_, k) => {
        const want = task.targets[i][k], got = out[i][k];
        return `<td class="sep">${want}</td>${hidden ? '<td>?</td>' : `<td class="${got === want ? 'right' : 'wrong'}">${got} ${got === want ? '✓' : '✕'}</td>`}`;
      }).join('')}</tr>`).join('');
      $('behaviour').innerHTML = `<table class="truth">${head}${rows}</table>`;
    }

    // the program as code, with what differs from the parent before
    const used = activeNodes(task, genome);
    const usedBefore = base ? activeNodes(task, base) : used;
    const ni = task.inputs.length;
    const lines = [];
    genome.nodes.forEach((_, i) => {
      const now = used.has(i), before = usedBefore.has(i);
      if (!now && !(base && before)) return;
      if (now && base && !before) lines.push(['add', '+', lineOf(genome, i)]);
      else if (!now) lines.push(['del', '−', lineOf(base, i)]);
      else if (base && lineOf(base, i) !== lineOf(genome, i)) lines.push(['mod', '~', lineOf(genome, i)]);
      else lines.push(['', '', lineOf(genome, i)]);
    });
    genome.outs.forEach((address, k) => lines.push([base && base.outs[k] !== address ? 'mod' : '', base && base.outs[k] !== address ? '~' : '', `${task.outputs[k]} = ${nameOf(address)}`]));
    $('code').innerHTML = lines.map(([cls, mark, text]) => `<li class="${cls}"><span class="m">${mark}</span>${text}</li>`).join('');
    const changes = lines.filter((l) => l[0]).length;
    $('codenote').textContent = base ? (changes ? `${changes} line${changes === 1 ? ' differs' : 's differ'} from the parent before` : 'same program as the parent before') : '';
  }

  /* ------------------------------------------------------------ children */
  const verdict = { better: '▲ better', equal: '≈ new program, same error', silent: '= same program', worse: '▼ worse' };
  function mini(genome, base, width, height) {
    const ni = task.inputs.length;
    const used = activeNodes(task, genome);
    const changed = changedNodes(genome, base);
    const at = (address) => {
      if (address < ni) return { x: 6, y: (height / ni) * (address + 0.5) };
      const i = address - ni;
      return { x: 18 + ((width - 30) / genome.cols) * (Math.floor(i / genome.rows) + 0.5), y: (height / genome.rows) * ((i % genome.rows) + 0.5) };
    };
    let html = '';
    for (const i of used) for (const a of [genome.nodes[i].a, genome.nodes[i].b]) { const p = at(a), q = at(i + ni); html += svg('path', { d: `M${p.x},${p.y} L${q.x},${q.y}` }); }
    genome.outs.forEach((a, k) => { const p = at(a); html += svg('path', { d: `M${p.x},${p.y} L${width - 4},${(height / genome.outs.length) * (k + 0.5)}` }); });
    for (let k = 0; k < ni; k++) html += svg('circle', { cx: at(k).x, cy: at(k).y, r: 4, class: 'i' });
    const size = Math.max(5, Math.min(11, (width - 30) / genome.cols - 5, height / genome.rows - 4));
    genome.nodes.forEach((_, i) => { const p = at(i + ni); html += svg('rect', { x: p.x - size / 2, y: p.y - size / 2, width: size, height: size, rx: 2, class: `n ${used.has(i) ? 'u' : ''} ${changed.has(i) ? 'c' : ''}` }); });
    genome.outs.forEach((a, k) => (html += svg('circle', { cx: width - 4, cy: (height / genome.outs.length) * (k + 0.5), r: 4, class: 'i' })));
    return svg('svg', { width, height, class: 'mini', 'aria-hidden': 'true' }, html);
  }
  function renderChildren(view) {
    const box = $('children');
    box.className = cfg.lambda > 4 ? 'many' : '';
    $('childtitle').textContent = pos.g === 0 ? 'Children' : `Children of generation ${pos.g}`;
    $('childnote').textContent = pos.g === 0 ? '' : `from ${errorText(run.gens[pos.g - 1].score.error)}`;
    if (pos.g === 0) {
      box.innerHTML = Array.from({ length: cfg.lambda }, (_, k) => `<div class="child future">Child ${k + 1}</div>`).join('');
      $('narr').textContent = 'A random program. Step on: it will make mutated children, and the best one may take its place.';
      return;
    }
    const gen = run.gens[pos.g];
    const base = run.gens[pos.g - 1].parent;
    box.innerHTML = gen.children.map((c, k) => {
      if (pos.s === 0 && k >= pos.m) return `<div class="child future">Child ${k + 1}: not made yet</div>`;
      const known = pos.s === 2 || (pos.s === 1 && k < pos.m);
      const win = pos.s === 2 && gen.accepted && gen.chosen === k;
      return `<button class="child ${view.child === k ? 'view' : ''} ${win ? 'win' : ''}" data-child="${k}">${mini(c.genome, base, cfg.lambda > 4 ? 120 : 130, cfg.lambda > 4 ? 48 : 100)}<span class="txt"><b>Child ${k + 1}</b> · ${c.changes.length} gene${c.changes.length === 1 ? '' : 's'}<br>${known ? `${errorText(c.score.error)}<br><span class="badge ${c.kind}">${verdict[c.kind]}</span>` : '<span class="muted">not evaluated yet</span>'}${win ? ' <b>→ parent</b>' : ''}</span></button>`;
    }).join('');

    const child = gen.children[view.child ?? 0];
    let text;
    if (pos.s === 0) text = `Mutation: child ${pos.m} is a copy of the parent with ${child.changes.length} of ${base.nodes.length * 3 + base.outs.length} genes changed (each with probability ${cfg.p}).`;
    else if (pos.s === 1) text = `Evaluation: child ${pos.m} has ${errorText(gen.children[pos.m - 1].score.error)}. ${gen.children[pos.m - 1].kind === 'silent' ? 'Only unused genes changed, so it computes exactly what the parent does.' : ''}`;
    else {
      const best = gen.children[gen.chosen];
      const tie = gen.tied > 1 ? ` (drawn from ${gen.tied} equal best)` : '';
      if (gen.accepted) text = `Selection: child ${gen.chosen + 1}${tie} replaces the parent: ${best.kind === 'better' ? 'it is better' : best.kind === 'silent' ? 'equally good, and the program itself is unchanged (neutral drift in unused genes)' : 'equally good, with a different program'}.`;
      else text = `Selection: the parent is kept. The best child${tie} has ${errorText(best.score.error)}${Math.abs(best.score.error - gen.score.error) < 1e-9 ? ', no better, and "accept equal" is off' : ', which is worse'}.`;
      if (gen.score.solved) text += ' Solved.';
    }
    $('narr').textContent = text;
  }

  /* ------------------------------------------------------------ history */
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const gutter = 38;
  const span = () => Math.max(60, reached + 1);
  const xOfGen = (g, width) => gutter + (g / span()) * (width - gutter - 4);
  const improvementsUpTo = (n) => {
    const list = [0];
    for (let g = 1; g <= n; g++) if (run.gens[g].score.error < run.gens[g - 1].score.error - 1e-9) list.push(g);
    return list;
  };
  function renderHistory() {
    const shownGen = complete() ? pos.g : pos.g - 1;
    const frames = improvementsUpTo(reached);
    const current = frames.filter((g) => g <= shownGen).at(-1);
    $('film').innerHTML = frames.map((g) => `<button class="frame ${g === current ? 'cur' : ''}" data-gen="${g}" title="Generation ${g}">${mini(run.gens[g].parent, g ? run.gens[g - 1].parent : null, 112, 50)}gen ${g} · ${fmtError(run.gens[g].score.error)}</button>`).join('');
    const cur = $('film').querySelector('.cur');
    if (cur) $('film').scrollLeft = cur.offsetLeft - 900;

    const plot = $('errplot');
    const p = plot.getContext('2d');
    p.clearRect(0, 0, plot.width, plot.height);
    const max = run.gens[0].score.error || 1;
    // square-root scale: the small errors near the end stay visible
    const Y = (e) => 6 + (1 - Math.sqrt(e / max)) * (plot.height - 12);
    p.strokeStyle = css('--axis'); p.lineWidth = 1;
    p.beginPath(); p.moveTo(gutter, Y(0)); p.lineTo(plot.width - 4, Y(0)); p.stroke();
    p.fillStyle = css('--ink2'); p.font = '12px system-ui'; p.textAlign = 'right';
    p.fillText(task.kind === 'circuit' ? 'wrong' : 'error', gutter - 4, 14);
    p.fillText('0', gutter - 4, Y(0) + 2);
    p.strokeStyle = css('--s1'); p.lineWidth = 2.5; p.beginPath();
    p.moveTo(xOfGen(0, plot.width), Y(run.gens[0].score.error));
    for (let g = 1; g <= reached; g++) { p.lineTo(xOfGen(g, plot.width), Y(run.gens[g - 1].score.error)); p.lineTo(xOfGen(g, plot.width), Y(run.gens[g].score.error)); }
    p.lineTo(xOfGen(reached + 1, plot.width), Y(run.gens[reached].score.error));
    p.stroke();
    p.fillStyle = css('--good');
    for (const g of frames.slice(1)) { p.beginPath(); p.arc(xOfGen(g, plot.width), Y(run.gens[g].score.error), 4, 0, 7); p.fill(); }

    const raster = $('raster');
    const r = raster.getContext('2d');
    r.clearRect(0, 0, raster.width, raster.height);
    const n = run.gens[0].parent.nodes.length;
    const rowH = (raster.height - 16) / n;
    const cellW = (raster.width - gutter - 4) / span();
    const ni = task.inputs.length;
    for (let g = 0; g <= reached; g++) {
      const genome = run.gens[g].parent;
      const used = activeNodes(task, genome);
      const changed = changedNodes(genome, g ? run.gens[g - 1].parent : null);
      const x = xOfGen(g, raster.width);
      r.fillStyle = css('--s1');
      for (const i of used) r.fillRect(x, i * rowH, Math.max(1, cellW + 0.4), Math.max(1, rowH - 1));
      r.fillStyle = css('--flip');
      for (const i of changed) {
        r.globalAlpha = used.has(i) ? 1 : 0.35;
        r.fillRect(x, i * rowH + (rowH > 5 ? rowH / 4 : 0), Math.max(1.5, cellW), Math.max(1.5, rowH > 5 ? rowH / 2 : rowH));
      }
      r.globalAlpha = 1;
    }
    r.fillStyle = css('--ink2'); r.font = `${n <= 24 ? Math.min(11, rowH + 2) : 11}px system-ui`; r.textAlign = 'right';
    for (let i = 0; i < n; i++) if (n <= 24 || i % 10 === 0) r.fillText(`n${i + ni}`, gutter - 4, i * rowH + Math.max(rowH - 1, 9));
    // column boundaries of the grid
    const rows = run.gens[0].parent.rows;
    if (rows > 1) { r.fillStyle = css('--axis'); for (let c = rows; c < n; c += rows) r.fillRect(gutter, c * rowH - 1, raster.width - gutter - 4, 0.7); }
    r.font = '12px system-ui'; r.textAlign = 'center'; r.fillStyle = css('--ink2');
    const step = [10, 20, 50, 100, 200, 500].find((s) => span() / s <= 12) ?? 1000;
    for (let g = 0; g <= span(); g += step) r.fillText(g === 0 ? 'generation 0' : String(g), Math.max(xOfGen(g, raster.width), gutter + 36), raster.height - 3);

    for (const [ctx, canvas] of [[p, plot], [r, raster]]) {
      ctx.fillStyle = css('--ink');
      ctx.fillRect(xOfGen(Math.max(0, shownGen) + 0.5, canvas.width) - 1, 0, 2, canvas.height - (canvas === raster ? 16 : 0));
    }
  }

  /* ------------------------------------------------------------ everything */
  function render() {
    const view = viewState();
    const names = ['Mutation', 'Evaluation', 'Selection'];
    $('ribbon').innerHTML = names.map((label, k) => {
      const state = pos.g === 0 ? '' : pos.s === 2 || k < pos.s ? 'done' : k === pos.s ? 'cur' : '';
      return `<li class="${state}"><span>${state === 'done' ? '✓' : k + 1}</span>${label}</li>`;
    }).join('');
    $('gentitle').textContent = `Generation ${pos.g}`;
    const shown = run.gens[complete() ? pos.g : pos.g - 1];
    $('genline').textContent = `parent: ${errorText(shown.score.error)}${shown.score.solved ? ' · solved' : ''}`;
    $('subtitle').textContent = task.kind === 'curve' ? `Evolve a formula · 21 points on −1…1 · ${task.funcs.map((f) => funcs[f].sym).join(' ')}` : `Evolve a circuit · ${task.funcs.map((f) => funcs[f].sym).join(' ')}`;
    renderGraph(view);
    renderGenotype(view);
    renderBehaviour(view);
    renderChildren(view);
    renderHistory();
  }

  /* ------------------------------------------------------------ events */
  $('micro').onclick = microForward;
  $('back').onclick = microBack;
  $('stage').onclick = stageForward;
  $('generation').onclick = () => generationForward(1);
  $('play').onclick = toggle;
  $('toend').onclick = () => { stop(); go(endOf(last())); };
  $('reset').onclick = restart;
  $('speed').onchange = () => { if (playing) { stop(); toggle(); } };
  for (const id of ['grid', 'lambda', 'p', 'neutral', 'seed', 'xor']) $(id).onchange = restart;
  $('task').onchange = () => { $('seed').value = demoSeed[$('task').value]; restart(); };
  $('unused').onchange = render;
  $('theme').onclick = () => { const d = document.documentElement.dataset; d.theme = d.theme === 'dark' ? 'light' : 'dark'; render(); };
  $('children').onclick = (e) => { const b = e.target.closest('[data-child]'); if (b) { picked = Number(b.dataset.child); render(); } };
  $('film').onclick = (e) => { const b = e.target.closest('[data-gen]'); if (b) { stop(); go(endOf(Number(b.dataset.gen))); } };
  const jump = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * e.currentTarget.width;
    const g = Math.floor(((x - gutter) / (e.currentTarget.width - gutter - 4)) * span());
    stop();
    go(endOf(Math.max(0, Math.min(reached, g))));
  };
  $('errplot').onclick = jump;
  $('raster').onclick = jump;
  for (const id of ['graph', 'genotype']) {
    $(id).addEventListener('mouseover', (e) => { const n = e.target.closest('[data-node]'); if (n) highlight(n.dataset.node, true); });
    $(id).addEventListener('mouseout', (e) => { const n = e.target.closest('[data-node]'); if (n) highlight(n.dataset.node, false); });
  }
  window.addEventListener('keydown', (e) => {
    if (/INPUT|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight') (e.shiftKey ? stageForward : microForward)();
    else if (e.key === 'ArrowLeft') microBack();
    else if (e.key === 'g' || e.key === 'G') generationForward(1);
    else if (e.key === ' ') toggle();
    else return;
    e.preventDefault();
  });
  const fit = () => ($('canvas').style.transform = `translate(-50%, -50%) scale(${Math.min(innerWidth / 1920, innerHeight / 1080)})`);
  window.addEventListener('resize', fit);
  fit();
  restart();
  window.mock = { go: (g, s, m) => go(g === 0 ? endOf(0) : s === undefined ? endOf(g) : { g, s, m }), end: () => go(endOf(last())), find: (test) => run.gens.findIndex((gen, g) => g > 0 && test(gen, run.gens[g - 1], run.task)), last };
})();
