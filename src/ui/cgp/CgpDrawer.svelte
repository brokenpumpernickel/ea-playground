<script lang="ts">
  import { onMount } from 'svelte';
  import { cgpAlgorithm, cgpFunctions, cgpLimits, cgpTask, cgpTaskIds, curvePoints, curveTolerance, type CgpTaskId } from '../../engine';
  import DrawerRow from '../DrawerRow.svelte';
  import ShareLink from '../ShareLink.svelte';
  import { cgpDraftOf, expectedChanges, resetChanges, toCgpParams, toCgpSetup, validateCgpDraft, type CgpDraft } from './drawer-model';
  import { presets } from './presets';
  import type { CgpSession } from './session.svelte';

  let { session, onclose }: { session: CgpSession; onclose: () => void } = $props();

  const run = $derived(session.run);
  const fresh = () => cgpDraftOf(run.setup, run.parameters, run.seed);
  let draft = $state<CgpDraft>(fresh());
  let root: HTMLElement | undefined = $state();

  // reread the run when it was replaced wholesale (reset, new seed, a cancelled change)
  let seenEpoch: number | undefined;
  $effect(() => {
    const epoch = session.epoch;
    if (seenEpoch !== undefined && seenEpoch !== epoch) draft = fresh();
    seenEpoch = epoch;
  });
  onMount(() => root?.focus());

  const errors = $derived(validateCgpDraft(draft));
  const task = $derived(cgpTask(draft.task, { xor: draft.xor }));
  const curves = cgpTaskIds.filter((id) => cgpTask(id).kind === 'curve');
  const circuits = cgpTaskIds.filter((id) => cgpTask(id).kind === 'circuit');

  /** Operator edits apply from the next generation; setup edits wait for the button. */
  const commit = () => {
    if (errors.children || errors.probability || errors.generationLimit) return;
    const params = toCgpParams($state.snapshot(draft) as CgpDraft);
    if (JSON.stringify(params) === JSON.stringify(cgpDraftParams())) return;
    session.changeParameters(params);
  };
  /** The run's parameters (waiting ones too), in the form's own key order so that the two can be compared as text. */
  const cgpDraftParams = () => toCgpParams(fresh());

  const setupBad = $derived(Boolean(errors.rows || errors.cols || errors.seed));
  const changed = $derived.by(() => {
    void session.version;
    return setupBad ? [] : resetChanges(draft, run.setup, run.seed);
  });
  const anyError = $derived(Object.keys(errors).length > 0);
  const applyReset = () => {
    if (anyError) return;
    const now = $state.snapshot(draft) as CgpDraft;
    session.requestReset({ setup: toCgpSetup(now), seed: Number(now.seed), params: toCgpParams(now), changed: resetChanges(now, run.setup, run.seed) });
  };

  const isPending = (name: string) => session.pending.includes(name);
  const applied = $derived.by(() => {
    void session.version;
    return cgpDraftOf(run.setup, run.snapshot(run.lastCycle).params, run.seed);
  });
  const was = (name: string, before: string, after: string) => (isPending(name) ? `${before} → ${after}` : undefined);

  const warnings = $derived(anyError ? [] : cgpAlgorithm.warnings(toCgpSetup(draft), toCgpParams(draft)));
  const selectTask = (id: string) => (draft.task = id as CgpTaskId);

  let chosenPreset = $state(presets.find((p) => p.name === session.presetName)?.id ?? presets[0]?.id ?? '');
  const preset = $derived(presets.find((p) => p.id === chosenPreset));

  const keydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onclose();
    }
  };
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<aside id="drawer" aria-label="Parameters" tabindex="-1" bind:this={root} onkeydown={keydown} data-testid="drawer">
  <div class="dh">
    <h2>Parameters</h2>
    <button class="btn quiet" onclick={onclose} aria-label="Close parameters"><span aria-hidden="true">✕</span> close</button>
  </div>

  {#if warnings.length > 0}
    <div class="warn" role="status" data-testid="drawer-warnings">
      {#each warnings as warning (warning)}<p>{warning}</p>{/each}
    </div>
  {/if}

  <div class="sec" data-section="presets">
    <h3>Presets</h3>
    <DrawerRow label="Preset" id="preset">
      <select id="preset" value={chosenPreset} onchange={(e) => (chosenPreset = e.currentTarget.value)}>
        {#each presets as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
      </select>
    </DrawerRow>
    {#if preset}
      <p class="lesson" data-testid="preset-lesson">{preset.lesson}</p>
      <p class="help" data-testid="preset-lookfor"><b>Look for:</b> {preset.lookFor}</p>
      <div class="applyreset">
        <button class="btn primary" onclick={() => preset && session.requestPreset(preset)} data-testid="load-preset">Load preset</button>
        <span class="help">Restarts the run with this configuration and seed {preset.seed}.</span>
      </div>
    {/if}
  </div>

  <div class="sec" data-section="share">
    <h3>Share</h3>
    <ShareLink {session} />
  </div>

  <div class="sec" data-section="setup">
    <h3>Run setup <span class="tag reset"><span aria-hidden="true">↺</span> needs reset</span></h3>
    <DrawerRow label="Task" id="cgp-task" help={task.kind === 'curve' ? `Find a formula in x that matches the target at ${curvePoints.length} points from −1 to 1. Solved when every point is within ${curveTolerance}.` : `Find a circuit whose outputs match the truth table. Solved when all ${task.cases.length * task.outputs.length} output bits are right.`}>
      <select id="cgp-task" value={draft.task} onchange={(e) => selectTask(e.currentTarget.value)} aria-describedby="cgp-task-help">
        <optgroup label="Formulas (curves)">
          {#each curves as id (id)}<option value={id}>{cgpTask(id).name}</option>{/each}
        </optgroup>
        <optgroup label="Circuits">
          {#each circuits as id (id)}<option value={id}>{cgpTask(id).name}</option>{/each}
        </optgroup>
      </select>
    </DrawerRow>
    <DrawerRow label="Rows" id="cgp-rows" error={errors.rows} help={`${cgpLimits.minRows} to ${cgpLimits.maxRows}.`}>
      <input id="cgp-rows" type="text" inputmode="numeric" bind:value={draft.rows} aria-invalid={errors.rows ? 'true' : undefined} aria-describedby={errors.rows ? 'cgp-rows-error' : 'cgp-rows-help'} />
    </DrawerRow>
    <DrawerRow label="Columns" id="cgp-cols" error={errors.cols} help={`${cgpLimits.minCols} to ${cgpLimits.maxCols}. A node reads only the inputs and nodes in columns to its left.`}>
      <input id="cgp-cols" type="text" inputmode="numeric" bind:value={draft.cols} aria-invalid={errors.cols ? 'true' : undefined} aria-describedby={errors.cols ? 'cgp-cols-error' : 'cgp-cols-help'} />
    </DrawerRow>
    {#if task.kind === 'circuit'}
      <DrawerRow label="XOR gate" id="cgp-xor" help={`Off: a node can only be ${cgpTask(draft.task, { xor: false }).functions.map((f) => f.symbol).join(', ')}, so ${cgpFunctions.xor.symbol} has to be built from them.`}>
        <label class="switch"><input id="cgp-xor" type="checkbox" role="switch" bind:checked={draft.xor} /> {draft.xor ? 'ON' : 'OFF'}</label>
      </DrawerRow>
    {/if}
    <DrawerRow label="Seed" id="cgp-seed" error={errors.seed} help="The same seed and settings always give the same run.">
      <input id="cgp-seed" type="text" inputmode="numeric" bind:value={draft.seed} aria-invalid={errors.seed ? 'true' : undefined} aria-describedby={errors.seed ? 'cgp-seed-error' : 'cgp-seed-help'} />
    </DrawerRow>
    <div class="applyreset">
      <button class="btn primary" onclick={applyReset} disabled={anyError || changed.length === 0} data-testid="apply-reset">Apply and restart</button>
      <span class="help" data-testid="reset-changes">{changed.length === 0 ? 'Nothing to apply.' : `Changed: ${changed.join(', ')}.`}</span>
    </div>
  </div>

  <div class="sec" data-section="evolution">
    <h3>Evolution <span class="note">applies from the next generation</span></h3>
    <DrawerRow label="Children per generation λ" id="cgp-children" error={errors.children} pending={was('children', applied.children, draft.children)} help={`${cgpLimits.minChildren} to ${cgpLimits.maxChildren}. Every child is a copy of the one parent, then mutated: the (1 + λ) strategy. There is no crossover.`}>
      <input id="cgp-children" type="text" inputmode="numeric" bind:value={draft.children} onchange={commit} aria-invalid={errors.children ? 'true' : undefined} aria-describedby={errors.children ? 'cgp-children-error' : 'cgp-children-help'} />
    </DrawerRow>
    <DrawerRow label="Mutation" id="cgp-mutation-on" pending={isPending('mutation on/off') ? '' : undefined} help="Off: every child is an unchanged copy of the parent.">
      <label class="switch"><input id="cgp-mutation-on" type="checkbox" role="switch" checked={draft.mutation.enabled} onchange={(e) => { draft.mutation.enabled = e.currentTarget.checked; commit(); }} /> {draft.mutation.enabled ? 'ON' : 'OFF'}</label>
    </DrawerRow>
    <DrawerRow label="Mutation probability, per gene" id="cgp-probability" error={errors.probability} pending={was('mutation probability', applied.mutation.probability, draft.mutation.probability)} help={`Decided for each gene of each child on its own; a gene that mutates takes another of its allowed values. ${expectedChanges(draft)}.`}>
      <input id="cgp-probability" type="text" inputmode="decimal" bind:value={draft.mutation.probability} onchange={commit} disabled={!draft.mutation.enabled} aria-invalid={errors.probability ? 'true' : undefined} aria-describedby={errors.probability ? 'cgp-probability-error' : 'cgp-probability-help'} />
    </DrawerRow>
    <DrawerRow label="Accept equally good children" id="cgp-accept-equal" pending={isPending('accept equal') ? '' : undefined} help="On: the best child also replaces the parent when its error is the same, so the genotype can drift through changes that cost nothing. Off: only a strictly better child does.">
      <label class="switch"><input id="cgp-accept-equal" type="checkbox" role="switch" checked={draft.acceptEqual} onchange={(e) => { draft.acceptEqual = e.currentTarget.checked; commit(); }} /> {draft.acceptEqual ? 'ON' : 'OFF'}</label>
    </DrawerRow>
  </div>

  <div class="sec" data-section="stop">
    <h3>Stopping <span class="note">applies from the next generation</span></h3>
    <DrawerRow label="Generation limit" id="cgp-limit" error={errors.generationLimit} pending={was('generation limit', applied.generationLimit, draft.generationLimit)} help="Running until stop pauses here, or earlier when the program is solved.">
      <input id="cgp-limit" type="text" inputmode="numeric" bind:value={draft.generationLimit} onchange={commit} aria-invalid={errors.generationLimit ? 'true' : undefined} aria-describedby={errors.generationLimit ? 'cgp-limit-error' : 'cgp-limit-help'} />
    </DrawerRow>
  </div>
</aside>
