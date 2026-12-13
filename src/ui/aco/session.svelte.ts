import {
  acoAlgorithm,
  acoDefaults,
  colonyOf,
  replayIteration,
  type AcoEvent,
  type AcoParams,
  type AcoRule,
  type AcoSetup,
  type AcoState,
  type DepositEvent,
  type IterationSoFar,
} from '../../engine';
import { createRun, type Run } from '../../run';
import { acoMenuEntry, menuName } from '../menu';
import { startFor } from '../menu-start';
import { createSessionCore, extend, type CoreOptions, type ResetRequest } from '../session-core.svelte';
import type { AcoSessionConfig } from '../session-start';
import type { Brand } from '../shell';
import { exampleSetups } from './examples';
import { iterationScale } from './tour-model';
import { acoConfigOf, type AcoLinkConfig } from './link';
import { acoBrand, acoStages, acoWords, count, lengthText, ribbonIndexOf, sig, stageNameOf, startName } from './words';

export type AcoRun = Run<AcoSetup, AcoParams, AcoState, AcoEvent>;

export { exampleSetups };

export interface AcoSessionOptions extends CoreOptions {
  /** Start from this configuration (a share link) instead of the defaults. */
  config?: AcoSessionConfig;
}

export interface AcoPendingReset extends ResetRequest<AcoSetup, AcoParams> {
  /** Names of the settings that need the reset. */
  readonly changed: readonly string[];
  /** The menu entry this switches to, when the reset leaves the colony. */
  readonly switchTo?: string;
}

/** What the screen shows at the cursor. */
export interface AcoShown {
  readonly setup: AcoSetup;
  /** The parameters of the iteration on show. */
  readonly params: AcoParams;
  readonly cycle: number;
  /** The state at the start of the iteration on show (at iteration 0, the start itself). */
  readonly before: AcoState;
  /** The state at its end. */
  readonly after: AcoState;
  /** The iteration as far as the cursor has shown it. */
  readonly so: IterationSoFar;
  /** The stage the cursor is in: `setup`, `a1` …, `evaporate`, `deposit`. */
  readonly stage: string;
  readonly micro: number;
  /** The colour scale of the iteration on show: the largest value it reaches. */
  readonly scale: number;
  /** Every deposit of the iteration on show, made at the cursor or not yet. */
  readonly deposits: readonly DepositEvent[];
}

const settingNames: Record<string, string> = { problem: 'example', map: 'map', function: 'function', values: 'number of values', ants: 'number of ants', tau0: 'starting pheromone' };
const joinWords = (words: readonly string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

export function createAcoSession(options: AcoSessionOptions) {
  const setup = options.config?.setup ?? exampleSetups.tsp;
  const run: AcoRun = createRun(acoAlgorithm, {
    setup,
    params: options.config?.params ?? acoDefaults(setup).params,
    seed: options.config?.seed ?? acoDefaults(setup).seed,
  });

  const core = createSessionCore<AcoSetup, AcoParams, AcoState, AcoEvent, AcoPendingReset>(run, options, {
    words: () => acoWords,
    resetSentence(reset) {
      if (reset.switchTo) return `Switching to the problem ${menuName(reset.switchTo)} restarts the run from iteration 0.`;
      if (reset.preset) return `Loading the preset “${reset.preset}” restarts the run from iteration 0.`;
      return `Changing ${joinWords(reset.changed.map((name) => `the ${settingNames[name] ?? name}`))} restarts the run from iteration 0.`;
    },
  });

  /** Reading a view replays an iteration, so it is done once for each change of the screen. */
  let memo: { version: number; shown: AcoShown } | undefined;
  const screen = (): AcoShown => {
    const version = core.session.version;
    if (memo?.version === version) return memo.shown;
    const view = run.view();
    const cycle = view.position.cycle;
    const before = view.before ?? view.after;
    let so: IterationSoFar = replayIteration(run.setup, before, cycle === 0 ? [] : view.events);
    // an ant whose stage has just been entered stands at its start, before its first choice
    if (cycle > 0 && view.stage.startsWith('a') && view.position.micro === 0) {
      const ant = Number(view.stage.slice(1));
      const colony = colonyOf(run.setup);
      so = { ...so, current: { ant, path: colony.kind === 'tsp' ? [(ant - 1) % colony.n] : [] } };
    }
    const all = cycle === 0 ? [] : run.events(cycle);
    const scale = iterationScale(run.setup, before, all);
    const deposits = all.filter((event): event is DepositEvent => event.kind === 'deposit');
    memo = { version, shown: { setup: run.setup, params: run.snapshot(cycle).params, cycle, before, after: view.after, so, stage: view.stage, micro: view.position.micro, scale, deposits } };
    return memo.shown;
  };

  /** Where the cursor is, in words: the heading's detail and the history bar's spoken position. */
  const where = () => {
    const { cycle, stage, micro, so, setup: shown, params } = screen();
    const colony = colonyOf(shown);
    if (cycle === 0) return { detail: startName, position: startName };
    if (stage === 'evaporate') return { detail: 'evaporation', position: 'evaporation' };
    if (stage === 'deposit') {
      const deposits = run.layout(cycle).at(-1)!.micros - (params.bounds ? 1 : 0);
      if (micro === 0) return { detail: `${count(deposits)} ${deposits === 1 ? 'deposit' : 'deposits'} to make`, position: 'the deposit' };
      if (micro > deposits) return { detail: 'the bounds', position: 'the bounds' };
      return { detail: `deposit ${micro} of ${count(deposits)}`, position: `deposit ${micro}` };
    }
    const ant = Number(stage.slice(1));
    const of = `ant ${ant} of ${count(shown.ants)}`;
    if (micro === 0) {
      return { detail: colony.kind === 'tsp' ? `${of} · starts at city ${so.current!.path[0]! + 1}` : `${of} · about to choose`, position: `ant ${ant}, the start` };
    }
    const done = colony.kind === 'tsp' ? `choice ${micro} of ${colony.steps}` : micro === 1 ? 'x chosen' : 'y chosen';
    return { detail: `${of} · ${done}`, position: `ant ${ant}, choice ${micro}` };
  };

  const valueText = (value: number) => (run.setup.problem === 'tsp' ? lengthText(value) : `q = ${sig(value)}`);

  return extend(core.session, {
    get screen(): AcoShown {
      return screen();
    },
    /** The parameters as set: waiting ones too. */
    get parameters(): AcoParams {
      void core.session.version;
      return run.parameters;
    },
    get brand(): Brand {
      void core.session.version;
      return acoBrand(run.setup, core.session.presetName);
    },
    stages: acoStages,
    startName,
    stageName: stageNameOf,
    get ribbonAt(): number {
      void core.session.version;
      return ribbonIndexOf(run.view().stage);
    },
    get heading(): { title: string; detail: string } {
      const { cycle, after } = screen();
      const title = `Iteration ${cycle} of ${count(run.parameters.stop.generationLimit)}`;
      if (cycle > 0 && core.session.atCycleEnd) return { title, detail: `complete · best so far ${valueText(after.best!.value)}` };
      return { title, detail: where().detail };
    },
    get positionText(): string {
      void core.session.version;
      return `Iteration ${run.view().position.cycle}, ${where().position}`;
    },
    resetReason: 'These settings fix what the run starts from, so they cannot change a run that is already going.',

    /** Names of the settings that have been changed and wait for the next iteration. */
    get pending(): string[] {
      void core.session.version;
      const waiting = run.pendingParameters;
      if (!waiting) return [];
      const running = run.snapshot(run.lastCycle).params;
      const differs = (key: keyof AcoParams) => JSON.stringify(waiting[key]) !== JSON.stringify(running[key]);
      const names: [keyof AcoParams, string][] = [['alpha', 'α'], ['beta', 'β'], ['rho', 'ρ'], ['q', 'Q'], ['rule', 'rule'], ['elite', 'e'], ['ranked', 'n'], ['bounds', 'bounds'], ['stop', 'stopping']];
      return names.filter(([key]) => differs(key)).map(([, name]) => name);
    },

    /** What a share link carries: the run's setup, the parameters as set (waiting ones too) and the seed. */
    get shareConfig(): AcoLinkConfig {
      void core.session.version;
      return acoConfigOf(run.setup, run.parameters, run.seed);
    },

    /** Goes to the end of a recorded iteration. */
    goToIteration(iteration: number) {
      const stages = run.layout(iteration);
      core.session.scrubTo({ cycle: iteration, stage: stages.length - 1, micro: stages[stages.length - 1]!.micros });
    },

    setRule(rule: AcoRule) {
      core.session.changeParameters({ ...run.parameters, rule });
    },

    /** Applies parameters from the next iteration (or after the discard notice, looking at the past). */
    setParameters(params: AcoParams) {
      core.session.changeParameters(params);
    },

    /** Asks to restart with another setup of the same example, keeping the seed. Another map or function brings its own settings, keeping the rule. */
    requestSetup(next: AcoSetup) {
      const changed = acoAlgorithm.setupDifferences(run.setup, next);
      if (changed.length === 0) return;
      const rescaled = changed.some((name) => name === 'map' || name === 'function');
      const params = rescaled ? { ...acoDefaults(next).params, rule: run.parameters.rule } : run.parameters;
      // another map comes with its own number of ants and τ0, which the notice need not list
      const named = rescaled ? changed.filter((name) => name !== 'ants' && name !== 'tau0') : changed;
      core.session.requestReset({ setup: next, seed: run.seed, params, changed: named });
    },

    /** Asks to restart with a preset's whole configuration and seed; held until confirmed. */
    requestPreset(preset: { readonly name: string; readonly setup: AcoSetup; readonly params: AcoParams; readonly seed: number }) {
      core.session.requestReset({ setup: preset.setup, seed: preset.seed, params: preset.params, changed: [], preset: preset.name });
    },

    /** Asks to restart with the other example, with its own settings and seed. */
    requestExample(problem: AcoSetup['problem']) {
      if (problem === run.setup.problem) return;
      const next = exampleSetups[problem];
      const defaults = acoDefaults(next);
      core.session.requestReset({ setup: next, seed: defaults.seed, params: defaults.params, changed: ['problem'] });
    },

    /** Asks to leave for another algorithm or problem; held until confirmed. */
    requestProblemSwitch(id: string) {
      if (id === acoMenuEntry.id) return;
      const leaveFor = startFor(id);
      if (!leaveFor) return;
      core.session.requestReset({ setup: run.setup, seed: run.seed, params: run.parameters, changed: [], switchTo: id, leaveFor });
    },
  });
}

export type AcoSession = ReturnType<typeof createAcoSession>;
