import { problemEntries } from './problems';

/** What the problem menu lists: the GA's problems, then the other algorithms. */
export interface MenuEntry {
  readonly id: string;
  readonly name: string;
}

export const cgpMenuEntry: MenuEntry = { id: 'cgp', name: 'Cartesian GP' };

export const annealMenuEntry: MenuEntry = { id: 'anneal', name: 'Simulated annealing' };

export const menuEntries: readonly MenuEntry[] = [...problemEntries.map(({ id, name }) => ({ id, name })), cgpMenuEntry, annealMenuEntry];

export const menuName = (id: string): string | undefined => menuEntries.find((entry) => entry.id === id)?.name;
