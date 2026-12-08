<script lang="ts">
  import SaurusPanel from './SaurusPanel.svelte';
  import type { AnnealSession } from './session.svelte';

  let { session }: { session: AnnealSession } = $props();
</script>

{#if session.screen.setup.problem === 'datasaurus'}<SaurusPanel {session} />{/if}
