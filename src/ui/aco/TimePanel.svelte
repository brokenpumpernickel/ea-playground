<script lang="ts">
  import { colonyOf, tspInstance, tspPlaces, type AcoState } from '../../engine';
  import { layoutCities } from '../route-map-model';
  import type { AcoSession } from './session.svelte';
  import { lambdaChart, pictureIterations, valueChart, type ChartBox } from './time-model';
  import { lengthText, sig } from './words';

  let { session }: { session: AcoSession } = $props();

  const shown = $derived(session.screen);
  // the run itself is not reactive: the screen is, and changes with every move
  const last = $derived.by(() => {
    void shown;
    return session.run.lastCycle;
  });
  const states = $derived(Array.from({ length: last + 1 }, (_, k) => session.run.snapshot(k).state));
  const limit = $derived(Math.max(last, shown.params.stop.generationLimit));
  const tsp = $derived(shown.setup.problem === 'tsp');
  const VB: ChartBox = { width: 880, height: 196, left: 70, right: 14, top: 26, bottom: 28 };
  const LB: ChartBox = { width: 340, height: 196, left: 36, right: 14, top: 26, bottom: 44 };
  const value = $derived(last > 0 ? valueChart(shown.setup, states, limit, VB) : null);
  const lambda = $derived(lambdaChart(shown.setup, states, limit, LB, shown.params.bounds));
  const pictures = $derived(pictureIterations(last));
  const valueText = (v: number) => (tsp ? lengthText(v) : `q = ${sig(v)}`);

  function go(event: MouseEvent & { currentTarget: SVGSVGElement }, width: number, at: (x: number) => number) {
    const box = event.currentTarget.getBoundingClientRect();
    const iteration = at(((event.clientX - box.left) / box.width) * width);
    if (iteration >= 1 && iteration <= last) session.goToIteration(iteration);
  }

  // the small pictures
  const SIDE = 92;
  const places = $derived(tsp && shown.setup.problem === 'tsp' ? layoutCities(tspPlaces(tspInstance(shown.setup.map)), { width: SIDE, height: SIDE }, 5).points : []);
  function roads(state: AcoState): { d: string; share: number }[] {
    const n = places.length;
    const top = Math.max(...state.tau);
    const out: { d: string; share: number }[] = [];
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++) {
        const share = state.tau[a * n + b]! / top;
        if (share >= 0.05) out.push({ d: `M${places[a]![0].toFixed(1)} ${places[a]![1].toFixed(1)}L${places[b]![0].toFixed(1)} ${places[b]![1].toFixed(1)}`, share });
      }
    return out;
  }
  const gridN = $derived(shown.setup.problem === 'grid' ? colonyOf(shown.setup).n : 0);
</script>

<section class="panel aco-time" aria-labelledby="aco-time-title">
  <div class="ph">
    <h2 id="aco-time-title">Over time</h2>
    <span class="aco-note">click a chart or a picture to go to the end of that iteration</span>
  </div>
  <div class="aco-time-row">
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <svg class="aco-chart" data-testid="aco-value-chart" viewBox="0 0 {VB.width} {VB.height}" width={VB.width} height={VB.height} role="img" aria-label={value ? `${value.title}: best so far ${valueText(states.at(-1)!.best!.value)} after ${last} iterations` : 'No iterations yet'} onclick={(e) => value && go(e, VB.width, value.iterationAt)}>
      {#if value}
        <text class="title" x={VB.left} y="14">{value.title}</text>
        <g class="legend"><path class="best" d="M380 10h20" /><text x="404" y="14">best so far</text><path class="ibest" d="M500 10h20" /><text x="524" y="14">iteration best</text><path class="mean" d="M640 10h20" /><text x="664" y="14">iteration mean</text></g>
        {#each value.ticks as t (t.label)}<text class="tick" x={VB.left - 6} y={t.y + 4} text-anchor="end">{t.label}</text>{/each}
        {#each value.references as r (r.label)}<path class="ref {r.kind}" d="M{VB.left} {r.y.toFixed(1)}H{VB.width - VB.right}" /><text class="reflabel {r.kind}" x={VB.width - VB.right - 14} y={r.y + (r.kind === 'optimum' ? 14 : -4)} text-anchor="end">{r.label}</text>{/each}
        <path class="mean" d={value.lines[2]!.d} /><path class="ibest" d={value.lines[1]!.d} /><path class="best" d={value.lines[0]!.d} />
        {#if shown.cycle > 0}<path class="now" d="M{value.x(shown.cycle).toFixed(1)} {VB.top}V{VB.height - VB.bottom}" />{/if}
        <text class="tick" x={value.x(1)} y={VB.height - 8} text-anchor="middle">1</text><text class="tick" x={value.x(limit)} y={VB.height - 8} text-anchor="middle">{limit}</text>
        <text class="tick" x={(VB.left + VB.width) / 2} y={VB.height - 8} text-anchor="middle">iteration</text>
      {:else}
        <text class="tick" x={VB.width / 2} y={VB.height / 2} text-anchor="middle">The chart starts after the first iteration.</text>
      {/if}
    </svg>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <svg class="aco-chart" data-testid="aco-lambda-chart" viewBox="0 0 {LB.width} {LB.height}" width={LB.width} height={LB.height} role="img" aria-label="λ-branching: {tsp ? 'roads per city' : 'values per variable'} still in play; {lambda.caption}{lambda.note ? `. ${lambda.note}` : ''}" onclick={(e) => go(e, LB.width, lambda.iterationAt)}>
      <text class="title" x="4" y="14">λ-branching: {tsp ? 'roads per city' : 'values per variable'} still in play</text>
      {#each lambda.ticks as t (t.label)}<text class="tick" x={LB.left - 6} y={t.y + 4} text-anchor="end">{t.label}</text>{/each}
      <path class="axisline" d="M{LB.left} {LB.top}V{LB.height - LB.bottom}H{LB.width - LB.right}" />
      <path class="lambda" d={lambda.d} />
      {#if shown.cycle > 0}<path class="now" d="M{lambda.x(shown.cycle).toFixed(1)} {LB.top}V{LB.height - LB.bottom}" />{/if}
      <text class="tick" data-testid="aco-lambda-caption" x="4" y={LB.height - 24}>{lambda.caption}</text>
      {#if lambda.note}<text class="tick" data-testid="aco-lambda-note" x="4" y={LB.height - 6}>{lambda.note}</text>{/if}
    </svg>
    <div class="aco-pictures">
      {#each pictures as k (k)}
        {@const state = states[k]!}
        <button class="aco-picture" class:on={k === shown.cycle} data-testid="aco-picture" onclick={() => session.goToIteration(k)} aria-label="Go to the end of iteration {k}">
          <svg viewBox="0 0 {SIDE} {SIDE}" width={SIDE} height={SIDE} aria-hidden="true">
            {#if tsp}
              {#each roads(state) as road, r (r)}<path class="road" d={road.d} stroke-width={(0.4 + 2.6 * road.share).toFixed(2)} stroke-opacity={(0.15 + 0.85 * road.share).toFixed(2)} />{/each}
              {#each places as [x, y], c (c)}<circle class="city" cx={x} cy={y} r="1.8" />{/each}
            {:else}
              {@const top = Math.max(...state.tau)}
              {#each [0, 1] as r (r)}
                <text class="tick" x="1" y={r * 46 + 10}>{r ? 'y' : 'x'}</text>
                {#each { length: gridN } as _, i (i)}<rect class="cell" x={(i * SIDE) / gridN} y={r * 46 + 14} width={SIDE / gridN + 0.2} height="28" fill-opacity={(0.04 + 0.96 * (state.tau[r * gridN + i]! / top)).toFixed(3)} />{/each}
              {/each}
            {/if}
          </svg>
          <span>iteration {k}</span><span class="muted">{valueText(state.best!.value)}</span>
        </button>
      {/each}
    </div>
  </div>
</section>
