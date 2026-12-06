import type { CgpTask } from '../../engine';
import { cgpMenuEntry } from '../menu';
import type { Brand } from '../shell';

export const cgpStages = [
  ['mutation', 'Mutation'],
  ['evaluation', 'Evaluation'],
  ['selection', 'Selection'],
] as const;

export const cgpStageName = (stage: string): string => cgpStages.find(([name]) => name === stage)?.[1] ?? stage;

/**
 * The top bar's words for a task. The task is named in a chip, except when the run comes from a preset: the preset's
 * chip needs that room, so the task then leads the line under the title.
 */
export function cgpBrand(task: CgpTask, fromPreset = false): Brand {
  const symbols = task.functions.map((f) => f.symbol).join(' ');
  const kind = task.kind === 'curve' ? `Evolve a formula · ${task.cases.length} points` : 'Evolve a circuit';
  return {
    id: cgpMenuEntry.id,
    name: cgpMenuEntry.name,
    logo: 'ƒ⊞',
    // a formula needs "y =" and a word before the operators, or the two run together
    subtitle: !fromPreset ? `${kind} · ${symbols}` : task.kind === 'curve' ? `y = ${task.name} from ${symbols}` : `${task.name} · ${symbols}`,
    ...(fromPreset ? {} : { chip: task.name }),
  };
}
