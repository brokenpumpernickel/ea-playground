# 03 Run layer, session and shell for a fifth algorithm

Status: resolved
Type: task
Blocked by: 02
Spec: ../spec.md

## What to build

The menu entry, the session (stepping, scrubbing, pending parameters from the next iteration, reset for the setup), the transport and ribbon (Move, Evaluate, Share), the brand line, the screen's frame with its four panels, and the share-link kind.

## Done when

- The swarm opens from the menu and steps, runs, pauses, scrubs and resets like the other algorithms (end-to-end).
- The other algorithms' menus, links and tests are unchanged.

## Comments

## Answer

The swarm is the menu's last entry, *Particle swarm optimisation*. Its session follows ADR 0008 (`src/ui/pso/session.svelte.ts`) and ADR 0011.
- **Buttons and words.** The buttons are Step, Stage and Iteration. The ribbon has Move, Evaluate and Share.
- **The brand line** reads "Two peaks · swarm · walls absorb", or the preset's name. The chip shows the number of particles; the logo is vᵢ.
- **The heading** reads "Iteration k of L", with one of these under it:
  - "the swarm placed";
  - "every particle about to move";
  - "moving · particle i of n";
  - "every particle moved, none evaluated yet";
  - "evaluating · particle i of n";
  - "complete · best so far f = …".
- **The best so far** is given as f, the function's own value, so a minimised function reads as itself and not as −f.
- **The screen** has four panels in the colony's places: the landscape, the particle in focus, this step, and over time. Tickets 04–07 fill them.
- **Share links** use the `pso` kind.

Two decisions came up while building:
- **Entering a stage is a step of its own**, as for every algorithm, and both entries are worth stopping at. Entering move shows the swarm before anyone moves; entering evaluate shows every particle moved and none evaluated, the moment ADR 0011 points to. The share has no micro-step, so entering it ends the iteration and the heading says "complete". The mock had neither entry step; the ADR now says so.
- **Another function keeps the parameters** but takes that function's ε; the restart notice names only what changed.

Tests:
- 11 session tests:
  - the menu and leaving in both directions;
  - the words and every heading of an iteration;
  - f for a minimised function;
  - agreement with the engine at the cursor;
  - followers by the topology the shown iteration used, also after scrubbing back past a change;
  - the stop within ε;
  - reset notices and ε;
  - the share config.
- 5 link tests: two setups reopen the same run; waiting changes are carried; damaged setups and parameters are named.
- 3 browser tests: the menu, the three buttons with scrubbing and running to the stop, and leaving.
- Mutations: 7 tried, 7 caught. One was caught only after adding the scrub-back test.
- Four older browser tests that list the menu, and two session tests, now include the swarm.
