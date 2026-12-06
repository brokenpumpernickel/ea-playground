<script lang="ts">
  import ConfirmDialog from './ConfirmDialog.svelte';
  import type { ShellSession } from './shell';

  let { session }: { session: ShellSession } = $props();
</script>

<ConfirmDialog title="Restart the run?" confirmLabel="Restart and apply" onconfirm={() => session.confirmReset()} oncancel={() => session.cancelReset()}>
  <p data-testid="reset-notice">{session.resetNotice}</p>
  <p class="muted">{session.resetReason} Cancel leaves the run exactly as it is.</p>
</ConfirmDialog>
