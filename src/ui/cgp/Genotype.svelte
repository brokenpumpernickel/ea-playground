<script lang="ts">
  import type { GeneGroup } from './genotype-model';

  let { groups, highlight, onhighlight }: { groups: readonly GeneGroup[]; highlight: number | null; onhighlight: (node: number | null) => void } = $props();

  /** More groups than one row of full-size ones holds (21): narrower and shorter ones, so that two rows still fit. */
  const dense = $derived(groups.length > 21);

  // one tab stop for the whole strip; the arrows move along it
  let at = $state(0);
  let buttons: HTMLButtonElement[] = $state([]);
  const stop = $derived(Math.min(at, groups.length - 1));
  const key = (event: KeyboardEvent, index: number) => {
    const to = event.key === 'ArrowRight' ? index + 1 : event.key === 'ArrowLeft' ? index - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? groups.length - 1 : undefined;
    if (to === undefined || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    // the arrows move in the strip here, not through the algorithm
    event.preventDefault();
    at = Math.max(0, Math.min(groups.length - 1, to));
    buttons[at]?.focus();
  };
</script>

<div class="cgp-genotype" class:dense role="toolbar" aria-label="Genotype: three genes for each node, then one for each output" data-testid="cgp-genotype">
  {#each groups as group, k (group.key)}
    <button
      type="button"
      class="gg"
      class:idle={!group.used}
      class:output={group.node === null}
      class:hi={group.node !== null && highlight === group.node}
      data-group={group.key}
      tabindex={k === stop ? 0 : -1}
      bind:this={buttons[k]}
      aria-label={group.label}
      title={group.label}
      onfocus={() => ((at = k), onhighlight(group.node))}
      onblur={() => onhighlight(null)}
      onpointerenter={() => onhighlight(group.node)}
      onpointerleave={() => onhighlight(null)}
      onkeydown={(e) => key(e, k)}
    >
      <span class="h">{group.header}</span>
      <span class="cells">
        {#each group.cells as cell, i (i)}<span class="c" class:fn={i === 0 && group.node !== null} class:mut={cell.was !== undefined}>{cell.text}</span>{/each}
      </span>
      <span class="was">{group.cells.some((c) => c.was !== undefined) ? `was ${group.cells.flatMap((c) => (c.was === undefined ? [] : [c.was])).join(' ')}` : ''}</span>
    </button>
  {/each}
</div>
