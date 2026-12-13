# Evolutionary Algorithms Teaching App

An interactive web app that lets students watch and step through evolutionary algorithms, genetic algorithms, Cartesian genetic programming, simulated annealing and ant colony optimisation so far, so they can connect each algorithm mechanic to the changing solutions.

## Language

### Execution

**Run**:
One execution of an algorithm, fully determined by its configuration and seed.
_Avoid_: Simulation, experiment, session

**Generation**:
One full cycle that turns the current population into the next one.
_Avoid_: Iteration, epoch, round

**Stage**:
One phase of a generation, in the algorithm's fixed order. In a genetic algorithm: selection, pairing, crossover, mutation, evaluation of offspring, replacement. In Cartesian genetic programming: mutation, evaluation, selection. In simulated annealing every move of a block is a stage. In ant colony optimisation each ant is a stage, then evaporation, then the deposit. What the run starts from is made and evaluated once as a setup stage before generation 1.
_Avoid_: Step (when meaning a phase), phase, operator (an operator is the method used inside a stage)

**Micro-step**:
One individual or pair processed inside a stage, such as a single crossover of one pair.
_Avoid_: Sub-step, tick

**Run history**:
The recorded sequence of everything that happened in a run, which the user can scrub backward and forward when paused.
_Avoid_: Log, replay buffer

**Playback tier**:
One of the continuous-run speeds, each defined by how much advances per tick and what is animated: slow (a micro-step), medium (a stage), fast (a generation, animating only the population view and plots), maximum (no animation). Tiers never change a run's results.
_Avoid_: Speed level, animation speed

**Preset**:
A named, curated configuration plus seed that reproduces a specific teaching scenario. A preset expected to fail says so in its description.
_Avoid_: Template, scenario, demo

**Share link**:
A URL that carries a complete configuration and seed (problem, setup including any hand-edited population, every parameter), so that opening it starts a fresh, paused run at generation 0 that is identical to the one it was copied from. It carries no history and no cursor position.
_Avoid_: Permalink, saved run, session link

**Pending parameter**:
An operator setting changed mid-generation that takes effect at the next generation boundary.
_Avoid_: Queued setting, draft setting

**Reset**:
Starting a new run from generation zero, required when changing the problem, representation, population size, initialization, or seed (in Cartesian genetic programming: the task, the grid, the gates on offer, or the seed; in simulated annealing: the example, its function, map, target or starting points, or the seed; in ant colony optimisation: the example, its map or function, the number of values, the number of ants, the starting pheromone, or the seed).
_Avoid_: Restart (ambiguous with re-running the same seed)

### Individuals and scores

**Individual**:
A chromosome together with its decoded solution and its scores.
_Avoid_: Candidate, member, solution (a solution is the decoded part only)

**Chromosome**:
The genotype of an individual: a sequence of genes (bits, characters, or real numbers depending on the example).
_Avoid_: Genome, string (for non-string examples)

**Alphabet**:
The ordered set of symbols a gene can take in a problem: 0 and 1 for the binary examples, the allowed letters for the target string. A gene is stored as a position in the alphabet and shown as its symbol.
_Avoid_: Character set, charset

**Gene**:
One position in a chromosome.
_Avoid_: Locus (the position is the index; the gene is its value), allele

**Decoded solution**:
What a chromosome means in the problem's terms, shown to students: an x value, chosen items, a string, a point. Shown as "phenotype" in parentheses only where students need the textbook link.
_Avoid_: Phenotype (as the primary term), expression

**Objective value**:
The problem's native measure of a decoded solution: x², total value, matching positions, f(x, y).
_Avoid_: Raw fitness, score, cost

**Fitness**:
The always-maximised quantity derived from the objective value by a visible rule (identity, minus a penalty, negated for minimisation).
_Avoid_: Utility, goodness

### Constraint handling

**Feasible**:
An individual whose packed set respects the problem's constraint (for the knapsack, a total weight within capacity). Problems without a constraint have only feasible individuals. Success and the stop criteria refer to feasible individuals only.
_Avoid_: Valid, legal

**Packed set**:
The items an individual actually carries after the constraint-handling method has been applied. It can differ from the genes: the first-fit decoder and Baldwinian repair leave genes set to 1 that are not packed, and Lamarckian repair rewrites the genes to match.
_Avoid_: Solution (a solution is the decoded part generally), phenotype

**Penalty**:
A reduction applied to the fitness of an infeasible individual, shown separately from its objective value.
_Avoid_: Cost, discount

**Repair**:
Turning an infeasible decoded solution into a feasible one by dropping items. Lamarckian repair writes the repaired chromosome back into the individual; Baldwinian repair changes only the decoded solution used for scoring and leaves the chromosome as it was.
_Avoid_: Fix, correction

**First-fit decoder**:
A decoding rule that makes every chromosome feasible by construction: walk the items in order, include an item if its gene is 1 and it still fits, otherwise skip it and continue. Genes set to 1 but skipped stay visible.
_Avoid_: Greedy decoder, repair decoder

### Building blocks

**Block**:
A fixed group of genes that the fitness function scores together. The trap problem's chromosome is divided into equal blocks, and the individual's fitness is the sum of its blocks' contributions.
_Avoid_: Segment, chunk, module

**Trap function**:
The score of one block as a function of how many of its genes are 1: the best score when all are 1, but otherwise a score that rises as genes are turned to 0. Every block therefore pulls the search toward all zeros, away from its optimum.
_Avoid_: Deceptive function (a trap is one kind of deceptive function)

**Deceptive attractor**:
The block setting a trap function leads toward, all zeros, which is locally best but not the optimum.
_Avoid_: Local optimum (all zeros in one block is a local optimum of that block only)

**Linkage**:
How close together a block's genes sit on the chromosome. Tight linkage puts a block's genes side by side; loose linkage spreads them out. It decides how often a crossover cut falls inside a block and splits it.
_Avoid_: Epistasis (a related but wider idea), locality

**Schema**:
A pattern over the chromosome that fixes some genes and leaves the others free (written with `*`), such as `1111****`. An individual is an instance of a schema when it matches every fixed gene.
_Avoid_: Template, mask (a crossover mask is a different thing)

### Real-valued search

**Real-valued chromosome**:
A chromosome whose genes are numbers within bounds rather than symbols, such as the pair (x, y) of a point on a landscape. Its genes are shown by value, never through an alphabet.
_Avoid_: Float string, continuous chromosome

**Bounds**:
The lowest and highest value a real gene may take. A value that would leave its bounds is clamped to the nearest bound, and the run history says so.
_Avoid_: Limits, range (the range of a gene is its upper bound minus its lower bound)

**Landscape**:
The fitness of every point of a real-valued search space, drawn as a heatmap or a surface. Higher fitness is always better on it; for a function that is minimised the landscape is of fitness, the negated objective.
_Avoid_: Fitness function (that is the rule; the landscape is its picture), terrain

**Blend crossover (BLX-α)**:
A crossover for real genes in which each child gene is drawn uniformly from the interval between the two parents' values widened on each side by α times the interval's length. With α = 0 children stay between their parents.
_Avoid_: Blend, interpolation crossover

**Arithmetic crossover**:
A crossover for real genes in which the two children are weighted averages of the parents, λ·A + (1 − λ)·B and (1 − λ)·A + λ·B, with one λ drawn per pair.
_Avoid_: Averaging crossover, linear crossover

**Gaussian mutation**:
A mutation for real genes in which a gene chosen to mutate is moved by a normal random step whose standard deviation is a set share (σ) of the gene's range.
_Avoid_: Noise, jitter

**Binary coding**:
Writing a real variable as a fixed number of bits, which stand for one of evenly spaced values between the variable's bounds. The bits of the variable are read as an ordinary binary number or, in Gray coding, as a Gray code.
_Avoid_: Discretisation, bit encoding

**Gray code**:
A way of numbering the values so that neighbouring values differ in exactly one bit, which removes the jumps of ordinary binary, where neighbours such as 0111 and 1000 differ in every bit.
_Avoid_: Reflected binary (the name of the construction, not of the idea students need)

**Trail**:
The positions a population had in the last few generations, drawn faded behind its present positions to show movement. It shows where individuals were, not which one descended from which.
_Avoid_: Path, lineage

**Spread**:
The standard deviation of the population in one variable, as a share of that variable's range, so that it can be compared between variables. 0.5 is the most there can be: half of the population on each bound.
_Avoid_: Variance, diversity (diversity is the mean distance between individuals)

**Tolerance (ε)**:
How close to the best possible fitness a run must get to count as having reached it, for a problem whose optimum is a real number that is never hit exactly. Its default is one thousandth of the fitness range.
_Avoid_: Error, precision

### Permutation search

**Permutation chromosome**:
A chromosome in which every one of n cities (or other items) appears exactly once, so that the order is the solution. Its operators must keep it a permutation; ordinary crossover and mutation would repeat and lose cities.
_Avoid_: Sequence, ordering (too loose), path

**Tour**:
A closed route through every city once, returning to the first. Rotating a tour or reading it backwards gives the same route; the **canonical route** is the form that starts at city 1 and goes in the direction whose second city is the lower, so that equal routes look equal.
_Avoid_: Path, circuit (use the same word on screen as in the code)

**Edge**:
The link between two cities that are neighbours on a tour, in either direction. Two tours are alike to the extent that they share edges.
_Avoid_: Link (that means a share link here), segment

**Order crossover (OX)**:
A crossover for permutations: the child keeps a slice of one parent in place and fills the other positions, starting after the slice, with the remaining cities in the order the other parent visits them.
_Avoid_: Ordered crossover, OX1

**Partial-mapped crossover (PMX)**:
A crossover for permutations: the child takes a slice from one parent in place and keeps the other parent's cities elsewhere, except that a city already in the slice is replaced by following the mapping between the two slices to a city that is free.
_Avoid_: Partially matched crossover

**Cycle crossover (CX)**:
A crossover for permutations: the positions fall into cycles, and the child takes each cycle's positions whole from one parent, alternating between the parents. It has no random cut point.
_Avoid_: Cyclic crossover

**Swap, inversion and insertion mutation**:
The three permutation mutations: exchange two cities, reverse the slice between two cut points (a 2-opt move), or take one city out and put it back elsewhere. One move per mutated individual; the probability is per individual, since a permutation has no independent genes.
_Avoid_: Reversal (use inversion), shift

**Edge agreement**:
For each edge of the best tour of the generation, the share of the population that also uses it; a population that agrees on most edges has converged.
_Avoid_: Edge frequency, consensus

**Gap to the optimum**:
How much longer a tour is than the best possible, as a share of the best possible length, (length − optimum) / optimum.
_Avoid_: Error, regret

**Nearest-neighbour tour**:
The tour made by starting at one city and always going to the nearest unvisited city, ties to the lower number. A greedy baseline a run can be read against. The baseline the app shows is the **best nearest-neighbour tour**: the nearest-neighbour tour is made from every city as the start and the shortest is kept (the lowest start among equals), so the baseline does not depend on where it happens to begin; it is usually much shorter than the tour from city 1 (berlin52: 8,181 from city 40, against 8,980 from city 1).
_Avoid_: Greedy tour (the word is used for the heuristic in general)

**Route map**:
The second view of the stage panel of a TSP run: the cities as numbered dots with the population's edges (thicker where more individuals use them), the best tour of the generation, the selected individual's tour and, on request, the optimal tour; while crossover or mutation is stepped, the child's edges by origin or the edges a mutation took out and put in.
_Avoid_: Tour plot, graph view

**Focus view**:
A figure (the route map, or the landscape's heatmap and surface) given the whole centre of the screen in place of the stage panel, the population table, the legend line and the plots, with the toolbar, the figures of the generation and a small fitness graph laid over its corners. The run keeps running and stepping inside it; the panels it replaces are only out of sight. A view setting, like the others: kept across steps and restarts, started over by another problem, not part of a link.
_Avoid_: Full screen, overlay, zoom mode (zooming is separate and works with or without it)

### Selection and variation

**Mating pool**:
The parents drawn by selection, with replacement, so one individual can appear several times. Pairing takes it in order, neighbours together. When an odd number of offspring is wanted, selection draws one extra parent and the last pair's second child is dropped.
_Avoid_: Parent list, breeding pool

**Selection weight**:
The non-negative number each individual carries into selection after the weight transformations, which determines its selection probability.
_Avoid_: Scaled fitness, roulette fitness

**Weight transformation**:
One visible step in the ordered chain that turns raw fitness into selection weights, such as shifting by the minimum or mapping to ranks. Users can select and reorder the steps.
_Avoid_: Scaling, normalization (these are specific kinds)

**Bypass**:
A deliberately skipped operation, such as crossover disabled or a pair failing its crossover draw, shown in the execution narrative as a pass-through of copies.
_Avoid_: Skip, no-op

### Replacement

**Replacement**:
The stage that forms the next population: generational by default (offspring replace the population, with elites carried over), or, under deterministic crowding, each child against the parent it most resembles.
_Avoid_: Survivor selection

**Offspring truncation**:
An optional mode where λ offspring are generated and evaluated, and only the best N − k survive into the next population, the rest shown as discarded. λ must be at least N − k. Survivors follow the elites best first, ties going to the earlier-made offspring. Off by default, in which case N − k offspring are generated and all survive.
_Avoid_: Overproduction, offspring culling

**Elite**:
An individual copied unchanged into the next population by elitism.
_Avoid_: Survivor, champion

### Niching (landscape only)

**Niche**:
The neighbourhood of an individual within the niche radius σ of it: the individuals that compete with it for the same hill. Niching keeps several hills occupied at once instead of letting the highest crowd out the rest.
_Avoid_: Species (a niche here is only a distance, nothing is classified)

**Fitness sharing**:
A selection-time niching method: each individual's selection weight is divided by its niche count, so a crowded hill pays for its crowd and a lonely one keeps its share. Elites are still chosen by raw fitness. Needs a distance between individuals (the landscape's decoded points).
_Avoid_: Fitness scaling, penalty

**Niche count**:
The sum, over every individual in the population including itself, of the sharing kernel 1 − (d/σ)^α for distances d below σ (0 beyond). An individual alone in its niche has count 1.
_Avoid_: Crowding count

**Shared weight**:
An individual's selection weight divided by its niche count; what roulette spins on and what tournaments compare when sharing is on.

**Deterministic crowding**:
A replacement-time niching method (Mahfoud): every individual is a parent exactly once, in random order; each child duels the parent it most resembles and takes that parent's place only if strictly fitter. There is no selection pressure in selection and the population size is constant, so a niche's best is never lost to another niche. Elites and offspring truncation do not apply.
_Avoid_: Generalised crowding, restricted tournament

**Duel**:
One child against its nearer parent under deterministic crowding. The pair's two children are matched to its two parents by the matching with the smaller total distance (a tie keeps the straight matching); the child wins only if strictly fitter, so a tie keeps the parent.

**Peak occupancy**:
How many individuals lie within 1.5 of each known peak of the landscape (the broad hill and the narrow hill of Two peaks, the four places of Himmelblau), read from the decoded points of the population on show.

### Cartesian genetic programming

**Cartesian program**:
A program written as a grid of nodes between its inputs and its outputs, described by a genotype of fixed length: three genes for every node (its function and its two connections) and one for every output (where it is taken from). A node connects only to inputs and to nodes in earlier columns, so there are no loops.
_Avoid_: Tree, expression graph, network

**Node**:
One cell of the grid: a function of two values. It is there whether or not anything reads it.
_Avoid_: Cell, neuron, operator

**Address**:
The number by which a connection or an output names its source: the inputs first, then the nodes column by column. `n5` on screen is the node at address 5.
_Avoid_: Index, pointer, label

**Node in use**:
A node that some output depends on, directly or through other nodes. Only these make up the program that is run; the others are carried along in the genotype.
_Avoid_: Active node (the textbook's word; give it in speech, not on screen), live node

**Silent mutation**:
A mutation that changes only genes the program does not use, so the child is the same program as its parent.
_Avoid_: Neutral mutation (a mutation can also change the program and leave its error the same)

**Neutral drift**:
The movement of the parent among genotypes that are equally good, which happens when a child as good as its parent replaces it. Genes of unused nodes can change many times this way before something picks them up.
_Avoid_: Random walk, stagnation

**(1+λ) strategy**:
Evolution with one parent: λ mutated copies of it are made, and the best of them replaces it if it is better, or also if it is equally good when equals are accepted. There is no population to select from and no crossover.
_Avoid_: Hill climbing (it hides the λ), steady state

**Error** (Cartesian genetic programming):
How far a program is from its task, lower being better: the summed difference from the target over the points of a curve, or the number of wrong output bits of a circuit. A program is **solved** when every point is close enough, or every bit right.
_Avoid_: Fitness (the app maximises fitness everywhere; on this screen students read the error), loss

### Simulated annealing

**Move**:
One proposed small change to the single current solution, together with the decision to take or refuse it. A refused move is still a move.
_Avoid_: Iteration, step (a step is how far a move goes), mutation

**Block** (simulated annealing):
A fixed number of moves judged at one temperature; what a generation is to the other algorithms. Not the trap problem's block of genes.
_Avoid_: Epoch, iteration, temperature level

**Temperature**:
The number the acceptance rule uses to decide how willing it is to take a worse move. It is high at the start and falls from block to block.
_Avoid_: Heat, energy

**Cooling schedule**:
How the temperature goes from its start to its end value over the planned number of blocks.
_Avoid_: Annealing curve

**Acceptance rule**:
How the chance of taking a move follows from how much worse it is and from the temperature. **Metropolis** (the textbook's): always if not worse, else exp(−Δ/T). **Fixed chance** (the Datasaurus paper's): always if better, else T, however much worse. **Only better**: never a move that is not better.
_Avoid_: Selection (that is a stage of a genetic algorithm)

**Target shape**:
The drawing the Datasaurus's points are moved towards, as lines and dots: one of the ready shapes or a student's own. A point's distance to it is what a move tries to shorten, while the data's five statistics must go on reading the same.
_Avoid_: Template, goal image

### Ant colony optimisation

**Ant**:
One agent that builds a whole solution, choice by choice: a tour city by city, or a grid point x then y. An ant keeps no memory from one iteration to the next; only the pheromone carries over.
_Avoid_: Individual (nothing is inherited), walker

**Iteration** (ant colony optimisation):
Every ant building a solution from the same pheromone, then evaporation, then the deposit; what a generation is to the other algorithms.
_Avoid_: Generation, block

**Pheromone**:
A number τ on each choice an ant can make (each road between two cities, each value of a variable) that makes the choice more likely the larger it is. It is what the colony learns.
_Avoid_: Trail (a trail is a landscape individual's past places), weight

**Evaporation**:
Every pheromone value shrinking by the same share ρ each iteration, before the deposit, so that choices no ant reinforces fade.
_Avoid_: Decay, forgetting

**Deposit**:
Pheromone added to the choices of a solution after evaporation: Q / L to each road of a tour of length L, or Q × q to a grid point's values.
_Avoid_: Reward, reinforcement

**Update rule**:
Which solutions deposit and how many times: all ants, elitist (all ants plus the best so far e times), n best ranked (the best so far and the iteration's n best, weighted by rank), the iteration best, or the best so far.
_Avoid_: Selection, replacement

**MAX–MIN bounds**:
A lower and an upper limit, τmin and τmax, that every pheromone value is held between after the deposit, so that no choice becomes impossible or certain.
_Avoid_: Clamp (the clamp is the act of applying them), limits

**λ-branching factor**:
How many choices still stand out per row of pheromone: those at or above the row's smallest plus 5% of its range, averaged over the rows. It falls towards 2 on a map (1 on a grid) as the pheromone settles on one solution.
_Avoid_: Diversity (it measures the pheromone, not the ants)

**Grid of values**:
N evenly spaced values for each of x and y, both bounds included, from which an ant picks one each; the colony's version of the landscape. A point's **q** is how far its fitness lies from the grid's worst point to its best, 0 to 1.
_Avoid_: Mesh, discretisation

### Particle swarm optimisation

**Particle**:
One point flying over a landscape with a position and a velocity, remembering the best place it has been. Particles are not born or replaced; the same ones move every iteration.
_Avoid_: Individual (nothing is inherited), ant, walker

**Velocity**:
How far and in which direction a particle moves in one iteration: its inertia plus its cognitive and social pulls.
_Avoid_: Step, speed (speed is the velocity's length)

**Personal best** (p):
The best place a particle has been so far, by its fitness. It changes only when the particle lands somewhere strictly better.
_Avoid_: Memory, elite

**Neighbourhood best** (g):
The best personal best among the particles a particle listens to. With the **swarm** topology everyone listens to everyone, and it is the **swarm best**; on the **ring** each listens to itself and its two neighbours by number.
_Avoid_: Global best (misleading on the ring), leader

**Inertia** (w):
The share of its velocity a particle keeps from one iteration to the next.
_Avoid_: Momentum, friction

**Cognitive pull** and **social pull**:
The two random pulls added to the inertia: c₁·r₁·(p − x) towards the personal best and c₂·r₂·(g − x) towards the neighbourhood best, with fresh r₁ and r₂ between 0 and 1 for each particle, iteration and dimension.
_Avoid_: Attraction, acceleration

**Iteration** (particle swarm optimisation):
Every particle moving from the bests as they stood at its start, then every particle evaluated and its personal best kept or replaced, then the neighbourhood bests shared.
_Avoid_: Generation, block

**Boundary rule**:
What happens when a move would take a particle out of the bounds: **absorb** (stop at the wall, that part of the velocity becomes 0), **reflect** (bounce back, that part reverses), or **let it fly** (it goes on, is not evaluated outside, and cannot make its personal best there).
_Avoid_: Repair, clipping
