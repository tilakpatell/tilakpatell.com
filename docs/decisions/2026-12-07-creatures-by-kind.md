# The universe’s creatures are kinds, each with a place, a body and a temper

## Context

Every creature on the universe map was one creature. A migration was always a herd of purrgil, built in code, whoever you flew with and wherever you were; a lattice herd was one whale model for every herd; a bloom was additive half-spheres; a swarm was billboard motes. None of them noticed the ship. The director’s region flavour (`eventFlavour.js`) named only the seventeen older events, so the thirteen from lane 4b were as likely anywhere.

The research behind the change (Starfield’s fauna, Prey’s mimics, Reynolds’ steering behaviours and storylet design) agreed on three points. A creature reads as one if its silhouette is its own, it has a role in a place, and its behaviour follows from what it is. Reacting to the player matters more than more of them: a creature that is curious, skittish or territorial towards you is remembered, and one that drifts past is not. The way it reacts should be a different steering rule for each temper (seek, flee, pursue, wander), not the same rule with other numbers.

Meshy was the way to give each kind a body. The account had 41 credits: six meshes at 5 each and one retexture at 10. Texturing all five new creatures would have cost 50 more, and 1K maps for each.

## Decision

- **Six kinds** (`src/components/universe/events/species.js`): purrgil, drift whales, rime rays, stone grazers, lantern jellies and ember skitters. Each has its own model, colours, words and temper. Who you meet depends on the region (`MIGRANTS`, `DWELLERS`), and a Star Wars crew often sees its purrgil.
- **Six tempers** (`events/temper.js`, pure): curious, jumper, skittish, territorial, drawn and seeker. Each is its own steering rule, sensed from how near the ship is, how fast it goes and whether it shoots. A group that has been shot at stays wary for the visit.
- **Painting instead of texturing.** Five creatures are Meshy meshes with no texture, painted in code with countershading (`creatureLook.js`’s `paint`): vertex colours with no shader and no new texture bytes. The grazer, which is rocky armour, is the one creature textured.
- **Region flavour for every event.** `eventFlavour.js` now names all thirty events, and each region also has events it keeps away.

## Consequences

- A migration, a bloom, a lattice herd and a swarm look and behave by kind and by place. The purrgil pod costs one draw call per member from mid up, where the built purrgil took eleven.
- The five creature files are 274 KB together, with no texture beyond the grazer’s.
- A painted creature is less detailed than a textured one up close, and the paint follows the normals, so a creature’s colours are only as good as its mesh.
- The lattice herds and swarms feel the ship but not its shots: hits are routed through `scene.js`, which other pull requests had open.
- The Cromulon, the bear and the Rick and Morty figures are still built in code, because there were no credits left.

## Revisit when

- There are credits to texture the painted creatures, or to model the Cromulon and the bear.
- `scene.js` is free, so the lattice herds can take bolts.
- A visitor finds a temper too much, for example a grazer charging on a boost through its ground.
