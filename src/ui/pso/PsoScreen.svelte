<script lang="ts">
  import FocusPanel from './FocusPanel.svelte';
  import LandscapePanel from './LandscapePanel.svelte';
  import type { PsoSession } from './session.svelte';
  import StepPanel from './StepPanel.svelte';
  import TimePanel from './TimePanel.svelte';

  let { session }: { session: PsoSession } = $props();
</script>

<LandscapePanel {session} />
<FocusPanel {session} />
<StepPanel {session} />
<TimePanel {session} />
