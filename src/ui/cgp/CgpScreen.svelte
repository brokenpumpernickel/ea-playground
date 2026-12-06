<script lang="ts">
  import type { CgpSession } from './session.svelte';

  let { session }: { session: CgpSession } = $props();

  const view = $derived(session.view);
</script>

<section class="panel" style="position:absolute;left:24px;top:172px;width:1872px;height:830px;padding:20px 24px" aria-label="Cartesian program">
  <p data-testid="cgp-placeholder">Parent error: {view.after.parent.error}</p>
</section>
