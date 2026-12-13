<script lang="ts">
  import GridPanel from './GridPanel.svelte';
  import GridRowsPanel from './GridRowsPanel.svelte';
  import MatrixPanel from './MatrixPanel.svelte';
  import type { AcoSession } from './session.svelte';
  import StepPanel from './StepPanel.svelte';
  import TimePanel from './TimePanel.svelte';
  import TourPanel from './TourPanel.svelte';

  let { session }: { session: AcoSession } = $props();

  /** The road pointed at on the map or in the matrix, lit in both. */
  let pointed = $state<readonly [number, number] | null>(null);
  const point = (road: readonly [number, number] | null) => (pointed = road);
</script>

{#if session.screen.setup.problem === 'tsp'}
  <TourPanel {session} {pointed} {point} />
  <MatrixPanel {session} {pointed} {point} />
{:else}
  <GridPanel {session} />
  <GridRowsPanel {session} />
{/if}
<StepPanel {session} />
<TimePanel {session} />
