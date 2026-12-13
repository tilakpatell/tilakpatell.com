# Each hunter fires its own ship’s gun, a TIE Interceptor screams its own, the X-wing and the Falcon run on the films’ long engine runs, and a portal and the RV’s start are the shows’

## Context

The owner, of what [the fight’s sounds](2026-12-09-the-fight-sounds-as-the-films.md) left (2026-12-09), naming the cruiser, the RV and the portal, the engines and each hunter’s gun: “Do these”. That decision gave a hunter its faction’s cannon (TIE factions a TIE’s, X-wing factions an X-wing’s), the capital ship’s volley and every other side the made zap, and left the X-wing’s 0.85 s loop and the Falcon’s 3.45 s one as the owner had chosen them by ear, to be revisited when the owner wanted them swapped.

The Star Wars SFX Archive has a file for each ship the hunters fly but A-wings, and a Star Destroyer’s. Each file is that ship’s sounds one after another, unlabelled, and some are the archive’s shared effects, the same take in many files. YouTube still refuses this cloud session. Of the two shows, Myinstants has one recording of Rick and Morty’s that is not a line (the portal gun’s, which the site already plays for the cruiser’s shot, `portalSound` being made), 101 Soundboards’ boards of the show are lines and ringtones, and the Internet Archive holds mirrors of the official Breaking Bad clips but nothing of Rick and Morty’s.

## Decision

- **A ship’s own, told from the shared.** Every sound of each ship’s file was matched against every other file’s: a sound with a match of 0.8 or more is the archive’s shared effect; a ship’s own gun is the first short sound left that is shaped like the TIE’s and the X-wing’s cannons, or where a labelled Myinstants clip lands. So: the vulture droid’s volley (where “Droid Blaster” lands; the tri-fighters fire it too), the ARC-170’s cannon, the Y-wing’s, and a Star Destroyer’s turbolasers (where four “Turbolaser” clips land) for any Star Wars side’s capital ship.
- **Every TIE fires the one cannon.** The archive’s TIE Interceptor, TIE Advanced and TIE Bomber files hold the TIE Fighter’s very take (0.99 and up), so they keep it. What is an interceptor’s own is its scream going past, which `flybySound('interceptor')` plays now.
- **By the ship, then the side.** A shot event names the hunter’s `kind`; `recordings.js`’s `hunterFire(faction, kind)` gives the ship’s gun where it has one and its side’s where it hasn’t, and nothing from the films to another show’s side. A capital ship’s volley says `volley` and its faction (`capitalFire`). Slave I, whose file holds its seismic charges but no cannon that could be told apart, keeps the zap, with the other bounty hunters.
- **The shows’ where they have one.** A portal opening plays the portal gun’s recording past its shot (its first 0.4 s; the swirl after is the portal), at about a fly-by’s level because portals open all round you, over the swirl made before. The RV’s engine turning over and catching, Walt at its wheel in the official “The RV” compilation (no voice in the cut, by a voice detector and a transcript), plays as you climb into the RV’s cockpit and when the RV comes back after a crash, where the jump out of hyperspace played before and still does if it won’t. Rick’s cruiser’s engine has no recording to be found, and the Breaking Bad clips never have the RV running steadily without score or a voice, so both engines stay.
- **The engines swapped, the old kept.** The X-wing runs on 6 s and the Falcon on 7 s of the films’ engines in flight (the archive’s `Rebel/X-Wing` and `Rebel/Millenium Falcon`), each the steadiest window of a steady stretch whose end sounds most like its start, crossfaded into its head, at the old loops’ level. Each keeps its old loop as `was`, which plays if the new won’t: the owner’s rule that a sound is added, never swapped, holds.

## Consequences

- Measured on the master output in Chromium (`scripts/sounds-check.mjs`, loudest RMS): every hunter’s cannon 0.040 to 0.041 (the TIE’s 0.041), the turbolasers 0.066, the Interceptor’s pass 0.066 (the TIE’s 0.064, each over its whole pass); the long loops’ RMS 0.100 and 0.108 against the old 0.102 and 0.103, each wrapping at under twice a usual sample step; a portal opening 0.053 (the made one 0.031, the cruiser’s portal gun 0.183), the RV’s start 0.126 after a crash (the jump out of hyperspace before it 0.232) and 0.133 as you climb in.
- Nine files, about 720 KB: the five clips are fetched as a pack comes after you (`warmFight`, with each of its ships’ guns and its capital ship’s turbolasers), the engine runs as a ship is flown, the portal’s as one first opens (or as you sit in the cruiser’s cockpit), the RV’s start as it first plays.
- Still chosen without listening. A wrong cut is a new cut from the same file, its row unchanged.

## Revisit when

- Someone listens and a cut is wrong, or an engine run repeats where it shouldn’t.
- A labelled clip turns up for Slave I’s cannons, the A-wing’s or the Jedi starfighter’s.
- A recording of Rick’s cruiser’s engine, or of the RV running, turns up (the owner’s, or from a session on the owner’s computer).
