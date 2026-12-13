import type { AcoParams, AcoSetup, AnnealParams, PsoParams, PsoSetup, AnnealSetup, CgpParams, CgpSetup, GaParams, GaSetup } from '../engine';
import type { ProblemOptions } from './problems';

export interface GaSessionConfig {
  readonly setup: GaSetup;
  readonly params: GaParams;
  readonly seed: number;
  readonly problem?: string;
  readonly options?: ProblemOptions;
}

export interface CgpSessionConfig {
  readonly setup: CgpSetup;
  readonly params: CgpParams;
  readonly seed: number;
}

export interface AnnealSessionConfig {
  readonly setup: AnnealSetup;
  readonly params: AnnealParams;
  readonly seed: number;
}

export interface PsoSessionConfig {
  readonly setup: PsoSetup;
  readonly params: PsoParams;
  readonly seed: number;
}

export interface AcoSessionConfig {
  readonly setup: AcoSetup;
  readonly params: AcoParams;
  readonly seed: number;
}

/** Which session the app is to build: an algorithm, and a configuration when it is not to open on its defaults (ADR 0008). */
export type SessionStart =
  | { readonly algorithm: 'ga'; readonly config?: GaSessionConfig }
  | { readonly algorithm: 'cgp'; readonly config?: CgpSessionConfig }
  | { readonly algorithm: 'anneal'; readonly config?: AnnealSessionConfig }
  | { readonly algorithm: 'aco'; readonly config?: AcoSessionConfig }
  | { readonly algorithm: 'pso'; readonly config?: PsoSessionConfig };
