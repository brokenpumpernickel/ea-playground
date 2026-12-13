<script lang="ts">
  import { acoFunctions, acoSetupOf, colonyOf, landscapeFunctionInfo, type AcoFunction, type AcoGridSetup } from '../../engine';
  import { ramp } from '../landscape-grid';
  import ExampleSelect from './ExampleSelect.svelte';
  import { gridView, landingChances } from './grid-model';
  import type { AcoSession } from './session.svelte';

  let { session }: { session: AcoSession } = $props();

  const G = { x0: 118, y0: 10, size: 372, bar: 46 };
  const shown = $derived(session.screen);
  const setup = $derived(shown.setup as AcoGridSetup);
  const colony = $derived(colonyOf(setup));
  const building = $derived(shown.cycle > 0 && shown.stage.startsWith('a'));
  const view = $derived(gridView({ setup, params: shown.params, before: shown.before, so: shown.so, building }, shown.scale));
  const cell = $derived(G.size / view.n);
  const cx = (i: number) => G.x0 + (i + 0.5) * cell;
  const cy = (j: number) => G.y0 + G.size - (j + 0.5) * cell;
  const rgb = (q: number) => `rgb(${ramp(q).join(',')})`;
  let overlay = $state(false);
  const rings = $derived(overlay ? landingChances({ setup, params: shown.params, so: shown.so }).filter((c) => c.share >= 0.05) : []);
  const ticks = $derived([0, Math.round((view.n - 1) / 4), Math.round((view.n - 1) / 2), Math.round((3 * (view.n - 1)) / 4), view.n - 1]);
  const valueText = (i: number) => colony.values[i]!.toFixed(2).replace('-', '−');
  const info = $derived(landscapeFunctionInfo[setup.function]);
  const label = $derived(
    `${info.name} on a grid of ${view.n} by ${view.n} points, brighter for better, with bars of pheromone on each value of x below and of y to the left.` +
      (view.current ? ` Ant ${shown.so.current!.ant} has taken x = ${valueText(view.current.x)}${view.current.y !== null ? ` and y = ${valueText(view.current.y)}` : ''}.` : ''),
  );

  function chooseFunction(event: Event & { currentTarget: HTMLSelectElement }) {
    const fn = event.currentTarget.value as AcoFunction;
    event.currentTarget.value = setup.function;
    session.requestSetup({ ...acoSetupOf('grid', fn), values: setup.values, ants: setup.ants });
  }
</script>

<section class="panel aco-solution" aria-labelledby="aco-solution-title">
  <div class="ph">
    <h2 id="aco-solution-title">The grid</h2>
    <div class="sa-controls">
      <ExampleSelect {session} />
      <select data-testid="aco-function" aria-label="Function" value={setup.function} onchange={chooseFunction}>
        {#each acoFunctions as id (id)}<option value={id}>{landscapeFunctionInfo[id].name}</option>{/each}
      </select>
    </div>
  </div>
  <svg class="aco-grid" data-testid="aco-grid" viewBox="0 0 620 474" width="620" height="474" role="img" aria-label={label}>
    {#each view.q as column, i (i)}
      {#each column as q, j (j)}<rect x={(G.x0 + i * cell).toFixed(2)} y={(G.y0 + G.size - (j + 1) * cell).toFixed(2)} width={(cell + 0.4).toFixed(2)} height={(cell + 0.4).toFixed(2)} fill={rgb(q)} />{/each}
    {/each}
    {#each view.rows[0] as bar (bar.index)}
      <rect class="bar" class:dep={bar.deposit} class:pick={bar.pick && !view.depositing} class:bound={bar.bound} data-testid="aco-xbar" x={(G.x0 + bar.index * cell + 0.5).toFixed(2)} y={G.y0 + G.size + 4} width={Math.max(1, cell - 1).toFixed(2)} height={((G.bar - 4) * Math.min(1, bar.share)).toFixed(2)} />
    {/each}
    {#each view.rows[1] as bar (bar.index)}
      {@const w = (G.bar - 4) * Math.min(1, bar.share)}
      <rect class="bar" class:dep={bar.deposit} class:pick={bar.pick && !view.depositing} class:bound={bar.bound} data-testid="aco-ybar" x={(G.x0 - 4 - w).toFixed(2)} y={(G.y0 + G.size - (bar.index + 1) * cell + 0.5).toFixed(2)} width={w.toFixed(2)} height={Math.max(1, cell - 1).toFixed(2)} />
    {/each}
    {#each view.ants as [x, y], k (k)}<circle class="ant" data-testid="aco-ant" cx={cx(x)} cy={cy(y)} r="6" />{/each}
    {#if view.current}
      {#if view.current.y === null}<line class="antx" x1={cx(view.current.x)} x2={cx(view.current.x)} y1={G.y0} y2={G.y0 + G.size} />
      {:else}<circle class="ant cur" cx={cx(view.current.x)} cy={cy(view.current.y)} r="8" />{/if}
    {/if}
    {#if view.depositing}<circle class="depmark" cx={cx(view.depositing[0])} cy={cy(view.depositing[1])} r="11" />{/if}
    {#if view.best}
      {@const [bx, by] = [cx(view.best[0]), cy(view.best[1])]}
      <path class="bestmark2" d="M{bx - 8} {by - 8}L{bx + 8} {by + 8}M{bx - 8} {by + 8}L{bx + 8} {by - 8}" /><path class="bestmark" data-testid="aco-best-mark" d="M{bx - 8} {by - 8}L{bx + 8} {by + 8}M{bx - 8} {by + 8}L{bx + 8} {by - 8}" />
    {/if}
    {#each rings as ring (`${ring.x}-${ring.y}`)}<circle class="ring" data-testid="aco-ring" data-at="{valueText(ring.x)}, {valueText(ring.y)}" cx={cx(ring.x).toFixed(2)} cy={cy(ring.y).toFixed(2)} r={(1.4 * cell * Math.sqrt(ring.share)).toFixed(2)} />{/each}
    <rect x={G.x0} y={G.y0} width={G.size} height={G.size} fill="none" class="frame" />
    {#each ticks as t (t)}
      <text class="axis" x={cx(t)} y={G.y0 + G.size + G.bar + 16} text-anchor="middle">{valueText(t)}</text>
      <text class="axis" x={G.x0 - G.bar - 8} y={cy(t) + 5} text-anchor="end">{valueText(t)}</text>
    {/each}
    <text class="axis strong" x={G.x0 + G.size / 2} y="468" text-anchor="middle">x · bars below: pheromone on each value of x</text>
    <text class="axis strong" x="18" y={G.y0 + G.size / 2} transform="rotate(-90 18 {G.y0 + G.size / 2})" text-anchor="middle">y · bars left: pheromone on each value of y</text>
  </svg>
  <p class="aco-key">
    <label class="sa-check"><input type="checkbox" data-testid="aco-overlay" bind:checked={overlay} /> <span class="ringkey">◯</span> where the next ants land, p(x) · p(y)</label>
    <span>● this iteration's ants</span><span>× best so far</span><span>{info.name}, {info.goal === 'maximise' ? 'fitness = f' : 'fitness = −f'}: brighter is better</span>
  </p>
</section>
