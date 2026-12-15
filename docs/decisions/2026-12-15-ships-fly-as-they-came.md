# Ships fly as they came: no parts, no garage builds

## Context

The hangar's Shipyard let a visitor bolt parts onto a ship in seven slots (boosters, thrusters, guns, shields, fins, a secondary and an ordnance rack), each drawn on the hull as a code-built module, against a power and mass budget with dormant unique weapons when the reactor ran short; and let them fly a seeded garage build, or a tune of modules on the crew's own ship, in place of the iconic hull. The owner, 2026-12-15: “get rid of ship mods as it over complicates things”, beside his standing word that the site be accurate and photoreal. A bolted-on booster or canard is no part of an X-wing, the Falcon, the cruiser or the RV as they are on screen.

## Decision

A ship flies as it came from its yard. The parts, the garage builds and the tunes are gone whole: their data, their models, their UI, their saves, their prices, their wire fields and their tests. The paint stays, the one thing the Shipyard changes. What changes how a ship flies is the crew's: the skill tree (its unique weapons arm their line as soon as the skill is taken) and the Systems tab's tiers, Mk I to V, which are progression tied to the economy and exploration range, not bolt-ons.

## Consequences

- A save that holds parts or a garage build loads cleanly: `tp-universe-loadout` reads as its paint alone, `tp-universe-hull`, `tp-universe-garage` and `tp-universe-tune` are no longer read. Parts and modules a wallet owns stay in its owned list, inert, and are not refunded.
- A peer on an older build still sends its parts (`o`) and garage build (`b`) in its hello: neither is read, and its ship is drawn as it came. The wire codes 4 to 6 (flak, missile rack, Mk II torpedoes) are retired and read as the blaster; 3, the ion burst, stays as the X-wing turret's.
- The merchants' offers name a paint job instead of a part.
- The exhaust has only each hull's own engines to draw, which the photoreal exhaust work builds on.

## Revisit when

The owner asks for a way to change a ship's performance again, or for the Systems tiers to go too.
