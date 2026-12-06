import { cgpLimits, cgpShape, cgpTask, validateCgpSetup, type CgpParams, type CgpSetup, type CgpTaskId } from '../../engine';

/** The CGP drawer's form: numbers as the typed text, so a half-typed one is a message and not a crash. */
export interface CgpDraft {
  task: CgpTaskId;
  rows: string;
  cols: string;
  xor: boolean;
  seed: string;
  children: string;
  mutation: { enabled: boolean; probability: string };
  acceptEqual: boolean;
  generationLimit: string;
}

export type CgpField = 'rows' | 'cols' | 'seed' | 'children' | 'probability' | 'generationLimit';

export const cgpDraftOf = (setup: CgpSetup, params: CgpParams, seed: number): CgpDraft => ({
  task: setup.task,
  rows: String(setup.rows),
  cols: String(setup.cols),
  xor: setup.xor,
  seed: String(seed),
  children: String(params.children),
  mutation: { enabled: params.mutation.enabled, probability: String(params.mutation.probability) },
  acceptEqual: params.acceptEqual,
  generationLimit: String(params.stop.generationLimit),
});

/** The number a field says, or NaN when it says none (an empty field is not zero). */
const numberOf = (text: string): number => (text.trim() === '' ? NaN : Number(text));

export const toCgpSetup = (draft: CgpDraft): CgpSetup => ({ task: draft.task, rows: numberOf(draft.rows), cols: numberOf(draft.cols), xor: draft.xor });

export const toCgpParams = (draft: CgpDraft): CgpParams => ({
  children: numberOf(draft.children),
  mutation: { enabled: draft.mutation.enabled, probability: numberOf(draft.mutation.probability) },
  acceptEqual: draft.acceptEqual,
  stop: { generationLimit: numberOf(draft.generationLimit) },
});

export function validateCgpDraft(draft: CgpDraft): Partial<Record<CgpField, string>> {
  const errors: Partial<Record<CgpField, string>> = {};
  const whole = (text: string, lo: number, hi: number) => {
    const value = numberOf(text);
    return Number.isInteger(value) && value >= lo && value <= hi;
  };
  const { minRows, maxRows, minCols, maxCols, minChildren, maxChildren } = cgpLimits;
  if (!whole(draft.rows, minRows, maxRows)) errors.rows = `Rows must be a whole number from ${minRows} to ${maxRows}.`;
  if (!whole(draft.cols, minCols, maxCols)) errors.cols = `Columns must be a whole number from ${minCols} to ${maxCols}.`;
  if (!whole(draft.seed, 0, 4294967295)) errors.seed = 'The seed must be a whole number from 0 to 4294967295.';
  if (!whole(draft.children, minChildren, maxChildren)) errors.children = `Children must be a whole number from ${minChildren} to ${maxChildren}.`;
  const probability = numberOf(draft.mutation.probability);
  if (!(probability >= 0 && probability <= 1)) errors.probability = 'The mutation probability must be a number from 0 to 1.';
  if (!whole(draft.generationLimit, 1, Number.MAX_SAFE_INTEGER)) errors.generationLimit = 'The generation limit must be a whole number of at least 1.';
  return errors;
}

/** The labels of the settings that differ from the run's and so need a restart. */
export function resetChanges(draft: CgpDraft, setup: CgpSetup, seed: number): string[] {
  const circuit = cgpTask(draft.task).kind === 'circuit';
  return [
    ...(draft.task !== setup.task ? ['Task'] : []),
    ...(numberOf(draft.rows) !== setup.rows ? ['Rows'] : []),
    ...(numberOf(draft.cols) !== setup.cols ? ['Columns'] : []),
    // a curve has no XOR to remove, so the switch is not there to differ
    ...(circuit && draft.xor !== setup.xor ? ['XOR gate'] : []),
    ...(numberOf(draft.seed) !== seed ? ['Seed'] : []),
  ];
}

/** What the mutation probability comes to for the grid in the form; empty while the grid is not one. */
export function expectedChanges(draft: CgpDraft): string {
  const setup = toCgpSetup(draft);
  if (validateCgpSetup(setup).length > 0) return '';
  const genes = cgpShape(setup).length;
  const probability = numberOf(draft.mutation.probability);
  if (!draft.mutation.enabled || !(probability >= 0 && probability <= 1)) return `${genes} genes`;
  return `${genes} genes, so ${Number((genes * probability).toFixed(2))} change per child on average`;
}
