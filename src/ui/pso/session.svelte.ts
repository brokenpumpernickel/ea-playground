import { landscapeFunctionInfo, psoAlgorithm, psoDefaults, psoSetupOf, replaySwarm, type PsoEvent, type PsoParams, type PsoSetup, type PsoState, type SwarmSoFar } from '../../engine';
import { createRun, type Run } from '../../run';
import { menuName, psoMenuEntry } from '../menu';
import { startFor } from '../menu-start';
import { createSessionCore, extend, type CoreOptions, type ResetRequest } from '../session-core.svelte';
import type { PsoSessionConfig } from '../session-start';
import type { Brand } from '../shell';
import { psoConfigOf, type PsoLinkConfig } from './link';
import { count, psoBrand, psoStages, psoWords, ribbonIndexOf, sig, stageNameOf, startName } from './words';

export type PsoRun = Run<PsoSetup, PsoParams, PsoState, PsoEvent>;

/** What the menu opens: two peaks, where the swarm can settle on the wrong hill. */
export const openingSetup: PsoSetup = psoSetupOf('two-peaks');

export interface PsoSessionOptions extends CoreOptions {
  /** Start from this configuration (a share link) instead of the defaults. */
  config?: PsoSessionConfig;
}

export interface PsoPendingReset extends ResetRequest<PsoSetup, PsoParams> {
  /** Names of the settings that need the reset. */
  readonly changed: readonly string[];
  /** The menu entry this switches to, when the reset leaves the swarm. */
  readonly switchTo?: string;
}

/** What the screen shows at the cursor. */
export interface PsoShown {
  readonly setup: PsoSetup;
  /** The parameters of the iteration on show. */
  readonly params: PsoParams;
  readonly cycle: number;
  /** The swarm at the start of the iteration on show (at iteration 0, the start itself). */
  readonly before: PsoState;
  /** The swarm at its end. */
  readonly after: PsoState;
  /** The iteration as far as the cursor has shown it. */
  readonly so: SwarmSoFar;
  /** `setup`, `move`, `evaluate` or `share`. */
  readonly stage: string;
  readonly micro: number;
  /** The particle the cursor is on (0-based), while it moves or is evaluated; null at the start and in the share. */
  readonly focus: number | null;
  /** Every event of the iteration on show, shown at the cursor or not yet. */
  readonly events: readonly PsoEvent[];
}

const settingNames: Record<string, string> = { function: 'function', particles: 'number of particles', velocities: 'starting velocities' };
const joinWords = (words: readonly string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

export function createPsoSession(options: PsoSessionOptions) {
  const setup = options.config?.setup ?? openingSetup;
  const run: PsoRun = createRun(psoAlgorithm, {
    setup,
    params: options.config?.params ?? psoDefaults(setup).params,
    seed: options.config?.seed ?? psoDefaults(setup).seed,
  });

  const core = createSessionCore<PsoSetup, PsoParams, PsoState, PsoEvent, PsoPendingReset>(run, options, {
    words: () => psoWords,
    resetSentence(reset) {
      if (reset.switchTo) return `Switching to the problem ${menuName(reset.switchTo)} restarts the run from iteration 0.`;
      if (reset.preset) return `Loading the preset “${reset.preset}” restarts the run from iteration 0.`;
      return `Changing ${joinWords(reset.changed.map((name) => `the ${settingNames[name] ?? name}`))} restarts the run from iteration 0.`;
    },
  });

  /** Reading a view replays an iteration, so it is done once for each change of the screen. */
  let memo: { version: number; shown: PsoShown } | undefined;
  const screen = (): PsoShown => {
    const version = core.session.version;
    if (memo?.version === version) return memo.shown;
    const view = run.view();
    const cycle = view.position.cycle;
    const before = view.before ?? view.after;
    const params = run.snapshot(cycle).params;
    const so = replaySwarm(run.setup, before, cycle === 0 ? [] : view.events, params.topology);
    const micro = view.position.micro;
    const focus = cycle > 0 && micro > 0 && (view.stage === 'move' || view.stage === 'evaluate') ? micro - 1 : null;
    memo = { version, shown: { setup: run.setup, params, cycle, before, after: view.after, so, stage: view.stage, micro, focus, events: cycle === 0 ? [] : run.events(cycle) } };
    return memo.shown;
  };

  /** Where the cursor is, in words: the heading's detail and the history bar's spoken position. */
  const where = () => {
    const { cycle, stage, focus, setup: shown } = screen();
    if (cycle === 0) return { detail: startName, position: startName };
    if (stage === 'share') return { detail: 'the share', position: 'the share' };
    const of = `particle ${focus === null ? 1 : focus + 1} of ${count(shown.particles)}`;
    if (stage === 'move') return focus === null ? { detail: 'every particle about to move', position: 'before the moves' } : { detail: `moving · ${of}`, position: `particle ${focus + 1} moves` };
    return focus === null ? { detail: 'every particle moved, none evaluated yet', position: 'before the evaluations' } : { detail: `evaluating · ${of}`, position: `particle ${focus + 1} evaluated` };
  };

  /** f at the best so far: the function's own value, whichever way it is optimised. */
  const fText = (fitness: number) => `f = ${sig(landscapeFunctionInfo[run.setup.function].goal === 'minimise' ? -fitness : fitness)}`;

  return extend(core.session, {
    get screen(): PsoShown {
      return screen();
    },
    /** The parameters as set: waiting ones too. */
    get parameters(): PsoParams {
      void core.session.version;
      return run.parameters;
    },
    get brand(): Brand {
      void core.session.version;
      return psoBrand(run.setup, run.parameters.topology, run.parameters.boundary, core.session.presetName);
    },
    stages: psoStages,
    startName,
    stageName: stageNameOf,
    get ribbonAt(): number {
      void core.session.version;
      return ribbonIndexOf(run.view().stage);
    },
    get heading(): { title: string; detail: string } {
      const { cycle, after } = screen();
      const title = `Iteration ${cycle} of ${count(run.parameters.stop.generationLimit)}`;
      if (cycle > 0 && core.session.atCycleEnd) return { title, detail: `complete · best so far ${fText(after.best.fitness)}` };
      return { title, detail: where().detail };
    },
    get positionText(): string {
      void core.session.version;
      return `Iteration ${run.view().position.cycle}, ${where().position}`;
    },
    resetReason: 'These settings fix what the swarm starts from, so they cannot change a run that is already going.',

    /** Names of the settings that have been changed and wait for the next iteration. */
    get pending(): string[] {
      void core.session.version;
      const waiting = run.pendingParameters;
      if (!waiting) return [];
      const running = run.snapshot(run.lastCycle).params;
      const differs = (key: keyof PsoParams) => JSON.stringify(waiting[key]) !== JSON.stringify(running[key]);
      const names: [keyof PsoParams, string][] = [['inertia', 'w'], ['inertiaEnd', 'w at the end'], ['fall', 'the fall of w'], ['c1', 'c₁'], ['c2', 'c₂'], ['topology', 'topology'], ['boundary', 'boundary rule'], ['vmax', 'speed limit'], ['stop', 'stopping']];
      return names.filter(([key]) => differs(key)).map(([, name]) => name);
    },

    /** What a share link carries: the run's setup, the parameters as set (waiting ones too) and the seed. */
    get shareConfig(): PsoLinkConfig {
      void core.session.version;
      return psoConfigOf(run.setup, run.parameters, run.seed);
    },

    /** Goes to the end of a recorded iteration. */
    goToIteration(iteration: number) {
      const stages = run.layout(iteration);
      core.session.scrubTo({ cycle: iteration, stage: stages.length - 1, micro: stages[stages.length - 1]!.micros });
    },

    /** Applies parameters from the next iteration (or after the discard notice, looking at the past). */
    setParameters(params: PsoParams) {
      core.session.changeParameters(params);
    },

    /** Asks to restart with another setup, keeping the seed and the parameters; another function brings its own ε. */
    requestSetup(next: PsoSetup) {
      const changed = psoAlgorithm.setupDifferences(run.setup, next);
      if (changed.length === 0) return;
      const params = changed.includes('function') ? { ...run.parameters, stop: { ...run.parameters.stop, epsilon: psoDefaults(next).params.stop.epsilon } } : run.parameters;
      core.session.requestReset({ setup: next, seed: run.seed, params, changed });
    },

    /** Asks to restart with a preset's whole configuration and seed; held until confirmed. */
    requestPreset(preset: { readonly name: string; readonly setup: PsoSetup; readonly params: PsoParams; readonly seed: number }) {
      core.session.requestReset({ setup: preset.setup, seed: preset.seed, params: preset.params, changed: [], preset: preset.name });
    },

    /** Asks to leave for another algorithm or problem; held until confirmed. */
    requestProblemSwitch(id: string) {
      if (id === psoMenuEntry.id) return;
      const leaveFor = startFor(id);
      if (!leaveFor) return;
      core.session.requestReset({ setup: run.setup, seed: run.seed, params: run.parameters, changed: [], switchTo: id, leaveFor });
    },
  });
}

export type PsoSession = ReturnType<typeof createPsoSession>;
