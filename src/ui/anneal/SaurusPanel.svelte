<script lang="ts">
  import { dinoLicence, saurusBounds, shapeIds, shapeName, type Segment, type XY } from '../../engine';
  import { addPoint, clearStrokes, drawingView, movePen, startDraft, startStroke, togglePen, undoStroke, withDrawing, type Draft } from './drawing-model';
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

  /** The drawing being made; while there is one, the pictured data are drawn over instead of read. */
  let draft = $state.raw<Draft>();
  /** The drawing a restart was asked for with: once the run has it, drawing is over. */
  let asked = $state.raw<Draft>();
  const drawing = $derived(draft && drawingView(draft));
  const edit = (next: Draft) => {
    draft = next;
    asked = undefined;
  };
  const leave = () => {
    draft = undefined;
    asked = undefined;
    dragging = false;
  };
  const enter = () => {
    if (!setup) return;
    session.pause();
    const kept = session.drawing;
    draft = startDraft(kept ? { ...setup, drawing: kept.strokes, fit: kept.fit } : setup);
  };
  const running = (made: Draft) => setup?.target === 'drawing' && setup.fit === made.fit && JSON.stringify(setup.drawing) === JSON.stringify(made.strokes);
  const use = () => {
    if (!setup || !draft) return;
    if (running(draft)) return leave();
    asked = draft;
    session.requestSetup(withDrawing(setup, draft));
  };
  $effect(() => {
    if (asked && running(asked)) leave();
  });

  function target(value: string) {
    if (!setup) return;
    if (value === 'draw') return enter();
    const own = value === 'drawing' ? session.drawing : undefined;
    session.requestSetup({ ...setup, target: value as typeof setup.target, ...(own ? { drawing: own.strokes, fit: own.fit } : {}) });
  }

  let dragging = false;
  /** Where in the data a pointer is, whatever size the picture is shown at. */
  const at = (event: PointerEvent): XY => {
    const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    const scale = box.width / (SIZE + 2); // the picture has a border one wide
    const x = (event.clientX - box.left) / scale - 1;
    const y = (event.clientY - box.top) / scale - 1;
    return [lo + (x / SIZE) * (hi - lo), lo + ((SIZE - y) / SIZE) * (hi - lo)];
  };
  const down = (event: PointerEvent) => {
    if (!draft || event.button !== 0) return;
    (event.currentTarget as SVGSVGElement).setPointerCapture(event.pointerId);
    dragging = true;
    edit(startStroke({ ...draft, pen: { ...draft.pen, down: false } }, at(event)));
  };
  const moved = (event: PointerEvent) => {
    if (draft && dragging) edit(addPoint(draft, at(event)));
  };
  const up = () => (dragging = false);

  const arrows: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  /** The keys that draw; every other key does what it always does. */
  function key(event: KeyboardEvent) {
    if (!draft || event.ctrlKey || event.metaKey || event.altKey) return;
    const arrow = arrows[event.key];
    if (arrow) {
      const far = event.shiftKey ? 12 : 4;
      edit(movePen(draft, arrow[0] * far, arrow[1] * far));
    } else if (event.key === ' ' || event.key === 'Enter') edit(togglePen(draft));
    else if (event.key === 'Backspace') edit(undoStroke(draft));
    else if (event.key === 'Escape' && draft.pen.down) edit(togglePen(draft));
    else return;
    event.preventDefault();
    event.stopPropagation();
  }
</script>

{#if setup && view}
  <section class="panel sa-solution" aria-labelledby="sa-solution-title">
    <div class="ph">
      <h2 id="sa-solution-title">The data</h2>
      <div class="sa-controls">
        <ExampleSelect {session} />
        <label>Target
          <select data-testid="sa-target" disabled={!!draft} value={draft ? 'draw' : setup.target} onchange={(e) => choose(e, setup.target, target)}>
            {#each shapeIds as id (id)}<option value={id}>{shapeName(id)}</option>{/each}
            {#if session.drawing}<option value="drawing">Your drawing</option>{/if}
            <option value="draw">Draw your own…</option>
          </select>
        </label>
        <label>Start
          <select data-testid="sa-start" disabled={!!draft} value={setup.start} onchange={(e) => choose(e, setup.start, (start) => session.requestSetup({ ...setup, start: start as typeof setup.start }))}>
            <option value="dino">Dinosaur</option>
            <option value="cloud">Plain cloud</option>
          </select>
        </label>
      </div>
    </div>
    <div class="sa-body">
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <svg
        class="sa-plot"
        class:drawing={!!draft}
        data-testid="sa-plot"
        viewBox="0 0 {SIZE} {SIZE}"
        width={SIZE}
        height={SIZE}
        role={draft ? 'application' : 'img'}
        tabindex={draft ? 0 : undefined}
        aria-label={draft
          ? 'Drawing the target. Arrow keys move the pen, Space puts it down or lifts it, Backspace takes back the last line.'
          : `${view.points.length} points and, in orange, the shape they aim for. Average distance to the shape ${view.average}.`}
        onpointerdown={down}
        onpointermove={moved}
        onpointerup={up}
        onpointercancel={up}
        onkeydown={key}
      >
        <path class="shape" data-testid="sa-shape" d={path(drawing ? drawing.target : view.target)} />
        {#each view.points as point, k (k)}<circle class="pt" {...place(point)} r="3.8" />{/each}
        {#if draft && drawing}
          <path class="asdrawn" data-testid="sa-asdrawn" d={path(drawing.asDrawn)} />
          <g class="pen" class:down={draft.pen.down} data-testid="sa-pen" data-x={draft.pen.at[0]} data-y={draft.pen.at[1]}>
            <circle {...place(draft.pen.at)} r="9" />
            <path d="M{sx(draft.pen.at[0]) - 15},{sy(draft.pen.at[1])}h30M{sx(draft.pen.at[0])},{sy(draft.pen.at[1]) - 15}v30" />
          </g>
        {:else if view.selected}
          <line class="tonear" x1={sx(view.selected.at[0])} y1={sy(view.selected.at[1])} x2={sx(view.selected.nearest[0])} y2={sy(view.selected.nearest[1])} />
          <g data-testid="sa-selected">
            <circle class="selpt" {...place(view.selected.at)} r="5" />
            <circle class="sel" {...place(view.selected.at)} r="13" />
          </g>
        {/if}
      </svg>
      {#if draft && drawing}
        <div class="sa-readout sa-draw" data-testid="sa-draw">
          <h3>Draw a shape</h3>
          <p>Drag on the picture to draw a shape for the points.</p>
          <p class="keys">Keyboard: Tab to the picture. Arrows move the pen (Shift: further), Space puts it down or lifts it.</p>
          <label class="sa-check"><input type="checkbox" checked={draft.fit} onchange={(e) => edit({ ...draft!, fit: e.currentTarget.checked })} /> Fit it to the statistics</label>
          <div class="drawnotes" data-testid="sa-drawnotes" aria-live="polite">
            {#each drawing.notes as note (note)}<p>{note}</p>{/each}
          </div>
          <p class="sa-key" data-testid="sa-drawcount">{drawing.count}</p>
          <div class="acts">
            <button class="btn" onclick={() => edit(undoStroke(draft!))} disabled={draft.strokes.length === 0}>Undo stroke</button>
            <button class="btn" onclick={() => edit(clearStrokes(draft!))} disabled={draft.strokes.length === 0}>Clear</button>
            <button class="btn primary" onclick={use} disabled={!drawing.usable}>Use this shape</button>
            <button class="btn" onclick={leave}>Cancel</button>
          </div>
        </div>
      {:else}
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
      {/if}
    </div>
  </section>
{/if}
