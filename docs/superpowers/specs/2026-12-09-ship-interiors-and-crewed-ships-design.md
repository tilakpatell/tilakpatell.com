# Ship interiors, and two to a ship

## What was asked

The owner, 2026-12-09: “I want you to outline specs to make the interiors of all of the ships perfectly detailed and lighting is perfect. I also want you to allow a mechanic where people can share a ship and one can be rick and the other morty (same with other characters) where one can fly and the other can shoot and has a ui in first person and stuff. Make it super amazing and speced.” Spec first, then the build, in one session, merged.

Said by the owner: every ship’s interior, its detail and its light; two visitors in one ship, one flying and one shooting, each as one of the crew’s pair; a first-person UI for the one who shoots.
Assumed here: the ships are the four you fly on the universe map (the Falcon, the X-wing, Rick’s cruiser, the RV) and their cockpits as the map draws them in flight (V); the two visitors are online together (the site’s one room on the Nostr relays, `docs/stack/multiplayer-nostr.md`), with no server; phones stay on the Classic site (`docs/health/RULES.md`, “Device support”), so this is for desktops, laptops and supported tablets.

## What is there today

Measured on `main` at `99883512`.

**The cockpits.** Four, all built in code and drawn on WebGL (`src/components/cockpit/vehicles/`: `falcon.js` 773 lines, `xwing.js` 544, `cruiser.js` 879, `rv.js` 3,026 and its parts), first made for the intro’s launch and reused in flight by `src/components/universe/cabs.js` (the galaxy draws the 2017 game’s Falcon and X-wing cockpits for those two, `galaxy/cabs.js`). In flight they are an overlay before the bloom (`scene.js`’s `cabFrame`, `post.overlay`), with the stick, the yoke or the wheel following the ship (`seatControls.js`).

Their light is the intro’s, fixed, whatever the ship is doing:

| cockpit | its lights | what is wrong |
| --- | --- | --- |
| Falcon | hemisphere 0.35, a key 2.4 (shadowed on high), the panels’ point 0.9, the dome’s point 1.6, a cool rim 0.6 | the key is set from the suns outside, then overwritten by a fixed position on the next line (`falcon.js` 603–604), so it never comes from the suns you see |
| X-wing | hemisphere 0.7, a sun 2.6 (shadowed on high), the panels’ point 0.5 | Artoo is named in comments and never drawn; behind your head is empty |
| cruiser | hemisphere 1.9, a sun 1.6, a front fill 0.8, a green point off | the hemisphere floods it flat: 1.9 from every side, so no surface turns from the light |
| RV | hemisphere 0.4, a key 2.2, a bounce, the dash’s and the radio’s points, a moon, and its own HDR | the most worked of the four; lit for the desert road of the intro |

In flight none of it moves with the ship. The universe map lights its ships from the star where you are (`scene.js`’s `lights()`: `lightNow.key`, `key.color`, `key.intensity`, eased toward each new star), and nothing hands that to the cockpit: you can bank so the star sits on your left through the glass while the console is lit from the right, at the strength of the desert in the intro. The flight swaps in a RoomEnvironment probe where a cockpit brings none (`scene.js` `buildCab`), which `cockpit/cabin.js` was written to replace and is used only by the intro.

**Sharing a ship.** No second seat exists anywhere: the seats are `chase` and `cockpit`, and every browser flies a ship of its own. The nearest is the Falcon’s power, “Chewie on the quad guns” (`shipPowers.js` `quad`, `turretPick`): the AI on the turrets for twelve seconds. Online, everything a gunner would need already crosses the wire (`online/protocol.js`): a pilot’s pose ten times a second, each shot fired (for drawing), a hit on another pilot, the hunters after a pilot five times a second (`pack`) and a hit on one of them from someone else (`hhit`), believed when that someone has just fired and is near it (`hunterHitCounts`). The expansions (`online/expansions/`) carry anything else two pilots need to agree on, gated, rate-limited and tested ([their design](2026-12-03-multiplayer-expansions-design.md)).

## Success

- **Two to a ship.** From the party dialog’s Play tab, the flight menu or ⌘K, a pilot offers their gunner’s seat to a mate, or a mate asks to come aboard. Accepted, the gunner’s own ship goes into the pilot’s hold, and the gunner sits in the ship’s gun station, looking out in first person, aiming the turret with the mouse (a drag on a tablet, the right stick on a controller) and firing, while the pilot flies. Each is one of the crew’s pair: Rick flies and Morty shoots, Han and Chewie, Luke and Artoo, Walt and Jesse.
- **It feels like one ship.** The gunner’s view rides the pilot’s ship smoothly at any speed (no stutter on each pose), the pilot sees the turret turn and fire where the gunner aims, and the gunner’s hits land on the pilot’s hunters and on other pilots as anyone’s do.
- **Nothing can be forged.** A stranger can’t seat themselves, fly a ship that isn’t theirs, or hit harder from a turret than from a gun.
- **Every interior is a place.** Each cockpit and each gun station is lit by the star you can see through its glass, in its colour and at its strength, with its own lamps as the practical lights, red when the shields are low; its shapes are detailed at every distance a seated eye reaches.

## The design: interiors

### A1. The cabin rig: one light, from the light you see

`src/components/cockpit/rig.js` (pure, tested) and `rigLights.js` (three) make every interior’s light from four parts, in this order of importance:

1. **The key** is the star outside. In flight it is the map’s key, turned into the ship’s frame (the inverse of the ship’s orientation), in the map key’s colour, at its strength times the glass’s share of it (`glassShare(dir, look)`: how much of the cabin’s window faces that way, so a sun behind the hull lights the cabin only through what glass there is; a cabin with no glass that way takes a floor of it, the light round the frame). In the intro it is the scene’s own sun, as now (fixing the Falcon’s overwritten key). It casts the shadows, on high.
2. **The fill** is the map’s fill light the same way, much fainter, and the cabin probe (`cabin.js`’s `cabinEnvironment`) made for each cockpit in flight from its own look (its paint, its glass, its consoles), tinted by the region’s sky colour once on building. The RoomEnvironment fallback goes.
3. **The practicals** are the lamps that are really there: the dome, the panels’ glow, the screens, each a point light at its fixture. A tier lights only so many (`PRACTICALS`: low 1, mid 2, high 4, ultra 4); the rest are emissive and in the probe.
4. **The states**: the shields low (under 35: the existing alarm) pulse the practicals to a red alert at 1.2 Hz, the boost pushes the engines’ colour up from the floor, a hit flickers them for 0.18 s, and the jump floods the cabin blue (as the intro does).

The exposure follows the key: as the star swings into the glass, the seat’s exposure eases down (`adapt(seen, was, dt)`, a first-order ease with a floor and a ceiling), so the console doesn’t burn to white and the dark side isn’t black. Each vehicle’s build returns its rig’s handles (`rig: { key, fill, hemi, practicals, alarm }`) beside `eye` and `update`, and `cabFrame` drives it from the map’s lights each frame; a vehicle that returns none is lit as now.

The numbers are each ship’s look, in `rig.js`’s `LOOKS`: the key’s floor, the hemisphere’s share, the practicals’ colour temperature (the Falcon’s worn tungsten, 2,700 K; the X-wing’s cold cockpit, 6,500 K with amber instruments; the cruiser’s green-white alien tech; the RV’s warm incandescent dash), the alarm colour and how the exposure may move.

### A2. The detail, at every distance a seated eye reaches

An interior is looked at from one seat, so its detail is judged at three distances from the eye, each with its own rule:

- **Within an arm (under 0.8 m): the hands’ things.** The stick, the yoke, the levers, the switches under the hand: round where round (16 segments), creased edges (`lib/three/creased.js`), worn where held (lighter, rougher), every switch a toggle with a guard, every label a decal. These move: they follow `fly`.
- **The cabin (0.8 to 3 m): panels.** Inset panels with bevelled seams, bolts on a pitch, screens with a bezel and a glass sheen, conduit along the frame, cloth and leather on the seat. One draw a kind (`greebles.js`), merged where still.
- **Through the glass: the hull.** What of the ship you see from the seat (the Falcon’s mandibles, the X-wing’s nose and S-foils, the cruiser’s hood, the RV’s bonnet and wings) is the ship’s own model or a piece matched to it, lit by the same key as the cabin.

The gun stations (B5) are built to this from the start; the cockpits are audited against it in lanes after this one (“Left”).

### A3. Instruments that read the flight

The screens say what is happening: the shields, the speed, the hunters about you and where your gunner is aiming. A screen is a small canvas texture redrawn at most ten times a second from the flight’s numbers (the same ones the HUD reads), and only while its cockpit is drawn. The gun stations’ sight screens (B6) are the first.

### A4. What it may cost

The rig adds no light the cockpits don’t already have (it moves and colours them, and a tier caps the points); the probe replaces the RoomEnvironment one for one. A gun station draws within the cockpit it stands in for: under 150 draws and 150,000 triangles on high, counted with `renderer.info` and written in the lane’s evidence.

## The design: two to a ship

### B1. The pairs

| ship | the pilot | the gunner | the gun station |
| --- | --- | --- | --- |
| the space cruiser | Rick | Morty | the passenger seat, its gun sight folding down from the dash, a pair of grips, a belly turret below |
| the Millennium Falcon | Han | Chewie | the dorsal quad-laser well: a round seat on a turning ring, a curved window ribbed with frame, two grips, the sight screen on its arm, the four barrels over your head |
| the X-wing | Luke | Artoo | the astromech socket behind the pilot: Artoo’s dome scope, the view in Artoo’s red-and-blue readout, a dorsal turret the droid slews (the site’s own: an X-wing has none in the films) |
| the RV | Walt | Jesse | the roof hatch: Jesse up through the vent on a cooler, a cannon on a ring mount bolted to the roof rails, the roof and the wings round you |

The pilot is the ship’s first; the gunner is its second (`crewIds.js`’s order, `footFigures.js`’s `PARTY`). A garage build’s pilot keeps their crew’s pair. Who you are says so: “You’re Morty, on Rick’s guns”.

### B2. Taking a seat: the crew pack

The agreement is an expansion (`online/expansions/crew/`: `rules.js` pure and tested, `index.js`, `Panel.jsx`), scope `mates` (a party mate or an ally), so it rides the link’s gates and no file outside the folder but the registry names it.

The wire (every message a pack’s `x-crew`, ids and numbers only):

- `offer { n, to, k }`: the pilot offers `to` the gunner’s seat in ship kind `k`; `n` is the seating’s id, a random number.
- `ask { n, to }`: a mate asks the pilot `to` to come aboard.
- `yes { n }` / `no { n }`: the answer, from whoever was asked.
- `seat { n, g, k, j }`: the pilot’s beacon, every two seconds while crewed and at once on any change: who the gunner is (`g`), the ship (`k`), and whether the ship is in a jump (`j`).
- `aim { n, y, p, f }`: the gunner’s aim in the ship’s frame (yaw and pitch, hundredths of a radian) and whether the trigger is held, four times a second while it changes and once a second while it doesn’t.
- `bye { n }`: either leaves.

The rules: one seat to a ship and one seat a gunner; only the pilot seats anyone (a `seat` naming you from anyone but the pilot you said yes to is ignored); an offer or ask lapses after twenty seconds; a seating is off when either is gone, or quiet for eight seconds, or no longer a mate, or the pilot leaves the flight (lands, docks, goes to another page). The rate is `[5, 10]`, inside the room’s `x` of `[6, 12]`.

The view: `call` for an offer or an ask (“Alpha offers you Morty’s seat in the cruiser · Take it · No”), `chip` (“Gunner: Bravo”, “On Alpha’s guns”), `labels` over both (“Pilot”, “Gunner”), and `seat` (`{ role, n, pilot, gunner, kind, aim, jump }`) for the scene.

### B3. Riding: the gunner’s ship is the pilot’s

While seated, the gunner’s scene does not fly a ship of its own. Its ship is the pilot’s, taken from the pilot’s poses through `src/lib/flight/ride.js` (pure, tested, proved):

- **Smooth through each pose.** `ride.at(snaps, now)` draws the ship a little in the past, as `sample` does, but between two poses along a cubic Hermite curve whose ends match both poses and the velocity each says (its heading, pitch, speed and climb), so the path and its speed are continuous across every pose: no kink ten times a second for a camera you look out of. The orientation is slerped, as now.
- **A delay fitted to the network.** `ride.delay(gaps)` is the mean gap between poses plus twice its spread, held between 110 and 320 ms, so a steady link rides close and a jittery one doesn’t run dry.
- **Ahead, briefly; a jump, at once.** Past the newest pose it carries on along the curve’s last velocity for at most 250 ms, then holds. A pose further from the guess than a jump’s step (`SNAP`) is a jump or a teleport: the view cuts under the seat swap’s blink rather than flying through space.
- **The camera eases on top.** The turret camera follows the ridden pose through a critically damped spring at a time constant of 40 ms (`ride.follow`), so a pose late by a frame never jerks the view.

The gunner’s client sends its pose as the ridden pose with the hidden flag set, so nobody draws two ships in one place, and the guards that ask where a shooter was (`hitCounts`, `hunterHitCounts`) find them in the ship they fire from. Its own hunters are stood down (no ship of its own to be after), and its own ship waits in the pilot’s hold: on leaving it comes out beside the pilot’s, at the pilot’s speed.

### B4. The turret

`src/lib/flight/turret.js` (pure, tested, proved) is a turret’s whole law:

- **Its arc.** Each station has a mount (`MOUNTS`): where it sits on the ship, the yaw it turns through (the Falcon’s well and the cruiser’s belly turret all the way round; the RV’s ring 300°, not back through its exhaust stacks; Artoo’s dome all round), and the pitch it reaches. The aim wanted is clamped into the arc (`clampAim`); a wanted aim outside it holds at the edge, and the sight says “Blocked” (the ship’s own hull is there).
- **Its slew.** It turns toward the aim wanted at no more than its slew (`stepAim`: at most `slew × dt` radians a frame, shortest way round where it turns all the way), so a flick of the mouse swings the guns as heavy guns swing.
- **Its heat.** Each shot adds heat, it cools at a rate, and at the top it locks until it falls under the vent mark (`stepHeat`: a latch, so it can’t chatter at the line).
- **Its lead.** The lead pip is `targeting.js`’s `intercept`, from the muzzle, with the bolt’s speed and the ship’s velocity added; a shot within the assist cone bends onto it as the pilot’s guns do (`assist`).
- **Its punch.** A gunner’s bolt is the crew’s turret weapon from the arsenal (`shotLooks.js`’s `powerShot` for the Falcon’s quad lasers, the cruiser’s laser, the RV’s rounds, Artoo’s ion bolts), at the damage the wire already allows (`DAMAGE`); never more than `DAMAGE_MAX`.

### B5. The gun stations

`src/components/cockpit/stations/` builds the four, one file each, with the vehicles’ shape (`build(opts) → { inside, eye, rig, update, dispose }`), lit by the cabin rig (A1) and detailed by A2. Each turns with the turret: what turns (the Falcon’s whole well, Artoo’s dome, the RV’s ring) is a group the update sets from the aim, and the eye turns with it, so you sit in the guns rather than look past them. What of the hull is seen through the window is built to match the ship. The station is drawn as the cockpit is (`post.overlay` before the bloom), and it is the gunner’s only view: there is no chase seat for a gunner.

### B6. The gunner’s first-person UI

`src/components/universe/ride/GunnerHud.jsx`, the flight HUD’s kit (`runtime/hud/`), its numbers written through refs:

- The **sight** in the middle: the station’s own reticle (the Falcon’s square crosshair, the cruiser’s green ring, Artoo’s scope, the RV’s iron sight), red over a target in reach, grey where blocked.
- The **lead pip** and the **lock bracket** on the gunner’s target, with its hull.
- The **heat**, an arc round the sight, amber then red, “Venting” while locked.
- The **arc**, a band at the foot: where the turret points round the ship, and the blocked part shaded.
- The **ship**: its shields and the pilot’s callsign and face (“Rick · Alpha”), and the warning when something closes from behind.
- **Hits and kills**: a hit marker, and the feed’s line for a kill.
- The **way out**: “Esc Leave the seat” as the HUD’s one way out.

Inputs: the mouse aims (pointer lock while seated), the left button or F fires, the right button or Z holds a closer sight (a narrower lens), T picks the target nearest the sight, Esc leaves; on a tablet, a drag aims and the kit’s TouchButton fires; on a controller, the right stick aims and the right trigger fires.

### B7. The pilot’s side

The pilot flies as ever, and sees: the gunner’s callsign and face on the HUD (“Gunner: Morty · Bravo”), the turret turning on the ship’s model where the gunner aims (from `aim`), the gunner’s shots from it (they arrive as anyone’s shots do), and the gunner’s target bracketed in the gunner’s colour. With a gunner aboard the Falcon’s quad-gun power is the gunner: it isn’t offered.

### B8. A fight

Hunters are the pilot’s, as now; the gunner sees them as any pilot near sees them (the pilot’s `pack`), and a hit on one goes to the pilot as `hhit`, believed by the existing guard (the gunner has just fired, and the ship they fire from is near it). A hit on another pilot is the gunner’s `hit`, judged by the victim as any. Shields are the ship’s: the pilot’s. When the ship goes down, the seating ends: both come back as each does now, the gunner in their own ship.

### B9. The edges

- **The jump.** The pilot’s `seat { j: 1 }` plays the jump’s tunnel on the gunner’s screen, and the ride snaps to the far side when the first pose there comes.
- **Landing, docking, another page.** The pilot leaving the flight ends the seating, with a line (“Rick has put down: you’re back in your ship”).
- **Too far apart.** An offer or an ask is only taken within 2,000 units (the ships see each other); further, the call says “Fly to them first”, with the roster’s Fly to.
- **An older build.** It has no handler for `x-crew` and hears nothing.

### B10. Trust

No server, so no one is trusted, and nothing new is: the gunner’s ship is the pilot’s pose (which the pilot signs), the gunner’s hits pass the guards every hit passes, and the pack’s gates keep anyone but the pilot from seating anyone. A gunner can’t move the ship; a pilot can’t fire for the gunner; neither can do more damage than a gun.

## The maths, proved

`proofs/Proofs/Crew.lean`, the rules as `ride.js` and `turret.js` state them, their constants as variables:

- the Hermite segment starts and ends at its two poses, and its velocity at each end is the velocity each pose says (`hermite_ends`, `hermite_vel_ends`);
- the fitted delay lies between its floor and its ceiling (`delay_bounds`);
- the aim clamped lies in the arc, and an aim already in it is left alone (`clamp_in_arc`, `clamp_id`);
- a slew step moves the aim no more than `slew × dt` and never past the aim wanted (`slew_le`, `slew_no_overshoot`);
- the heat stays in [0, 1] and the lock only opens under the vent mark (`heat_bounds`, `vent_latch`);
- the exposure’s adaptation stays between its floor and ceiling and moves no more than its rate allows (`adapt_bounds`).

## The files

| file | what |
| --- | --- |
| `src/lib/flight/ride.js` (+ test) | the ridden pose: Hermite between poses, the fitted delay, the snap, the camera’s spring |
| `src/lib/flight/turret.js` (+ test) | the mounts, the arc, the slew, the heat |
| `src/components/universe/online/expansions/crew/` | the crew pack: `rules.js` (+ test, + a sim test of two links), `index.js`, `Panel.jsx`; a line in `registry.js` |
| `src/components/universe/ride/` | the scene’s side: `rideRules.js` (+ test: what a seated client steps and skips), `ride.js` (the controller `scene.js` calls), `GunnerHud.jsx` (+ test), `ride.css` |
| `src/components/cockpit/stations/` | the four gun stations, their `index.js` |
| `src/components/cockpit/rig.js` (+ test), `rigLights.js` | the cabin rig |
| `src/components/cockpit/vehicles/*.js` | each returns its rig’s handles; the Falcon’s key bug |
| `src/components/universe/scene.js` | the hooks: the seated client’s step, its camera, the station overlay, the rig driven in `cabFrame` |
| `proofs/Proofs/Crew.lean` | the maths |

`scene.js` is shared and busy: the hooks are a handful of calls into `ride/ride.js`, which holds the rest.

## Tested and checked

- Pure and tested beside each file: `ride.js` (the ends, the continuity, the delay, the snap, a run at 4,000 units a second with jittered arrivals, no step in the camera’s path past a bound), `turret.js` (every mount’s arc, the slew, the latch), the crew pack (the offer, the ask, the seating, each lie turned away: a `seat` from someone else, an `aim` from someone not seated, a `yes` to an offer never made; two links on one bus playing a seating through), `rideRules.js`, `rig.js` (the key into the ship’s frame, the glass’s share, the tiers’ caps, the alarm), `GunnerHud.jsx`.
- Proved: `proofs/Proofs/Crew.lean`, `lake build` clean.
- In a browser: the four stations shot from the seat (`scripts/crew-shots.mjs`), and the cockpits before and after the rig; two browsers seated on the real relays by hand, as `scripts/online-check.mjs` does for the party.
- On a supported tablet: drag to aim and the fire button, by the owner.

## Not in scope

- More than one gunner, or a gunner and a co-pilot: one seat a ship.
- Swapping seats mid-flight: leave and offer again.
- The pair on foot together (the gunner walking as the second of the crew when the pilot lands): the seating ends at a landing, for now.
- The galaxy’s ships (the Star Wars galaxy page): the map’s four first; the galaxy shares `cabFrame`’s shape and can take the stations after.
- The cockpits’ full detail pass (A2 on each cockpit): a lane each, after this one, its audit in the hand-off.

## The owner’s questions

1. Should a gunner also be able to take the controls when the pilot hands them over (a swap)? Left out here.
2. The X-wing’s dorsal turret is the site’s own invention, so Artoo has guns to aim. Keep it, or make Artoo’s seat the torpedoes’ guidance instead?

Decided in the second pass, the owner having left them to it: (1) yes, either asks and the other agrees (C, or the crew card); the one who takes the controls flies their own ship on from where this one is, and the one who gave them up rides it on its guns (the crew pack’s `swap` and `hand`). (2) Artoo keeps his dome guns: a seat with nothing to aim between torpedo runs would leave the gunner idle, and the torpedoes stay the pilot’s.
