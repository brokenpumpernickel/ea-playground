# A block of annealing moves is a cycle, a move is a stage

Simulated annealing has no population and no generations. Its natural units are the move (propose, judge, check, apply) and the block of moves made at one temperature. We map them onto the run layer's three levels as they are: a **cycle** is a block, a **stage** is one move, and the move's phases are its **micro-steps**. Stepping, playback tiers, history, scrubbing and the discard notices then work unchanged: Step shows the next phase, Move makes a whole move, and the third button makes a block.

The price is that stages are not a short fixed list here. A block has up to 1,000 of them, named `m1` … `m1000`, so the run layer finds stages by name through a map, shares one layout among cycles shaped alike, and the history bar leaves out stage ticks that would be closer than a few pixels. The words on the shared parts of the screen come from the session.

We considered a block as a single stage with one micro-step per phase of every move, which needs no change to the run layer but loses "to the end of this move" (the Stage button would jump a whole block), and a move as a cycle, which would give a Datasaurus run 300,000 snapshots.
