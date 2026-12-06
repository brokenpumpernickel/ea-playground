<script lang="ts">
  import { cgpShape } from '../../engine';
  import { errorText } from './lines';
  import { generationAt, labelledNodes, overTime } from './over-time-model';
  import type { CgpSession } from './session.svelte';
  import Thumbnail from './Thumbnail.svelte';
  import { thumbModel } from './thumb-model';

  let { session }: { session: CgpSession } = $props();

  const shape = $derived.by(() => {
    void session.version;
    return cgpShape(session.run.setup);
  });
  const model = $derived.by(() => {
    void session.version;
    return overTime(shape, session.run, session.atCycleEnd);
  });

  const W = 1196;
  /** Room for the row names, "wrong" in projector type included. */
  const gutter = 52;
  const errorHeight = 62;
  const rowsHeight = 118;
  const cell = $derived((W - gutter - 4) / model.span);
  const rowH = $derived(rowsHeight / shape.nodes);
  const X = (g: number) => gutter + g * cell;
  const Y = (error: number) => 6 + (1 - model.height(error)) * (errorHeight - 12);

  const errorPath = $derived.by(() => {
    let d = `M${X(0)},${Y(model.errors[0]!)}`;
    for (let g = 1; g <= model.known; g++) d += `H${X(g)}V${Y(model.errors[g]!)}`;
    return `${d}H${X(model.known + 1)}`;
  });
  const box = (x: number, y: number, w: number, h: number) => `M${x.toFixed(2)},${y.toFixed(2)}h${w.toFixed(2)}v${h.toFixed(2)}h${(-w).toFixed(2)}z`;
  const usedPath = $derived(model.runs.map((r) => box(X(r.from), r.node * rowH, Math.max(1, (r.to - r.from + 1) * cell), Math.max(1, rowH - 1))).join(''));
  const changedPath = (used: boolean) =>
    model.changes
      .filter((c) => c.used === used)
      .map((c) => box(X(c.generation), c.node * rowH + (rowH > 5 ? rowH / 4 : 0), Math.max(1.5, cell), Math.max(1.5, rowH > 5 ? rowH / 2 : rowH)))
      .join('');
  const tickStep = $derived([10, 20, 50, 100, 200, 500].find((s) => model.span / s <= 12) ?? 1000);
  const ticks = $derived(Array.from({ length: Math.floor((model.span - 1) / tickStep) + 1 }, (_, k) => k * tickStep));

  const improvements = $derived(model.frames.length - 1);
  const inUseNow = $derived(model.runs.filter((r) => r.from <= model.shown && model.shown <= r.to).length);
  const summary = $derived(
    `Over ${model.known} ${model.known === 1 ? 'generation' : 'generations'} the parent improved ${improvements} ${improvements === 1 ? 'time' : 'times'}, from ${errorText(shape, model.errors[0]!)} to ${errorText(shape, model.errors[model.known]!)}.`,
  );

  /** To the end of generation g. */
  const jump = (g: number) => {
    const layout = session.run.layout(g);
    session.scrubTo({ cycle: g, stage: layout.length - 1, micro: layout[layout.length - 1]!.micros });
  };
  const click = (event: PointerEvent) => {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    jump(generationAt(((event.clientX - rect.left) / rect.width) * W, gutter, cell, model.known));
  };
  const plotKey = (event: KeyboardEvent) => {
    const to = { ArrowLeft: model.shown - 1, ArrowDown: model.shown - 1, ArrowRight: model.shown + 1, ArrowUp: model.shown + 1, PageUp: model.shown - 10, PageDown: model.shown + 10, Home: 0, End: model.known }[event.key];
    if (to === undefined || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    jump(Math.max(0, Math.min(model.known, to)));
  };

  let film: HTMLDivElement | undefined = $state();
  let buttons: HTMLButtonElement[] = $state([]);
  const current = $derived(model.frames.findIndex((f) => f.current));
  $effect(() => {
    // keep the frame on show in sight
    const frame = buttons[current];
    if (film && frame) film.scrollLeft = frame.offsetLeft - film.clientWidth / 2;
  });
  const filmKey = (event: KeyboardEvent, index: number) => {
    const to = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: model.frames.length - 1 }[event.key];
    if (to === undefined || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    const at = Math.max(0, Math.min(model.frames.length - 1, to));
    jump(model.frames[at]!.generation);
    buttons[at]?.focus();
  };
</script>

<section class="panel cgp-overtime" aria-labelledby="cgp-overtime-title">
  <div class="ph">
    <h2 id="cgp-overtime-title">The program over time</h2>
    <div class="r">
      <span class="key used"></span> node in use <span class="key changed"></span> its genes changed
      <span class="muted" data-testid="cgp-overtime-note">· {improvements} {improvements === 1 ? 'improvement' : 'improvements'} · {inUseNow} of {shape.nodes} in use</span>
    </div>
  </div>
  <div class="cgp-film" role="toolbar" aria-label="The first parent and every improvement" bind:this={film} data-testid="cgp-film">
    {#each model.frames as frame, i (frame.generation)}
      <button
        type="button"
        class="frame"
        class:cur={frame.current}
        data-generation={frame.generation}
        tabindex={i === current ? 0 : -1}
        bind:this={buttons[i]}
        aria-pressed={frame.current}
        aria-label="Generation {frame.generation}: {errorText(shape, model.errors[frame.generation]!)}, {frame.inUse} {frame.inUse === 1 ? 'node' : 'nodes'} in use"
        onclick={() => jump(frame.generation)}
        onkeydown={(e) => filmKey(e, i)}
      >
        <Thumbnail thumb={thumbModel(shape, frame.genes, frame.base, 112, 43)} />
        <span>gen {frame.generation} · {frame.error}</span>
      </button>
    {/each}
  </div>
  <div
    class="cgp-timeline"
    role="slider"
    tabindex="0"
    aria-label="The error and the nodes in use by generation: click, or use the arrow keys, to go to a generation"
    aria-valuemin={0}
    aria-valuemax={model.known}
    aria-valuenow={model.shown}
    aria-valuetext="Generation {model.shown}, {errorText(shape, model.errors[model.shown]!)}, {model.shownNodes.length === 0 ? 'no node in use' : `in use: ${model.shownNodes.join(', ')}`}. {summary}"
    data-testid="cgp-timeline"
    onpointerdown={click}
    onkeydown={plotKey}
  >
    <svg width={W} height={errorHeight} viewBox="0 0 {W} {errorHeight}" aria-hidden="true">
      <line class="axis" x1={gutter} x2={W - 4} y1={Y(0)} y2={Y(0)} />
      <text x={gutter - 6} y="16" text-anchor="end">{shape.task.kind === 'circuit' ? 'wrong' : 'error'}</text>
      <text x={gutter - 6} y={Y(0) - 2} text-anchor="end">0</text>
      <path class="error" d={errorPath} />
      {#each model.frames.slice(1) as frame (frame.generation)}<circle cx={X(frame.generation)} cy={Y(model.errors[frame.generation]!)} r="4" />{/each}
      <rect class="cursor" x={X(model.shown + 0.5) - 1} y="0" width="2" height={errorHeight} />
    </svg>
    <svg width={W} height={rowsHeight + 16} viewBox="0 0 {W} {rowsHeight + 16}" aria-hidden="true">
      {#if shape.rows > 1}
        {#each { length: shape.cols - 1 } as _, c (c)}<line class="column" x1={gutter} x2={W - 4} y1={(c + 1) * shape.rows * rowH - 0.5} y2={(c + 1) * shape.rows * rowH - 0.5} />{/each}
      {/if}
      <path class="used" d={usedPath} data-testid="cgp-raster-used" />
      <path class="changed idle" d={changedPath(false)} />
      <path class="changed" d={changedPath(true)} />
      {#each labelledNodes(shape.nodes, rowsHeight) as label (label.node)}<text x={gutter - 6} y={label.y} text-anchor="end">n{shape.task.inputs.length + label.node}</text>{/each}
      <text x={gutter - 6} y={rowsHeight + 13} text-anchor="end">gen</text>
      {#each ticks as g (g)}<text x={X(g)} y={rowsHeight + 13} text-anchor={g === 0 ? 'start' : X(g) > W - 24 ? 'end' : 'middle'}>{g}</text>{/each}
      <rect class="cursor" x={X(model.shown + 0.5) - 1} y="0" width="2" height={rowsHeight} />
    </svg>
  </div>
</section>
