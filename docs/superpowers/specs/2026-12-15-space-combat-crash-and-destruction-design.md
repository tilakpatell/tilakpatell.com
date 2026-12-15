# Space combat: crashes and destruction

2026-12-15. The owner, through the orchestrator: “For combat make sure that different aspects has crash physics and destruction high quality physics” and “so like parts that needs hitboxes and meshy should be asked”. This is a piece of [the space combat design](2026-12-15-space-combat-design.md) (its §4.5 gives every ship a hull and parts; this says what happens when ships meet and when they come apart), shared with every lane as [the damage contract](../landed/universe/2026-12-15-being-shot-changes-how-your-ship-flies.md) is.

## What is there today

- **A ram is a rule, not a body.** `src/lib/combat/contact.js` is the law of a glance and a ram between your ship and a small one: a closing speed under `CONTACT.soft` is a glance, over it a ram that costs shields by the other’s size and the speed, slows you, and knocks the other off its line. A big ship is a solid you bump or crash on as a planet (`ship.js`’s step, `lib/combat/keepOut.js`); a rock is `rockHits.js`. Nothing spins, nothing scrapes along a hull, and a ram reaches no system.
- **A kill is one blast.** `src/lib/three/explosions.js`: a fireball for 1.4 s, 24 instanced shards that fly out and fade, a ring for anything bigger than a fighter. The ship is there and then it is not. The shards hit nothing.
- **What can be built on.** `src/lib/physics/` is the site’s one physics (Rapier bodies, colliders modelled in the GLBs by name: `docs/assets/colliders.md`), with `breaks.js` (a thing breaking into pieces) and `blast.js` (a burst’s push). `src/lib/combat/hulls.js` gives a hull, a contact depth and a normal. `shipDamage.js` gives four systems.

## 1. Crashes

One pure rule, `src/lib/combat/flight/impact.js`, in place of the numbers a scene adds up:

- **An impact has an energy.** From the two masses (`src/data/hulls.js`’s `massOf`), the closing speed along the contact’s normal and how square it was: `energy = ½ · reduced mass · closing²`, and `square` = the cosine between the closing way and the normal. A fighter into a fighter, a fighter into a freighter and a fighter into a Star Destroyer are the same sum with different masses; a capital ship does not notice a fighter and a fighter does not survive one.
- **Glancing or square.** Under a `square` of about a half it is a **scrape**: both ships keep most of their way, are spun by the contact’s lever arm (the contact point off the middle, across the normal: a yaw and a roll rate added, `spin`), shed sparks along the line they dragged, and each takes the energy’s small share on the **system the contact point faces** (`shipDamage.js`’s `partFacing`, the same four names). Over it, a **square hit**: the energy’s whole share by mass, the lighter ship thrown back along the normal, and over a part’s breaking energy that part breaks (§2).
- **Shields do not stop mass.** A crash goes through to the systems at once, shields or no (they take a share off the energy, not the whole of it), so ramming is never free and never a trick.
- **The same for every pair**: you and a hunter, a hunter and a hunter, a ship and a rock, a ship and debris (§2’s pieces), a ship and a capital ship’s hull and parts (met on its real hull by `hulls.js`’s `hullContact`, never a ball, the turret or dome it struck taking the damage through `src/lib/capital/systems.js`).
- **Held by**: `impact.test.js` (momentum kept in every pair of masses; a scrape never costs more than a square hit of the same closing speed; nothing gains speed from a crash); the bot counts crashes a fight and what each cost.

## 2. Destruction

A ship comes apart by its parts. Pure rules in `src/lib/combat/flight/breakup.js`; the bodies are `src/lib/physics/`’s:

- **What breaks, and when.** Each part of a ship (the ship-parts lane’s table: its hit shape, its **break root**, its mass share) has a breaking energy. A wing, panel or foil breaks off at its root when its system is out and it is hit again, or when a crash puts more than that energy through it; an engine bell blows out when the engines reach nought; the hull breaks in two at its **seam** (one a ship, in the table) when the last of its hull goes with more than a killing blow’s energy to spare, and otherwise dies whole and burning.
- **What a piece is.** A rigid body with the part’s own collider, the ship’s velocity at the break plus the blast’s push from where it was hit (`blast.js`), spinning by the lever arm. It **hits things**: it is a body in the same crash rule (§1), so flying through a wreck costs, and a piece that strikes a ship scrapes or holes it. It burns and trails lit smoke (the engines lane’s volumes) for a while, then cools and stays as a wreck until the fight ends or the budget needs it back.
- **The ship that lost a part flies without it.** A fighter with a wing gone rolls toward the missing side and turns at `FLOOR.turn` (the wings’ health is nought and stays there: it is not mended in flight); with a bell gone it has that share less thrust. It can still be flown, and shot down.
- **Capital ships** lose turrets, shield domes and plating sections the same way, each a part of `systems.js` with its scar; when a system goes out a chain of secondary blasts walks along the hull from it (a seeded line of points on the hull, each a lit blast and a push), and the ship breaks at its seams only when it is beaten.
- **Budgets.** `src/lib/physics/breaks.js` already says how a break is split and is used as it is: the few pieces big enough to matter are bodies (`splitBreak`: at most 8 a break and 64 live, a body asleep two seconds becoming a still instance and freeing its slot) and the rest is a burst on the GPU; a ship’s named parts are its big pieces. A weaker tier gets fewer and bigger pieces of the same break, never a sprite. Physics steps on the fight’s fixed step, so two pilots’ own wrecks agree with what each saw. A piece is its owner’s (the pilot whose shot or crash made it) and is drawn for the other as debris that harms nobody else, so nothing new is trusted over the wire.
- **Held by**: `breakup.test.js` (a part breaks once; the pieces’ momentum is the ship’s plus the blast’s; the mass shares add to one); `scripts/combat-shots.mjs` gains a break and a crash to shoot on real hardware; frame times with a full pool.

## 3. What is asked of whom

| lane | it gives | it calls |
| --- | --- | --- |
| ship parts | for every part: its hit shape, its break root (a point and a hinge line), its mass share; for every ship: its seam | nothing |
| models (through the orchestrator) | the geometry a break exposes, none of which exists: a snapped wing’s torn inside, a ruptured bell, a hull’s broken cross-section, burnt debris chunks, a capital turret’s wreck; named a line each as they are needed. No ship’s model is changed: a broken piece is an addition shown at the break | nothing |
| engines | lit smoke and fire that take the sun, on a piece as on a ship | `struck.damage()`, a piece’s `burning` |
| capital | its hull and parts as bodies for §1; a system’s knock-out as the start of §2’s chain | `impact`’s answer for a ram on its hull |
| space combat (this lane) | `impact.js`, `breakup.js`, their tests, the wiring in the two maps’ scenes, the bot’s crash and break counts | `src/lib/physics/`, `shipDamage.js`, the parts table |

## Order, and what is not in it

1. `impact.js` and its tests; your ship against a small one and a rock through it (replacing `contact.js`’s sums, its tests kept); the spin and the scrape.
2. A ram on a capital ship’s real hull.
3. `breakup.js` and its tests; a fighter’s kill as pieces from the parts’ boxes until the models’ torn pieces arrive, never a sprite.
4. Pieces as hazards; capital ships’ turrets, domes and plating; the chain of blasts.

Not in it: the ground, a walking figure’s hits, Battlefront (`bf2-web`).
