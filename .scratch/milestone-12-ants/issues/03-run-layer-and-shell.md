# 03 A fourth algorithm in the run layer and the shell

Status: resolved
Type: task
Blocked by: 02
Spec: ../spec.md

## What to build

The menu entry *Ant colony optimisation*, its session (ADR 0008) with the shell's words (iteration, ant, choice), brand, ribbon (ants build, evaporate, deposit), heading and position text; the screen's frame with an example list; the stop criterion "optimum reached"; ADR 0010 for the mapping; the glossary's new terms.

## Done when

- The app opens the colony from the menu and leaves it for another problem; stepping, the three buttons, playback, history and the notices work.
- Unit tests of the session; an end-to-end test of the menu and the buttons.

## Comments

## Answer

The colony is the menu's last entry, *Ant colony optimisation*. Its session follows ADR 0008 (`src/ui/aco/session.svelte.ts`), and ADR 0010 maps an iteration to a cycle, an ant to a stage and a choice to a micro-step. The words are iteration, ant and choice, and the buttons are Step, Ant and Iteration. The ribbon has three entries: Ants build (every ant is a stage of its own), Evaporate and Deposit. The heading reads "Iteration k of L" with the ant and choice under it, and at an iteration's end it reads "complete · best so far …". The stop line gains "optimum reached".

Two decisions came up while building:
- Evaporation is one press: its event has no micro-step, so entering the stage shows it.
- Another map or function keeps the rule, and the restart notice names only the map or function, because the ants and τ0 come with it.

The glossary gains Ant, Iteration, Pheromone, Evaporation, Deposit, Update rule, MAX–MIN bounds, λ-branching factor and Grid of values. The CLAUDE.md scope line now says that ACO followed in milestone 12.

Tests:
- 10 session tests: menu, switching both ways, step words, engine agreement, the optimum stop, a waiting rule and the map-change notice.
- 3 browser tests: the menu, the buttons and leaving.
- 6 mutations, all caught. One of them needed the ant-2 start-city test before it was caught.
- Four older browser tests listed every menu entry; they now include the colony.
