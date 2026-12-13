<script lang="ts">
  import type { AcoSetup } from '../../engine';
  import type { AcoSession } from './session.svelte';

  let { session }: { session: AcoSession } = $props();

  const problem = $derived(session.screen.setup.problem);

  /** The choice is asked for, not made: the list keeps showing the running one until the run restarts. */
  function choose(event: Event & { currentTarget: HTMLSelectElement }) {
    const next = event.currentTarget.value as AcoSetup['problem'];
    event.currentTarget.value = problem;
    session.requestExample(next);
  }
</script>

<label>Example
  <select data-testid="aco-example" value={problem} onchange={choose}>
    <option value="tsp">Tour (TSP)</option>
    <option value="grid">Function on a grid</option>
  </select>
</label>
