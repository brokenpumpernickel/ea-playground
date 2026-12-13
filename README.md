# Evolutionary algorithms teaching app

An interactive web app for teaching evolutionary algorithms: step through a run one decision at a time, and watch both the fitness and the actual solutions change.

- **Genetic algorithms** (selection, pairing, crossover, mutation, evaluation, replacement) on Goldberg's x², a target string, the knapsack, deceptive trap functions, two-variable fitness landscapes and the travelling salesman problem.
- **Cartesian genetic programming** (mutation, evaluation, selection with one parent) evolving formulas and logic circuits, with the program shown as a graph, as genes and as code, and how it changed over the generations.
- **Simulated annealing** (propose a move, judge it, take or refuse it, cool) on one walker over a landscape, a travelling salesman tour, and the Datasaurus: points moved into a shape, also one you draw, while their means, spreads and correlation stay the same to two decimals.
- **Ant colony optimisation** (ants build, evaporate, deposit) on travelling salesman maps, with the pheromone shown on the map and as a matrix, and on a grid of values for a function of two variables. The update rule is a choice: all ants, elitist, n best ranked, iteration best or best so far, each with optional MAX–MIN bounds.
- **Particle swarm optimisation** (every particle moves, is evaluated, and the bests are shared) on the four two-variable landscapes. Each move is drawn as the sum of its inertia, its pull back to its own best and its pull towards the best it follows, with the random numbers that scaled them; the swarm or a ring decides whom a particle follows, and the walls absorb, reflect or let particles fly out.

**Use it:** https://brokenpumpernickel.github.io/ea-playground/

## Share links

The "Copy link" button in the Parameters drawer copies a link that carries the whole configuration (problem and its options, setup including a hand-edited population, every parameter, the seed). Opening it starts a fresh, paused run at generation 0 (block 0 for simulated annealing, iteration 0 for ant colony and particle swarm optimisation) that is identical to the one it was copied from. It carries no history and no position in the run.

Links are made from the address the app was opened from. From the published site above they work for anyone. If you open `dist/index.html` from a folder on your computer, the app works the same, but links copied there only open on that computer.

## Publishing

Every push to `main` runs `.github/workflows/pages.yml`: install, unit tests, layering and type checks, build (one self-contained `index.html`), then deploy to GitHub Pages. It can also be started by hand from the Actions tab. The browser tests (Playwright, using Edge) are not run there; run them locally.

## Working on it

```bash
npm ci
npm run dev          # development server
npm test             # unit tests
npm run test:e2e     # builds, then runs the browser tests (needs Microsoft Edge, or set PW_CHANNEL)
npm run build        # checks, then writes dist/index.html
```

The brief is in `CLAUDE.md`, the vocabulary in `CONTEXT.md`, decisions in `docs/adr/`, and the specs and tickets of each milestone under `.scratch/`.
