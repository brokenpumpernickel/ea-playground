<script lang="ts">
  import type { AnnealSetup } from '../../engine';
  import type { AnnealSession } from './session.svelte';

  let { session }: { session: AnnealSession } = $props();

  const problem = $derived(session.screen.setup.problem);

  /** The choice is asked for, not made: the list keeps showing the running one until the run restarts. */
  function choose(event: Event & { currentTarget: HTMLSelectElement }) {
    const next = event.currentTarget.value as AnnealSetup['problem'];
    event.currentTarget.value = problem;
    session.requestExample(next);
  }
</script>

<label>Example
  <select data-testid="sa-example" value={problem} onchange={choose}>
    <option value="landscape">Landscape</option>
    <option value="tsp">Tour (TSP)</option>
    <option value="datasaurus">Datasaurus</option>
  </select>
</label>
