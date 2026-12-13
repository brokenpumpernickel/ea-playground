import { problemEntries } from './problems';

/** What the problem menu lists: the GA's problems, then the other algorithms. */
export interface MenuEntry {
  readonly id: string;
  readonly name: string;
}

export const cgpMenuEntry: MenuEntry = { id: 'cgp', name: 'Cartesian GP' };

export const annealMenuEntry: MenuEntry = { id: 'anneal', name: 'Simulated annealing' };

export const acoMenuEntry: MenuEntry = { id: 'aco', name: 'Ant colony optimisation' };

export const psoMenuEntry: MenuEntry = { id: 'pso', name: 'Particle swarm optimisation' };

export const menuEntries: readonly MenuEntry[] = [...problemEntries.map(({ id, name }) => ({ id, name })), cgpMenuEntry, annealMenuEntry, acoMenuEntry, psoMenuEntry];

export const menuName = (id: string): string | undefined => menuEntries.find((entry) => entry.id === id)?.name;
