<script lang="ts">
  import { saurusBounds, targetOf, tspInstance, type AnnealSolution } from '../../engine';
  import { colourAt } from '../landscape-grid';
  import type { AnnealSession } from './session.svelte';
  import { nearestBlock, timeView } from './time-model';
  import { landscapeOf } from './walker-model';
  import { count, sig } from './words';

  let { session }: { session: AnnealSession } = $props();

  const shown = $derived(session.screen);
  const view = $derived(
    timeView(shown.setup, {
      state: (block) => session.run.snapshot(block).state,
      last: session.run.lastCycle,
      cycle: shown.cycle,
      so: shown.so,
      atEnd: shown.cycle === 0 || session.atCycleEnd,
      params: session.parameters,
    }),
  );

  const WIDTH = 1250;
  const LEFT = 70;
  const RIGHT = WIDTH - 12;
  const X = (moves: number) => LEFT + (moves / view.total) * (RIGHT - LEFT);
  const Y = (value: number) => 100 - ((value - view.low) / (view.high - view.low)) * 76;
  const S = (share: number) => 174 - share * 46;
  const line = (series: readonly (readonly [number, number])[]) => series.map(([m, v], k) => `${k ? 'L' : 'M'}${X(m).toFixed(1)},${Y(v).toFixed(1)}`).join('');
  /** All the blocks of one outcome as one path: a run can have two thousand of them. */
  const bars = (blocks: readonly (readonly [number, number, number, number])[]) =>
    blocks.map(([from, to, low, high]) => (high > low ? `M${X(from).toFixed(2)},${S(low).toFixed(2)}H${X(to).toFixed(2)}V${S(high).toFixed(2)}H${X(from).toFixed(2)}Z` : '')).join('');
  const tick = (value: number) => (shown.setup.problem === 'tsp' ? count(Math.round(value)) : sig(value));
  const shareNames = { better: 'better, taken', worse: 'not better, taken', stats: 'refused by statistics' } as const;

  function go(event: MouseEvent & { currentTarget: SVGSVGElement }) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * WIDTH;
    session.goToBlock(nearestBlock(view.ends, ((x - LEFT) / (RIGHT - LEFT)) * view.total));
  }

  // the pictures
  const SIDE = 106;
  const within = (value: number, lo: number, hi: number) => 3 + ((value - lo) / (hi - lo || 1)) * (SIDE - 6);
  const px = (x: number) => within(x, saurusBounds.lo, saurusBounds.hi);
  const shape = $derived(
    shown.setup.problem === 'datasaurus'
      ? targetOf(shown.setup)
          .map(([a, b, c, d]) => `M${px(a).toFixed(1)},${(SIDE - px(b)).toFixed(1)}L${px(c).toFixed(1)},${(SIDE - px(d)).toFixed(1)}${a === c && b === d ? 'h0.1' : ''}`)
          .join('')
      : '',
  );
  /** The cities of the map as places in a picture, keeping the map's proportions. */
  const cities = $derived.by(() => {
    if (shown.setup.problem !== 'tsp') return [];
    const { coordinates } = tspInstance(shown.setup.map);
    const xs = coordinates.map((c) => c[0]);
    const ys = coordinates.map((c) => c[1]);
    const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
    const size = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0);
    return coordinates.map(([x, y]) => [within(x, x0, x0 + size), SIDE - within(y, y0, y0 + size)] as const);
  });
  const route = (solution: AnnealSolution) => (solution.kind === 'tour' ? `${solution.tour.map((city, k) => `${k ? 'L' : 'M'}${cities[city]![0].toFixed(1)},${cities[city]![1].toFixed(1)}`).join('')}Z` : '');
  const bounds = $derived(shown.setup.problem === 'landscape' ? landscapeOf(shown.setup.function).bounds : { lo: 0, hi: 1 });
  /** The function as a small picture, painted once for each function. */
  const field = $derived.by(() => {
    if (shown.setup.problem !== 'landscape') return '';
    const info = landscapeOf(shown.setup.function);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIDE;
    const context = canvas.getContext('2d')!;
    const image = context.createImageData(SIDE, SIDE);
    const at = (pixel: number) => info.bounds.lo + ((pixel - 3) / (SIDE - 6)) * (info.bounds.hi - info.bounds.lo);
    for (let py = 0; py < SIDE; py++) {
      for (let px = 0; px < SIDE; px++) {
        const [r, g, b] = colourAt(info.fitnessAt(at(px), at(SIDE - py)), info.fitnessRange.min, info.fitnessRange.max);
        image.data.set([r, g, b, 255], 4 * (py * SIDE + px));
      }
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL();
  });
</script>

<section class="panel sa-time" aria-labelledby="sa-time-title">
  <div class="ph">
    <h2 id="sa-time-title">Over time</h2>
    <div class="r">click the chart or a picture to go there</div>
  </div>
  <div class="sa-timebody">
    <!-- the pictures and the history bar do the same from the keyboard -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <svg class="sa-chart sa-series" data-testid="sa-series" width={WIDTH} height="192" viewBox="0 0 {WIDTH} 192" role="img" aria-label="{view.label}, block by block, and what became of each block's moves" onclick={go}>
      <text class="strong" x={LEFT + 8} y="14">{view.label}{view.best ? ' · solid: now · dashed: best so far' : ''}</text>
      {#each [view.low, (view.low + view.high) / 2, view.high] as value, k (k)}
        <line class="grid" x1={LEFT} x2={RIGHT} y1={Y(value)} y2={Y(value)} />
        <text x={LEFT - 6} y={Y(value) + 5} text-anchor="end">{tick(value)}</text>
      {/each}
      {#if view.known}
        <line class="known" x1={LEFT} x2={RIGHT} y1={Y(view.known.value)} y2={Y(view.known.value)} />
        <text x={RIGHT} y={Y(view.known.value) - 5} text-anchor="end">{view.known.label}</text>
      {/if}
      <path class="now" data-testid="sa-now" d={line(view.now)} />
      {#if view.best}<path class="best" data-testid="sa-best" d={line(view.best)} />{/if}

      <text class="strong" x={LEFT + 8} y="120">each block’s moves, from the bottom:</text>
      {#each view.shares as share, k (share.key)}
        <rect class="o-{share.key}" x={LEFT + 300 + k * 190} y="109" width="13" height="13" rx="2" />
        <text x={LEFT + 318 + k * 190} y="120">{shareNames[share.key]}</text>
      {/each}
      <line class="grid" x1={LEFT} x2={RIGHT} y1={S(1)} y2={S(1)} />
      {#each view.shares as share (share.key)}<path class="o-{share.key}" data-testid="sa-share-{share.key}" d={bars(share.blocks)} />{/each}
      <line class="axis" x1={LEFT} x2={RIGHT} y1={S(0)} y2={S(0)} />
      <text x={LEFT - 6} y={S(1) + 5} text-anchor="end">100%</text>
      <text x={LEFT - 6} y={S(0) + 1} text-anchor="end">0</text>

      <line class="mark" data-testid="sa-cursor" x1={X(view.at)} x2={X(view.at)} y1="22" y2={S(0)} />
      {#each [0, 0.25, 0.5, 0.75, 1] as part (part)}
        <text x={X(part * view.total)} y="190" text-anchor={part === 0 ? 'start' : part === 1 ? 'end' : 'middle'}>{count(Math.round(part * view.total))}{part === 1 ? ' moves' : ''}</text>
      {/each}
    </svg>

    <div class="sa-film">
      {#each view.pictures as picture (picture.block)}
        <button class="sa-frame" class:cur={picture.current} data-testid="sa-picture" aria-current={picture.current ? 'true' : undefined} aria-label="Go to block {picture.block}: {picture.caption}, {picture.value}" onclick={() => session.goToBlock(picture.block)}>
          <svg width={SIDE} height={SIDE} viewBox="0 0 {SIDE} {SIDE}" aria-hidden="true">
            {#if picture.solution.kind === 'points'}
              <path class="shape" d={shape} />
              {#each picture.solution.points as [x, y], k (k)}<circle class="pt" cx={px(x).toFixed(1)} cy={(SIDE - px(y)).toFixed(1)} r="1.4" />{/each}
            {:else if picture.solution.kind === 'tour'}
              <path class="road" d={route(picture.solution)} />
            {:else}
              <image href={field} width={SIDE} height={SIDE} />
              <circle class="walker" cx={within(picture.solution.at[0], bounds.lo, bounds.hi)} cy={SIDE - within(picture.solution.at[1], bounds.lo, bounds.hi)} r="5" />
            {/if}
          </svg>
          <span class="when">{picture.caption}</span>
          <span class="what">{picture.value}</span>
        </button>
      {/each}
    </div>
  </div>
</section>
