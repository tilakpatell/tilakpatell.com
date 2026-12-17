# The engines ease toward the throttle, and the mix has buses, ducking and a ceiling

## Context

The owner, 2026-12-16: “the sound affects for ships accelerating and decelerating it sounds so annoying and same with the audio”. Rendered offline through the site's own modules (`scripts/audio/engine-render.mjs`, each ship's 24 s run), what annoyed:

| what | measured | why |
| --- | --- | --- |
| a throttle key pumped the engine | up to 4.1 LU from one tenth of a second to the next (the Falcon) | `engineMix` read the key itself, 0 or 1, and the audio eased to it in 0.12 s: tap W and the level swung 9 dB and the lowpass several octaves |
| a whine with speed | the recording varispeeded 3.9–6.6 semitones (the Star Destroyer's 9.2: its loop began at the file's own pitch and dived) | one recording pitch-shifted over a wide `rate` |
| the X-wing shrill | its lowpass opened to 12 kHz | |
| the boost's burst on every boost | the X-wing's whole pass at 0.8 over the engine, as often as every 1.2 s | `boostSound` played whenever a boost lit |
| a TIE's scream and every pass, as often as traffic came | no limit | `flybySound` played on every group |
| everything at one level | engines, guns, passes all straight into the master; no dip under a voice | no buses |
| the "limiter" | a compressor at −6 dB with Web Audio's own make-up gain | not a ceiling |

## Decision

The engine's levels are eased in the frame, before the mix reads them (`easeEngine`): the throttle spools up in about 0.4 s and winds down in 0.9 s, the boost and the brake their own; the audio thread glides only what is left (50 ms). The recording moves 3 semitones at most; the rumble (the class's body), the hum (the ship's recording) and the detail (the burn) crossfade by one load; the idle is 5 dB under flat out; a boost adds about a decibel and its burn.

The site's sound goes through buses (`lib/mix.js`'s numbers, `lib/audio.js`'s graph): effects (`output()`), the engines inside them, voices and music beside them; the effects dip 5 dB and the engines 7.5 dB under a voice, held through its gaps; a limiter and then a soft clip at −0.5 dBFS. One-shots that repeat (the boost's burst, a pass, a TIE's scream) wait a gap and play a few times a minute at most. The settings gain an Effects volume.

Every recording is kept (the owner's rule: a sound is added, never swapped); what changed is how they are played.

## Consequences

The engines are about 4–6 LU quieter than they were and sit under the guns and the voices. The burst on a boost is heard now and then, not on every press: the engine's own burn swells with each. A capital ship still has the Falcon's run played low; a passing hunter has no engine of its own and no Doppler beyond what its recorded pass holds.

## Revisit when

Someone listens on a real machine and a level or an ease is wrong (each is one number in `ENGINE_MIX` or `MIX`); or hunters get engines of their own, which would want a panner, distance and Doppler.
