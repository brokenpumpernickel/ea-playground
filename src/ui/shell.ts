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
}

export interface ShellSession {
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
