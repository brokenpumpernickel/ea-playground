<script lang="ts">
  import { landscapeFunctionInfo } from '../../engine';
  import { landscapeThumbnail } from '../landscape-thumbnail';
  import type { PsoSession } from './session.svelte';
  import { nearestIteration, timeView } from './time-model';
  import { count, sig } from './words';

  let { session }: { session: PsoSession } = $props();

  const shown = $derived(session.screen);
  const view = $derived(
    timeView(shown.setup, {
      state: (iteration) => session.run.snapshot(iteration).state,
      last: session.lastCycle,
      cycle: shown.cycle,
      atEnd: shown.cycle === 0 || session.atCycleEnd,
      limit: shown.params.stop.generationLimit,
    }),
  );

  const H = 196;
  const TOP = 30;
  const BOTTOM = H - 26;
  const LEFT = 62;
  const chartOf = (width: number, low: number, high: number) => {
    const right = width - 14;
    const X = (k: number) => LEFT + (k / view.total) * (right - LEFT);
    const Y = (v: number) => BOTTOM - ((v - low) / (high - low)) * (BOTTOM - TOP);
    const line = (series: readonly (readonly [number, number])[]) => series.map(([k, v], n) => `${n ? 'L' : 'M'}${X(k).toFixed(1)},${Y(v).toFixed(1)}`).join('');
    return { width, right, X, Y, line, ticks: [low, (low + high) / 2, high] };
  };
  const F = $derived(chartOf(820, view.low, view.high));
  const D = $derived(chartOf(440, 0, view.distanceHigh));

  function go(event: MouseEvent & { currentTarget: SVGSVGElement }, width: number) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * width;
    session.goToIteration(nearestIteration(((x - LEFT) / (width - 14 - LEFT)) * view.total, session.lastCycle));
  }

  const SIDE = 104;
  const field = $derived(landscapeThumbnail(shown.setup.function, SIDE));
  const bounds = $derived(landscapeFunctionInfo[shown.setup.function].bounds);
  const within = (v: number) => 3 + ((v - bounds.lo) / (bounds.hi - bounds.lo)) * (SIDE - 6);
  const inside = (v: number) => v >= bounds.lo && v <= bounds.hi;
  // the optimum is named in the legend: on the plot its name would lie where the lines converge
  const fLegend = $derived([
    { cls: 'best', name: 'best so far' },
    { cls: 'mnow', name: 'mean now' },
    { cls: 'mbest', name: 'mean personal best' },
    { cls: 'known', name: view.optimum.label },
  ]);
  const dLegend = [
    { cls: 'best', name: 'spread' },
    { cls: 'mbest', name: 'mean speed' },
  ];
</script>

{#snippet axes(C: ReturnType<typeof chartOf>, tick: (v: number) => string)}
  {#each C.ticks as value, k (k)}
    <line class="grid" x1={LEFT} x2={C.right} y1={C.Y(value)} y2={C.Y(value)} />
    <text x={LEFT - 6} y={C.Y(value) + 5} text-anchor="end">{tick(value)}</text>
  {/each}
  <line class="axis" x1={LEFT} x2={C.right} y1={BOTTOM} y2={BOTTOM} />
  <text x={LEFT} y={H - 4}>0</text>
  <text x={(LEFT + C.right) / 2} y={H - 4} text-anchor="middle">iteration</text>
  <text x={C.right} y={H - 4} text-anchor="end">{count(view.total)}</text>
  <line class="mark" data-testid="pso-cursor" x1={C.X(view.at)} x2={C.X(view.at)} y1={TOP - 6} y2={BOTTOM} />
{/snippet}

{#snippet legend(items: { cls: string; name: string }[], from: number)}
  {#each items as item, k (item.cls)}
    {@const x = from + items.slice(0, k).reduce((sum, other) => sum + 46 + other.name.length * 8, 0)}
    <line class={item.cls === 'known' ? 'known' : `s-${item.cls}`} x1={x} x2={x + 26} y1="10" y2="10" /><text x={x + 32} y="15">{item.name}</text>
  {/each}
{/snippet}

<section class="panel pso-time" aria-labelledby="pso-time-title">
  <div class="ph">
    <h2 id="pso-time-title">Over time</h2>
    <div class="r">click a chart or a picture to go to the end of that iteration</div>
  </div>
  <div class="pso-time-row">
    <!-- the pictures and the history bar do the same from the keyboard -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <svg class="sa-chart pso-chart" data-testid="pso-f-chart" width={F.width} height={H} viewBox="0 0 {F.width} {H}" role="img" aria-label="{view.label}: best so far, mean now and mean personal best, iteration by iteration" onclick={(e) => go(e, F.width)}>
      <text class="strong" x={LEFT} y="15">{view.label}</text>
      {@render legend(fLegend, LEFT + 170)}
      {@render axes(F, sig)}
      <line class="known" x1={LEFT} x2={F.right} y1={F.Y(view.optimum.value)} y2={F.Y(view.optimum.value)} />
      <path class="s-mbest" data-testid="pso-mean-best" d={F.line(view.meanBest)} />
      <path class="s-mnow" data-testid="pso-mean-now" d={F.line(view.meanNow)} />
      <path class="s-best" data-testid="pso-best-line" d={F.line(view.best)} />
    </svg>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <svg class="sa-chart pso-chart" data-testid="pso-d-chart" width={D.width} height={H} viewBox="0 0 {D.width} {H}" role="img" aria-label="distance: the spread about the swarm's centre and the mean speed, iteration by iteration" onclick={(e) => go(e, D.width)}>
      <text class="strong" x={LEFT} y="15">distance</text>
      {@render legend(dLegend, LEFT + 90)}
      {@render axes(D, sig)}
      <path class="s-mbest" data-testid="pso-speed" d={D.line(view.speed)} />
      <path class="s-best" data-testid="pso-spread" d={D.line(view.spread)} />
    </svg>
    <div class="sa-film pso-film">
      {#each view.pictures as picture (picture.iteration)}
        <button class="sa-frame" class:cur={picture.current} data-testid="pso-picture" aria-current={picture.current ? 'true' : undefined} aria-label="Go to the end of {picture.caption}: {picture.value}" onclick={() => session.goToIteration(picture.iteration)}>
          <svg width={SIDE} height={SIDE} viewBox="0 0 {SIDE} {SIDE}" aria-hidden="true">
            <image href={field} width={SIDE} height={SIDE} />
            {#each picture.places as [x, y], k (k)}
              {#if inside(x) && inside(y)}<circle class="pt-dot" cx={within(x).toFixed(1)} cy={(SIDE - within(y)).toFixed(1)} r="2.8" />{/if}
            {/each}
          </svg>
          <span class="when">{picture.caption}</span>
          <span class="what">{picture.value}</span>
        </button>
      {/each}
    </div>
  </div>
</section>
