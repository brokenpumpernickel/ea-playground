import { cgpAlgorithm, cgpDefaultParams, cgpDefaultSeed, cgpDefaultSetup, cgpTask, type CgpEvent, type CgpParams, type CgpSetup, type CgpState } from '../../engine';
import { createRun, type Run } from '../../run';
import { cgpMenuEntry, menuName } from '../menu';
import { defaultsOf, entryOf } from '../problems';
import { createSessionCore, extend, type CoreOptions, type ResetRequest } from '../session-core.svelte';
import type { CgpSessionConfig } from '../session-start';
import type { Brand } from '../shell';
import { cgpConfigOf, type CgpRunConfig } from './link';
import type { CgpPreset } from './presets';
import { cgpBrand, cgpStageName, cgpStages } from './words';

export type CgpRun = Run<CgpSetup, CgpParams, CgpState, CgpEvent>;

export interface CgpSessionOptions extends CoreOptions {
  seed?: number;
  /** Start from this configuration (a share link) instead of the defaults. */
  config?: CgpSessionConfig;
}

export interface CgpPendingReset extends ResetRequest<CgpSetup, CgpParams> {
  /** Names of the settings that need the reset. */
  readonly changed: readonly string[];
  /** The menu entry this switches to, when the reset leaves Cartesian GP. */
  readonly switchTo?: string;
}

/** "Rows" → "the rows", but "XOR gate" keeps its capitals. */
const settingPhrase = (label: string) => `the ${/^[A-Z]{2}/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1)}`;
const joinWords = (words: readonly string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

export function createCgpSession(options: CgpSessionOptions) {
  const run: CgpRun = createRun(cgpAlgorithm, {
    setup: options.config?.setup ?? cgpDefaultSetup,
    params: options.config?.params ?? cgpDefaultParams,
    seed: options.config?.seed ?? options.seed ?? cgpDefaultSeed,
  });

  const core = createSessionCore<CgpSetup, CgpParams, CgpState, CgpEvent, CgpPendingReset>(run, options, {
    resetSentence(reset) {
      if (reset.switchTo) return `Switching to the problem ${menuName(reset.switchTo)} restarts the run from generation 0.`;
      if (reset.preset) return `Loading the preset “${reset.preset}” restarts the run from generation 0.`;
      return `Changing ${joinWords(reset.changed.map(settingPhrase))} restarts the run from generation 0.`;
    },
  });

  return extend(core.session, {
    get brand(): Brand {
      void core.session.version;
      return cgpBrand(cgpTask(run.setup.task, { xor: run.setup.xor }), core.session.presetName !== undefined);
    },
    stages: cgpStages,
    startName: 'initial program',
    stageName: cgpStageName,
    resetReason: 'These settings fix the starting program, so they cannot change a run that is already going.',

    /** What a share link carries: the run's setup, the parameters as the drawer shows them (waiting ones too) and the seed. */
    get shareConfig(): CgpRunConfig {
      void core.session.version;
      return cgpConfigOf(run.setup, run.parameters, run.seed);
    },

    /** Names of the settings that have been changed and wait for the next generation. */
    get pending(): string[] {
      void core.session.version;
      const waiting = run.pendingParameters;
      if (!waiting) return [];
      const running = run.snapshot(run.lastCycle).params;
      return [
        ...(waiting.children !== running.children ? ['children'] : []),
        ...(waiting.mutation.enabled !== running.mutation.enabled ? ['mutation on/off'] : []),
        ...(waiting.mutation.probability !== running.mutation.probability ? ['mutation probability'] : []),
        ...(waiting.acceptEqual !== running.acceptEqual ? ['accept equal'] : []),
        ...(waiting.stop.generationLimit !== running.stop.generationLimit ? ['generation limit'] : []),
      ];
    },

    /** Asks to restart with a preset's whole configuration and seed; held until confirmed. */
    requestPreset(preset: CgpPreset) {
      core.session.requestReset({ setup: preset.setup, seed: preset.seed, params: preset.params, changed: [], preset: preset.name });
    },

    /** Asks to leave for a GA problem, opened with that problem's own defaults; held until confirmed. */
    requestProblemSwitch(id: string) {
      const entry = id === cgpMenuEntry.id ? undefined : entryOf(id);
      if (!entry) return;
      const problemOptions = entry.defaultOptions();
      const defaults = defaultsOf(entry, problemOptions);
      core.session.requestReset({
        setup: run.setup,
        seed: run.seed,
        params: run.parameters,
        changed: [],
        switchTo: id,
        leaveFor: { algorithm: 'ga', config: { setup: { problem: entry.create(problemOptions), init: defaults.init }, params: defaults.params, seed: defaults.seed, problem: id, options: problemOptions } },
      });
    },
  });
}

export type CgpSession = ReturnType<typeof createCgpSession>;
