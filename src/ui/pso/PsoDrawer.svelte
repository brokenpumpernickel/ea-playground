<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { landscapeFunctionInfo, psoAlgorithm, psoBoundaries, psoFunctions, psoTopologies, type PsoBoundary, type PsoTopology } from '../../engine';
  import DrawerRow from '../DrawerRow.svelte';
  import ShareLink from '../ShareLink.svelte';
  import { presets } from './presets';
  import { chooseFunction, isSetupField, paramFields, psoDraftOf, rescales, resetChanges, toPsoParams, toPsoSetup, validatePsoDraft, vmaxText, type PsoDraft } from './drawer-model';
  import type { PsoSession } from './session.svelte';
  import { boundaryNames, sig, topologyNames } from './words';

  let { session, onclose }: { session: PsoSession; onclose: () => void } = $props();

  const run = $derived(session.run);
  const fresh = () => psoDraftOf(run.setup, run.parameters, run.seed);
  let draft = $state.raw<PsoDraft>(untrack(fresh));
  let root: HTMLElement | undefined = $state();

  // reread the run when it was replaced wholesale (reset, new seed, a cancelled change)
  let seenEpoch: number | undefined;
  $effect(() => {
    const epoch = session.epoch;
    if (seenEpoch !== undefined && seenEpoch !== epoch) draft = untrack(fresh);
    seenEpoch = epoch;
  });
  // and the parameters when something on the screen changed one of them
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

  const errors = $derived(validatePsoDraft(draft));
  const setupBad = $derived(Object.keys(errors).some(isSetupField));
  const anyError = $derived(Object.keys(errors).length > 0);
  /** The form is on another function: the parameters below go with its restart. */
  const other = $derived.by(() => {
    void session.version;
    return rescales(draft, run.setup);
  });
  const changed = $derived.by(() => {
    void session.version;
    return setupBad ? [] : resetChanges(draft, run.setup, run.seed);
  });
  const changeNames: Record<string, string> = { function: 'function', particles: 'particles', velocities: 'starting velocities', seed: 'seed' };

  /** Edits below apply from the next iteration, unless the form is on another function: then they wait for the restart. */
  function commit() {
    if (Object.keys(errors).some((field) => !isSetupField(field)) || rescales(draft, run.setup)) return;
    const params = toPsoParams(draft);
    if (JSON.stringify(params) === JSON.stringify(toPsoParams(fresh()))) return;
    session.setParameters(params);
  }
  const edit = (change: Partial<PsoDraft>) => {
    draft = { ...draft, ...change };
  };
  const set = (change: Partial<PsoDraft>) => {
    edit(change);
    commit();
  };

  const applyReset = () => {
    if (anyError) return;
    session.requestReset({ setup: toPsoSetup(draft), seed: Number(draft.seed), params: toPsoParams(draft), changed: resetChanges(draft, run.setup, run.seed) });
  };

  const applied = $derived.by(() => {
    void session.version;
    return paramFields(run.snapshot(run.lastCycle).params);
  });
  const waiting = (name: string) => !other && session.pending.includes(name);
  const was = (name: string, before: string, after: string) => (waiting(name) ? `${before} → ${after}` : undefined);

  const warnings = $derived(anyError ? [] : psoAlgorithm.warnings(toPsoSetup(draft), toPsoParams(draft)));
  const when = $derived(other ? 'for the new function, from its restart' : 'applies from the next iteration');
  const bounds = $derived(landscapeFunctionInfo[draft.function].bounds);

  const topologyHelp: Record<PsoTopology, string> = {
    swarm: 'Every particle follows the best place any particle has found: g is the swarm best.',
    ring: 'Each particle follows the best of its own and its two neighbours’ personal bests, by number (the first and last are neighbours). News spreads slowly round the ring.',
  };
  const boundaryHelp: Record<PsoBoundary, string> = {
    absorb: 'A particle that would cross a wall stops at it, and its velocity across that wall becomes 0.',
    reflect: 'A particle that would cross a wall bounces back as far as it would have gone past, and its velocity across that wall reverses.',
    fly: 'Particles may leave the bounds. Outside they are not evaluated, so no personal best moves there; the pulls bring them back.',
  };

  let chosenPreset = $state(untrack(() => presets.find((p) => p.name === session.presetName)?.id) ?? presets[0]?.id ?? '');
  const preset = $derived(presets.find((p) => p.id === chosenPreset));

  const keydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onclose();
    }
  };
  const input = (field: keyof PsoDraft & string, id: string) => ({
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
    <DrawerRow label="Function" id="pso-d-function" help="Another function comes with its own ε.">
      <select id="pso-d-function" value={draft.function} onchange={(e) => (draft = chooseFunction(draft, { setup: run.setup, params: run.parameters }, e.currentTarget.value as PsoDraft['function']))} aria-describedby="pso-d-function-help">
        {#each psoFunctions as id (id)}<option value={id}>{landscapeFunctionInfo[id].name}</option>{/each}
      </select>
    </DrawerRow>
    <DrawerRow label="Particles" id="pso-d-particles" error={errors.particles} help="Placed uniformly at random over the bounds.">
      <input {...input('particles', 'pso-d-particles')} inputmode="numeric" oninput={(e) => edit({ particles: e.currentTarget.value })} />
    </DrawerRow>
    <DrawerRow label="Starting velocities" id="pso-d-velocities" help={draft.velocities === 'uniform' ? 'Each component uniform at random up to a quarter of the range either way.' : 'Every particle starts still: its first move is only the two pulls.'}>
      <select id="pso-d-velocities" value={draft.velocities} onchange={(e) => edit({ velocities: e.currentTarget.value as PsoDraft['velocities'] })} aria-describedby="pso-d-velocities-help">
        <option value="uniform">random</option>
        <option value="zero">zero</option>
      </select>
    </DrawerRow>
    <DrawerRow label="Seed" id="pso-d-seed" error={errors.seed} help="The same seed and settings always give the same run.">
      <input {...input('seed', 'pso-d-seed')} inputmode="numeric" oninput={(e) => edit({ seed: e.currentTarget.value })} />
    </DrawerRow>
    <div class="applyreset">
      <button class="btn primary" onclick={applyReset} disabled={anyError || changed.length === 0} data-testid="apply-reset">Apply and restart</button>
      <span class="help" data-testid="reset-changes">{changed.length === 0 ? 'Nothing to apply.' : `Changed: ${changed.map((name) => changeNames[name] ?? name).join(', ')}.`}</span>
    </div>
  </div>

  <div class="sec" data-section="velocity">
    <h3>The new velocity <span class="note">{when}</span></h3>
    <p class="help">v ← w·v + c₁·r₁·(p − x) + c₂·r₂·(g − x), with r₁ and r₂ drawn afresh in [0, 1) for each particle, iteration and coordinate. The defaults w = 0.7298 and c₁ = c₂ = 1.49618 are Clerc’s constriction factor written as an inertia weight: with them the swarm settles without a speed limit.</p>
    <DrawerRow label="w (inertia)" id="pso-d-w" error={errors.inertia} pending={was('w', applied.inertia, draft.inertia)} help={draft.fall ? 'Where w starts, at the first iteration.' : 'The share of its velocity a particle keeps.'}>
      <input {...input('inertia', 'pso-d-w')} inputmode="decimal" oninput={(e) => edit({ inertia: e.currentTarget.value })} onchange={commit} />
    </DrawerRow>
    <DrawerRow label="w falls" id="pso-d-fall" pending={waiting('the fall of w') ? '' : undefined} help="w falls in a straight line from its start at the first iteration to its end at the last (Shi and Eberhart): wide steps early, settling late.">
      <label class="switch"><input id="pso-d-fall" type="checkbox" role="switch" checked={draft.fall} onchange={(e) => set({ fall: e.currentTarget.checked })} aria-describedby="pso-d-fall-help" /></label>
    </DrawerRow>
    {#if draft.fall}
      <DrawerRow label="w at the end" id="pso-d-wend" error={errors.inertiaEnd} pending={was('w at the end', applied.inertiaEnd, draft.inertiaEnd)} help="Where w ends, at the last iteration.">
        <input {...input('inertiaEnd', 'pso-d-wend')} inputmode="decimal" oninput={(e) => edit({ inertiaEnd: e.currentTarget.value })} onchange={commit} />
      </DrawerRow>
    {/if}
    <DrawerRow label="c₁ (cognitive)" id="pso-d-c1" error={errors.c1} pending={was('c₁', applied.c1, draft.c1)} help="The weight of the pull towards the particle’s own best place, p.">
      <input {...input('c1', 'pso-d-c1')} inputmode="decimal" oninput={(e) => edit({ c1: e.currentTarget.value })} onchange={commit} />
    </DrawerRow>
    <DrawerRow label="c₂ (social)" id="pso-d-c2" error={errors.c2} pending={was('c₂', applied.c2, draft.c2)} help="The weight of the pull towards the best place it follows, g.">
      <input {...input('c2', 'pso-d-c2')} inputmode="decimal" oninput={(e) => edit({ c2: e.currentTarget.value })} onchange={commit} />
    </DrawerRow>
    <DrawerRow label="Speed limit" id="pso-d-vmax" error={errors.vmax} pending={waiting('speed limit') ? (applied.vmaxOn ? applied.vmax : 'none') + ' → ' + (draft.vmaxOn ? draft.vmax : 'none') : undefined} help={`Each coordinate of the new velocity is cut to this share of the range before the move${draft.vmaxOn && vmaxText(draft) ? `: ${vmaxText(draft)}` : ''}.`}>
      <label class="switch"><input id="pso-d-vmax-on" type="checkbox" role="switch" aria-label="Use a speed limit" checked={draft.vmaxOn} onchange={(e) => set({ vmaxOn: e.currentTarget.checked })} /></label>
      <input {...input('vmax', 'pso-d-vmax')} inputmode="decimal" disabled={!draft.vmaxOn} oninput={(e) => edit({ vmax: e.currentTarget.value })} onchange={commit} />
    </DrawerRow>
  </div>

  <div class="sec" data-section="neighbours">
    <h3>Whom a particle follows, and the walls <span class="note">{when}</span></h3>
    <DrawerRow label="Topology" id="pso-d-topology" pending={waiting('topology') ? '' : undefined} help={topologyHelp[draft.topology]}>
      <select id="pso-d-topology" value={draft.topology} onchange={(e) => set({ topology: e.currentTarget.value as PsoTopology })} aria-describedby="pso-d-topology-help">
        {#each psoTopologies as topology (topology)}<option value={topology}>{topologyNames[topology]}</option>{/each}
      </select>
    </DrawerRow>
    <DrawerRow label="Boundary rule" id="pso-d-boundary" pending={waiting('boundary rule') ? '' : undefined} help={`The bounds are ${sig(bounds.lo)} … ${sig(bounds.hi)} in x and y. ${boundaryHelp[draft.boundary]}`}>
      <select id="pso-d-boundary" value={draft.boundary} onchange={(e) => set({ boundary: e.currentTarget.value as PsoBoundary })} aria-describedby="pso-d-boundary-help">
        {#each psoBoundaries as boundary (boundary)}<option value={boundary}>{boundaryNames[boundary]}</option>{/each}
      </select>
    </DrawerRow>
  </div>

  <div class="sec" data-section="stopping">
    <h3>Stopping <span class="note">{when}</span></h3>
    <DrawerRow label="Iterations" id="pso-d-iterations" error={errors.iterations} pending={applied.iterations !== draft.iterations ? was('stopping', applied.iterations, draft.iterations) : undefined} help="Running until stop pauses after this many iterations.">
      <input {...input('iterations', 'pso-d-iterations')} inputmode="numeric" oninput={(e) => edit({ iterations: e.currentTarget.value })} onchange={commit} />
    </DrawerRow>
    <DrawerRow label="Within ε of the optimum" id="pso-d-epsilon" error={errors.epsilon} pending={waiting('stopping') && (applied.atOptimum !== draft.atOptimum || (draft.atOptimum && applied.epsilon !== draft.epsilon)) ? `${applied.atOptimum ? applied.epsilon : 'off'} → ${draft.atOptimum ? draft.epsilon : 'off'}` : undefined} help="Pause when the best fitness so far is at least the best possible fitness minus ε (a swarm never lands on the optimum exactly). The default is one thousandth of the function’s fitness range.">
      <label class="switch"><input id="pso-d-epsilon-on" type="checkbox" role="switch" aria-label="Stop within ε of the optimum" checked={draft.atOptimum} onchange={(e) => set({ atOptimum: e.currentTarget.checked })} /></label>
      <input {...input('epsilon', 'pso-d-epsilon')} inputmode="decimal" disabled={!draft.atOptimum} oninput={(e) => edit({ epsilon: e.currentTarget.value })} onchange={commit} />
    </DrawerRow>
  </div>
</aside>
