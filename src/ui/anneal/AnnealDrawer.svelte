<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { annealAlgorithm, coolingCurves, landscapeFunctionInfo, landscapeFunctions, shapeIds, shapeName, tspCatalogue, type CoolingCurve, type TourMoveKind } from '../../engine';
  import DrawerRow from '../DrawerRow.svelte';
  import ShareLink from '../ShareLink.svelte';
  import CoolingEquation from './CoolingEquation.svelte';
  import { annealDraftOf, choose, chooseRule, paramFields, rescales, resetChanges, toAnnealParams, toAnnealSetup, validateAnnealDraft, type AnnealDraft } from './drawer-model';
  import { presets } from './presets';
  import type { AnnealSession } from './session.svelte';
  import { moveNames } from './tour-model';
  import { ruleNames } from './words';

  let { session, onclose }: { session: AnnealSession; onclose: () => void } = $props();

  const run = $derived(session.run);
  const fresh = () => annealDraftOf(run.setup, run.parameters, run.seed, session.drawing);
  let draft = $state.raw<AnnealDraft>(untrack(fresh));
  let root: HTMLElement | undefined = $state();

  // reread the run when it was replaced wholesale (reset, new seed, a cancelled change)
  let seenEpoch: number | undefined;
  $effect(() => {
    const epoch = session.epoch;
    if (seenEpoch !== undefined && seenEpoch !== epoch) draft = untrack(fresh);
    seenEpoch = epoch;
  });
  // and the parameters when a list on the screen changed one of them
  let seenParams = untrack(() => JSON.stringify(session.parameters));
  $effect(() => {
    const params = session.parameters;
    const now = JSON.stringify(params);
    if (now === seenParams) return;
    seenParams = now;
    untrack(() => {
      if (!rescales(draft, run.setup)) draft = { ...draft, ...paramFields(params) };
    });
  });
  onMount(() => root?.focus());

  const errors = $derived(validateAnnealDraft(draft));
  const mapBad = $derived(Boolean(errors.mapN || errors.mapSeed));
  /** The form is on another example, function or map: the parameters below are that one's, and go with the restart. */
  const other = $derived.by(() => {
    void session.version;
    return !mapBad && rescales(draft, run.setup);
  });
  const changed = $derived.by(() => {
    void session.version;
    return mapBad || errors.seed ? [] : resetChanges(draft, run.setup, run.seed);
  });
  const anyError = $derived(Object.keys(errors).length > 0);

  const running = () => ({ setup: run.setup, params: run.parameters, seed: run.seed });
  const setUp = (change: Parameters<typeof choose>[2]) => (draft = choose(draft, running(), change));

  /** Edits below apply from the next block, unless the form is on another setup: then they wait for the restart. */
  function commit() {
    const paramError = Object.keys(errors).some((field) => !['mapN', 'mapSeed', 'seed'].includes(field));
    if (paramError || mapBad || rescales(draft, run.setup)) return;
    const params = toAnnealParams(draft);
    if (JSON.stringify(params) === JSON.stringify(toAnnealParams(fresh()))) return;
    session.changeParameters(params);
  }
  const edit = (change: Partial<AnnealDraft>) => {
    draft = { ...draft, ...change };
  };
  const set = (change: Partial<AnnealDraft>) => {
    edit(change);
    commit();
  };
  const cool = (change: Partial<{ curve: CoolingCurve; start: string; end: string }>) => {
    if (draft.rule === 'greedy') return;
    edit({ cooling: { ...draft.cooling, [draft.rule]: { ...draft.cooling[draft.rule], ...change } } });
  };

  const applyReset = () => {
    if (anyError) return;
    session.requestReset({ setup: toAnnealSetup(draft), seed: Number(draft.seed), params: toAnnealParams(draft), changed: resetChanges(draft, run.setup, run.seed) });
  };

  const applied = $derived.by(() => {
    void session.version;
    return paramFields(run.snapshot(run.lastCycle).params);
  });
  const waiting = (name: string) => !other && session.pending.includes(name);
  const was = (name: string, before: string, after: string) => (waiting(name) ? `${before} → ${after}` : undefined);

  /** "from → to" for a temperature field that waits, nothing for one that does not differ. */
  const heatWas = (key: 'curve' | 'start' | 'end') => {
    if (draft.rule === 'greedy' || !waiting('temperatures')) return undefined;
    const before = applied.cooling[draft.rule][key];
    const after = draft.cooling[draft.rule][key];
    return before === after ? undefined : `${before} → ${after}`;
  };

  const warnings = $derived(anyError ? [] : annealAlgorithm.warnings(toAnnealSetup(draft), toAnnealParams(draft)));
  const when = $derived(other ? 'for the new setup, from its restart' : 'applies from the next block');
  const cooling = $derived(draft.rule === 'greedy' ? undefined : draft.cooling[draft.rule]);
  const heat = $derived(draft.rule === 'fixed' ? 'chance' : 'temperature');
  const heatError = (end: 'start' | 'end') => (draft.rule === 'greedy' ? undefined : errors[`${draft.rule}-${end}`]);

  const curveNames: Record<CoolingCurve, string> = { geometric: 'Geometric', linear: 'Linear', smooth: 'Smooth S-curve', constant: 'Constant (the start value)' };
  const ruleHelp = {
    metropolis: 'A move that is not worse is always taken; a worse one with probability exp(−Δ/T), where Δ is how much worse it is.',
    fixed: 'The rule of the Datasaurus paper: a better move is always taken; any other with probability T, however much worse.',
    greedy: 'Only better moves are taken. There is no temperature, and no way out of a dead end.',
  } as const;
  const unit = $derived(
    draft.problem === 'landscape' ? 'in the function’s units' : draft.problem === 'tsp' ? 'in units of road length' : 'in units of distance to the shape',
  );
  const examples = { landscape: 'Landscape', tsp: 'Tour (TSP)', datasaurus: 'Datasaurus' } as const;
  const needsN = $derived(draft.map.instance === 'circle' || draft.map.instance === 'random');

  let chosenPreset = $state(untrack(() => presets.find((p) => p.name === session.presetName)?.id) ?? presets[0]?.id ?? '');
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
    <ShareLink {session} start="block 0" tooLongHint="a shorter drawing makes a shorter link" />
  </div>

  <div class="sec" data-section="setup">
    <h3>Run setup <span class="tag reset"><span aria-hidden="true">↺</span> needs reset</span></h3>
    <DrawerRow label="Example" id="sa-d-example">
      <select id="sa-d-example" value={draft.problem} onchange={(e) => setUp({ problem: e.currentTarget.value as AnnealDraft['problem'] })}>
        {#each Object.entries(examples) as [id, name] (id)}<option value={id}>{name}</option>{/each}
      </select>
    </DrawerRow>
    {#if draft.problem === 'landscape'}
      <DrawerRow label="Function" id="sa-d-function" help="Another function comes with its own temperatures, step and length.">
        <select id="sa-d-function" value={draft.function} onchange={(e) => setUp({ function: e.currentTarget.value as AnnealDraft['function'] })} aria-describedby="sa-d-function-help">
          {#each landscapeFunctions as name (name)}<option value={name}>{landscapeFunctionInfo[name].name}</option>{/each}
        </select>
      </DrawerRow>
    {:else if draft.problem === 'tsp'}
      <DrawerRow label="Map" id="sa-d-map" help="Another map comes with its own temperatures.">
        <select id="sa-d-map" value={draft.map.instance} onchange={(e) => setUp({ map: { ...draft.map, instance: e.currentTarget.value } })} aria-describedby="sa-d-map-help">
          {#each tspCatalogue as entry (entry.id)}<option value={entry.id}>{entry.name}{entry.cities ? ` · ${entry.cities}` : ''}</option>{/each}
        </select>
      </DrawerRow>
      {#if needsN}
        <DrawerRow label="Cities" id="sa-d-cities" error={errors.mapN}>
          <input id="sa-d-cities" type="text" inputmode="numeric" value={draft.map.n} onchange={(e) => setUp({ map: { ...draft.map, n: e.currentTarget.value } })} aria-invalid={errors.mapN ? 'true' : undefined} aria-describedby={errors.mapN ? 'sa-d-cities-error' : undefined} />
        </DrawerRow>
      {/if}
      {#if draft.map.instance === 'random'}
        <DrawerRow label="Map seed" id="sa-d-mapseed" error={errors.mapSeed} help="Where the cities are placed.">
          <input id="sa-d-mapseed" type="text" inputmode="numeric" value={draft.map.seed} onchange={(e) => setUp({ map: { ...draft.map, seed: e.currentTarget.value } })} aria-invalid={errors.mapSeed ? 'true' : undefined} aria-describedby={errors.mapSeed ? 'sa-d-mapseed-error' : 'sa-d-mapseed-help'} />
        </DrawerRow>
      {/if}
    {:else}
      <DrawerRow label="Target shape" id="sa-d-target" help="Ready shapes are moved and stretched to the statistics. To draw one, choose “Draw your own…” in the Target list above the picture.">
        <select id="sa-d-target" value={draft.target} onchange={(e) => setUp({ target: e.currentTarget.value as AnnealDraft['target'] })} aria-describedby="sa-d-target-help">
          {#each shapeIds as id (id)}<option value={id}>{shapeName(id)}</option>{/each}
          {#if draft.drawing.length > 0}<option value="drawing">Your drawing</option>{/if}
        </select>
      </DrawerRow>
      <DrawerRow label="Starting points" id="sa-d-start" help="The dinosaur, or a shapeless cloud with the same five statistics.">
        <select id="sa-d-start" value={draft.start} onchange={(e) => setUp({ start: e.currentTarget.value as AnnealDraft['start'] })} aria-describedby="sa-d-start-help">
          <option value="dino">Dinosaur</option>
          <option value="cloud">Plain cloud</option>
        </select>
      </DrawerRow>
    {/if}
    <DrawerRow label="Seed" id="sa-d-seed" error={errors.seed} help="The same seed and settings always give the same run.">
      <input id="sa-d-seed" type="text" inputmode="numeric" value={draft.seed} oninput={(e) => edit({ seed: e.currentTarget.value })} aria-invalid={errors.seed ? 'true' : undefined} aria-describedby={errors.seed ? 'sa-d-seed-error' : 'sa-d-seed-help'} />
    </DrawerRow>
    <div class="applyreset">
      <button class="btn primary" onclick={applyReset} disabled={anyError || changed.length === 0} data-testid="apply-reset">Apply and restart</button>
      <span class="help" data-testid="reset-changes">{changed.length === 0 ? 'Nothing to apply.' : `Changed: ${changed.join(', ')}.`}</span>
    </div>
  </div>

  <div class="sec" data-section="rule">
    <h3>Rule and temperature <span class="note">{when}</span></h3>
    <DrawerRow label="Acceptance rule" id="sa-d-rule" pending={waiting('rule') ? '' : undefined} help={ruleHelp[draft.rule]}>
      <select id="sa-d-rule" value={draft.rule} onchange={(e) => { draft = chooseRule(draft, e.currentTarget.value as AnnealDraft['rule'], other ? toAnnealParams(draft) : run.parameters); commit(); }} aria-describedby="sa-d-rule-help">
        {#each Object.entries(ruleNames) as [id, name] (id)}<option value={id}>{name}</option>{/each}
      </select>
    </DrawerRow>
    {#if cooling}
      <DrawerRow label="Cooling curve" id="sa-d-curve" pending={heatWas('curve')} help="How the {heat} goes from the start to the end value over the planned blocks. Each block runs at one {heat}.">
        <select id="sa-d-curve" value={cooling.curve} onchange={(e) => { cool({ curve: e.currentTarget.value as CoolingCurve }); commit(); }} aria-describedby="sa-d-curve-help">
          {#each coolingCurves as curve (curve)}<option value={curve}>{curveNames[curve]}</option>{/each}
        </select>
      </DrawerRow>
      <CoolingEquation curve={cooling.curve} />
      <DrawerRow label="Start {heat}"id="sa-d-start-heat" error={heatError('start')} pending={heatWas('start')} help={draft.rule === 'fixed' ? 'A probability, from 0 to 1.' : `At this temperature a move worse by this much (${unit}) is still taken 37% of the time.`}>
        <input id="sa-d-start-heat" type="text" inputmode="decimal" value={cooling.start} oninput={(e) => cool({ start: e.currentTarget.value })} onchange={commit} aria-invalid={heatError('start') ? 'true' : undefined} aria-describedby={heatError('start') ? 'sa-d-start-heat-error' : 'sa-d-start-heat-help'} />
      </DrawerRow>
      <DrawerRow label="End {heat}" id="sa-d-end-heat" error={heatError('end')} pending={heatWas('end')}>
        <input id="sa-d-end-heat" type="text" inputmode="decimal" value={cooling.end} oninput={(e) => cool({ end: e.currentTarget.value })} onchange={commit} aria-invalid={heatError('end') ? 'true' : undefined} aria-describedby={heatError('end') ? 'sa-d-end-heat-error' : undefined} />
      </DrawerRow>
    {/if}
  </div>

  <div class="sec" data-section="moves">
    <h3>Moves <span class="note">{when}</span></h3>
    <DrawerRow label="Moves per block" id="sa-d-moves" error={errors.movesPerBlock} pending={was('moves per block', applied.movesPerBlock, draft.movesPerBlock)} help="All the moves of a block are judged at the same temperature.">
      <input id="sa-d-moves" type="text" inputmode="numeric" value={draft.movesPerBlock} oninput={(e) => edit({ movesPerBlock: e.currentTarget.value })} onchange={commit} aria-invalid={errors.movesPerBlock ? 'true' : undefined} aria-describedby={errors.movesPerBlock ? 'sa-d-moves-error' : 'sa-d-moves-help'} />
    </DrawerRow>
    <DrawerRow label="Number of blocks" id="sa-d-blocks" error={errors.blocks} pending={was('number of blocks', applied.blocks, draft.blocks)} help="The cooling is stretched over these blocks; running until stop pauses after them.">
      <input id="sa-d-blocks" type="text" inputmode="numeric" value={draft.blocks} oninput={(e) => edit({ blocks: e.currentTarget.value })} onchange={commit} aria-invalid={errors.blocks ? 'true' : undefined} aria-describedby={errors.blocks ? 'sa-d-blocks-error' : 'sa-d-blocks-help'} />
    </DrawerRow>
    {#if draft.problem === 'tsp'}
      <DrawerRow label="Kind of move" id="sa-d-tourmove" pending={waiting('move') ? '' : undefined} help="The genetic algorithm’s three mutation moves.">
        <select id="sa-d-tourmove" value={draft.tourMove} onchange={(e) => set({ tourMove: e.currentTarget.value as TourMoveKind })} aria-describedby="sa-d-tourmove-help">
          {#each Object.entries(moveNames) as [id, name] (id)}<option value={id}>{name}</option>{/each}
        </select>
      </DrawerRow>
    {:else}
      <DrawerRow label="Step size" id="sa-d-step" error={errors.step} pending={was('step size', applied.step, draft.step)} help="The standard deviation of the normal step in x and in y.">
        <input id="sa-d-step" type="text" inputmode="decimal" value={draft.step} oninput={(e) => edit({ step: e.currentTarget.value })} onchange={commit} aria-invalid={errors.step ? 'true' : undefined} aria-describedby={errors.step ? 'sa-d-step-error' : 'sa-d-step-help'} />
      </DrawerRow>
    {/if}
  </div>
</aside>
