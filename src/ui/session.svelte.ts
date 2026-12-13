import { gaAlgorithm, metricsOfProblem, type KnapsackProblem, type TspProblem, type LandscapeProblem, type TrapProblem, type Problem, type GaEvent, type GaParams, type GaSetup, type GenerationMetrics, type RunState } from '../engine';
import { createRun, type Run, type View } from '../run';
import { defaultParams, defaultSeed, defaultSetup } from './config';
import type { BagInfo } from './bag-context';
import { blockInfoOf, type BlockInfo } from './block-context';
import { landscapeInfoOf, type LandscapeInfo } from './landscape-context';
import { tourInfoOf, tourPlotExtras, type TourInfo } from './tour-cells';
import { blockStatesModel, type BlockStatesModel } from './block-states-model';
import { schemaHistory, type SchemaPoint, type SchemaSymbol } from './schema-model';
import { changes, draftOf } from './drawer-model';
import { displayOf, type Display } from './format';
import { defaultsOf, entryOf, type ProblemEntry, type ProblemOptions } from './problems';
import type { Preset } from './presets';
import { configOf, type RunConfig } from './run-config';
import { plotModel, type PlotModel } from './plot-models';
import { populationTable, type PopulationTable } from './population';
import { acoMenuEntry, annealMenuEntry, cgpMenuEntry, menuName, psoMenuEntry } from './menu';
import { startFor } from './menu-start';
import { stageTitle } from './describe';
import { createSessionCore, extend, type CoreOptions, type PendingChange as Change, type ResetRequest } from './session-core.svelte';
import type { GaSessionConfig } from './session-start';
import type { Brand } from './shell';
import { marksModel, type MarksModel } from './landscape-marks';

export type GaRun = Run<GaSetup, GaParams, RunState, GaEvent>;

export interface SessionOptions extends CoreOptions {
  seed?: number;
  /** Start from this configuration (a share link, or a switch from another algorithm) instead of the defaults. */
  config?: GaSessionConfig;
}

export type PendingChange = Change<GaParams>;

/** A setup change that needs the run to start again. */
export interface PendingReset extends ResetRequest<GaSetup, GaParams> {
  /** Names of the settings that need the reset, as `changes` words them. */
  readonly changed: readonly string[];
  /** Set when the reset changes the running problem's own options (the string problem's alphabet and target). */
  readonly options?: ProblemOptions;
  /** Set when the reset switches to another problem. */
  readonly problem?: { readonly id: string; readonly options: ProblemOptions | undefined };
}

const stages = [
  ['selection', 'Selection'],
  ['pairing', 'Pairing'],
  ['crossover', 'Crossover'],
  ['mutation', 'Mutation'],
  ['evaluation', 'Evaluation'],
  ['replacement', 'Replacement'],
] as const;

const settingPhrase = (label: string) => `the ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
const joinWords = (words: readonly string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

export function createSession(options: SessionOptions) {
  const run: GaRun = createRun(gaAlgorithm, {
    setup: options.config?.setup ?? defaultSetup,
    params: options.config?.params ?? defaultParams,
    seed: options.config?.seed ?? options.seed ?? defaultSeed,
  });
  /** Which problem is running, and the options it was set up with (an alphabet and a target, say). */
  let problemId = $state(options.config?.problem ?? 'goldberg');
  let problemOptions = $state<ProblemOptions | undefined>(options.config?.options);
  /** The individual highlighted in the table and on the landscape views, by id; a view setting that starts over with the run. */
  let selectedId = $state<number | undefined>(undefined);

  const core = createSessionCore<GaSetup, GaParams, RunState, GaEvent, PendingReset>(run, options, {
    resetSentence(reset) {
      const switched = reset.problem ? menuName(reset.problem.id) : undefined;
      if (switched && reset.preset) return `Loading the preset “${reset.preset}” switches to the problem ${switched} and restarts the run from generation 0.`;
      if (switched) return `Switching to the problem ${switched} restarts the run from generation 0.`;
      if (reset.preset) return `Loading the preset “${reset.preset}” restarts the run from generation 0.`;
      return `Changing ${joinWords(reset.changed.map(settingPhrase))} restarts the run from generation 0.`;
    },
    applying(reset) {
      if (reset.problem) {
        problemId = reset.problem.id;
        problemOptions = reset.problem.options;
      } else if (reset.options) {
        problemOptions = reset.options;
      }
    },
    restarted() {
      selectedId = undefined;
    },
  });
  const { bump, atEnd: isEnd } = core;

  const currentView = (): View<RunState, GaEvent> => run.view();
  const shownMetrics = () => {
    const view = currentView();
    return metricsOfProblem(view.position.cycle === 0 || isEnd() ? view.after : view.before!, run.setup.problem);
  };

  return extend(core.session, {
    get brand(): Brand {
      const entry = entryOf(problemId)!;
      const chip = entry.chip?.(problemOptions);
      return { id: entry.id, name: entry.name, logo: entry.logo, subtitle: entry.subtitle(problemOptions), ...(chip ? { chip } : {}) };
    },
    stages,
    startName: 'initial population',
    stageName: stageTitle,
    resetReason: 'These settings fix the starting population, so they cannot change a run that is already going.',

    /** How this run's problem shows chromosomes and which columns its tables have. */
    get display(): Display {
      void core.session.version;
      return displayOf(run.setup.problem);
    },
    get table(): PopulationTable {
      void core.session.version;
      return populationTable(currentView(), isEnd(), displayOf(run.setup.problem));
    },
    /** Metrics of the population the table shows. */
    get metrics(): GenerationMetrics {
      void core.session.version;
      return shownMetrics();
    },
    /** Every recorded generation's metrics and the plot axes, with the cursor's generation marked. */
    get plots(): PlotModel {
      void core.session.version;
      const p = run.setup.problem;
      return plotModel(run, shownMetrics().generation, p.knownOptimumFitness, p.mayBeInfeasible === true, (p as Partial<TrapProblem>).attractorFitness, p.permutation ? tourPlotExtras(tourInfoOf(p as TspProblem)) : undefined);
    },
    /** The configuration the run has now, with any pending parameters applied: what a share link carries. */
    get shareConfig(): RunConfig {
      void core.session.version;
      return configOf(run.setup, run.parameters, run.seed, problemId, problemOptions);
    },
    /** The engine problem the run has now (it changes when the problem is switched). */
    get problem(): Problem {
      void core.session.version;
      return run.setup.problem;
    },
    /** The running knapsack, as the views need it (items, capacity, how a chromosome is packed); absent for other problems. */
    get bag(): BagInfo | undefined {
      void core.session.version;
      const p = run.setup.problem as Partial<KnapsackProblem>;
      return p.outcomeOf && p.options && 'items' in p.options ? { items: p.options.items, capacity: p.options.capacity, mayExceed: p.mayBeInfeasible === true, outcomeOf: p.outcomeOf.bind(p) } : undefined;
    },
    /** The running trap, as the views need it (its blocks and how a chromosome scores in each); absent for other problems. */
    get blocks(): BlockInfo | undefined {
      void core.session.version;
      const p = run.setup.problem as Partial<TrapProblem>;
      return p.blockGenes && p.options && p.outcomeOf ? blockInfoOf(run.setup.problem as TrapProblem) : undefined;
    },
    /** The running landscape, as the views need it (the representation, bits per variable, how a chromosome decodes); absent for other problems. */
    get landscape(): LandscapeInfo | undefined {
      void core.session.version;
      const p = run.setup.problem as Partial<LandscapeProblem>;
      return p.pointOf && p.info && p.options ? landscapeInfoOf(run.setup.problem as LandscapeProblem) : undefined;
    },
    /** The running TSP as the views need it (the number of cities, the places, the words for a length); absent for other problems. */
    get tour(): TourInfo | undefined {
      void core.session.version;
      const p = run.setup.problem;
      return p.permutation ? tourInfoOf(p as TspProblem) : undefined;
    },
    /** The individual highlighted in the table and on the landscape views. */
    get selectedId(): number | undefined {
      return selectedId;
    },
    /** Highlights an individual (or, with the same one again or none, clears the highlight). */
    selectIndividual(id: number | undefined) {
      selectedId = id === selectedId ? undefined : id;
      bump();
    },
    /** What the landscape views draw of the population at the cursor, with this many earlier generations as trails; absent for the other problems. */
    landscapeMarks(trail: 0 | 1 | 3 | 5): MarksModel | undefined {
      void core.session.version;
      const p = run.setup.problem as Partial<LandscapeProblem>;
      if (!(p.pointOf && p.info && p.options)) return undefined;
      const view = currentView();
      const table = populationTable(view, isEnd(), displayOf(run.setup.problem));
      const generation = view.position.cycle === 0 || isEnd() ? view.position.cycle : view.position.cycle - 1;
      return marksModel({ view, info: landscapeInfoOf(run.setup.problem as LandscapeProblem), rows: table.rows, generation, populationAt: (g) => run.snapshot(g).state.population, selectedId, trail });
    },
    /** For every recorded generation, how many individuals are instances of a schema and the mean fitnesses (the schema tracker). It only reads the run. */
    schemaHistory(symbols: readonly SchemaSymbol[]): SchemaPoint[] {
      void core.session.version;
      return schemaHistory(run, symbols);
    },
    /** The trap's block states for the generation the cursor shows and the recorded history; absent for other problems. */
    get blockStates(): BlockStatesModel | undefined {
      void core.session.version;
      const p = run.setup.problem as Partial<TrapProblem>;
      return p.blockGenes && p.options && p.outcomeOf ? blockStatesModel(run, blockInfoOf(run.setup.problem as TrapProblem), shownMetrics().generation) : undefined;
    },
    get problemEntry(): ProblemEntry {
      return entryOf(problemId)!;
    },
    get problemOptions(): ProblemOptions | undefined {
      return problemOptions;
    },
    /** Asks to switch to another problem: a reset, with the problem's own defaults, held until confirmed. */
    requestProblemSwitch(id: string) {
      if (id === cgpMenuEntry.id || id === annealMenuEntry.id || id === acoMenuEntry.id || id === psoMenuEntry.id) {
        // another algorithm: this run is left as it is, and the app builds a new session
        core.session.requestReset({ setup: run.setup, seed: run.seed, params: run.parameters, changed: [], problem: { id, options: undefined }, leaveFor: startFor(id)! });
        return;
      }
      const entry = entryOf(id);
      if (!entry || id === problemId) return;
      const options = entry.defaultOptions();
      const defaults = defaultsOf(entry, options);
      core.session.requestReset({
        setup: { problem: entry.create(options), init: defaults.init },
        seed: defaults.seed,
        params: defaults.params,
        changed: [],
        problem: { id, options },
      });
    },
    /** Names of operator parameters that have been changed and wait for the next generation boundary. */
    get pending(): string[] {
      void core.session.version;
      const waiting = run.pendingParameters;
      if (!waiting) return [];
      return changes(draftOf(waiting, run.setup, run.seed), { params: run.snapshot(run.lastCycle).params, setup: run.setup, seed: run.seed }).operator;
    },

    /** Asks to load a preset: a reset to its configuration, which also switches the problem when it belongs to another one. */
    requestPreset(preset: Preset) {
      core.session.requestReset({
        setup: preset.setup,
        seed: preset.seed,
        params: preset.params,
        changed: [],
        preset: preset.name,
        ...(preset.options ? { options: preset.options } : {}),
        ...(preset.problem !== problemId ? { problem: { id: preset.problem, options: preset.options } } : {}),
      });
    },
  });
}

export type Session = ReturnType<typeof createSession>;
