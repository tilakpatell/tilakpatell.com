# The peoples in the planet flight, 2026-12-15

The planet flight's cast (its predators, patrols and hostiles: `flightCast.js`) now wears its people's body (`peopleRules.js`, `peopleBodies.js`). Past a body's `near` it is the far cut, colours in its vertices, in the life's instanced draw. Within it, the whole rigged model plays its walk or run. Each stands at its true size.

`2026-12-15-peoples-in-flight.webp`, Hoth, software GL:

- **left, High:** a Rime raider, the four-legged hunter, running (its library clip), 13 m from the ship;
- **right, Low:** a Warden, the biped, walking and firing at the ship, 13 m off, in the shade of its own side.

What the wiring found:

- **The hunter's clips stood it on its tail.** Meshy's clip files carry the armature turned 90° about x and the root bone turned back, where the rigged model's are level. Played under the model's armature, the root's keys stood the hunter upright. `fetch` now levels a clip's armature into its root's keys (`levelArmature`, tested); the biped's were level already.
- **The life layer counts the whole copies as draws.** `stats().draws` was 6 to 7 with the cast near on Hoth (software GL; no frame time is read from it).

Not done here: a persona's tint, build and armour (`castLook`) on the whole copies, and the swarm and floater peoples met in the flight (Hoth's people are the Wardens; the Lumen and the Chorus live on other worlds, by `peopleOfPlanet`).
