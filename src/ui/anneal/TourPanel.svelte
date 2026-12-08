<script lang="ts">
  import { tspCatalogue, type TourMoveKind } from '../../engine';
  import ExampleSelect from './ExampleSelect.svelte';
  import type { AnnealSession } from './session.svelte';
  import { moveNames, tourView } from './tour-model';

  let { session }: { session: AnnealSession } = $props();

  const SIZE = { width: 540, height: 508 };
  const setup = $derived(session.screen.setup.problem === 'tsp' ? session.screen.setup : undefined);
  const view = $derived(setup && tourView(setup, SIZE, session.screen.so));
  const chosen = $derived(session.parameters.tourMove);
  const waiting = $derived(session.pending.includes('move'));
  let showBest = $state(false);
  let showOptimal = $state(false);

  /** Two stops close together get their names on different sides: the lower city's below, the other's above. */
  const below = $derived.by(() => {
    if (!view || view.stops.length < 2) return -1;
    const [a, b] = view.stops.map((s) => view.places[s.city]!) as [readonly [number, number], readonly [number, number]];
    return Math.abs(a[0] - b[0]) < 70 && Math.abs(a[1] - b[1]) < 36 ? (a[1] >= b[1] ? 0 : 1) : -1;
  });
  const closed = (tour: readonly number[]) => `${tour.map((city, k) => `${k ? 'L' : 'M'}${view!.places[city]![0].toFixed(1)},${view!.places[city]![1].toFixed(1)}`).join('')}Z`;

  /** The choice is asked for, not made: the list keeps showing the running one until the run restarts. */
  function chooseMap(event: Event & { currentTarget: HTMLSelectElement }) {
    const instance = event.currentTarget.value;
    event.currentTarget.value = setup!.map.instance;
    session.requestSetup({ problem: 'tsp', map: { ...setup!.map, instance } });
  }
  /** The list shows what is set: a change that first has to be confirmed has set nothing yet. */
  function chooseMove(event: Event & { currentTarget: HTMLSelectElement }) {
    session.setTourMove(event.currentTarget.value as TourMoveKind);
    event.currentTarget.value = session.parameters.tourMove;
  }
</script>

{#if setup && view}
  <section class="panel sa-solution" aria-labelledby="sa-solution-title">
    <div class="ph">
      <h2 id="sa-solution-title">The tour</h2>
      <div class="sa-controls">
        <ExampleSelect {session} />
        <label>Map
          <select data-testid="sa-map" value={setup.map.instance} onchange={chooseMap}>
            {#each tspCatalogue as entry (entry.id)}<option value={entry.id}>{entry.name} · {entry.cities ?? setup.map.n}</option>{/each}
          </select>
        </label>
        <select data-testid="sa-tourmove" aria-label="Kind of move" value={chosen} onchange={chooseMove}>
          {#each Object.entries(moveNames) as [id, name] (id)}<option value={id}>{name}</option>{/each}
        </select>
      </div>
    </div>
    <div class="sa-body">
      <svg class="sa-plot sa-tourmap" data-testid="sa-tourmap" viewBox="0 0 {SIZE.width} {SIZE.height}" width={SIZE.width} height={SIZE.height} role="img" aria-label="{view.sentence} {view.note}">
        {#if showOptimal}<path class="optimal" data-testid="sa-optimal" d={closed(view.optimal)} />{/if}
        {#if showBest}<path class="bestroute" data-testid="sa-bestroute" d={closed(view.best)} />{/if}
        {#each ['stays', 'goes', 'never', 'comes'] as kind (kind)}
          {#each view.roads.filter((r) => r.kind === kind) as road (`${road.a}-${road.b}`)}
            <line class="road {road.kind}" data-kind={road.kind} data-a={road.a} data-b={road.b} x1={view.places[road.a]![0]} y1={view.places[road.a]![1]} x2={view.places[road.b]![0]} y2={view.places[road.b]![1]} />
          {/each}
        {/each}
        {#each view.places as [x, y], city (city)}<circle class="city" cx={x} cy={y} r="4.5" />{/each}
        {#each view.stops as stop, k (stop.label)}
          {@const [x, y] = view.places[stop.city]!}
          <g data-testid="sa-stop">
            <circle class="sel" cx={x} cy={y} r="10" />
            <text x={x > SIZE.width - 70 ? x - 13 : x + 13} y={y < 24 || k === below ? y + 22 : y - 9} text-anchor={x > SIZE.width - 70 ? 'end' : 'start'}>{stop.label}</text>
          </g>
        {/each}
      </svg>
      <div class="sa-readout">
        {#each view.cards as card (card.name)}
          <div class="sa-stat" data-testid="sa-tour-card"><div class="n">{card.name}</div><div class="v">{card.value}</div></div>
        {/each}
        <label class="sa-check"><input type="checkbox" bind:checked={showBest} /> show the best tour so far</label>
        <label class="sa-check"><input type="checkbox" bind:checked={showOptimal} /> show a shortest tour</label>
        <p class="sa-key" data-testid="sa-tour-note">{view.note}</p>
        {#if waiting}<p class="sa-key" role="status"><i>{moveNames[chosen]} from the next block.</i></p>{/if}
      </div>
    </div>
  </section>
{/if}
