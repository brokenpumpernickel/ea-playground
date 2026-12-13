<script lang="ts">
  import { onMount, setContext, tick } from 'svelte';
  import { FocusView, focusContextKey } from './focus-view.svelte';
  import DiscardNotice from './DiscardNotice.svelte';
  import Drawer from './Drawer.svelte';
  import HistoryStrip from './HistoryStrip.svelte';
  import LinkNotice from './LinkNotice.svelte';
  import MetricsPanel from './MetricsPanel.svelte';
  import PopulationPanel from './PopulationPanel.svelte';
  import ResetNotice from './ResetNotice.svelte';
  import { targetOf } from './problems';
  import { setupOf } from './run-config';
  import AcoScreen from './aco/AcoScreen.svelte';
  import { createAcoSession, type AcoSession } from './aco/session.svelte';
  import AcoDrawer from './aco/AcoDrawer.svelte';
  import AnnealDrawer from './anneal/AnnealDrawer.svelte';
  import PsoDrawer from './pso/PsoDrawer.svelte';
  import PsoScreen from './pso/PsoScreen.svelte';
  import { createPsoSession, type PsoSession } from './pso/session.svelte';
  import AnnealScreen from './anneal/AnnealScreen.svelte';
  import { createAnnealSession, type AnnealSession } from './anneal/session.svelte';
  import CgpDrawer from './cgp/CgpDrawer.svelte';
  import CgpScreen from './cgp/CgpScreen.svelte';
  import { createCgpSession, type CgpSession } from './cgp/session.svelte';
  import { createSession, type Session } from './session.svelte';
  import type { SessionStart } from './session-start';
  import { startupOf } from './share-link';
  import { bagContextKey, type BagGetter } from './bag-context';
  import { blockContextKey, type BlockGetter } from './block-context';
  import { landscapeContextKey, type LandscapeGetter } from './landscape-context';
  import { tourContextKey, type TourGetter } from './tour-context';
  import { targetContextKey, type TargetGetter } from './target-context';
  import { shortcutFor } from './shortcuts';
  import StagePanel from './StagePanel.svelte';
  import TopBar from './TopBar.svelte';
  import Transport from './Transport.svelte';

  const reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // a share link in the address asks for its configuration; a damaged one is reported and the defaults open instead
  const startup = startupOf(location.hash);
  const startConfig = startup.kind === 'config' ? startup.config : undefined;
  let linkProblems = $state<readonly string[] | undefined>(startup.kind === 'invalid' ? startup.problems : undefined);
  if (startup.kind !== 'none') {
    try {
      // the address would otherwise say a state the screen no longer shows after the first change
      history.replaceState(null, '', location.pathname + location.search);
    } catch {
      /* some contexts refuse to rewrite the address; the link is then simply still there */
    }
  }
  /** The running algorithm and its session; another algorithm is another session (ADR 0008). */
  type Active =
    | { readonly kind: 'ga'; readonly session: Session }
    | { readonly kind: 'cgp'; readonly session: CgpSession }
    | { readonly kind: 'anneal'; readonly session: AnnealSession }
    | { readonly kind: 'aco'; readonly session: AcoSession }
    | { readonly kind: 'pso'; readonly session: PsoSession };
  const build = (start: SessionStart, reduced: boolean): Active => {
    const options = {
      scheduler: { setTimeout: (callback: () => void, ms: number) => window.setTimeout(callback, ms), clearTimeout: (handle: unknown) => window.clearTimeout(handle as number) },
      reducedMotion: reduced,
      onSwitch: (next: SessionStart) => switchTo(next),
    };
    if (start.algorithm === 'ga') return { kind: 'ga', session: createSession({ ...options, config: start.config }) };
    if (start.algorithm === 'cgp') return { kind: 'cgp', session: createCgpSession({ ...options, config: start.config }) };
    if (start.algorithm === 'pso') return { kind: 'pso', session: createPsoSession({ ...options, config: start.config }) };
    if (start.algorithm === 'aco') return { kind: 'aco', session: createAcoSession({ ...options, config: start.config }) };
    return { kind: 'anneal', session: createAnnealSession({ ...options, config: start.config }) };
  };
  const first: SessionStart =
    startup.kind === 'cgp'
      ? { algorithm: 'cgp', config: startup.config }
      : startup.kind === 'anneal'
        ? { algorithm: 'anneal', config: startup.config }
        : startup.kind === 'aco'
          ? { algorithm: 'aco', config: startup.config }
          : startup.kind === 'pso'
            ? { algorithm: 'pso', config: startup.config }
            : { algorithm: 'ga', config: startConfig && { setup: setupOf(startConfig), params: startConfig.params, seed: startConfig.seed, problem: startConfig.problem, options: startConfig.options } };
  let active = $state.raw<Active>(build(first, reducedMotion));
  const ga = () => (active.kind === 'ga' ? active.session : undefined);

  // views that draw chromosomes compare them with the running problem's target, when it has one
  setContext<TargetGetter>(targetContextKey, () => targetOf(ga()?.problemOptions));
  // and the knapsack's item row and skipped-gene marks need the running problem's bag, when it is one
  setContext<BagGetter>(bagContextKey, () => ga()?.bag);
  setContext<BlockGetter>(blockContextKey, () => ga()?.blocks);
  // and the landscape's chromosome cells (a pair, or bits grouped by variable) need the running landscape
  setContext<LandscapeGetter>(landscapeContextKey, () => ga()?.landscape);
  // and a tour (a permutation of cities) is not a row of one-character genes
  setContext<TourGetter>(tourContextKey, () => ga()?.tour);

  // the route map or the landscape can be given the whole centre of the screen (E, Esc); the stage panel says when a figure is on show
  const focus = new FocusView();
  setContext(focusContextKey, focus);

  // The screen is designed once, at 1920×1080, and scaled to fit the window.
  let scale = $state(1);
  const fit = () => (scale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080));

  let drawerOpen = $state(false);
  const closeDrawer = () => {
    drawerOpen = false;
    document.getElementById('open-params')?.focus();
  };

  let showFunction = $state(false);
  const switchTo = (start: SessionStart) => {
    drawerOpen = false;
    showFunction = false;
    focus.leave();
    active = build(start, typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    // the menu the choice was made in is a new one now
    void tick().then(() => document.querySelector<HTMLElement>('[data-testid="problem-button"]')?.focus());
  };
  let projector = $state(false);
  const setProjector = (on: boolean) => {
    projector = on;
    try {
      localStorage.setItem('ea-projector', on ? 'on' : 'off');
    } catch {
      /* storage can be unavailable; the choice just will not be remembered */
    }
  };

  let theme = $state<'light' | 'dark'>('light');
  const applyTheme = (next: 'light' | 'dark') => {
    theme = next;
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('ea-theme', next);
    } catch {
      /* storage can be unavailable (private windows, blocked site data); the choice just will not be remembered */
    }
  };

  const onKey = (event: KeyboardEvent) => {
    const session = active.session;
    if (session.pendingChange || session.pendingReset || event.defaultPrevented) return;
    if (event.key === 'Escape' && drawerOpen) {
      event.preventDefault();
      closeDrawer();
      return;
    }
    if (event.key === 'Escape' && focus.active && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
      event.preventDefault();
      focus.leave();
      return;
    }
    const el = event.target instanceof HTMLElement ? event.target : document.body;
    const action = shortcutFor(event, {
      tag: el.tagName,
      role: el.getAttribute('role'),
      editable: el.isContentEditable,
      inDialog: el.closest('[role="alertdialog"], [role="dialog"]') !== null,
    });
    if (!action || (active.kind !== 'ga' && (action === 'function' || action === 'focus'))) return;
    event.preventDefault();
    if (action === 'microForward') session.stepMicro();
    else if (action === 'microBack') session.backMicro();
    else if (action === 'stageForward') session.stepStage();
    else if (action === 'stageBack') session.backStage();
    else if (action === 'generation') session.stepGeneration();
    else if (action === 'function') showFunction = !showFunction;
    else if (action === 'focus') focus.toggle();
    else session.toggle();
  };

  onMount(() => {
    window.addEventListener('keydown', onKey);
    fit();
    window.addEventListener('resize', fit);
    let stored: string | null = null;
    try {
      stored = localStorage.getItem('ea-theme');
    } catch {
      /* see above */
    }
    applyTheme(stored === 'dark' ? 'dark' : 'light');
    try {
      projector = localStorage.getItem('ea-projector') === 'on';
    } catch {
      /* see above */
    }
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const onMotion = () => active.session.setReducedMotion(motion.matches);
    motion.addEventListener('change', onMotion);
    return () => {
      window.removeEventListener('resize', fit);
      window.removeEventListener('keydown', onKey);
      motion.removeEventListener('change', onMotion);
      active.session.pause();
    };
  });
</script>

<div class="viewport">
  <main class="canvas" class:projector class:focused={focus.active} style="transform: translate(-50%, -50%) scale({scale}); transform-origin: center">
    {#key active}
      {@const session = active.session}
      <TopBar {session} />
      <Transport {session} {theme} toggleTheme={() => applyTheme(theme === 'light' ? 'dark' : 'light')} {drawerOpen} toggleDrawer={() => (drawerOpen ? closeDrawer() : (drawerOpen = true))} {projector} toggleProjector={() => setProjector(!projector)} />
      {#if active.kind === 'ga'}
        <StagePanel session={active.session} />
        <PopulationPanel session={active.session} />
        <MetricsPanel session={active.session} {showFunction} toggleFunction={() => (showFunction = !showFunction)} />
      {:else if active.kind === 'cgp'}
        <CgpScreen session={active.session} />
      {:else if active.kind === 'anneal'}
        <AnnealScreen session={active.session} />
      {:else if active.kind === 'aco'}
        <AcoScreen session={active.session} />
      {:else}
        <PsoScreen session={active.session} />
      {/if}
      <HistoryStrip {session} />
      {#if linkProblems}<LinkNotice problems={linkProblems} ondismiss={() => (linkProblems = undefined)} />{/if}
      {#if drawerOpen}
        {#if active.kind === 'ga'}<Drawer session={active.session} onclose={closeDrawer} />{:else if active.kind === 'cgp'}<CgpDrawer session={active.session} onclose={closeDrawer} />{:else if active.kind === 'anneal'}<AnnealDrawer session={active.session} onclose={closeDrawer} />{:else if active.kind === 'aco'}<AcoDrawer session={active.session} onclose={closeDrawer} />{:else if active.kind === 'pso'}<PsoDrawer session={active.session} onclose={closeDrawer} />{/if}
      {/if}
      {#if session.pendingChange}<DiscardNotice {session} />{/if}
      {#if session.pendingReset}<ResetNotice {session} />{/if}
    {/key}
  </main>
</div>
