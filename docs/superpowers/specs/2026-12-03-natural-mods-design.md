# The mods, natural on each ship: seated on the real hull, in its own skin

## What the owner asked

"Make sure the shipyard and stuff is really good … and the mods look good", then "the mods have to look natural with the model/ship".

## What was wrong, measured

A probe cast rays from every fitted part to each ship's real model (the one that replaces the stand-in once it loads). Every ship's hardpoints had been set by eye on the stand-in:

- The cruiser's boosters and its armour belt floated well clear of its hull.
- On every ship, the fins, guns and secondaries had no hull beside them.
- The racing pipes and the plates sank into the hull.
- The parts were a smooth, shiny grey: plastic on a weathered Falcon, and photoreal on Rick's cel-shaded saucer.

(One trap for the next person: the flying model's group holds the ship inside a pivot scaled LENGTH / BUILT, 0.722. Hull coordinates read off the model group are in that space, not the parts' BUILT units. `moduleMounts.js` keeps the table as measured and scales it once.)

## What a part does now

- **It goes where that kind of craft would carry it** (`moduleMounts.js`, measured per real hull):
  - X-wing: boosters slung under the lower wings like drop tanks.
  - Falcon: pods half sunk into its aft rim, turned with it.
  - RV: tanks strapped to its flat sides, and its exhausts up the back like a truck's stacks.
  - Rick's saucer: pods slung underneath on pylons.
  - Each ship's engines are measured too, so the afterburner collars and the vanes sit on its own nozzles.
- **It's held on the way a part is:** a pylon under a wing, a saddle and steel straps on a flat side, a flange on top, a root fairing under a fin.
- **It settles on whatever hull is there** (`moduleSeat.js`):
  - Each part says which way its hull is ('up', 'down' or 'in').
  - A few rays go that way from just outside the part's facing side, and the part moves to meet the hull at the rays' median. On a curve its high side sinks a little and its low side touches.
  - Starting outside matters: from inside, a model's interior faces drew parts deeper.
  - The pass is idempotent and cached on the hull. `shipModelsCore` calls it after `outfit()` and after `mount()`, so the stand-in, the real model and remote pilots' ships are all seated.
- **It wears the hull's skin.** That is `hulls.js`'s `panelMaps` (the stand-ins' panels, rivets, grime and satin paint) on box-projected UVs, toned per ship. A paint job recolours it with the hull. Rick's cruiser's parts are flat paint with the show's ink line instead (`lib/three/ink.js`, or `inkNodes.js` on the node renderer, handed in as the livery is).
- **Each part has a model of its own** where it had borrowed one (`OWN_LOOKS`):
  - the ion drive, the gyros, the burst lasers, the Incom computer, the ablative tiles, the canards and the Council's lit fins;
  - a pod per secondary weapon, lit in its colour;
  - a launcher per ordnance: a missile box, torpedo tubes, a seismic dropper, a crystal cluster.

## The shipyard

- It tries a part on as you highlight it, as a garage does. Leaving the row puts the staged draft back.
- Its focus is a faint breath of light, not a blue wash over the part.
- The booster camera sits lower, to see what's slung underneath.

## Checks

- **Unit (`modules.test.js`):** every part builds on every ship. A borrowed look holds only for parts with no model of their own. Own models differ from what they borrowed, and the four launchers from each other. The seat pass settles and is idempotent. Lane 5's cargo and scanner tiers still pass.
- **Browser:** a contact sheet of every part on every ship in the showroom, and the ray probes (gaps per part, surface maps per hull) the hardpoints came from.
