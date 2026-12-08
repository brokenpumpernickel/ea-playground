# Milestone 11: simulated annealing

Status: draft, from the grill (round 1 "Yes to all, go ahead"); the layout and the settings await the mock review (`issues/01-annealing-mock.md`).

## Problem

The instructor wants simulated annealing with some examples, one of them the Datasaurus, with the shape the points should end up in drawn.

## Decided in the grill

- **Three examples**: a 2-D landscape (one walker on the existing heatmap and surface, as the introduction), TSP (the existing maps, comparable with the GA) and Datasaurus.
- **Acceptance rule**: a switch on all three between textbook Metropolis, the paper's fixed chance and only-better. Metropolis by default, except Datasaurus, which starts with the paper's rule and says that it differs.
- **The paper's rule** (Matejka and Fitzmaurice, CHI 2017): a move that is not better is taken with probability T, however much worse; T falls from 0.4 to 0.01; a move that changes any of mean x, mean y, sd x, sd y or Pearson's r in the second decimal is refused. The paper's prose states the temperature test backwards; follow its pseudocode.
- **Drawing the target**: students draw their own shape with the mouse, alongside ready-made shapes. The app moves and stretches a drawing to suit the statistics and shows that outline as the goal; this can be switched off; share links carry the drawing.
- **The dinosaur**: the 142 `dino` points of the datasauRus package (MIT, with its notice), credited to Alberto Cairo and the paper.
- **Stepping**: one step shows a single move (proposal, check, accept or refuse); a larger button makes 1,000 moves; Run plays continuously.
- **Process**: a clickable mock before tickets.
