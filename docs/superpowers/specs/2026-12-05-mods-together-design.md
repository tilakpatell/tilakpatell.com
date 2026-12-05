# The mods, together: every part with every ship and every other part

## What the owner asked

“Make it so all ship mods work with the ship AND with other ship mods if you can chain them. Functionally and especially visually … less mods better quality > more ship mods worse quality.”

## What was wrong, measured

A probe fitted every cross-slot pair of parts on each of the four ships: 7 slots, 29 parts, 359 pairs a ship, plus each part with the cargo and scanner tiers showing. It voxelised each fitted part’s surface and counted the cells two parts share. It found 101 clashing pairs:

- **Parts on top of each other.** Most of the guns sat on the belly station, and so did the ordnance rack. The fusion cannon ran through the torpedo tubes. The seismic dropper ran through the X-wing’s plates and racing pipes, and through the RV’s repulsors.
- **One station shared by two slots.**
  - The secondary pods hung on the boosters’ pylons.
  - The cargo pods hung under the boosters’ line.
  - The scanner dish stood on the starboard shield emitter.
- **Chains that weren’t.** The vectored-thrust vanes cut through an afterburner’s collar. The RV’s strapped-on tanks went through its armour plating.
- **Parts that looked wrong alone.**
  - The racing pipes were mirrored by placing only: the port pipe curved the starboard way, out through the hull.
  - The ion drive was one long engine down the middle, through the guns.
  - The RCS housings were bigger than a fighter’s wing root.
  - The chrome was black away from an environment map.
- **Function.**
  - Every line fired from the primary’s muzzles: the secondary’s rounds, the ordnance’s torpedoes. The fitted launchers never fired.
  - Every booster nozzle burned the first booster’s colour.

## What a part does now

### A station for each slot, on each ship

`moduleMounts.js` measures one per ship, and gives each garage hull a default.

| slot | station |
| --- | --- |
| booster | `pod`: under the wings, in the rim, on the flanks |
| thrusters | `corner` (the RCS), `pipe` (the racing pipes), the ship’s own engines (the vanes) |
| guns | `gun` (wing or nose guns); `cannon`: a slung cannon, on the belly’s middle and forward of the rack |
| shields | `plate` or `belt`, `emitter` |
| fins | `fin`, `canard` |
| secondary | `second`: its own pair of pylons, off the boosters |
| ordnance | `rack` |
| cargo (tier) | `cargo`, with `cargoSeat`: on the RV, a crate strapped on top of either wing, as luggage goes on a camper |
| scanner (tier) | `scan`: off the emitters |

`cannonOf` keeps the cannon’s tail ahead of the longest launcher’s nose, so a fusion cannon and the torpedoes go on together (`CANNON_LONG`, `RACK_FRONT`).

### Chains: one part making room for another

`chain(at, looks)` reads the other slots’ parts. It leaves the stations as measured:

- **Vanes on an afterburner.** Fitted with an afterburner, the vectored-thrust vanes hinge out on the collar, past its lip and behind its petals, rather than at the bare nozzle.
- **Plating over tanks.** Where the boosters strap tanks onto a side (the RV’s `podSeat: 'in'`: twin boosters, the ion drive, the portal injectors), that side’s plates or ablative tiles stop above the straps, a little gap between. They have a `plateFloor`, and a key of their own in the seat cache, so the shorter plates settle again.
  - **Why not the tanks over the plates:** tanks and plates each seat on the hull on their own (`moduleSeat.js`). Standing the tanks off by the plates’ thickness still left them through the plates’ lower edge where the hull curves, so the stacking couldn’t be trusted.
  - **A trap for the next person:** a seat’s `embed` is how far out from the hull the part’s facing side stops, so a bigger one sits it further out.

### Built as a part is

- **The racing pipes:** each pipe built along its own curve, then mirrored as geometry (`pairOf`), so each side bends out from the hull.
- **The ion drive:** a pair of long engines at the booster stations, held on as the boosters are, with a blue grid at each mouth.
- **The vector vanes:** two arms off the cowling to a hinge pin, and the vane swinging aft of it.
- **The rest:**
  - a smaller RCS;
  - a lit fast-charge node on a mast;
  - a two-charge seismic dropper;
  - chrome that reads as chrome without an environment map.

The weapons’ builders moved to `moduleArms.js` and the shared shapes to `moduleShapes.js`, keeping `modules.js` under the size rule.

### Function

- **Each line fires from its own part.** `muzzlesFor(line)` gives a line’s own mouths: the secondary’s two pods, the six missile tubes, the two torpedo tubes, the dropper’s two charges, the crystal’s three shards. A line with no part of its own falls back to the guns’ barrels. Both scenes’ `fire()` use it.
- **Each part lights its own glow.** `fire(line)` lights only that line’s part.
- **Each nozzle burns its own part’s colour.** `nozzleColors` runs beside `nozzles`, and `shipExhaust.js` gives each nozzle its own. Twin boosters with racing pipes burn orange at the pipes and the boosters’ own colour at the boosters.

## Checks

- **`moduleMounts.test.js`:**
  - every ship and every garage hull has every station;
  - the cannon clears the rack;
  - the scanner is off the emitters, and the cargo and secondary are off the boosters;
  - the two chains, and that `chain` leaves the stations as measured.
- **`modules.test.js`’s “parts fitted together”:**
  - each line’s own mouths, and the guns as the fallback;
  - only the fired line lights;
  - a colour per nozzle;
  - the racing pipes are symmetric;
  - the ion drive is a pair clear of the belly’s weapons;
  - each vane sits behind its own collar;
  - the RV’s plating clears its tanks.
- **The browser probe** (a scratch harness on the dev server: every cross-slot pair, plus each part with the tiers; voxelised surfaces and insides):
  - **Before:** 101 clashing pairs over the four ships.
  - **After:** none on the X-wing, the Falcon or the cruiser. The RV keeps two touches: its wing crate meets the afterburner’s collar, or a vector vane, through the wing’s thin chord. Those are surface cells only, with none inside either part.
- **Close-ups** on each ship of the chained loadouts and the reworked parts:
  - the vanes on a collar;
  - the pipes with the boosters;
  - the ion drive with the cannon and the torpedoes;
  - the RCS, the fast-charge nodes, the seismic dropper;
  - the RV’s plating over its tanks;
  - the scanner dish.
  - **What they found:** the dish was a one-sided shell, a bare hoop from behind. It has a back and a feed at its focus now.

## Left

- The probe isn’t a committed script yet.
- Garage builds have their default stations from their sockets. Each wasn’t looked at part by part.
