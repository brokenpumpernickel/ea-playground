# Milestone 11 mock: simulated annealing (throwaway)

Open `index.html` in a browser. It is clickable: choose the problem at the top left; step with the buttons or the keys (← → ⇧→ G Space); click the chart or a picture under "Over time" to jump; on Datasaurus press **✎ Draw** and drag on the picture. `sa.js` is a small seeded annealing written for the mock (mulberry32, as the app), so every number is from a real run, but nothing here is app code. `measure.mjs` made the numbers below (`node measure.mjs`, from this folder); `shots.mjs` and `smoke.mjs` run from the repository root.

The dinosaur's 142 points (`data.js`) are the `dino` set of the [datasauRus](https://github.com/jumpingrivers/datasauRus) package (MIT, notice in the file), drawn by Alberto Cairo. The method for it is Matejka and Fitzmaurice, "Same Stats, Different Graphs" (CHI 2017).

## Screenshots (1920×1080 unless named)

| File | What it shows |
|---|---|
| `01-datasaurus-start` | The dinosaur, its five statistics and a star to aim for |
| `02` – `05` | One move: proposed, judged, statistics checked, taken although worse |
| `06-after-60-blocks`, `07-star-reached` | The star appearing; the statistics unchanged |
| `08-only-better-strands-points` | The same run taking only better moves |
| `09-drawing`, `10-drawing-reached` | A drawn heart, fitted to the statistics, and the points on it |
| `11` – `13` | The walker on two peaks: a move; annealed (narrow hill); only better (stuck on the wide hill) |
| `14-tsp-move`, `15-tsp-end` | berlin52 with a 2-opt move, and the end of the run |
| `16-dark-circle`, `17-1366x768` | The dark theme; the smaller laptop screen |

## What the mock settings reach

**Datasaurus** (average distance of a point to the shape after 300,000 moves, from the dinosaur, median of seeds 1 to 3; the picture is 100 units wide):

| Shape | Metropolis | Fixed chance (paper) | Only better |
|---|---|---|---|
| Star | 0.08 | 0.01 | 0.68 |
| Circle | 0.02 | 0.02 | 0.67 |
| X | 0.07 | 0.01 | 0.70 |
| Bullseye | 0.28 | 0.15 | 0.38 |
| Vertical lines | 0.83 | 0.84 | 1.12 |
| Horizontal lines | 0.94 | 0.94 | 1.23 |
| Slanted lines, up | 0.82 | 0.73 | 1.06 |
| Slanted lines, down | 0.53 | 0.69 | 1.04 |
| Two vertical lines | 0.94 | 0.94 | 1.39 |
| Two horizontal lines | 1.71 | 1.51 | 1.92 |
| Dots | 3.23 | 3.06 | 3.85 |

Dots and the two-line shapes are not reached closely by any rule.

**Landscape** (seeds 1 to 100 that end at the best place; two peaks 2,000 moves with step 1, Rastrigin 4,000 with step 0.3, Himmelblau 2,000 with step 0.5):

| Function | Metropolis | Fixed chance | Only better |
|---|---|---|---|
| Two peaks | 40 | 0 | 14 |
| Rastrigin | 27 | 4 | 12 |
| Himmelblau | 100 | 69 | 100 |

Annealing fails more often than it succeeds on two peaks and Rastrigin. On two peaks 64 runs stood on the narrow hill at some time, and 40 ended there.

**TSP** berlin52 (best tour of the run, median of seeds 1 to 5, 200,000 moves; the best known is 7,542):

| Move | Metropolis | Fixed chance | Only better |
|---|---|---|---|
| Reverse a part (2-opt) | 7,542 | 8,056 | 8,311 |
| Swap two cities | 8,036 | 9,273 | 10,572 |
| Move one city | 9,571 | 9,096 | 10,265 |

## Decisions to review (recommendations first; the mock shows each)

1. **Layout.** The solution (left), the move being judged (middle), the chance of a worse move with the temperature and this block's tally (right), the run over time with pictures (bottom). Recommended.
2. **Steps.** A move is Propose, Judge, (Statistics,) Apply, one press each; a second button makes the move at once; a third makes a **block**, the moves at one temperature (1,000; 20 on the landscape). Recommended.
3. **Counting moves.** Every proposal is a move, refused ones included. The paper counts only proposals that pass its distance test, so its 200,000 and our 300,000 are not comparable. Recommended.
4. **"The same statistics".** Equal to two decimals with the further digits cut off, which gives the paper's 54.26, 47.83, 16.76, 26.93, −0.06. Points may go a little beyond 0 and 100 so that fitted shapes fit. Recommended.
5. **Temperature.** Metropolis cools geometrically; the paper's rule from 0.4 to 0.01 on its S-shaped curve. Start, end, curve and block size are parameters in the app. Recommended.
6. **Targets.** The paper's eleven shapes (coordinates of our own) and your drawing, each moved and stretched to the data's means and spreads; a drawing can be left as drawn to show a failure. Start from the dinosaur or a plain cloud. Changing the shape restarts. Recommended.
7. **Landscape.** Two peaks by default (seed 7 annealed reaches the narrow hill, only-better does not), Rastrigin and Himmelblau; dots for every place stood on. Recommended.
8. **TSP.** berlin52 by default and the app's other maps; the three moves are the GA's mutation operators. Recommended.

## Known limits of the mock

- The landscape has no 3-D surface yet; the app will use the existing one beside the heatmap.
- The toolbar controls stand in for the real parameter drawer. No share links, presets, stop criteria, projector mode, accessibility work or animation of a move.
- Points do not spread evenly along a shape (the paper notes the same), so parts of it can stay empty.
- The pictures over time are taken at fixed shares of the run.
