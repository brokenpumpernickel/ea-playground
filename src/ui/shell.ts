import type { Position, PlaybackStatus, Run, Tier } from '../run';

/**
 * What the parts of the screen that every algorithm has (top bar, transport, history, notices) ask of a session.
 * The GA session and the Cartesian GP session both provide it (ADR 0008).
 */
export type HistoryRun = Pick<Run<unknown, unknown, unknown, never>, 'lastCycle' | 'layout' | 'cursor'>;

export interface Brand {
  readonly id: string;
  /** The name in the problem menu. */
  readonly name: string;
  /** The two or three characters in the logo tile. */
  readonly logo: string;
  /** The line under the name. */
  readonly subtitle: string;
  /** A short chip beside the name. */
  readonly chip?: string;
  /** The line under the name already says which preset is running, so no chip for it is added. */
  readonly namesPreset?: boolean;
}

/** What the shared parts of the screen call a cycle, a stage and a micro-step. */
export interface ShellWords {
  readonly cycle: string;
  readonly cycles: string;
  /** The cycle's name on the history bar: "gen 12". */
  readonly short: string;
  /** The three step buttons. */
  readonly microButton: string;
  readonly stageButton: string;
  readonly cycleButton: string;
  readonly stage: string;
  /** What the ribbon at the top lists. */
  readonly ribbon: string;
  /** What the history bar moves through. */
  readonly history: string;
  /** The name of the stop criterion `generation-limit`. */
  readonly limit: string;
}

export const generationWords: ShellWords = {
  cycle: 'generation',
  cycles: 'generations',
  short: 'gen',
  microButton: 'Micro-step',
  stageButton: 'Stage',
  cycleButton: 'Generation',
  stage: 'stage',
  ribbon: 'Stages of a generation',
  history: 'recorded generations, stages and micro-steps',
  limit: 'generation limit',
};

export const capitalised = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

export interface ShellSession {
  readonly words: ShellWords;
  /** The heading at the top right, where "Generation N" and its progress would not do. */
  readonly heading?: { readonly title: string; readonly detail: string };
  /** The ribbon entry the cursor is in, where it is not the stage's name. */
  readonly ribbonAt?: number;
  /** How the history bar reads the cursor's position aloud, where the default would not do. */
  readonly positionText?: string;
  readonly version: number;
  readonly run: HistoryRun & { readonly parameters: { readonly stop: { readonly generationLimit: number } } };
  readonly playback: { readonly tiers: readonly Tier[] };
  readonly view: { readonly position: Position; readonly stage: string; readonly micros: number };
  readonly atCycleEnd: boolean;
  readonly atLive: boolean;
  readonly status: PlaybackStatus;
  readonly tier: Tier;
  readonly slider: number;
  readonly seed: number;
  readonly brand: Brand;
  readonly presetName: string | undefined;
  /** The stages of a generation, as the ribbon names them. */
  readonly stages: readonly (readonly [stage: string, label: string])[];
  /** What generation 0 is: "initial population", "initial program". */
  readonly startName: string;
  stageName(stage: string): string;

  readonly pendingChange: unknown;
  readonly discardNotice: string | undefined;
  readonly pendingReset: unknown;
  readonly resetNotice: string | undefined;
  /** Why the change in the reset notice needs a reset. */
  readonly resetReason: string;

  reset(): void;
  newSeed(): void;
  stepMicro(): void;
  backMicro(): void;
  stepStage(): void;
  backStage(): void;
  stepGeneration(): void;
  toggle(): void;
  pause(): void;
  runUntilStop(): unknown;
  setSlider(value: number): void;
  setReducedMotion(on: boolean): void;
  scrubTo(position: Position): boolean;
  scrubMicro(delta: 1 | -1): void;
  scrubGeneration(delta: 1 | -1): void;
  returnToLive(): void;
  requestProblemSwitch(id: string): void;
  confirmReset(): void;
  cancelReset(): void;
  confirmChange(): void;
  cancelChange(): void;
}
