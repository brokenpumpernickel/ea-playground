<script lang="ts">
  import { acoSetupOf, tspCatalogue, type AcoTspSetup } from '../../engine';
  import ExampleSelect from './ExampleSelect.svelte';
  import type { AcoSession } from './session.svelte';
  import { mapView, placeCityLabels } from './tour-model';
  import { sig } from './words';

  let { session, pointed, point }: { session: AcoSession; pointed: readonly [number, number] | null; point: (road: readonly [number, number] | null) => void } = $props();

  const SIZE = { width: 620, height: 468 };
  const shown = $derived(session.screen);
  const setup = $derived(shown.setup as AcoTspSetup);
  const building = $derived(shown.cycle > 0 && shown.stage.startsWith('a'));
  const view = $derived(mapView({ setup, before: shown.before, so: shown.so, building }, SIZE, shown.scale));
  const n = $derived(view.places.length);
  const labels = $derived(placeCityLabels(view.places, SIZE, 15));
  const at = (city: number) => view.places[city]!;
  const line = (path: readonly number[], closed: boolean) => [...path, ...(closed ? [path[0]!] : [])].map((c) => at(c).map((v) => v.toFixed(1)).join(',')).join(' ');
  const shownRoads = $derived(view.roads.filter((road) => road.share >= 0.03));
  const label = $derived(
    `A map of ${n} cities with the pheromone on every road drawn as a line, ${view.equal ? 'all alike, as every road has the same pheromone' : 'the thinnest for the least and thicker and darker for more'}.` +
      (view.current ? ` Ant ${shown.so.current!.ant} is at city ${view.current.here + 1}, having visited ${view.current.path.length}.` : '') +
      (view.depositing ? ' The tour laying pheromone is drawn on top.' : ''),
  );

  /** The choice is asked for, not made: the list keeps showing the running one until the run restarts. */
  function chooseMap(event: Event & { currentTarget: HTMLSelectElement }) {
    const instance = event.currentTarget.value;
    event.currentTarget.value = setup.map.instance;
    session.requestSetup(acoSetupOf('tsp', { ...setup.map, instance }));
  }
</script>

<section class="panel aco-solution" aria-labelledby="aco-solution-title">
  <div class="ph">
    <h2 id="aco-solution-title">The map</h2>
    <div class="sa-controls">
      <ExampleSelect {session} />
      <label>Map
        <select data-testid="aco-map" value={setup.map.instance} onchange={chooseMap} style="max-width:170px">
          {#each tspCatalogue as entry (entry.id)}<option value={entry.id}>{entry.name} · {entry.cities ?? setup.map.n}</option>{/each}
        </select>
      </label>
    </div>
  </div>
  <svg class="aco-map" data-testid="aco-map-picture" viewBox="0 0 {SIZE.width} {SIZE.height}" width={SIZE.width} height={SIZE.height} role="img" aria-label={label}>
    {#each shownRoads as road (`${road.a}-${road.b}`)}
      <line class="edge" data-a={road.a} data-b={road.b} x1={at(road.a)[0]} y1={at(road.a)[1]} x2={at(road.b)[0]} y2={at(road.b)[1]} stroke-width={(0.8 + 6.2 * road.weight).toFixed(2)} stroke-opacity={(0.18 + 0.82 * road.weight).toFixed(2)} />
    {/each}
    {#each view.finished as path, k (k)}<polyline class="walk done" points={line(path, true)} />{/each}
    {#if view.current}
      <polyline class="walk" data-testid="aco-walk" points={line(view.current.path, false)} />
      {#if view.current.closing}<line class="next" x1={at(view.current.here)[0]} y1={at(view.current.here)[1]} x2={at(view.current.home)[0]} y2={at(view.current.home)[1]} />{/if}
    {/if}
    {#if view.depositing}<polyline class="dep" data-testid="aco-depositing" points={line(view.depositing, true)} />{/if}
    {#if pointed}
      <!-- the road pointed at here or in the matrix, over every other line so it is never hidden -->
      <line class="edge-halo" x1={at(pointed[0])[0]} y1={at(pointed[0])[1]} x2={at(pointed[1])[0]} y2={at(pointed[1])[1]} />
      <line class="edge hot" data-a={Math.min(...pointed)} data-b={Math.max(...pointed)} x1={at(pointed[0])[0]} y1={at(pointed[0])[1]} x2={at(pointed[1])[0]} y2={at(pointed[1])[1]} />
    {/if}
    {#each view.roads as road (`${road.a}-${road.b}`)}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <line class="edgehit" x1={at(road.a)[0]} y1={at(road.a)[1]} x2={at(road.b)[0]} y2={at(road.b)[1]} onpointerenter={() => point([road.a, road.b])} onpointerleave={() => point(null)} />
    {/each}
    {#each view.places as [x, y], city (city)}
      <circle class="city" class:here={view.current?.here === city} class:home={view.current?.home === city} cx={x} cy={y} r={n > 30 ? 4.5 : 8} />
      {#if n <= 30 || view.current?.here === city}<text class="ctext" x={labels[city]!.x} y={labels[city]!.y} text-anchor={labels[city]!.anchor}>{city + 1}</text>{/if}
    {/each}
  </svg>
  <p class="aco-key">
    <span data-testid="aco-map-key"><i class="sw pher"></i>{view.equal ? 'pheromone: the same on every road' : 'pheromone: thinnest = the least, thicker = more'}</span>
    <span><i class="sw walk"></i>the ant's tour so far</span>
    <span><i class="sw dep"></i>the tour laying pheromone</span>
    <span>τ₀ = {sig(setup.tau0)} on every road at the start</span>
  </p>
</section>
