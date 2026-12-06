<script lang="ts">
  import BehaviourPanel from './BehaviourPanel.svelte';
  import ChildrenPanel from './ChildrenPanel.svelte';
  import OverTimePanel from './OverTimePanel.svelte';
  import ProgramPanel from './ProgramPanel.svelte';
  import type { CgpSession } from './session.svelte';
  import { shownProgram } from './shown';

  let { session }: { session: CgpSession } = $props();

  /** A child the student chose to look at; the next move of the cursor follows the run again. */
  let picked = $state<number | undefined>(undefined);
  $effect.pre(() => {
    void session.version;
    picked = undefined;
  });
  const shown = $derived(shownProgram(session.view, picked));
</script>

<ProgramPanel {session} {shown} />
<BehaviourPanel {session} {shown} />
<OverTimePanel {session} />
<ChildrenPanel {session} {shown} onpick={(child) => (picked = picked === child ? undefined : child)} />
