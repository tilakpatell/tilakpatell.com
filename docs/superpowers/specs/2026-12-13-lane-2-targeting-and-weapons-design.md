# Targeting and weapons play: the flight core’s lane 2

The owner, 2026-10-24: “revamp the ship targeting and weapons system to make it more robust and better along with the enemy ships and bounty system”; and 2026-12-13, of flying: keep going, in depth. The flight core’s spec (`2026-10-24-one-flight-combat-core-design.md`, “The four lanes”) set lane 2 out as targets, ordnance, feedback, guns and input. Lane 1 (one core, one HUD) landed as #1242; lane 2 was never started. This is lane 2’s design, in nine slices, each its own pull request.

Short names: US is `src/components/universe/scene.js`, GS `src/components/galaxy/scene.js`, F/ `src/lib/combat/flight/`, K/ `src/runtime/hud/flight/`. Line numbers are at `9f984c5a`.

## What is wrong or missing today

Read on both maps, with the audit (`docs/research/2026-10-24-ship-combat-audit.md`) and the flight core’s evidence (`evidence/flight-core/README.md`):

- **The lead is a frame behind, and the shot two.** On both maps `fly()` fires (US:5104, GS:1979) and nudges the nose (US:5090, GS:1968) from the last frame’s lead, then `sight.update` (US:5268, GS:2126) computes this frame’s from where the hunters were; only then does `adventure()` step them (US:6539 → :4425; GS:2708 → :2219, the war :2240). The bracket is drawn after the step, so the pip leads where a hunter was. `HANDOFF-universe.md`, “What the map draws is what its gameplay computes”.
- **No side on a target.** Every lock candidate has a `kind` (US’s list :5261, GS’s :2108-2118), none a `side`; sides live only on the collision bodies (`npcs.js:243`, `skirmishes.js:167`, `traffic.js:741`, `pilots.js:599`, `hunters.js:281`, `warfront.js:662`). Friends are kept out at the source (`npcRules.js:449`, `pilots.js:612`, `hunterRules.js:1463`), so there is no friend-or-foe to show, and the auto pick’s score (`targeting.js:235`) knows only the angle, the distance and the threat. The galaxy’s radar draws a hunter chasing another pilot as hostile (GS:2344-2361).
- **A thin card.** `{name, dist, tough, hp}` (`K/frame.js:176-184`); “on you” is known (`threat`) but only drives the off-screen arrows (`K/frame.js:200`). The card says “T next / Q back” on a touch screen too (`K/FlightHud.jsx:292`, `:299`).
- **Ordnance homes the instant it fires.** The heavy line takes `targetId: state.lockTarget?.id` at the press (US:2973, GS:1182) and steers onto it after 0.12 s (`F/roundRules.js:28-39`): no acquire time, no tone, no break-lock.
- **A missile on you is a line of text, or nothing.** Hunters’ missiles (`hunterRules.js:144`, `:1201`, `:1246-1263`) send a `missile` event; US says “Missile inbound” at most once in 4 s (:4046), with no sound, no mark and no direction; GS has no `missile` branch at all (:2150-2161), and its laser branch is a bare `hurt()`, without the hull’s mark, the shake, the ion slow or the record of who hit you that US gives (:4031-4044). (The flight core spec put “the galaxy’s missile warning” in lane 3; its HUD part is this lane’s, so it moves here, slice 6, and lane 3 does not repeat it.)
- **No countermeasures** anywhere (`state.flare` is the lens’s glare).
- **No hit direction.** US marks the hull where a hit came from (`struckOn`, :3713) and nothing on the HUD; GS’s `hurt()` (:1399) takes no source; the war’s hits arrive as a number (GS:2241).
- **Kill marks missing** for a pilot downed (US:3996), traffic (US:3161), capital and siege kills; GS’s kill mark is not in the busy-frame list (:2754), so it can hang on a resting map.
- **One cooldown for three lines** (`weapons.js:88`, `:127-135`): switching lines inherits the last line’s wait. GS shares one barrel counter across lines (:1171).
- **A unique part after a skill reset** (the audit’s one confirmed lane-2 bug): the line fires stock (`weapons.js:47-52`), but the part stays fitted, so the model keeps its launcher, the stock round leaves its mouths (`modules.js:687-690`), and the hangar still prices and names the unique (`outfit.js:259-280`).
- **Input.** No target button on touch (`UniverseMap.jsx:360`, `GalaxyView.jsx:215`); a tap picks. The pad flies, fires and cycles (LB, RB) on both maps since lane F1’s rounds; it has no free button left.
- **“deflectors”**: the guide’s Pickups line (`components/guide/pages.js:201`), where the HUD says Shields.

## Decided

With the coordinator, 2026-12-13; the owner may revisit any of them.

- **Dumb-fire.** Without a full missile lock the heavy line flies straight, as in Squadrons and Ace Combat; today it homes at once. One constant (`ORDNANCE.dumb`), so the change is one line to undo.
- **Acquire times** short enough that the heavy line stays useful against hunters: concussion missiles 0.6 to 1.0 s, torpedoes 1.2 to 1.5 s; a capital part locks at the short end.
- **Friends** are lockable by hand, to read their card (an ally, an escort); never auto-picked, never assisted onto, never what “what’s on you” picks. What a shot at a friend does is unchanged (lane 4’s judge).
- **Bounty on the card**: “Wanted” only where today’s data already marks a target as the law’s; no slot otherwise until lane 4.
- **A unique part after a reset stays fitted, dormant**: the stock shot from the stock mouths, the hangar saying “needs its skill”, no running cost while dormant, its sale and refund values as they were.
- **The pad’s “what’s on you”**: RB held about 0.35 s; a tap still cycles, on its release.

**Open, the owner’s: countermeasures.** (a) A free charge on a recharge (three, 20 s each), or (b) an aid good in the hold, bought and used like a shield cell (`market/aids.js`). And their input: keys a new key (C, if free); the pad has no free button (a long press of the d-pad’s down, or L3 and R3 as an aids wheel); touch a grid button. Slice 9 waits on the answer.

## The slices

Each is a pull request in this order, both maps through F/ and K/, keys, pad and touch level, pure tests first, its browser check, pictures, docs in the same commits and the five checks, with its frame time against `main`’s on the same machine. No slice adds a save key or wire code; one that must will say so first.

### 1. This spec

### 2. The lead on this frame, and “deflectors”

`F/sight.js`’s update takes each candidate where it will be after this frame’s fight steps: `at + vel × (n × each)`, the frame’s count of steps and each one’s length as the scene steps the fight (`fightSteps`), not one `dt`. The pip, the shot (`fire`) and the nose’s nudge then lead the hunter’s post-step place. The loop is not reordered. Tests: the pip against the hunter’s real post-step position from `hunterRules`’ own step, within a stated tolerance, at 60 fps and at the 15 fps catch-up (`sight.fixes.test.js`). The guide says shields, with a guard test that it never says deflectors. Cost: a multiply-add a candidate.

### 3. Targets: a side on every target

Every candidate carries `side` (`foe`, `friend`, `neutral`), taken where the bodies already decide it: a hunter by its pack against the crew’s side, a war target by its team, a pilot by ally and block, an NPC and a skirmish as their bodies have it. `F/targeting.js`’s score prefers what is on you and never auto-picks a friend; the assist never bends onto one. The lock bracket and the radar differ by side in shape as well as colour (a friend’s bracket cornered, not whole; a radar glyph of its own), tokens only. The card adds hull as a share, the side, “on you”, shields only where a target has them, and “Wanted” where the law’s data marks it. Tests: `targeting.test.js`, `K/frame.test.js`, `K/flightHud.test.js`. Check: a hunter and an ally in view, the auto pick never on the ally, the card saying “on you”; a picture of each side on both maps.

### 4. Input: a target button, the pad’s hold, the card’s hints

A touch Target button, 44 px or more: a tap the next target, held what’s on you. Clear of the slide rocker at Strafe and of the speed’s readout at Set it, at 1024 × 768 and 744 × 1133 and in the galaxy. RB held about 0.35 s picks what’s on you, a tap cycling on release (a test of the hold against the tap). The card’s hints by the last-used input: the keys’ T and Q, the pad’s LB and RB, none by touch. Check: `touch-flight-check.mjs` gains a Target leg at both sizes and in the galaxy.

### 5. A missile lock

A pure state machine in `F/ordnance.js`: acquiring while the target is inside a cone narrower than the gun lock, for the weapon’s acquire time; then locked, held through a grace, broken when the target leaves the cone past the grace or dies. The heavy line homes only on a full lock; otherwise it flies straight (`ORDNANCE.dumb`). The bracket’s ring fills as it acquires, readable without motion when motion is reduced (a stepped fill). A rising tone, then a held one, through the volume and mute settings as every sound is. Tests: `ordnance.test.js` (acquire, hold, break, re-lock, a dead target, dumb-fire). Check: the nose held on a hunter, the ring fills, a torpedo fired lands on it at Mk I; swung off, the lock breaks and a round fired flies straight.

### 6. A missile on you

A kit part: MISSILE, an arrow toward the nearest missile on you, and a warning tone, read from `hunterRules`’ live missiles (a handful). The galaxy gains its `missile` branch, and its laser branch comes level with the map’s: the hull’s mark, the shake (off when motion is reduced), the ion slow and who hit you. That makes the galaxy a little harder; the pull request says so, with a before and after. Tests: `K/frame.test.js`, a `hunterRules` event test. Check: a missile boat fires, the warning and its arrow show, and clear when the missile dies.

### 7. Where a hit came from, and the kill marks

An arc round the reticle toward a hit’s source, from the ship’s own frame (US has the source; GS’s `hurt()` takes it; the war’s hits carry their shooter). A kill mark for a pilot, traffic, a capital ship and the siege; GS’s kill mark in the busy-frame list. Tests: `K/frame.test.js` (the arc’s angle). Check: a hunter hits from the left and the arc is on the left. Cost: one transform a hit.

### 8. Guns: a clock per line, and the unique part after a reset

The armory keeps a clock per line, so switching lines doesn’t inherit the wait; GS’s barrel counter goes per line. The unique part after a reset, as decided: dormant. Tests: `weapons.test.js` (a switch fires at once), the outfit’s (dormant: no running cost, values unchanged, the model’s stock mouths). Check: the probe fires the blaster, switches and fires the heavy line at once.

### 9. Countermeasures

Waits on the owner’s call above. Pure in F/: a decoy that missiles inside its cone prefer to you; a kit part for the charges; the input as decided.

## Tested and checked

Each slice’s pure tests sit beside their files in F/ and K/; the guards (the guide’s word, the side’s shape, the hold against the tap) are tests. The browser checks are the flight core’s probes, extended, and `scripts/touch-flight-check.mjs` where input changes. Nothing a frame allocates beyond the flight core’s budget (`track` plus 1 KB).

## Not in this lane

- Lane 3: enemy shields and hull, the ship table, the dogfight brain, hunters dodging, the difficulty curve. The card shows shields only where a target already has them.
- Lane 4: the judge of crime and side, bounties and contracts. “Wanted” on the card reads today’s data only.
- Wire: other pilots don’t see your lock, your countermeasures or your hit marks; that would be its own change, named when it comes.
- New save keys: none; countermeasures as an aid good would ride the hold’s save.
