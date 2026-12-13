<script lang="ts">
  import { colonyOf, type AcoGridSetup } from '../../engine';
  import { gridView } from './grid-model';
  import type { AcoSession } from './session.svelte';
  import { tiny } from './words';

  let { session }: { session: AcoSession } = $props();

  const shown = $derived(session.screen);
  const setup = $derived(shown.setup as AcoGridSetup);
  const colony = $derived(colonyOf(setup));
  const view = $derived(gridView({ setup, params: shown.params, before: shown.before, so: shown.so, building: false }, shown.scale));
  const X0 = 40;
  const W = $derived(504 / view.n);
  const valueText = (i: number) => colony.values[i]!.toFixed(2).replace('-', '−');
  const anyBound = $derived([...view.rows[0], ...view.rows[1]].some((bar) => bar.bound));
</script>

<section class="panel aco-pheromone" aria-labelledby="aco-pheromone-title">
  <div class="ph">
    <h2 id="aco-pheromone-title">Pheromone</h2>
    <span class="aco-note">2 × {view.n}: a row per variable, a cell per value</span>
  </div>
  <svg class="aco-matrix" data-testid="aco-rows" viewBox="0 0 584 300" width="584" height="300" role="img" aria-label="The pheromone on each value of x and of y as two rows of cells, darker for more.">
    {#each view.rows as row, r (r)}
      {@const y = 40 + r * 130}
      <text class="axis strong" x={X0} y={y - 10}>pheromone on the values of {r === 0 ? 'x' : 'y'}</text>
      {#each row as bar (bar.index)}
        <rect class="cell" class:dep={bar.deposit} class:hot={bar.pick} class:bound={bar.bound} x={(X0 + bar.index * W).toFixed(2)} {y} width={W.toFixed(2)} height="64" fill-opacity={(0.04 + 0.96 * Math.min(1, bar.share)).toFixed(3)} />
      {/each}
      {#each [0, Math.round((view.n - 1) / 2), view.n - 1] as t (t)}<text class="axis" x={X0 + (t + 0.5) * W} y={y + 82} text-anchor="middle">{valueText(t)}</text>{/each}
    {/each}
  </svg>
  <div class="aco-step-body">
    <p><b>What a deposit adds.</b> Q × q, where q = (fitness − lowest) / (highest − lowest) over all {(view.n * view.n).toLocaleString('en-US')} grid points: lowest {tiny(colony.lowest)}, highest {tiny(colony.highest)}.</p>
    <p class="muted">An ant at (x, y) adds it to x's cell and to y's cell: x and y are learned apart, not as a pair.</p>
  </div>
  <p class="aco-key">
    <span>0 <i class="ramp"></i> {tiny(shown.scale)} = the largest τ this iteration</span>
    {#if anyBound}<span><i class="sw bound"></i>held at τmin or τmax</span>{/if}
  </p>
</section>
