<script lang="ts">
  import type { Thumb } from './thumb-model';

  let { thumb }: { thumb: Thumb } = $props();
</script>

<svg class="cgp-thumb" width={thumb.width} height={thumb.height} viewBox="0 0 {thumb.width} {thumb.height}" aria-hidden="true">
  {#each thumb.lines as d, i (i)}<path {d} />{/each}
  {#each thumb.nodes as n, i (i)}
    <!-- a changed node is round, so that it is told apart without its colour -->
    <rect class="n" class:u={n.used} class:c={n.changed} x={n.x - thumb.size / 2} y={n.y - thumb.size / 2} width={thumb.size} height={thumb.size} rx={n.changed ? thumb.size / 2 : 2} />
  {/each}
  {#each thumb.dots as dot, i (i)}<circle cx={dot.x} cy={dot.y} r="3.5" />{/each}
</svg>
