import {
  annealAlgorithm,
  annealDefaults,
  blockTemperature,
  replayBlock,
  type AnnealEvent,
  type AnnealParams,
  type AnnealRule,
  type AnnealSetup,
  type AnnealState,
  type BlockSoFar,
  type TourMoveKind,
  type XY,
} from '../../engine';
import { createRun, type Run } from '../../run';
import { annealMenuEntry, menuName } from '../menu';
import { startFor } from '../menu-start';
import { createSessionCore, extend, type CoreOptions, type ResetRequest } from '../session-core.svelte';
import type { AnnealSessionConfig } from '../session-start';
import type { Brand } from '../shell';
import { exampleSetups } from './examples';
import { annealConfigOf, type AnnealLinkConfig } from './link';
import type { AnnealPreset } from './presets';
import { annealBrand, annealWords, count, phasesOf, startNameOf, temperatureText } from './words';

export type AnnealRun = Run<AnnealSetup, AnnealParams, AnnealState, AnnealEvent>;

export { exampleSetups };
export const annealDefaultSetup = exampleSetups.landscape;

export interface AnnealSessionOptions extends CoreOptions {
  seed?: number;
  /** Start from this configuration (a share link) instead of the defaults. */
  config?: AnnealSessionConfig;
}

export interface AnnealPendingReset extends ResetRequest<AnnealSetup, AnnealParams> {
  /** Names of the settings that need the reset. */
  readonly changed: readonly string[];
  /** The menu entry this switches to, when the reset leaves annealing. */
  readonly switchTo?: string;
}

/** What the screen shows at the cursor. */
export interface AnnealShown {
  readonly setup: AnnealSetup;
  /** The parameters of the block on show. */
  readonly params: AnnealParams;
  readonly cycle: number;
  readonly so: BlockSoFar;
  /** The temperature of the block on show; at the start, the one the first block will run at. */
  readonly temperature: number | null;
}

const settingNames: Record<string, string> = { target: 'target', drawing: 'drawing', fit: 'fitting', start: 'start', function: 'function', map: 'map', problem: 'example' };
const joinWords = (words: readonly string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

export function createAnnealSession(options: AnnealSessionOptions) {
  const setup = options.config?.setup ?? annealDefaultSetup;
  const run: AnnealRun = createRun(annealAlgorithm, {
    setup,
    params: options.config?.params ?? annealDefaults(setup).params,
    seed: options.config?.seed ?? options.seed ?? annealDefaults(setup).seed,
  });

  const core = createSessionCore<AnnealSetup, AnnealParams, AnnealState, AnnealEvent, AnnealPendingReset>(run, options, {
    words: () => annealWords(run.parameters.movesPerBlock),
    resetSentence(reset) {
      if (reset.switchTo) return `Switching to the problem ${menuName(reset.switchTo)} restarts the run from block 0.`;
      if (reset.preset) return `Loading the preset “${reset.preset}” restarts the run from block 0.`;
      return `Changing ${joinWords(reset.changed.map((name) => `the ${settingNames[name] ?? name}`))} restarts the run from block 0.`;
    },
  });

  /** Reading a view walks a whole block, so it is done once for each change of the screen. */
  let memo: { version: number; shown: AnnealShown } | undefined;
  const screen = (): AnnealShown => {
    const version = core.session.version;
    if (memo?.version === version) return memo.shown;
    const view = run.view();
    const cycle = view.position.cycle;
    const params = run.snapshot(cycle).params;
    const so: BlockSoFar =
      cycle === 0
        ? { solution: view.after.solution, value: view.after.value, cost: view.after.cost, best: view.after.best, moves: 0, tally: view.after.tally, visited: [] }
        : replayBlock(run.setup, view.before!, view.events);
    const temperature = cycle === 0 ? blockTemperature(run.parameters, 1) : view.after.temperature;
    memo = { version, shown: { setup: run.setup, params, cycle, so, temperature } };
    return memo.shown;
  };

  /** The last drawing used, so that it can be chosen again after another target or example. */
  let kept: { strokes: readonly (readonly XY[])[]; fit: boolean } | undefined;
  const keepDrawing = () => {
    if (run.setup.problem === 'datasaurus' && run.setup.drawing.length > 0) kept = { strokes: run.setup.drawing, fit: run.setup.fit };
    return kept;
  };

  const atMove = () => {
    const { position } = run.view();
    return { cycle: position.cycle, move: position.stage + 1, phase: position.micro };
  };

  return extend(core.session, {
    get screen(): AnnealShown {
      return screen();
    },
    /** What a share link carries: the run's setup, the parameters as set (waiting ones too) and the seed. */
    get shareConfig(): AnnealLinkConfig {
      void core.session.version;
      return annealConfigOf(run.setup, run.parameters, run.seed);
    },
    /** The drawing there is to choose, if one has been made. */
    get drawing() {
      void core.session.version;
      return keepDrawing();
    },
    /** The parameters as set: waiting ones too. */
    get parameters(): AnnealParams {
      void core.session.version;
      return run.parameters;
    },
    get brand(): Brand {
      void core.session.version;
      return annealBrand(run.setup, core.session.presetName);
    },
    get stages() {
      void core.session.version;
      return phasesOf(run.setup.problem);
    },
    get startName(): string {
      void core.session.version;
      return startNameOf(run.setup.problem);
    },
    stageName: (stage: string) => `move ${stage.slice(1)}`,
    get ribbonAt(): number {
      void core.session.version;
      return atMove().phase;
    },
    get heading(): { title: string; detail: string } {
      const { cycle, temperature, params, so } = screen();
      const title = `Block ${cycle} of ${count(run.parameters.stop.generationLimit)}`;
      if (cycle === 0) return { title, detail: `the start · ${temperatureText(temperature)}` };
      const detail = core.session.atCycleEnd ? `complete · ${count(so.moves)} moves` : `move ${count(atMove().move)} of ${count(params.movesPerBlock)}`;
      return { title, detail: `${detail} · ${temperatureText(temperature)}` };
    },
    get positionText(): string {
      void core.session.version;
      const { cycle, move, phase } = atMove();
      if (cycle === 0) return `Block 0, ${startNameOf(run.setup.problem)}`;
      return `Block ${cycle}, move ${move}, ${phasesOf(run.setup.problem)[phase]![1]}`;
    },
    resetReason: 'These settings fix what the run starts from and aims for, so they cannot change a run that is already going.',

    /** Names of the settings that have been changed and wait for the next block. */
    get pending(): string[] {
      void core.session.version;
      const waiting = run.pendingParameters;
      if (!waiting) return [];
      const running = run.snapshot(run.lastCycle).params;
      const differs = (key: keyof AnnealParams) => JSON.stringify(waiting[key]) !== JSON.stringify(running[key]);
      const names: [keyof AnnealParams, string][] = [['rule', 'rule'], ['cooling', 'temperatures'], ['movesPerBlock', 'moves per block'], ['step', 'step size'], ['tourMove', 'move'], ['stop', 'number of blocks']];
      return names.filter(([key]) => differs(key)).map(([, name]) => name);
    },

    /** Goes to the end of a recorded block. */
    goToBlock(block: number) {
      const stages = run.layout(block);
      core.session.scrubTo({ cycle: block, stage: stages.length - 1, micro: stages[stages.length - 1]!.micros });
    },

    setRule(rule: AnnealRule) {
      core.session.changeParameters({ ...run.parameters, rule });
    },

    setTourMove(tourMove: TourMoveKind) {
      core.session.changeParameters({ ...run.parameters, tourMove });
    },

    /**
     * Asks to restart with another setup of the same example, keeping the seed. Another function or map comes with its
     * own temperatures, step and length (they are in its units); another target or start keeps the parameters.
     */
    requestSetup(next: AnnealSetup) {
      keepDrawing();
      const changed = annealAlgorithm.setupDifferences(run.setup, next);
      if (changed.length === 0) return;
      const rescaled = changed.some((name) => name === 'function' || name === 'map');
      const params = rescaled ? { ...annealDefaults(next).params, rule: run.parameters.rule } : run.parameters;
      core.session.requestReset({ setup: next, seed: run.seed, params, changed });
    },

    /** Asks to restart with a preset's whole configuration and seed; held until confirmed. */
    requestPreset(preset: AnnealPreset) {
      keepDrawing();
      core.session.requestReset({ setup: preset.setup, seed: preset.seed, params: preset.params, changed: [], preset: preset.name });
    },

    /** Asks to restart with another of the three examples, with its own rule, settings and seed. */
    requestExample(problem: AnnealSetup['problem']) {
      if (problem === run.setup.problem) return;
      const drawn = keepDrawing();
      const example = exampleSetups[problem];
      const next = example.problem === 'datasaurus' && drawn ? { ...example, drawing: drawn.strokes, fit: drawn.fit } : example;
      const defaults = annealDefaults(next);
      core.session.requestReset({ setup: next, seed: defaults.seed, params: defaults.params, changed: ['problem'] });
    },

    /** Asks to leave for another algorithm or problem; held until confirmed. */
    requestProblemSwitch(id: string) {
      if (id === annealMenuEntry.id) return;
      const leaveFor = startFor(id);
      if (!leaveFor) return;
      core.session.requestReset({ setup: run.setup, seed: run.seed, params: run.parameters, changed: [], switchTo: id, leaveFor });
    },
  });
}

export type AnnealSession = ReturnType<typeof createAnnealSession>;
