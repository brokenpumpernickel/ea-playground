<script lang="ts">
  import ConfirmDialog from './ConfirmDialog.svelte';
  import type { ShellSession } from './shell';

  let { session }: { session: ShellSession } = $props();
</script>

<ConfirmDialog title={`Discard later ${session.words.cycles}?`} confirmLabel="Discard and apply" onconfirm={() => session.confirmChange()} oncancel={() => session.cancelChange()}>
  <p data-testid="discard-notice">{session.discardNotice}</p>
  <p class="muted">The {session.words.cycles} stay as they are until you confirm. Cancel leaves the run and its current settings exactly as they are.</p>
</ConfirmDialog>
