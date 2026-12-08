<script lang="ts">
  import { landscapeFunctionInfo, landscapeFunctions, type LandscapeFunction } from '../../engine';
  import Heatmap from '../Heatmap.svelte';
  import { subRegion } from '../heat-zoom';
  import type { MapView } from '../map-zoom';
  import Surface from '../Surface.svelte';
  import { defaultView, type SurfaceView } from '../surface-projection';
  import ExampleSelect from './ExampleSelect.svelte';
  import type { AnnealSession } from './session.svelte';
  import { landscapeOf, placeText, walkerView, type WalkerView } from './walker-model';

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

  /** Where a mark's name goes: above or below it as wished, inwards at a side, and beside it at the top edge. */
  function name(at: { px: number; py: number }, wish: 'above' | 'below', width: number) {
    const left = at.px < 80;
    const right = at.px > width - 120;
    if (wish === 'above' && at.py < 48) return { x: at.px + (right ? -14 : 14), y: at.py + 5, 'text-anchor': right ? 'end' : 'start' } as const;
    return { x: at.px + (left ? -8 : right ? 8 : 0), y: at.py + (wish === 'above' ? -14 : 24), 'text-anchor': left ? 'start' : right ? 'end' : 'middle' } as const;
  }

  type Project = (p: { x: number; y: number }) => { px: number; py: number; hidden?: boolean };
  const path = (project: Project, points: WalkerView['path']) => points.map((p, k) => `${k ? 'L' : 'M'}${project(p).px.toFixed(1)},${project(p).py.toFixed(1)}`).join('');
  const star = (cx: number, cy: number) =>
    Array.from({ length: 10 }, (_, k) => {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 ? 5 : 11;
      return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
    }).join(' ');
</script>

{#snippet marks(project: Project, width: number)}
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
        <text {...name(best, 'above', width)}>best</text>
      {/each}
      {#each [project(view.walker)] as at, k (k)}
        <circle class="walker" class:hidden={at.hidden} data-mark="walker" data-x={view.walker.x} data-y={view.walker.y} cx={at.px} cy={at.py} r="9" />
        <text {...name(at, 'below', width)}>walker</text>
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
        <text {...name(to, 'above', width)}>{view.proposal.fate === 'open' ? 'proposed' : 'refused'}</text>
      {/if}
    </g>
  {/if}
{/snippet}

{#snippet onHeat(project: Project)}{@render marks(project, 418)}{/snippet}
{#snippet onSurface(project: Project)}{@render marks(project, 394)}{/snippet}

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
