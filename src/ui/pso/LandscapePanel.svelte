<script lang="ts">
  import { landscapeFunctionInfo, landscapeFunctions, type LandscapeFunction, type PsoVec } from '../../engine';
  import Heatmap from '../Heatmap.svelte';
  import { placeNames, type Named } from '../anneal/names';
  import { landscapeOf } from '../anneal/walker-model';
  import { swarmView } from './landscape-model';
  import type { PsoSession } from './session.svelte';
  import { count, sig } from './words';

  let { session }: { session: PsoSession } = $props();

  const W = 514;
  const H = 456;
  let trails = $state(false);
  const shown = $derived(session.screen);
  const info = $derived(landscapeOf(shown.setup.function));
  const region = $derived({ x0: info.bounds.lo, x1: info.bounds.hi, y0: info.bounds.lo, y1: info.bounds.hi });
  const view = $derived(swarmView(shown, (k) => session.run.snapshot(k).state, trails));
  const formula = $derived(landscapeFunctionInfo[shown.setup.function].formula);

  /** The choice is asked for, not made: the list keeps showing the running one until the run restarts. */
  function choose(event: Event & { currentTarget: HTMLSelectElement }) {
    const next = event.currentTarget.value as LandscapeFunction;
    event.currentTarget.value = shown.setup.function;
    session.requestSetup({ ...shown.setup, function: next });
  }

  type Project = (p: { x: number; y: number }) => { px: number; py: number };
  const xy = (project: Project, [x, y]: PsoVec) => project({ x, y });
  const f2 = (v: number) => v.toFixed(1);
  const star = (cx: number, cy: number) =>
    Array.from({ length: 10 }, (_, k) => {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 ? 5 : 11;
      return `${f2(cx + r * Math.cos(a))},${f2(cy + r * Math.sin(a))}`;
    }).join(' ');
  /** An arrowhead whose tip is on the frame, pointing out at the particle (y is up in the plane, down on the screen). */
  const arrowhead = (tip: { px: number; py: number }, angle: number) => {
    const dx = Math.cos(angle);
    const dy = -Math.sin(angle);
    const at = (back: number, side: number) => `${f2(tip.px - back * dx - side * dy)},${f2(tip.py - back * dy + side * dx)}`;
    return `${at(0, 0)} ${at(16, -8)} ${at(16, 8)}`;
  };
  const labelled = $derived((i: number) => view.particles[i]!.focus || view.outside <= 3);
  /** The distances out, for the particle in focus or a few outside: placed inside the plot, on no other. */
  const outLabels = (project: Project) => {
    const { lo, hi } = info.bounds;
    const a = xy(project, [lo, hi]);
    const b = xy(project, [hi, lo]);
    const marks: Named[] = view.particles.flatMap((particle) => {
      if (!particle.out || !labelled(particle.index)) return [];
      const tip = xy(project, particle.out.at);
      return [{ text: `${sig(particle.out.distance)} out`, px: tip.px, py: tip.py, wish: tip.py < (a.py + b.py) / 2 ? ('below' as const) : ('above' as const) }];
    });
    return placeNames(marks, { left: a.px + 4, top: a.py + 4, right: b.px - 4, bottom: b.py - 4 }).map((at, k) => ({ text: marks[k]!.text, ...at }));
  };
</script>

{#snippet marks(project: Project)}
  {@const outNames = outLabels(project)}
  <defs><marker id="pso-vel-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0L10,5L0,10z" fill="#fff" /></marker></defs>
  <g class="pso-swarm">
    {#each view.particles as particle (particle.index)}
      {#if particle.trail.length > 1}<polyline class="trail" data-testid="pso-trail" points={particle.trail.map((q) => { const t = xy(project, q); return `${f2(t.px)},${f2(t.py)}`; }).join(' ')} />{/if}
    {/each}
    {#each view.particles as particle (particle.index)}
      {#if particle.follows && particle.inside}
        {@const a = xy(project, particle.at)}
        {@const b = xy(project, particle.follows.at)}
        <line class="follows" data-testid="pso-follows" data-from={particle.index} data-to={particle.follows.particle} x1={f2(a.px)} y1={f2(a.py)} x2={f2(b.px)} y2={f2(b.py)} />
      {/if}
    {/each}
    {#each view.particles as particle (particle.index)}
      {@const p = xy(project, particle.p)}
      {#if particle.inside}
        {@const a = xy(project, particle.at)}
        <line class="pbl" x1={f2(a.px)} y1={f2(a.py)} x2={f2(p.px)} y2={f2(p.py)} />
      {/if}
      <circle class="pb" data-testid="pso-pbest" data-i={particle.index} data-x={particle.p[0]} data-y={particle.p[1]} cx={f2(p.px)} cy={f2(p.py)} r={particle.focus ? 8 : 6} />
    {/each}
    {#each view.particles as particle (particle.index)}
      {#if particle.out}
        {@const tip = xy(project, particle.out.at)}
        <polygon class="pt out" class:cur={particle.focus} data-testid="pso-out" data-i={particle.index} data-angle={particle.out.angle} points={arrowhead(tip, particle.out.angle)} />
      {:else}
        {@const a = xy(project, particle.at)}
        {@const t = xy(project, particle.tip)}
        {#if Math.hypot(t.px - a.px, t.py - a.py) > 0.5}<line class="vel" x1={f2(a.px)} y1={f2(a.py)} x2={f2(t.px)} y2={f2(t.py)} marker-end="url(#pso-vel-head)" />{/if}
        <circle class="pt" class:cur={particle.focus} data-testid="pso-particle" data-i={particle.index} data-x={particle.at[0]} data-y={particle.at[1]} cx={f2(a.px)} cy={f2(a.py)} r={particle.focus ? 8 : 6} />
      {/if}
    {/each}
    {#each [xy(project, view.best)] as b, k (k)}<polygon class="best" data-testid="pso-best" data-x={view.best[0]} data-y={view.best[1]} points={star(b.px, b.py)} />{/each}
    {#each outNames as at, k (k)}<text class="outlab" data-testid="pso-out-label" x={f2(at.x)} y={f2(at.y)} text-anchor={at.anchor}>{at.text}</text>{/each}
  </g>
{/snippet}

<section class="panel pso-landscape" aria-labelledby="pso-landscape-title">
  <div class="ph">
    <h2 id="pso-landscape-title">The landscape</h2>
    <div class="sa-controls">
      <label>Function
        <select data-testid="pso-function" value={shown.setup.function} onchange={choose}>
          {#each landscapeFunctions as name (name)}<option value={name}>{landscapeFunctionInfo[name].name}</option>{/each}
        </select>
      </label>
      <label class="sa-check"><input type="checkbox" data-testid="pso-trails" bind:checked={trails} /> trails</label>
    </div>
  </div>
  <div class="pso-land" data-testid="pso-landscape">
    <Heatmap {info} {region} width={W} height={H} overlay={marks} />
  </div>
  <p class="pso-key">
    <span><i class="sw pt"></i>particle · line = velocity</span>
    <span><i class="sw pb"></i>○ personal best, joined to it</span>
    {#if shown.params.topology === 'ring'}<span><i class="sw follows"></i>follows this best</span>{/if}
    <span>★ best so far</span>
    <span>✕ optimum</span>
    {#if view.outside > 0}<span class="outkey" data-testid="pso-outside">▶ {count(view.outside)} outside the bounds, not evaluated</span>{/if}
    <span>{formula}{info.minimised ? ' · minimised: fitness = −f' : ''}</span>
  </p>
  <p class="sr-only" data-testid="pso-landscape-sentence">{view.sentence}</p>
</section>
