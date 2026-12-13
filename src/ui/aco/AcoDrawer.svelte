<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { acoAlgorithm, acoFunctions, acoRules, landscapeFunctionInfo, tspCatalogue, type AcoRule } from '../../engine';
  import DrawerRow from '../DrawerRow.svelte';
  import ShareLink from '../ShareLink.svelte';
  import { acoDraftOf, choose, fieldText, isSetupField, paramFields, rescales, resetChanges, tau0Defaults, toAcoParams, toAcoSetup, validateAcoDraft, type AcoDraft } from './drawer-model';
  import { presets } from './presets';
  import type { AcoSession } from './session.svelte';
  import { ruleNames, tiny } from './words';

  let { session, onclose }: { session: AcoSession; onclose: () => void } = $props();

  const run = $derived(session.run);
  const fresh = () => acoDraftOf(run.setup, run.parameters, run.seed);
  let draft = $state.raw<AcoDraft>(untrack(fresh));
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

  const errors = $derived(validateAcoDraft(draft));
  const mapBad = $derived(Boolean(errors.mapN || errors.mapSeed));
  const setupBad = $derived(Object.keys(errors).some(isSetupField));
  /** The form is on another example, map or function: the parameters below are that one's, and go with the restart. */
  const other = $derived.by(() => {
    void session.version;
    return !mapBad && rescales(draft, run.setup);
  });
  const changed = $derived.by(() => {
    void session.version;
    return setupBad ? [] : resetChanges(draft, run.setup, run.seed);
  });
  const anyError = $derived(Object.keys(errors).length > 0);

  const running = () => ({ setup: run.setup, params: run.parameters, seed: run.seed });
  const setUp = (change: Parameters<typeof choose>[2]) => (draft = choose(draft, running(), change));

  /** Edits below apply from the next iteration, unless the form is on another setup: then they wait for the restart. */
  function commit() {
    const paramError = Object.keys(errors).some((field) => !isSetupField(field));
    if (paramError || mapBad || rescales(draft, run.setup)) return;
    const params = toAcoParams(draft);
    if (JSON.stringify(params) === JSON.stringify(toAcoParams(fresh()))) return;
    session.setParameters(params);
  }
  const edit = (change: Partial<AcoDraft>) => {
    draft = { ...draft, ...change };
  };
  const set = (change: Partial<AcoDraft>) => {
    edit(change);
    commit();
  };

  const applyReset = () => {
    if (anyError) return;
    session.requestReset({ setup: toAcoSetup(draft), seed: Number(draft.seed), params: toAcoParams(draft), changed: resetChanges(draft, run.setup, run.seed) });
  };

  const applied = $derived.by(() => {
    void session.version;
    return paramFields(run.snapshot(run.lastCycle).params);
  });
  const waiting = (name: string) => !other && session.pending.includes(name);
  const was = (name: string, before: string, after: string) => (waiting(name) ? `${before} → ${after}` : undefined);

  const warnings = $derived(anyError ? [] : acoAlgorithm.warnings(toAcoSetup(draft), toAcoParams(draft)));
  const when = $derived(other ? 'for the new setup, from its restart' : 'applies from the next iteration');
  const tsp = $derived(draft.problem === 'tsp');
  const needsN = $derived(draft.map.instance === 'circle' || draft.map.instance === 'random');
  const tau0s = $derived(tau0Defaults(draft));

  const ruleHelp: Record<AcoRule, string> = {
    all: 'Every ant deposits Q / L on its tour (Ant System).',
    elitist: 'Every ant deposits, and the best tour so far e times more.',
    ranked: 'The n best ants of the iteration deposit n, n − 1, …, 1 times what one ant would, and the best so far n + 1 times.',
    'iteration-best': 'Only the iteration’s best ant deposits.',
    'best-so-far': 'Only the best tour found so far deposits, every iteration.',
  };

  let chosenPreset = $state(untrack(() => presets.find((p) => p.name === session.presetName)?.id) ?? presets[0]?.id ?? '');
  const preset = $derived(presets.find((p) => p.id === chosenPreset));

  const keydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onclose();
    }
  };
  const input = (field: keyof AcoDraft & string, id: string) => ({
    id,
    type: 'text',
    value: draft[field] as string,
    'aria-invalid': errors[field as keyof typeof errors] ? ('true' as const) : undefined,
    'aria-describedby': errors[field as keyof typeof errors] ? `${id}-error` : `${id}-help`,
  });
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
    <ShareLink {session} start="iteration 0" />
  </div>

  <div class="sec" data-section="setup">
    <h3>Run setup <span class="tag reset"><span aria-hidden="true">↺</span> needs reset</span></h3>
    <DrawerRow label="Example" id="aco-d-example">
      <select id="aco-d-example" value={draft.problem} onchange={(e) => setUp({ problem: e.currentTarget.value as AcoDraft['problem'] })}>
        <option value="tsp">Tour (TSP)</option>
        <option value="grid">Function on a grid</option>
      </select>
    </DrawerRow>
    {#if tsp}
      <DrawerRow label="Map" id="aco-d-map" help="Another map comes with its own number of ants, τ0, e and iterations.">
        <select id="aco-d-map" value={draft.map.instance} onchange={(e) => setUp({ map: { ...draft.map, instance: e.currentTarget.value } })} aria-describedby="aco-d-map-help">
          {#each tspCatalogue as entry (entry.id)}<option value={entry.id}>{entry.name}{entry.cities ? ` · ${entry.cities}` : ''}</option>{/each}
        </select>
      </DrawerRow>
      {#if needsN}
        <DrawerRow label="Cities" id="aco-d-cities" error={errors.mapN}>
          <input id="aco-d-cities" type="text" inputmode="numeric" value={draft.map.n} onchange={(e) => setUp({ map: { ...draft.map, n: e.currentTarget.value } })} aria-invalid={errors.mapN ? 'true' : undefined} aria-describedby={errors.mapN ? 'aco-d-cities-error' : undefined} />
        </DrawerRow>
      {/if}
      {#if draft.map.instance === 'random'}
        <DrawerRow label="Map seed" id="aco-d-mapseed" error={errors.mapSeed} help="Where the cities are placed.">
          <input id="aco-d-mapseed" type="text" inputmode="numeric" value={draft.map.seed} onchange={(e) => setUp({ map: { ...draft.map, seed: e.currentTarget.value } })} aria-invalid={errors.mapSeed ? 'true' : undefined} aria-describedby={errors.mapSeed ? 'aco-d-mapseed-error' : 'aco-d-mapseed-help'} />
        </DrawerRow>
      {/if}
    {:else}
      <DrawerRow label="Function" id="aco-d-function" help="Another function comes with its own settings.">
        <select id="aco-d-function" value={draft.function} onchange={(e) => setUp({ function: e.currentTarget.value as AcoDraft['function'] })} aria-describedby="aco-d-function-help">
          {#each acoFunctions as id (id)}<option value={id}>{landscapeFunctionInfo[id].name}</option>{/each}
        </select>
      </DrawerRow>
      <DrawerRow label="Values per variable" id="aco-d-values" error={errors.values} help="x and y each take this many evenly spaced values: N × N grid points.">
        <input {...input('values', 'aco-d-values')} inputmode="numeric" oninput={(e) => edit({ values: e.currentTarget.value })} />
      </DrawerRow>
    {/if}
    <DrawerRow label="Ants" id="aco-d-ants" error={errors.ants} help={tsp ? 'One per city by default; ant k starts at city k (again from city 1 past the last).' : 'Each ant picks one grid point per iteration.'}>
      <input {...input('ants', 'aco-d-ants')} inputmode="numeric" onchange={(e) => setUp({ ants: e.currentTarget.value })} />
    </DrawerRow>
    <DrawerRow label="Starting pheromone τ0" id="aco-d-tau0" error={errors.tau0} help={tau0s ? (tsp ? `On every road at the start. Default m / L_nn = ${tiny(tau0s.usual)}; with the MAX–MIN bounds, Q / (ρ · L_nn) = ${tiny(tau0s.bounded)}.` : `On every value at the start. Default 1; with the MAX–MIN bounds, Q / ρ = ${tiny(tau0s.bounded)}.`) : 'On every road at the start.'}>
      <input {...input('tau0', 'aco-d-tau0')} inputmode="decimal" oninput={(e) => edit({ tau0: e.currentTarget.value })} />
    </DrawerRow>
    {#if tau0s}
      <div class="applyreset">
        <button class="btn quiet" data-testid="aco-tau0-usual" onclick={() => edit({ tau0: fieldText(tau0s.usual) })}>Use the default</button>
        <button class="btn quiet" data-testid="aco-tau0-bounded" onclick={() => edit({ tau0: fieldText(tau0s.bounded) })}>Use the MAX–MIN default</button>
      </div>
    {/if}
    <DrawerRow label="Seed" id="aco-d-seed" error={errors.seed} help="The same seed and settings always give the same run.">
      <input {...input('seed', 'aco-d-seed')} inputmode="numeric" oninput={(e) => edit({ seed: e.currentTarget.value })} />
    </DrawerRow>
    <div class="applyreset">
      <button class="btn primary" onclick={applyReset} disabled={anyError || changed.length === 0} data-testid="apply-reset">Apply and restart</button>
      <span class="help" data-testid="reset-changes">{changed.length === 0 ? 'Nothing to apply.' : `Changed: ${changed.join(', ')}.`}</span>
    </div>
  </div>

  <div class="sec" data-section="choice">
    <h3>How an ant chooses <span class="note">{when}</span></h3>
    <DrawerRow label="α (weight of pheromone)" id="aco-d-alpha" error={errors.alpha} pending={was('α', applied.alpha, draft.alpha)} help="p ∝ τᵅ{tsp ? ' · ηᵝ' : ''}: larger α follows the pheromone more closely; 0 ignores it.">
      <input {...input('alpha', 'aco-d-alpha')} inputmode="decimal" oninput={(e) => edit({ alpha: e.currentTarget.value })} onchange={commit} />
    </DrawerRow>
    {#if tsp}
      <DrawerRow label="β (weight of distance)" id="aco-d-beta" error={errors.beta} pending={was('β', applied.beta, draft.beta)} help="η = 1 / distance: larger β prefers near cities more; 0 ignores the distance.">
        <input {...input('beta', 'aco-d-beta')} inputmode="decimal" oninput={(e) => edit({ beta: e.currentTarget.value })} onchange={commit} />
      </DrawerRow>
    {/if}
  </div>

  <div class="sec" data-section="update">
    <h3>Pheromone update <span class="note">{when}</span></h3>
    <DrawerRow label="ρ (evaporation)" id="aco-d-rho" error={errors.rho} pending={was('ρ', applied.rho, draft.rho)} help="Each iteration starts by multiplying every value by 1 − ρ.">
      <input {...input('rho', 'aco-d-rho')} inputmode="decimal" oninput={(e) => edit({ rho: e.currentTarget.value })} onchange={commit} />
    </DrawerRow>
    <DrawerRow label="Q" id="aco-d-q" error={errors.q} pending={was('Q', applied.q, draft.q)} help={tsp ? 'A deposit is Q / L on each road of a tour of length L.' : 'A deposit is Q · q on the point’s x and y, q from 0 (the worst grid point) to 1 (the best).'}>
      <input {...input('q', 'aco-d-q')} inputmode="decimal" oninput={(e) => edit({ q: e.currentTarget.value })} onchange={commit} />
    </DrawerRow>
    <DrawerRow label="Update rule" id="aco-d-rule" pending={waiting('rule') ? '' : undefined} help={ruleHelp[draft.rule]}>
      <select id="aco-d-rule" value={draft.rule} onchange={(e) => set({ rule: e.currentTarget.value as AcoRule })} aria-describedby="aco-d-rule-help">
        {#each acoRules as rule (rule)}<option value={rule}>{ruleNames[rule]}</option>{/each}
      </select>
    </DrawerRow>
    {#if draft.rule === 'elitist'}
      <DrawerRow label="e (weight of the best so far)" id="aco-d-elite" error={errors.elite} pending={was('e', applied.elite, draft.elite)} help="The best tour so far deposits e times what an ant would.">
        <input {...input('elite', 'aco-d-elite')} inputmode="decimal" oninput={(e) => edit({ elite: e.currentTarget.value })} onchange={commit} />
      </DrawerRow>
    {:else if draft.rule === 'ranked'}
      <DrawerRow label="n (ranked ants)" id="aco-d-ranked" error={errors.ranked} pending={was('n', applied.ranked, draft.ranked)} help="How many of the iteration’s ants deposit; the best so far deposits once more than the best of them.">
        <input {...input('ranked', 'aco-d-ranked')} inputmode="numeric" oninput={(e) => edit({ ranked: e.currentTarget.value })} onchange={commit} />
      </DrawerRow>
    {/if}
    <DrawerRow label="MAX–MIN bounds" id="aco-d-bounds" pending={waiting('bounds') ? '' : undefined} help="After the deposits, every value is held between τmin and τmax, which follow the best so far.">
      <input id="aco-d-bounds" type="checkbox" checked={draft.bounds} onchange={(e) => set({ bounds: e.currentTarget.checked })} aria-describedby="aco-d-bounds-help" />
    </DrawerRow>
  </div>

  <div class="sec" data-section="stopping">
    <h3>Stopping <span class="note">{when}</span></h3>
    <DrawerRow label="Iterations" id="aco-d-iterations" error={errors.iterations} pending={was('stopping', applied.iterations, draft.iterations)} help="Running until stop pauses after this many iterations.">
      <input {...input('iterations', 'aco-d-iterations')} inputmode="numeric" oninput={(e) => edit({ iterations: e.currentTarget.value })} onchange={commit} />
    </DrawerRow>
    <DrawerRow label="Stop at the optimum" id="aco-d-optimum" help={tsp ? 'Pause when the best tour so far is the shortest there is.' : 'Pause when the best so far is the best grid point.'}>
      <input id="aco-d-optimum" type="checkbox" checked={draft.atOptimum} onchange={(e) => set({ atOptimum: e.currentTarget.checked })} aria-describedby="aco-d-optimum-help" />
    </DrawerRow>
  </div>
</aside>
