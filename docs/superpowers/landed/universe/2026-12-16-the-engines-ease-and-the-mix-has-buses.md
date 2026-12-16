# The engines ease and the mix has buses

**The engines ease and the mix has buses** (2026-12-16, `claude/ship-engine-audio`). The owner: “the sound affects for ships accelerating and decelerating it sounds so annoying and same with the audio”. [The decision](../../../decisions/2026-12-16-the-engines-ease-and-the-mix-has-buses.md).

- `src/components/universe/engineMix.js`: `easeEngine` eases every level a frame at a time (the throttle up in about 0.4 s and down in 0.9 s, the speed, the boost, the brake), so a key is never a jump; the recording moves at most 3 semitones (`ENGINE_MIX.pitch`); the idle is 5 dB under flat out, not 9; a boost adds about a decibel and the burn's roar, not 15 % more level; the rumble, the recording's hum and the burn's detail crossfade by one load.
- `src/components/universe/shipEngine.js` (out of `sounds.js`, 1,157 lines to 1,055): plays it, each parameter gliding the last 50 ms, each loop starting at the pitch it is asked for (the Star Destroyer's began at the file's own and dived 10 semitones), the layers' loops offset so their seams never fall together, into the engine bus. The X-wing's tone tops out at 7.5 kHz, not 12.
- `src/lib/mix.js` and `src/lib/audio.js`: an effects bus (every `output()`), the engines' bus inside it, the voices and the music beside it; under a voice the effects dip 5 dB and the engines 7.5, held through the gaps between words; a limiter, then a soft clip whose ceiling is −0.5 dBFS. A guard holds the boost's burst to once in 8 s and 4 a minute (it was every boost that lit, up to every 1.2 s), a pass to once in 2.5 s, a TIE's scream to once in 4 s and 6 a minute, at 0.45, not 0.7.
- Settings: an Effects volume (`settings.js` keeps it in `tp-volume`).

`node scripts/audio/engine-render.mjs` (each ship's 24 s run: idle, full throttle, a boost, the throttle tapped, two boosts, a hard brake, coasting; rendered offline through the site's own modules), before → after:

| ship | peak dBFS | LUFS | loudest / quietest momentary | biggest step a tenth of a second | pitch sweep |
| --- | --- | --- | --- | --- | --- |
| X-wing | −2.4 → −8.7 | −18.3 → −22.8 | −11.0 / −27.5 → −17.5 / −28.6 | 2.8 → 2.5 LU (its boost's pass) | 4.7 → 2.7 st |
| Falcon | −1.9 → −6.5 | −17.2 → −21.5 | −10.7 / −27.1 → −15.6 / −28.3 | 4.1 → 1.5 LU | 3.9 → 2.6 st |
| cruiser | −1.7 → −7.4 | −16.2 → −20.0 | −11.6 / −24.6 → −16.6 / −26.7 | 1.4 → 1.9 LU | 4.8 → 2.7 st |
| RV | −2.8 → −7.8 | −17.9 → −23.6 | −13.5 / −30.2 → −18.6 / −31.8 | 2.7 → 1.7 LU | 6.6 → 2.7 st |
| Star Destroyer | −2.4 → −6.4 | −17.9 → −22.2 | −12.7 / −26.8 → −17.3 / −28.2 | 2.6 → 1.6 LU | 9.2 → 2.0 st |

No sample over full scale before or after. Ducking, measured live in headless Chromium under Gandalf's 4 s line: the engines' bus at −7.5 dB from 0.6 s in to the line's end, back within 0.5 dB 1.2 s after it.

Not heard by anyone: no session can listen (`left/sounds/the-engines-layers-heard.md`).
