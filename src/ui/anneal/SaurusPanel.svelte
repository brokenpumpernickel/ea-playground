<script lang="ts">
  import { dinoLicence, saurusBounds, shapeIds, shapeName, type Segment, type XY } from '../../engine';
  import ExampleSelect from './ExampleSelect.svelte';
  import { saurusView } from './saurus-model';
  import type { AnnealSession } from './session.svelte';

  let { session }: { session: AnnealSession } = $props();

  /** The picture is square and covers the whole square the points may move in. */
  const SIZE = 508;
  const { lo, hi } = saurusBounds;
  const sx = (x: number) => ((x - lo) / (hi - lo)) * SIZE;
  const sy = (y: number) => SIZE - ((y - lo) / (hi - lo)) * SIZE;
  // a piece of no length is a dot: the short stroke lets its round caps show
  const path = (segments: readonly Segment[]) =>
    segments.map(([a, b, c, d]) => `M${sx(a).toFixed(1)},${sy(b).toFixed(1)}L${sx(c).toFixed(1)},${sy(d).toFixed(1)}${a === c && b === d ? 'h0.1' : ''}`).join('');
  const place = ([x, y]: XY) => ({ cx: sx(x), cy: sy(y) });

  const setup = $derived(session.screen.setup.problem === 'datasaurus' ? session.screen.setup : undefined);
  const view = $derived(setup && saurusView(setup, session.screen.so));

  /** The choice is asked for, not made: the list keeps showing the running one until the run restarts. */
  const choose = (event: Event, current: string, ask: (value: string) => void) => {
    const list = event.currentTarget as HTMLSelectElement;
    const value = list.value;
    list.value = current;
    ask(value);
  };
</script>

{#if setup && view}
  <section class="panel sa-solution" aria-labelledby="sa-solution-title">
    <div class="ph">
      <h2 id="sa-solution-title">The data</h2>
      <div class="sa-controls">
        <ExampleSelect {session} />
        <label>Target
          <select data-testid="sa-target" value={setup.target} onchange={(e) => choose(e, setup.target, (target) => session.requestSetup({ ...setup, target: target as typeof setup.target }))}>
            {#each shapeIds as id (id)}<option value={id}>{shapeName(id)}</option>{/each}
            {#if setup.target === 'drawing'}<option value="drawing">Your drawing</option>{/if}
          </select>
        </label>
        <label>Start
          <select data-testid="sa-start" value={setup.start} onchange={(e) => choose(e, setup.start, (start) => session.requestSetup({ ...setup, start: start as typeof setup.start }))}>
            <option value="dino">Dinosaur</option>
            <option value="cloud">Plain cloud</option>
          </select>
        </label>
      </div>
    </div>
    <div class="sa-body">
      <svg class="sa-plot" data-testid="sa-plot" viewBox="0 0 {SIZE} {SIZE}" width={SIZE} height={SIZE} role="img" aria-label="{view.points.length} points and, in orange, the shape they aim for. Average distance to the shape {view.average}.">
        <path class="shape" data-testid="sa-shape" d={path(view.target)} />
        {#each view.points as point, k (k)}<circle class="pt" {...place(point)} r="3.8" />{/each}
        {#if view.selected}
          <line class="tonear" x1={sx(view.selected.at[0])} y1={sy(view.selected.at[1])} x2={sx(view.selected.nearest[0])} y2={sy(view.selected.nearest[1])} />
          <g data-testid="sa-selected">
            <circle class="selpt" {...place(view.selected.at)} r="5" />
            <circle class="sel" {...place(view.selected.at)} r="13" />
          </g>
        {/if}
      </svg>
      <div class="sa-readout">
        {#each view.cards as card (card.name)}
          <div class="sa-stat" class:hit={card.hit} data-testid="sa-stat">
            <div class="n">{card.name}{#if card.hit} · this move would change it{/if}</div>
            <div class="v">{card.text}<span class="ok" title={card.same ? 'as at the start' : 'changed'}>{card.same ? '✓' : '✗'}<span class="sr-only">{card.same ? 'as at the start' : 'changed'}</span></span></div>
          </div>
        {/each}
        <div class="sa-stat big">
          <div class="n">average distance to the shape</div>
          <div class="v" data-testid="sa-average">{view.average}</div>
        </div>
        <p class="sa-key">✓ reads as at the start, to two decimals</p>
        <details class="sa-credit">
          <summary>Dinosaur: Alberto Cairo; method: Matejka and Fitzmaurice, 2017</summary>
          <p>{dinoLicence}</p>
        </details>
      </div>
    </div>
  </section>
{/if}
