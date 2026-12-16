# The capital ship: the proof of each piece

The Star Destroyer fought from its stations (`src/runtime/imperial/capital/`, [its entry](../../../architecture/runtime.md)). One script makes every frame and checks every number: `node scripts/capital-check.mjs [--quality ultra|low] [--steps stations,helm,sortie,touch]`. It fails on a page error, a view that never loads, or a step whose numbers do not hold.

## Stations (2026-12-15)

What the check holds, in a browser, against the ship’s own state:

| step | must hold | measured at Low, software GL |
| --- | --- | --- |
| spawn at Command, Gunnery, Hangar | the eye at `spawnAt`’s spot, the player standing at that station | `0, −6.3` and `−0.8, 1.2` on the bridge, `0, −24` in the hangar |
| the helm taken at the command station | the player still on the bridge, at the station, the prompt “Leave the helm”; the keys steer and walk no step | held |
| the helm hard over, full throttle, 30 s | the turn builds, holds at `turnMax` and no further; the speed under 40% of full; the ship read back | 0.026 rad/s at 4 s, 0.0524 (3° a second) at 30 s, 79° round, 44 of 220 m/s |
| the TIE Advanced launched | the bay `launching`, then `flying`; the ship’s last order the officer’s | handed over at 192 m/s |
| the landing | the prompt only under the bay with the ship hove to; `landing`, then `docked` with the fighter back | held |
| the helm by touch, 1,180 × 820 | the stick and both engine buttons there, each 44 px or more; Ahead held 1.5 s opens the throttle past 0.3 | not yet run |

## The pictures, and what they must show

Taken on the owner’s desktop at 3,840 × 2,160, Ultra and Low, new only (these views did not exist before; the rooms they are entered from are unchanged):

`node scripts/desktop/proof.mjs script --ref claude/capital-stations --script scripts/capital-check.mjs --args "--quality ultra --size 3840x2160" --serve dev`

- **Helm, taken on the bridge:** the bridge as the deck lane draws it, the eye at the head of the command walk, the windows ahead, the prompt “Leave the helm”.
- **Helm, hard over:** the same after 79° of turn, the ship read back; once #2731 is in, the real bow beyond the glass and the sun and the world come round with the turn.
- **TIE Advanced, release and away:** the fighter’s panels and frames with their maps, the hull’s underside over it in its own shadow, lit by the bay’s lamp; then the fighter clear with the whole hull behind.
- **Landing:** the fighter under the bay, rising into it.

What a software frame cannot show, and was not judged here: the 8,192 px plating at full size (the software renderer’s memory), reflections and soft shadow edges as the chip filters them, the bloom’s reach at 4K, and any frame time.

## Gunnery (2026-12-15)

`node scripts/capital-check.mjs --steps battery`:

| step | must hold | measured at Low, software GL |
| --- | --- | --- |
| the battery taken | a starboard heavy gun manned, the galaxy’s line off the beam with its flagship first | `heavy-s1`; a Mon Calamari cruiser, two corvettes, a Nebulon, six fighters |
| Space held 9 s | the player’s `fire` order, a bolt each reload, heat on the gun | heat 18 of 100; 28 bolts in flight (the ship’s point-defence with them) |
| a target chosen at command, 14 s | the ship’s last order the officer’s `fire`, the target hurt | the cruiser hurt; all six fighters shot down by point-defence |

The pictures, on the desktop at 3,840 × 2,160, Ultra and Low, and what each must show:

- **Battery, sight:** the deck’s plating under the gun sharp at arm’s length, the cruiser’s own model on the beam with its maps, the lead’s ring ahead of it, the gauge readable.
- **Battery, firing:** the bolt a lit volume (a white core, green falling away with no edge), the plating round the muzzle lit green by it as it leaves.
- **The ship’s fire:** several bolts in flight at once, each lighting what it passes; a hit’s fireball with its light on the cruiser’s hull; a shield hit as a flash and ring on the shell, not a sprite.

Not judged in software: the bloom round a bolt’s core, the lights’ falloff on the plating, the fireball’s billows at size, any frame time. The battle’s frame-time chart is `proof.mjs frames`’ job on the desktop, relative while the owner’s model holds the card.

## Capital attacks (2026-12-15)

`node scripts/capital-check.mjs --steps attacks` orders each from the command station and looks from a battery’s seat:

| attack | must hold | measured at Low, software GL |
| --- | --- | --- |
| broadside | refused with no target; ordered, every heavy gun of the beam fires at once; refused again inside its cooldown | 3 heavy bolts in the first second |
| ion barrage | the ion guns fire; the target’s shields fall | shields to 58% within 2 s |
| tractor hold | the target is held | held |
| squadrons | six fighters out at the target | six; its shields gone 8 s on |
| orbital strike | refused with no ground target; marked and holding, fire falls | 4 bolts in 4 s |
| bridge knocked out | the broadside is refused, “Bridge out of action” | (run cut short by the software frame rate: held in the tests) |

The pictures, on the desktop at 3,840 × 2,160, Ultra and Low: **the broadside** (three heavy bolts abreast leaving the beam, the plating under them lit green), **the ion barrage** (the blue bolts, and their rings on the cruiser’s shield shell), **a fighter strike** (the six TIEs with their maps closing on the target, their fire and its hits), **the orbital strike** (bolts leaving under the keel).

## Systems and damage (2026-12-15)

`node scripts/capital-check.mjs --steps damage`, from a battery’s seat:

| step | must hold | measured at Low, software GL |
| --- | --- | --- |
| 14 s under the enemy’s line | their bolts have reached the shields | shields at 74% |
| shields and engines knocked out, a course ordered | the engines out, no turn and no way on | 0 rad/s, 0 m/s |
| 12 s on, the enemy gone | the crews have the engines back and the ship answers | engines at 31%, turning |

The pictures, on the desktop at 3,840 × 2,160, Ultra and Low: **under fire** (the enemy’s bolts arriving, a ripple where one meets the shields), **damage on the hull** (the drives burning, the marks cooling on the plating), **repaired**.

## The battle’s frame time

A full battle runs by itself from a battery’s seat (the enemy’s line of four and six fighters firing, the ship’s point-defence and, with a target, her batteries): `node scripts/desktop/proof.mjs frames --ref claude/capital-systems --routes "/deathstar/inside?ship=destroyer&view=battery" --levels ultra,high,mid,low --seconds 30`. Its numbers are relative while the owner’s model holds the card. Not yet taken. What bounds the cost, by construction: four instanced draws for every bolt in flight (192 heavy, 384 point-defence, 96 ion, 192 fighters’ at most), 4 lights on Low to 10 on Ultra whatever the count of bolts, three of the ship’s batteries and two of the enemy’s looked at a frame, and the hull’s shadow drawn again only when the ship has turned 0.002 rad.

## The outside angles, for the owner’s critique

`node scripts/capital-check.mjs --steps angles` shoots what the stations do from outside the ship, through `outside.js`’s second eye (`look`, in the ship’s frame; the station carries on as it was): the whole ship from the starboard bow, the starboard batteries from abeam, the tower and its deck close, down the deck from over the stern, the keel and the bay from below, the drives from astern, then the broadside and the ion barrage leaving the beam and the squadron leaving the bay. One run on the desktop at Ultra, 3,840 × 2,160: `node scripts/desktop/proof.mjs script --ref claude/capital-systems --script capital-check --serve none --args "--quality ultra --size 3840x2160 --steps angles" --evidence capital-ship --pr`. At Low in software the first six drew; the frames are steering only.

## Reference pictures of the other capital ships

`node scripts/capital-refs.mjs` shoots each capital kind’s own model alone in space at its true length, from nine angles (front, left, back, top, right, a three-quarter, and close passes down each flank and the back), for the guns made to sit on them: the pictures are what a generated gun is matched to. On the desktop: `node scripts/desktop/proof.mjs script --ref claude/capital-refs --script capital-refs --serve none --args "--quality ultra --size 2048x2048" --evidence capital-ship --pr`. At Low in software one kind (the corvette) drew from all nine.

## Where each capital ship’s own model has its guns (measured, no render)

`node scripts/capital-hardpoints.mjs` reads each capital kind’s file and gathers every part whose material names a gun into its separate pieces, each with its middle, its top and its size in the file’s own frame (`--json` for the table). On 2026-12-15:

| ship | what its model names | what that means for mounting |
| --- | --- | --- |
| Venator | `Turret_01`: eight pieces, four a side, 13.2 × 7.1 × 15.3 of its units each (311 vertices: a whole turret, not a bare drum), at x ±70 to ±81, y 39 to 53, z −29, −107, −187, −267; and `HangerGunBase_02`: 29 pieces under the hull | its eight heavy turrets are already modelled: a mount at each, and no second gun added on top; the bases under the hull are to be looked at in the pictures |
| Lucrehulk | `CannonA`: eighteen pieces round the ring’s rim, about 45 × 17 × 30 each, alternating y +27 and −50 | its cannon are already modelled: a mount at each |
| MC80, Arquitens, CR90, Nebulon-B, Gozanti, Hammerhead, Interdictor, Acclamator, Munificent, Providence | no part named for a gun (several are one mesh) | their gun positions wait for the pictures (`scripts/capital-refs.mjs`); the CR90’s turret drums were seen in one Low frame |

The frames differ a file (the Venator’s bow is toward +z in its own file, its turrets aft of the middle at −z): a mount is carried into the fight’s frame by the same turn `capitalFoes.js`’s `loadFoe` gives the model.

## What the first desktop runs taught (2026-12-16)

The angles run (49653970266) passed on the RTX 5090 and handed back no picture: the check wrote its shots to its own folder, and the proof runner collects only what a script writes under the `OUT` it is given. The reference run (49654982757) was stopped at the runner’s forty minutes with twelve kinds asked. Both scripts now write to `OUT` where it is set, and the reference script is asked six kinds a run (still nine angles each). Asked again: the angles (49700675298) and the first six kinds (49700678466). No picture from the desktop has been seen yet.
