/** The checks every share link goes through, whatever it describes. */

export type Json = Record<string, unknown>;

export const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
export const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Checks that `value` is an object with exactly these keys (the optional ones may be absent), reporting any other. */
export function exactKeys(value: unknown, path: string, required: readonly string[], optional: readonly string[], problems: string[]): value is Json {
  if (!isObject(value)) {
    problems.push(`"${path}" must be an object.`);
    return false;
  }
  for (const key of required) if (!(key in value)) problems.push(`"${path}" is missing "${key}".`);
  for (const key of Object.keys(value)) if (!required.includes(key) && !optional.includes(key)) problems.push(`"${path}" has an unknown key "${key}".`);
  return true;
}

export function versionProblem(json: Json, problems: string[]): void {
  if ('v' in json && json.v !== 1) problems.push('The configuration says it is version ' + String(json.v) + ', but the link says v1.');
}

export function seedProblem(json: Json, problems: string[]): void {
  if ('seed' in json && (!isNumber(json.seed) || !Number.isInteger(json.seed) || json.seed < 0 || json.seed > 4294967295)) {
    problems.push('The seed must be a whole number from 0 to 4294967295.');
  }
}
