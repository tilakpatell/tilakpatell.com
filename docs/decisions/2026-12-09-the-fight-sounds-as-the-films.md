# The fight in space and Artoo sound as the films do, each recording over the sound made before it

## Context

The owner: “make the sounds better for the universe and the ships and accurate to the shows/movies by taking it from youtube clips and stuff etc.” (2026-12-09). The ships’ engines, their boosts, the jump to hyperspace, a TIE going past, Chewie and Han’s DL-44 were already recordings from the films (`public/audio/engines/`, `public/audio/clips/`). The rest of the fight was made in Web Audio: the X-wing’s cannon, a hunter’s shot (a zap, the same for every side), a ship blown up, a bolt on your shields, your ship going up, Chewie’s quad laser; the Falcon fired Han’s pistol; and Artoo spoke in random sine chirps under 381 lines, each of which names the sound he makes (“a smug whistle”, “a nervous beep”, “a worried warble”).

YouTube answers this cloud session with “Sign in to confirm you’re not a bot”, and that is not to be got round. The Star Wars SFX Archive, a YouTube channel of the films’ sounds, publishes its own WAV files (mirrored on the Internet Archive): each ship’s and each thing’s sounds one after another, unlabelled within a file. The site already credits soundboard clips of the films ([the clips’ README](../../public/audio/clips/README.md)).

The owner’s standing rule: “A new sound is added, never swapped” ([the universe’s hand-off](../superpowers/HANDOFF-universe.md)).

## Decision

- **The archive’s files, cut where the sound is known.** A clip is cut only where its sound can be told without listening: a labelled soundboard clip matching the archive by cross-correlation (a TIE’s cannon at 0.98), or a ship’s file whose short events share the matched shot’s shape (the X-wing’s and the Falcon’s cannons). Explosions come from the archive’s `Explosions`, Artoo’s phrases from its `R2-D2`, sorted by how their pitch moves (a slide, a run of steps, a fast wobble).
- **Each recording over the sound made before it.** Every new recording plays first, and the old made sound plays if it won’t (a fetch that fails, a file that won’t decode), the way the TIE’s scream already did; the Falcon falls back to Han’s DL-44. Nothing heard before is gone.
- **Space only.** `popSound`, `hitSound` and `enemyFireSound` also play for kills, hurts and troopers’ shots on foot in every world, so they are left as they are; the fight in space has its own (`fightSounds.js`), called from the comms’ space events.
- **By side.** A hunter fires its ships’ cannon: TIE factions a TIE’s, X-wing factions an X-wing’s (in the galaxy, as the Empire); every other faction, the capital ship’s volley and a trooper keep the zap (`recordings.js`’s `hunterFire`).
- **Artoo says the sound his line names.** The first of whistle, beep, warble, a low one or a scream in the line picks his mood; a readout that names none is his babble; the line’s letters pick the phrase, so a line always sounds the same. His scream is his recorded one.
- **The engines left as they are.** The X-wing’s and the Falcon’s loops were chosen by ear; the archive has longer runs, but a swap waits for someone to listen.

## Consequences

- Levels measured on the site’s master output in Chromium, as RMS: your guns 0.14 to 0.20 (the DL-44 was 0.16), a hunter’s cannon 0.04 (the zap was 0.002, the TIE’s scream going past 0.03), a bolt on your shields 0.072 (0.073 before), a ship blown up 0.10 (0.07), your ship going up 0.41 (0.29), Artoo 0.28 to 0.44 (Chewie’s roar 0.64).
- Seven files, about 600 KB in all, fetched only when played; `warmFight` fetches the fight’s as a pack comes after you, so the first shot isn’t late.
- No session can listen: each cut was chosen by its spectrogram. The hand-off asks for a listen on a real machine.
- Rick’s cruiser, the RV and the portal opening keep their stand-ins: the soundboards and the archive have nothing of the shows’ own for them.

## Revisit when

- Someone listens and a cut is wrong: its row in `src/lib/clips.js` and its line in the clips’ README.
- YouTube or another source opens for the shows’ own cruiser, RV and portal.
- The owner wants the engines swapped for the archive’s longer runs.
