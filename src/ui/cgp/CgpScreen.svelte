<script lang="ts">
  import BehaviourPanel from './BehaviourPanel.svelte';
  import ProgramPanel from './ProgramPanel.svelte';
  import type { CgpSession } from './session.svelte';
  import { shownProgram } from './shown';

  let { session }: { session: CgpSession } = $props();

  const shown = $derived(shownProgram(session.view));
</script>

<ProgramPanel {session} {shown} />
<BehaviourPanel {session} {shown} />
