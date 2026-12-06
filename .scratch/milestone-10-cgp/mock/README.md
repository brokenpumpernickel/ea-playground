# Milestone 10 mock: Cartesian genetic programming (throwaway)

Open `index.html` in a browser. It is clickable: choose a task, grid, number of children, mutation rate and seed; step with the buttons or the keys (← → ⇧→ G Space); click a child, a thumbnail or the timeline to jump; hover a node to find its genes. `cgp.js` is a small seeded CGP written for the mock (mulberry32, as the app), so every number is from a real run, but nothing here is app code. `measure.mjs` made the numbers below (`node measure.mjs`, from this folder); `shots.mjs` and `smoke.mjs` run from the repository root.

## Screenshots (1920×1080 unless named)

| File | What it shows |
|---|---|
| `01-start` | Generation 0: a random program |
| `02-mutation-child`, `03-evaluation`, `04-new-parent` | The three stages of one generation that finds a better program |
| `05-solved-history` | The quartic solved: the timeline, thumbnails of each improvement, the code |
| `06-unused-wiring` | The same with the wiring of unused nodes shown |
| `07-full-adder`, `08-parity-dark` | Circuits: the truth table, two outputs; the dark theme |
| `09-grid-5x10`, `10-grid-1x18` | The largest grid and the one-row grid |
| `11-eight-children` | Eight children; a neutral step (child equal to the parent) |
| `12-1366x768` | The smaller laptop screen |

## What the mock settings solve

Seeds 1 to 100, 3 × 6 nodes, 4 children, mutation 0.05 per gene, at most 2000 generations. "Drift" means a child that is as good as the parent replaces it.

| Task | Solved with drift | Solved without |
|---|---|---|
| x² + x | 100 | 93 |
| x⁴ + x³ + x² + x | 78 | 36 |
| x⁶ − 2x⁴ + x² | 30 | 3 |
| Half adder | 100 | 98 |
| 3-bit even parity | 100 | 89 |
| Full adder | 86 | 14 |
| 3-bit even parity, no XOR | 24 | 3 |
| Full adder, no XOR | 7 | 0 |

On the quartic: 1 × 18 solves 79 and 5 × 10 solves 78 (so the shape matters little there); mutation 0.02 solves 47, 0.10 solves 87.

## Decisions to review (recommendations first; the mock shows each)

1. **Layout.** Program graph with its genotype (left), behaviour and the program as code (right), the program over time (bottom left), the children (bottom right). Recommended as shown.
2. **Functions and targets.** Curves: + − × ÷ (÷ gives 1 when the divisor is below 0.000001), inputs x and the constant 1, 21 points on −1 … 1. Circuits: AND, OR, XOR, NAND, NOR, with XOR removable as the "make it hard" switch. Targets: the six above. Recommended.
3. **Error and success.** Curves: the sum of |program − target| over the points, solved when every point is within 0.01. Circuits: the number of wrong output bits. Lower is better on screen; inside the engine fitness is its negative, so "higher is better" holds as everywhere else. Recommended.
4. **Mutation.** Each gene independently with probability 0.05; a mutated gene always gets a different value; "off" makes copies. No "mutate until an active gene changes" variant for now. Recommended.
5. **Stepping.** Three stages (mutation, evaluation, selection), one micro-step per child; ties among the best children are drawn at random and the sentence says so. Recommended.
6. **Defaults.** 4 children, 3 × 6, drift on, limit 2000, seed 42 for the quartic. Recommended.
7. **The timeline.** One row per node, one column per generation; filled when in use; orange where the genes changed, pale if the node is not in use. Thumbnails mark improvements only, not neutral changes of program. Recommended.
8. **Grids.** Rows and columns, up to 5 × 10; one row is allowed (drawn zig-zag). Recommended.

## Known limits of the mock

- A wire that skips columns passes behind other nodes; hovering a node lights the wires into it.
- On 5 × 10 the timeline rows are only 3 px high.
- The toolbar controls stand in for the real parameter drawer. No share links, presets, projector mode or accessibility work yet.
