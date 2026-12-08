<script lang="ts">
  import { landscapeFunctionInfo, landscapeFunctions, type LandscapeFunction } from '../../engine';
  import Heatmap from '../Heatmap.svelte';
  import { subRegion } from '../heat-zoom';
  import { heatLayout, pixelOf, ringLabelAt } from '../heatmap-draw';
  import type { MapView } from '../map-zoom';
  import Surface from '../Surface.svelte';
  import { defaultView, type SurfaceView } from '../surface-projection';
  import ExampleSelect from './ExampleSelect.svelte';
  import { nameBox, placeNames, type Box, type Named } from './names';
  import type { AnnealSession } from './session.svelte';
  import { landscapeOf, namedMarks, placeText, walkerView, type WalkerView } from './walker-model';

  let { session }: { session: AnnealSession } = $props();

  const setup = $derived(session.screen.setup.problem === 'landscape' ? session.screen.setup : undefined);
  const view = $derived(
    setup && walkerView(setup, { state: (block) => session.run.snapshot(block).state, cycle: session.screen.cycle, so: session.screen.so, params: session.screen.params }),
  );
  const info = $derived(setup && landscapeOf(setup.function));
  const whole = $derived(info && { x0: info.bounds.lo, x1: info.bounds.hi, y0: info.bounds.lo, y1: info.bounds.hi });
  let heatView = $state<MapView | undefined>(undefined);
  let surface = $state<SurfaceView>({ ...defaultView });
  let under = $state<{ x: number; y: number } | undefined>(undefined);
  const region = $derived(whole && (heatView ? subRegion(whole, heatView) : whole));

  /** The choice is asked for, not made: the list keeps showing the running one until the run restarts. */
  function choose(event: Event & { currentTarget: HTMLSelectElement }) {
    const next = event.currentTarget.value as LandscapeFunction;
    event.currentTarget.value = setup!.function;
    session.requestSetup({ problem: 'landscape', function: next });
  }

  type Project = (p: { x: number; y: number }) => { px: number; py: number; hidden?: boolean };
  const path = (project: Project, points: WalkerView['path']) => points.map((p, k) => `${k ? 'L' : 'M'}${project(p).px.toFixed(1)},${project(p).py.toFixed(1)}`).join('');
  // the two plots, in their own pixels; the heatmap clips what it draws to its plot, and has the ring's radius written in it
  const heat = heatLayout(418, 376);
  const heatPlot: Box = { left: heat.L, top: heat.T, right: heat.R, bottom: heat.B };
  const surfacePlot: Box = { left: 2, top: 2, right: 392, bottom: 374 };
  const ringName = $derived.by(() => {
    if (!view || !region) return [];
    const { x, y, sigma } = view.ring;
    const at = pixelOf(heat, region, x, y);
    const ry = at.py - pixelOf(heat, region, x, y + sigma).py;
    const label = ringLabelAt(heat, { cx: at.px, cy: at.py, ry });
    return [nameBox(`σ = ${sigma}`, { ...label, anchor: 'middle' })];
  });

  const named = (project: Project): Named[] => (view ? namedMarks(view).map(({ text, at, wish }) => ({ text, wish, ...project(at) })) : []);

  const star = (cx: number, cy: number) =>
    Array.from({ length: 10 }, (_, k) => {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 ? 5 : 11;
      return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
    }).join(' ');
</script>

{#snippet marks(project: Project, plot: Box, taken: readonly Box[])}
  {#if view}
    <g class="sa-walk">
      {#each view.dots as dot, k (k)}
        {@const at = project(dot)}
        <circle class="dot" cx={at.px.toFixed(1)} cy={at.py.toFixed(1)} r="3" opacity={(0.25 + 0.75 * ((k + 1) / view.dots.length)).toFixed(2)} />
      {/each}
      {#if view.path.length > 1}
        <path class="halo" d={path(project, view.path)} />
        <path class="trail" data-mark="path" d={path(project, view.path)} />
      {/if}
      {#if view.proposal}
        {@const from = project(view.proposal.from)}
        {@const to = project(view.proposal.to)}
        <line class="halo" x1={from.px} y1={from.py} x2={to.px} y2={to.py} />
        <line class="move {view.proposal.fate}" x1={from.px} y1={from.py} x2={to.px} y2={to.py} />
      {/if}
      {#each [project(view.best)] as best, k (k)}
        <polygon class="best" class:hidden={best.hidden} data-mark="best" data-x={view.best.x} data-y={view.best.y} points={star(best.px, best.py)} />
      {/each}
      {#each [project(view.walker)] as at, k (k)}
        <circle class="walker" class:hidden={at.hidden} data-mark="walker" data-x={view.walker.x} data-y={view.walker.y} cx={at.px} cy={at.py} r="9" />
      {/each}
      {#if view.proposal && view.proposal.fate !== 'taken'}
        {@const to = project(view.proposal.to)}
        {#if view.proposal.fate === 'open'}
          <circle class="proposed halo" cx={to.px} cy={to.py} r="9" />
          <circle class="proposed" class:hidden={to.hidden} data-mark="proposed" data-x={view.proposal.to.x} data-y={view.proposal.to.y} cx={to.px} cy={to.py} r="9" />
        {:else}
          <path class="halo" d="M{to.px - 7},{to.py - 7}l14,14m0,-14l-14,14" />
          <path class="cross" data-mark="refused" data-x={view.proposal.to.x} data-y={view.proposal.to.y} d="M{to.px - 7},{to.py - 7}l14,14m0,-14l-14,14" />
        {/if}
      {/if}
      {#each [named(project)] as names, n (n)}
        {#each placeNames(names, plot, taken) as at, k (k)}
          <text x={at.x.toFixed(1)} y={at.y.toFixed(1)} text-anchor={at.anchor}>{names[k]!.text}</text>
        {/each}
      {/each}
    </g>
  {/if}
{/snippet}

{#snippet onHeat(project: Project)}{@render marks(project, heatPlot, ringName)}{/snippet}
{#snippet onSurface(project: Project)}{@render marks(project, surfacePlot, [])}{/snippet}

{#if setup && view && info && region}
  <section class="panel sa-solution" aria-labelledby="sa-solution-title">
    <div class="ph">
      <h2 id="sa-solution-title">One walker</h2>
      <div class="sa-controls">
        <ExampleSelect {session} />
        <label>Function
          <select data-testid="sa-function" value={setup.function} onchange={choose}>
            {#each landscapeFunctions as name (name)}<option value={name}>{landscapeFunctionInfo[name].name}</option>{/each}
          </select>
        </label>
      </div>
    </div>
    <div class="sa-land">
      <figure>
        <figcaption>Heatmap <i>brighter is better{info.minimised ? ' (fitness = −f)' : ''}</i></figcaption>
        <Heatmap {info} {region} zoomed={heatView !== undefined} width={418} height={376} view={heatView} onview={(next) => (heatView = next.zoom <= 1 + 1e-9 ? undefined : next)} onhover={(p) => (under = p)} ring={{ ...view.ring, id: 0 }} overlay={onHeat} />
      </figure>
      <figure>
        <figcaption>Surface <i>drag or arrow keys to turn</i></figcaption>
        <Surface {info} bind:view={surface} width={394} height={376} overlay={onSurface} />
      </figure>
    </div>
    <div class="sa-cards">
      {#each view.cards as card (card.name)}
        <div class="sa-stat" data-testid="sa-walker-card"><div class="n">{card.name}</div><div class="v">{card.value}</div></div>
      {/each}
      <div class="sa-stat under" data-testid="sa-under"><div class="n">under the pointer (heatmap)</div><div class="v">{under ? placeText(setup, under) : '—'}</div></div>
    </div>
    <p class="sa-note" data-testid="sa-walk-note">{view.note}</p>
    <p class="sr-only" data-testid="sa-walk-sentence">{view.sentence}</p>
  </section>
{/if}
