import type { CgpTask } from '../../engine';
import { cgpMenuEntry } from '../menu';
import type { Brand } from '../shell';

export const cgpStages = [
  ['mutation', 'Mutation'],
  ['evaluation', 'Evaluation'],
  ['selection', 'Selection'],
] as const;

export const cgpStageName = (stage: string): string => cgpStages.find(([name]) => name === stage)?.[1] ?? stage;

/** The top bar's words for a task. */
export function cgpBrand(task: CgpTask): Brand {
  const symbols = task.functions.map((f) => f.symbol).join(' ');
  return {
    id: cgpMenuEntry.id,
    name: cgpMenuEntry.name,
    logo: 'ƒ⊞',
    subtitle: task.kind === 'curve' ? `Evolve a formula · ${task.cases.length} points · ${symbols}` : `Evolve a circuit · ${symbols}`,
    chip: task.name,
  };
}
