# An ant colony's iteration is a cycle, each ant a stage

Ant colony optimisation's natural unit is the iteration: every ant builds a solution from the same pheromone, then the pheromone evaporates, then the chosen solutions deposit. We map it onto the run layer's three levels: a **cycle** is an iteration; each **ant** is a stage (`a1` … `am`), followed by `evaporate` and `deposit`; a **micro-step** is one choice of an ant (a city, or x then y), one deposit, or the clamp to the MAX–MIN bounds. Entering an ant's stage shows it at its start; entering evaporation shows it done, because evaporation is one act on every value. The ribbon lists three entries (Ants build, Evaporate, Deposit), so the many ant stages share one.

Step then shows one whole choice (the candidates, their chances, the draw and the city chosen), Ant goes to the end of an ant, and the third button makes an iteration. Stepping, playback, history and the discard notices work unchanged, as they did for annealing's 1,000-move blocks (ADR 0009).

We considered all ants as one stage with every choice a micro-step, which loses "to the end of this ant"; and one stage per choice step across all ants (every ant's first city, then every ant's second), which is how the ants are often drawn moving together but not how the algorithm is usually written or how students implement it.
