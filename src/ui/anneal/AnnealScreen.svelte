<script lang="ts">
  import MovePanel from './MovePanel.svelte';
  import RulePanel from './RulePanel.svelte';
  import SaurusPanel from './SaurusPanel.svelte';
  import type { AnnealSession } from './session.svelte';
  import TimePanel from './TimePanel.svelte';
  import WalkerPanel from './WalkerPanel.svelte';

  let { session }: { session: AnnealSession } = $props();
</script>

{#if session.screen.setup.problem === 'datasaurus'}<SaurusPanel {session} />{/if}
{#if session.screen.setup.problem === 'landscape'}<WalkerPanel {session} />{/if}
<MovePanel {session} />
<RulePanel {session} />
<TimePanel {session} />
