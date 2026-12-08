import { createPlayback, type AnimationFlags, type Playback, type PlaybackStatus, type Position, type Run, type RunEvent, type Scheduler, type Tier, type View } from '../run';
import { atCycleEnd } from './population';
import type { SessionStart } from './session-start';
import { capitalised, generationWords, type ShellWords } from './shell';

/**
 * The part of a session that knows only the shared run layer (ADR 0008): the cursor, playback, the history and the
 * notices shown before something is thrown away. Each algorithm's session adds its own views and wording on top.
 * Svelte components read the getters; every action bumps `version`, which is what makes them re-read.
 */
export interface CoreOptions {
  /** Runs callbacks later; the app passes the browser's timers, tests pass a fake. */
  scheduler: Scheduler;
  reducedMotion?: boolean;
  /** Where "New seed" gets its number from. */
  drawSeed?: () => number;
  /** Called when a confirmed choice leaves this algorithm for another; the app then builds a new session. */
  onSwitch?: (start: SessionStart) => void;
}

export interface PendingChange<Params> {
  readonly params: Params;
  /** The generations that will be removed, in order. */
  readonly discarded: readonly number[];
  /** The generation the run will continue from. */
  readonly from: number;
}

/** A change that needs the run to start again: held until the user has seen what it costs. */
export interface ResetRequest<Setup, Params> {
  readonly setup: Setup;
  readonly seed: number;
  readonly params: Params;
  /** Set when the reset loads a preset, by name. */
  readonly preset?: string;
  /** Sentences the notice adds. */
  readonly notes?: readonly string[];
  /** Set when confirming leaves for another algorithm: this run is then left as it is. */
  readonly leaveFor?: SessionStart;
}

export interface CoreHooks<Request> {
  /** What the algorithm calls a cycle and its parts, if not "generation". */
  words?(): ShellWords;
  /** The notice's first sentence: what the request does, ending "restarts the run from generation 0." */
  resetSentence(request: Request): string;
  /** The algorithm's own bookkeeping for a confirmed request, before the run is reset. */
  applying?(request: Request): void;
  /** Called whenever the run starts again. */
  restarted?(): void;
}

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;

const cycleRange = (words: ShellWords, cycles: readonly number[]) =>
  cycles.length === 1 ? `${capitalised(words.cycle)} ${cycles[0]} will` : `${capitalised(words.cycles)} ${cycles[0]}–${cycles[cycles.length - 1]} will`;

/** Adds the getters and methods of `more` to `base` without reading them. */
export function extend<A extends object, B extends object>(base: A, more: B): A & B {
  return Object.defineProperties(base, Object.getOwnPropertyDescriptors(more)) as A & B;
}

export function createSessionCore<Setup, Params, State, Event extends RunEvent, Request extends ResetRequest<Setup, Params>>(
  run: Run<Setup, Params, State, Event>,
  options: CoreOptions,
  hooks: CoreHooks<Request>,
) {
  const playback: Playback = createPlayback(run, { scheduler: options.scheduler, reducedMotion: options.reducedMotion });
  const drawSeed = options.drawSeed ?? randomSeed;

  /** Parameters waiting for the user to confirm discarding the generations after the cursor. */
  let change = $state.raw<PendingChange<Params> | undefined>(undefined);
  let reset = $state.raw<Request | undefined>(undefined);
  /** The preset the run was started from, until a setting is changed by hand. */
  let presetName = $state<string | undefined>(undefined);
  /** Bumped whenever the setup, seed or parameters are replaced wholesale, so a drawer rereads them. */
  let epoch = $state(0);

  let version = $state(0);
  const bump = () => {
    version++;
  };
  playback.subscribe(bump);

  const words = () => hooks.words?.() ?? generationWords;

  /** A manual action stops playback first, then changes the run, then tells the screen. */
  const act = (change: () => void) => {
    playback.pause();
    change();
    bump();
  };

  const liveEnd = (): Position => {
    const layout = run.layout(run.lastCycle);
    return { cycle: run.lastCycle, stage: layout.length - 1, micro: layout[layout.length - 1]!.micros };
  };
  const isLive = () => {
    const end = liveEnd();
    const at = run.cursor;
    return at.cycle === end.cycle && at.stage === end.stage && at.micro === end.micro;
  };
  const isEnd = () => atCycleEnd(run.layout(run.cursor.cycle), run.cursor);

  const restart = (next?: { setup: Setup; params: Params; seed: number } | { seed: number }) =>
    act(() => {
      change = undefined;
      run.reset(next);
      playback.forgetReports();
      hooks.restarted?.();
      epoch++;
    });

  const session = {
    run,
    playback,
    get words(): ShellWords {
      void version;
      return words();
    },

    /** Changes whenever anything on screen may have changed. */
    get version() {
      return version;
    },
    get view(): View<State, Event> {
      void version;
      return run.view();
    },
    get atCycleEnd(): boolean {
      void version;
      return isEnd();
    },
    get seed(): number {
      void version;
      return run.seed;
    },
    get lastCycle(): number {
      void version;
      return run.lastCycle;
    },
    get status(): PlaybackStatus {
      void version;
      return playback.status;
    },
    get tier(): Tier {
      void version;
      return playback.tier;
    },
    get slider(): number {
      void version;
      return playback.slider;
    },
    get animate(): AnimationFlags {
      void version;
      return playback.animate;
    },
    /** True when the cursor is at the end of the newest generation. */
    get atLive(): boolean {
      void version;
      return isLive();
    },
    /** The notice shown before parameters that would discard later generations are applied. */
    get pendingChange(): PendingChange<Params> | undefined {
      return change;
    },
    get discardNotice(): string | undefined {
      return change && `${cycleRange(words(), change.discarded)} be discarded. The run continues from ${words().cycle} ${change.from} with the new settings.`;
    },
    get pendingReset(): Request | undefined {
      return reset;
    },
    get resetNotice(): string | undefined {
      if (!reset) return undefined;
      const what = hooks.resetSentence(reset);
      const n = run.lastCycle;
      const lost = n === 0 ? `${what} Nothing recorded will be lost.` : `${what.slice(0, -1)} and discards the ${n} recorded ${n === 1 ? words().cycle : words().cycles} (${n === 1 ? '1' : `1–${n}`}).`;
      return reset.notes && reset.notes.length > 0 ? `${lost} ${reset.notes.join(' ')}` : lost;
    },
    get epoch(): number {
      return epoch;
    },
    get presetName(): string | undefined {
      return presetName;
    },

    stepMicro: () => act(() => void run.forwardMicro()),
    backMicro: () => act(() => void run.backMicro()),
    stepStage: () => act(() => void run.forwardStage()),
    backStage: () => act(() => void run.backStage()),
    stepGeneration: () => act(() => void run.forwardCycle()),

    /** Moves the cursor to any recorded position; never makes a new generation. */
    scrubTo(position: Position): boolean {
      playback.pause();
      const moved = run.moveTo(position);
      bump();
      return moved;
    },
    /** One micro-step through the recorded history; stays put at the live end rather than making a generation. */
    scrubMicro(delta: 1 | -1): void {
      act(() => {
        if (delta < 0) run.backMicro();
        else if (!isLive()) run.forwardMicro();
      });
    },
    /** A generation at a time through the recorded history; stays put at the live end. */
    scrubGeneration(delta: 1 | -1): void {
      act(() => {
        if (delta < 0) run.backCycle();
        else if (run.cursor.cycle < run.lastCycle) run.forwardCycle();
      });
    },
    returnToLive: () => act(() => void run.moveTo(liveEnd())),

    /**
     * Applies new parameters. Looking at the past, nothing changes until the notice is confirmed, because the
     * generations after the cursor were made with the old ones.
     */
    changeParameters(params: Params): { status: 'applied' | 'needs-confirmation' } {
      const result = run.setParameters(params);
      if (result.status === 'pending') {
        change = undefined;
        presetName = undefined;
        bump();
        return { status: 'applied' };
      }
      change = { params, discarded: result.discarded, from: run.cursor.cycle };
      bump();
      return { status: 'needs-confirmation' };
    },
    /** Holds a change that needs a reset until `confirmReset`. */
    requestReset(request: Request) {
      reset = request;
      bump();
    },
    confirmReset() {
      if (!reset) return;
      const request = reset;
      reset = undefined;
      if (request.leaveFor) {
        act(() => {});
        options.onSwitch?.(request.leaveFor);
        return;
      }
      presetName = request.preset;
      hooks.applying?.(request);
      restart({ setup: request.setup, params: request.params, seed: request.seed });
    },
    cancelReset() {
      reset = undefined;
      bump();
    },
    confirmChange() {
      if (!change) return;
      const { params } = change;
      change = undefined;
      presetName = undefined;
      act(() => void run.setParameters(params, { confirmDiscard: true }));
    },
    cancelChange() {
      change = undefined;
      epoch++; // a drawer still shows the edit that was not applied
      bump();
    },

    play: () => playback.play(),
    pause: () => playback.pause(),
    toggle: () => playback.toggle(),
    setSlider: (value: number) => playback.setSlider(value),
    setReducedMotion: (on: boolean) => playback.setReducedMotion(on),
    runUntilStop() {
      const result = playback.runUntilStop();
      bump();
      return result;
    },

    /** Starts again from generation 0 with the same seed. */
    reset: () => restart(),
    /** Starts again with a fresh seed. */
    newSeed: () => restart({ seed: drawSeed() }),
  };

  return { session, bump, atEnd: isEnd };
}
