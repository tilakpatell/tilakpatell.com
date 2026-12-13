# The foundry’s set pieces move by the clock alone, and it is dressed from Poly Haven until its own models are made

## Context

The Projects station’s first part ([the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md), part E; [the hand-off](../superpowers/HANDOFF-home-insides.md), H3) asked for a working foundry: a gantry crane, robot arms building, a conveyor of prototypes, a test range, an arcade, a fabricator and a catwalk, with a bench and a model a project. Three things had more than one way.

- **How the set pieces move.** A crane that carries a crate, arms that reach a belt, a printer that prints: each could keep its own state (where it is, what it holds) and be stepped, or be worked out from the time.
- **Where the models come from.** The order is the repository, then Meshy, then CC0 from the web. The repository has no crane, arm, machine tool or bench of the right kind. The owner’s Meshy key was given for this work, but the session that built part one was not allowed to store it, so no Meshy task could be run.
- **The catwalk.** The rooms library can stack a room over another and a floor over a floor, but a floor over the hall’s own floor is the walker’s highest floor there, so everything under it would be shut to a visitor; a deck of its own needs stairs drawn and walked.

## Decision

Every set piece’s motion is a pure function of the time (`src/components/universe/places/home/projectsMoves.js`: `craneAt`, `beltAt`, `armAt`, `targetAt`, `pressAt`, `printAt`), eased by `lib/noise.js`’s `smoothstep`, with the arms’ three poses a job worked out ahead for their links and held in a table; the scene keeps a clock and nothing else. Where the pieces stand is the plan’s (`home/projects.js`’s `SET`), read by the walker and the scene both.

The station is dressed from Poly Haven’s CC0 models (`scripts/home-projects-cc0.mjs`, twenty-three, three cuts each), a project a model on its bench, with the space kit’s rover and C-137’s cabinets by their URL. The words for the station’s own Meshy pieces are written and their script registered (`scripts/meshy-home-projects.mjs`), and nothing is made with them yet.

The catwalk is drawn over the conveyor with its rails and a caged ladder, and is not walked.

## Consequences

- A frame of any length draws the same motion, a room out of sight costs nothing and comes back where it would have been, and every rule (the crane never off its rails, a crate only carried with the hook up, an arm’s tool at the belt’s height, a weld only at the work) is a test with no canvas.
- No inverse kinematics runs: an arm cannot follow a thing that moves freely. Part two’s “mend the conveyor” will add a pose, not a solver.
- A bench’s model is a stand-in chosen from what Poly Haven has (a cash register for the finance platform, a circuit board for the GPU work), true to the project but not made for it. Each Meshy piece, once made, takes its stand-in’s place by its name in `home/projects.js`’s benches, and the stand-in’s files go.
- A visit downloads the CC0 cuts for its quality level ([the evidence](../superpowers/evidence/home-projects-foundry/README.md) has the bytes).
- The catwalk is scenery. Nothing up there can be an exhibit or a thing to do until it is a deck.

## Revisit when

- The Meshy key can be used by a session: run `scripts/meshy-home-projects.mjs`’s pieces and swap them in.
- A thing to do needs an arm or the crane to answer the visitor’s hands: that piece gains a state of its own, in a tested rule.
- The cast wants the catwalk: it becomes a deck over the hall’s north side, with its stair.
