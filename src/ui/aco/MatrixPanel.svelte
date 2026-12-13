<script lang="ts">
  import type { AcoTspSetup } from '../../engine';
  import type { AcoSession } from './session.svelte';
  import { matrixOrder, matrixView } from './tour-model';
  import { sig } from './words';

  let { session, pointed, point }: { session: AcoSession; pointed: readonly [number, number] | null; point: (road: readonly [number, number] | null) => void } = $props();

  const shown = $derived(session.screen);
  const setup = $derived(shown.setup as AcoTspSetup);
  const order = $derived(matrixOrder(setup, shown.before));
  const view = $derived(matrixView({ setup, before: shown.before, so: shown.so, building: false }, shown.scale, order));
  const n = $derived(order.length);
  const SIDE = 420;
  const X0 = 64;
  const Y0 = 30;
  const cell = $derived(SIDE / n);
  const every = $derived(n <= 22 ? 1 : 5);
  const isPointed = (a: number, b: number) => pointed !== null && ((pointed[0] === a && pointed[1] === b) || (pointed[0] === b && pointed[1] === a));
  const anyBound = $derived(view.cells.some((c) => c.bound));
  const note = $derived(pointed ? `τ(${pointed[0] + 1}, ${pointed[1] + 1}) = ${sig(shown.so.tau[pointed[0] * n + pointed[1]]!)}` : `${n} × ${n}, one value per road`);
</script>

<section class="panel aco-pheromone" aria-labelledby="aco-pheromone-title">
  <div class="ph">
    <h2 id="aco-pheromone-title">Pheromone</h2>
    <span class="aco-note" data-testid="aco-matrix-note">{note}</span>
  </div>
  <svg class="aco-matrix" data-testid="aco-matrix" viewBox="0 0 584 {Y0 + SIDE + 30}" width="584" height={Y0 + SIDE + 30} role="img" aria-label="The pheromone of every road as a {n} by {n} grid of cells, darker for more, the cities in the order of the best tour so far.">
    {#each view.cells as c (`${c.from}-${c.to}`)}
      {#if c.self}
        <rect class="cell self" x={X0 + c.column * cell} y={Y0 + c.row * cell} width={cell} height={cell} />
      {:else}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <rect class="cell" class:dep={c.deposit} class:bound={c.bound} class:hot={isPointed(c.from, c.to)} data-from={c.from} data-to={c.to} x={(X0 + c.column * cell).toFixed(2)} y={(Y0 + c.row * cell).toFixed(2)} width={cell.toFixed(2)} height={cell.toFixed(2)} fill-opacity={(0.04 + 0.96 * Math.min(1, c.share)).toFixed(3)} onpointerenter={() => point([c.from, c.to])} onpointerleave={() => point(null)} />
      {/if}
    {/each}
    {#each order as city, k (city)}
      {#if k % every === 0}
        <text class="axis" x={X0 + (k + 0.5) * cell} y={Y0 - 8} text-anchor="middle">{city + 1}</text>
        <text class="axis" x={X0 - 6} y={Y0 + (k + 0.5) * cell + 5} text-anchor="end">{city + 1}</text>
      {/if}
    {/each}
    <text class="axis strong" x="22" y={Y0 + SIDE / 2} transform="rotate(-90 22 {Y0 + SIDE / 2})" text-anchor="middle">from city</text>
    <text class="axis strong" x={X0 + SIDE / 2} y={Y0 + SIDE + 24} text-anchor="middle">to city · in the order of the best tour so far</text>
  </svg>
  <p class="aco-key">
    <span>0 <i class="ramp"></i> {sig(shown.scale)} = the largest τ this iteration</span>
    {#if anyBound}<span><i class="sw bound"></i>held at τmin or τmax</span>{/if}
    <span>a band by the diagonal: the best tour</span>
  </p>
</section>
