<script lang="ts">
  import ProblemMenu from './ProblemMenu.svelte';
  import { capitalised, type ShellSession } from './shell';

  let { session }: { session: ShellSession } = $props();

  const view = $derived(session.view);
  const cycle = $derived(view.position.cycle);
  const complete = $derived(session.atCycleEnd);
  const current = $derived(session.ribbonAt ?? session.stages.findIndex(([name]) => name === view.stage));
  const limit = $derived(session.run.parameters.stop.generationLimit);

  const stateOf = (k: number): 'done' | 'cur' | 'future' => {
    if (cycle === 0) return 'future';
    if (complete || k < current) return 'done';
    return k === current ? 'cur' : 'future';
  };

  const progress = $derived(
    cycle === 0
      ? session.startName
      : complete
        ? `complete · limit ${limit}`
        : view.position.micro === 0
          ? 'being made · stage entered'
          : `being made · micro-step ${view.position.micro} of ${view.micros}`,
  );
  /** The line under the title; one that is long wraps to two smaller lines inside the brand box. */
  const brand = $derived(session.brand);
  const heading = $derived(session.heading ?? { title: `${capitalised(session.words.cycle)} ${cycle}`, detail: progress });
</script>

<div id="top">
  <div id="brand">
    <span class="logo" aria-hidden="true">{brand.logo}</span>
    <div>
      <div class="trow"><ProblemMenu {session} />{#if brand.chip}<span class="presetchip" data-testid="problem-chip">{brand.chip}</span>{/if}{#if session.presetName && !brand.namesPreset}<span class="presetchip" title="The run was started from this preset: {session.presetName}">preset: {session.presetName}</span>{/if}</div>
      <div class="s" class:long={brand.subtitle.length > 34} title={brand.namesPreset ? `The run was started from this preset: ${session.presetName}` : undefined}>{brand.subtitle}</div>
    </div>
  </div>

  <ol id="ribbon" data-testid="ribbon" aria-label={session.words.ribbon} style="list-style:none;margin:0">
    {#each session.stages as [, label], k (label)}
      {@const state = stateOf(k)}
      <li class="stage" class:done={state === 'done'} class:cur={state === 'cur'} aria-current={state === 'cur' ? 'step' : undefined}>
        <span class="n" aria-hidden="true">{state === 'done' ? '✓' : k + 1}</span><span>{label}</span>
      </li>
    {/each}
  </ol>

  <div id="gen">
    <div class="g">{heading.title}</div>
    <div class="l">{heading.detail}</div>
  </div>
</div>
