<script lang="ts">
  import type { PsoVec } from '../../engine';
  import { nameBox, placeNames, type Named } from '../anneal/names';
  import { lineBoxes, placeArrowLabels } from './arrow-labels';
  import { focusAt, focusBox, type Arrow, type Frame } from './focus-model';
  import type { PsoSession } from './session.svelte';
  import { count, sig } from './words';

  let { session }: { session: PsoSession } = $props();

  const W = focusBox.width;
  const H = focusBox.height;
  const shown = $derived(session.screen);
  const focus = $derived(focusAt(shown));
  const ring = $derived(shown.params.topology === 'ring');
  const f1 = (v: number) => v.toFixed(1);
  const num = (v: number) => sig(v);

  const title = $derived(
    focus.kind === 'move' ? `Particle ${focus.particle + 1}'s new velocity` : focus.kind === 'evaluate' ? `Particle ${focus.particle + 1}: better than its personal best?` : 'Who follows whose best',
  );
  const note = $derived(
    focus.kind === 'followers'
      ? `${count(focus.leads)} followed${focus.changes === null ? '' : ` · ${count(focus.changes)} changed`}`
      : 'zoomed in',
  );

  /** A label beside an arrow, on its left as it goes. */
  const point = (frame: Frame, p: PsoVec) => frame.at(p);
  /** The names of the points, placed where no other name or arrow label is: the arrow labels first, then the points in order. */
  /** The drawn lines, which no label should lie on: the arrows of a move, the line of an evaluation's move. */
  const lines = $derived.by(() => {
    if (focus.kind === 'move') return focus.arrows.flatMap((arrow) => lineBoxes(focus.frame.at(arrow.from), focus.frame.at(arrow.to)));
    if (focus.kind === 'evaluate') return lineBoxes(focus.frame.at(focus.from), focus.frame.at(focus.to));
    return [];
  });
  const sides = $derived.by(() => {
    if (focus.kind !== 'move') return [];
    const frame = focus.frame;
    const arrows = focus.arrows.map((arrow) => ({ text: arrow.text, from: frame.at(arrow.from), to: frame.at(arrow.to) }));
    return placeArrowLabels(arrows, { left: 4, top: 4, right: W - 4, bottom: H - 4 }, lines).map((at, k) => ({ text: arrows[k]!.text, ...at }));
  });
  const names = $derived.by((): { text: string; x: number; y: number; anchor: string }[] => {
    const named: Named[] = [];
    const add = (p: PsoVec | readonly [number, number], text: string, wish: Named['wish'] = 'below', pixel = false) => {
      const [px, py] = pixel ? (p as readonly [number, number]) : focus.kind === 'followers' ? [0, 0] : focus.frame.at(p as PsoVec);
      named.push({ text, px, py, wish });
    };
    if (focus.kind === 'move') {
      const pAtX = focus.pAtX;
      add(focus.x, pAtX ? (focus.follows === focus.particle ? 'x = p = g' : 'x = p') : 'x', 'above');
      if (!pAtX) add(focus.p, focus.follows === focus.particle ? 'p = g (its own)' : 'p', 'above');
      if (focus.follows !== focus.particle) add(focus.g, `g (particle ${focus.follows + 1}'s p)`);
      add(focus.position, 'new x');
      if (focus.unlimited) add(focus.unlimited, 'without the limit', 'above');
      if (focus.walled) add(focus.landed, 'landed here', 'above');
    } else if (focus.kind === 'evaluate') {
      const [ax, ay] = focus.frame.at(focus.from);
      const [bx, by] = focus.frame.at(focus.best);
      const pName = focus.improved ? 'old p' : 'p (kept)';
      if (Math.hypot(bx - ax, by - ay) < 14) add(focus.from, `was here = ${pName}`, 'above');
      else {
        add(focus.from, 'was here', 'above');
        add(focus.best, pName, 'above');
      }
      add(focus.to, focus.outside ? 'x: outside, not evaluated' : focus.improved ? 'x = new p' : 'x');
    }
    const plot = { left: 4, top: 4, right: W - 4, bottom: H - 4 };
    const taken = [...lines, ...sides.map((label) => nameBox(label.text, { x: label.x, y: label.y, anchor: label.anchor as 'start' | 'middle' | 'end' }))];
    return placeNames(named, plot, taken).map((at, k) => ({ text: named[k]!.text, ...at }));
  });
  const sentence = $derived.by(() => {
    if (focus.kind === 'move') {
      const parts = focus.arrows.filter((a) => a.part !== 'velocity').map((a) => a.text);
      return `Particle ${focus.particle + 1} at (${num(focus.x[0])}, ${num(focus.x[1])}): ${parts.join(', then ')}, head to tail, make the new velocity of length ${num(focus.arrows.at(-1)!.length)}${focus.unlimited ? ', cut by the speed limit' : ''}. It ${focus.walled ? `landed at (${num(focus.landed[0])}, ${num(focus.landed[1])}), outside the bounds, and was put at` : 'moves to'} (${num(focus.position[0])}, ${num(focus.position[1])}).`;
    }
    if (focus.kind === 'evaluate') {
      if (focus.outside) return `Particle ${focus.particle + 1} is outside the bounds, so it is not evaluated and its personal best stays.`;
      return `Particle ${focus.particle + 1} moved from (${num(focus.from[0])}, ${num(focus.from[1])}) to (${num(focus.to[0])}, ${num(focus.to[1])}); ${focus.improved ? 'that is better than its personal best, which moves there' : 'that is not better than its personal best, which stays'}.`;
    }
    return `The ${count(focus.nodes.length)} particles round a circle, each with an arrow to the particle whose personal best it follows; ${count(focus.leads)} ${focus.leads === 1 ? 'best is' : 'bests are'} followed.`;
  });
  const markers = [
    ['in', 'var(--ink2)'],
    ['cog', 'var(--s3)'],
    ['soc', 'var(--flip)'],
    ['new', 'var(--acc)'],
    ['moved', 'var(--s1)'],
    ['l', 'var(--ink2)'],
    ['lc', 'var(--acc)'],
  ] as const;
  const partClass = { inertia: 'in', cognitive: 'cog', social: 'soc', velocity: 'new' } as const;
  /** The arrow from one node of the circle to another, stopping short of both. */
  const chord = (a: readonly [number, number], b: readonly [number, number]) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
    return { x1: a[0] + u[0]! * 15, y1: a[1] + u[1]! * 15, x2: b[0] - u[0]! * 17, y2: b[1] - u[1]! * 17 };
  };
</script>

<section class="panel pso-focus" aria-labelledby="pso-focus-title" data-testid="pso-focus" data-kind={focus.kind}>
  <div class="ph"><h2 id="pso-focus-title">{title}</h2><div class="r">{note}</div></div>
  <svg class="pso-vec" viewBox="0 0 {W} {H}" width={W} height={H} role="img" aria-label={sentence}>
    <defs>
      {#each markers as [id, colour] (id)}<marker id="pso-m-{id}" viewBox="0 0 10 10" refX={id === 'l' || id === 'lc' ? 9 : 7} refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0,0L10,5L0,10z" style="fill:{colour}" /></marker>{/each}
    </defs>
    {#if focus.kind === 'move'}
      {@const fr = focus.frame}
      {#each focus.walls as wall (`${wall.axis}${wall.value}`)}
        {#if wall.axis === 'x'}
          {@const x = fr.at([wall.value, 0])[0]}
          <line class="wall" x1={f1(x)} y1="0" x2={f1(x)} y2={H} /><text class="wl" x={f1(x + (x < W / 2 ? 6 : -6))} y={H - 8} text-anchor={x < W / 2 ? 'start' : 'end'}>x = {num(wall.value)}</text>
        {:else}
          {@const y = fr.at([0, wall.value])[1]}
          <line class="wall" x1="0" y1={f1(y)} x2={W} y2={f1(y)} /><text class="wl" x={W - 8} y={f1(y + (y < H / 2 ? 16 : -6))} text-anchor="end">y = {num(wall.value)}</text>
        {/if}
      {/each}
      {@const X = point(fr, focus.x)}
      {@const P = point(fr, focus.p)}
      {@const G = point(fr, focus.g)}
      <line class="full cog" x1={f1(X[0])} y1={f1(X[1])} x2={f1(P[0])} y2={f1(P[1])} />
      <line class="full soc" x1={f1(X[0])} y1={f1(X[1])} x2={f1(G[0])} y2={f1(G[1])} />
      {#each focus.arrows as arrow (arrow.part)}
        {@const a = point(fr, arrow.from)}
        {@const b = point(fr, arrow.to)}
        <line class="arr {partClass[arrow.part]}" data-testid="pso-arrow" data-part={arrow.part} data-to={arrow.to.join(',')} x1={f1(a[0])} y1={f1(a[1])} x2={f1(b[0])} y2={f1(b[1])} marker-end="url(#pso-m-{partClass[arrow.part]})" />
      {/each}
      {#if focus.unlimited}
        {@const u = point(fr, focus.unlimited)}
        <circle class="ghost" cx={f1(u[0])} cy={f1(u[1])} r="7" />
      {/if}
      {#if focus.walled}
        {@const l = point(fr, focus.landed)}
        {@const n = point(fr, focus.position)}
        <circle class="ghost" cx={f1(l[0])} cy={f1(l[1])} r="7" /><line class="full soc" x1={f1(l[0])} y1={f1(l[1])} x2={f1(n[0])} y2={f1(n[1])} />
      {/if}
      <circle class="pb" cx={f1(P[0])} cy={f1(P[1])} r={focus.pAtX ? 15 : 10} />
      {#if focus.follows !== focus.particle}<path class="gmark" d="M{f1(G[0] - 8)},{f1(G[1] - 8)}l16,16m0,-16l-16,16" />{/if}
      <circle class="pt cur" cx={f1(X[0])} cy={f1(X[1])} r="9" />
      {@const N = point(fr, focus.position)}
      <circle class="newx" cx={f1(N[0])} cy={f1(N[1])} r="9" />
      {#each sides as at (at.text)}<text class="lab" x={f1(at.x)} y={f1(at.y)} text-anchor={at.anchor}>{at.text}</text>{/each}
      {#each names as at (at.text)}<text class="lab strong" x={f1(at.x)} y={f1(at.y)} text-anchor={at.anchor}>{at.text}</text>{/each}
    {:else if focus.kind === 'evaluate'}
      {@const fr = focus.frame}
      {@const A = point(fr, focus.from)}
      {@const B = point(fr, focus.to)}
      {@const P = point(fr, focus.best)}
      {#if Math.hypot(B[0] - A[0], B[1] - A[1]) > 1}<line class="arr moved" x1={f1(A[0])} y1={f1(A[1])} x2={f1(B[0])} y2={f1(B[1])} marker-end="url(#pso-m-moved)" />{/if}
      <circle class="pt was" cx={f1(A[0])} cy={f1(A[1])} r="7" />
      <circle class="pb" class:old={focus.improved} cx={f1(P[0])} cy={f1(P[1])} r="11" />
      {#if focus.improved}<circle class="pb new" cx={f1(B[0])} cy={f1(B[1])} r="15" />{/if}
      <circle class="pt cur" cx={f1(B[0])} cy={f1(B[1])} r="9" />
      {#each names as at (at.text)}<text class="lab strong" x={f1(at.x)} y={f1(at.y)} text-anchor={at.anchor}>{at.text}</text>{/each}
    {:else}
      {#each focus.nodes as node (node.particle)}
        {#if node.follows !== node.particle}
          {@const c = chord(node.at, focus.nodes[node.follows]!.at)}
          <line class="listen" class:changed={node.changed} data-testid="pso-listen" data-from={node.particle} data-to={node.follows} x1={f1(c.x1)} y1={f1(c.y1)} x2={f1(c.x2)} y2={f1(c.y2)} marker-end="url(#pso-m-{node.changed ? 'lc' : 'l'})" />
        {/if}
      {/each}
      {#each focus.nodes as node (node.particle)}
        <circle class="node" class:lead={node.lead} class:changed={node.changed} data-testid="pso-node" data-lead={node.lead} cx={f1(node.at[0])} cy={f1(node.at[1])} r="13" />
        <text class="nodenum" class:lead={node.lead} x={f1(node.at[0])} y={f1(node.at[1] + 4.5)} text-anchor="middle">{node.particle + 1}</text>
      {/each}
      {@const words = ring ? 'each follows the best of itself and its two neighbours' : 'everyone follows the swarm best'}
      <rect class="centre" x={f1(W / 2 - words.length * 4 - 10)} y={f1(H / 2 - 22)} width={f1(words.length * 8 + 20)} height="50" rx="8" />
      <text class="lab strong" x={W / 2} y={H / 2 - 2} text-anchor="middle">{ring ? 'the ring' : 'the swarm'}</text>
      <text class="lab" x={W / 2} y={H / 2 + 20} text-anchor="middle">{words}</text>
    {/if}
  </svg>
  <p class="pso-key">
    {#if focus.kind === 'move'}
      <span class="scale" data-testid="pso-scale"><svg width={f1(focus.bar.pixels + 2)} height="10" aria-hidden="true"><line x1="1" y1="5" x2={f1(focus.bar.pixels + 1)} y2="5" /></svg> = {focus.bar.text}</span><span><i class="sw in"></i>inertia w·v</span><span><i class="sw cog"></i>cognitive c₁r₁(p − x)</span><span><i class="sw soc"></i>social c₂r₂(g − x)</span><span><i class="sw new"></i>new v</span><span>dashed: all the way to p and to g</span>
    {:else if focus.kind === 'evaluate'}
      <span class="scale" data-testid="pso-scale"><svg width={f1(focus.bar.pixels + 2)} height="10" aria-hidden="true"><line x1="1" y1="5" x2={f1(focus.bar.pixels + 1)} y2="5" /></svg> = {focus.bar.text}</span><span><i class="sw moved"></i>this iteration's move</span><span><i class="sw pbk"></i>personal best</span>
    {:else}
      <span><i class="dot lead"></i>followed (a neighbourhood best)</span><span><i class="sw in"></i>arrow: follows</span>{#if focus.changes !== null}<span><i class="sw new"></i>changed in this share</span>{/if}
    {/if}
  </p>
</section>
