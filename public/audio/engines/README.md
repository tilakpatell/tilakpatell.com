# Engines

What the ships sound like on the universe map and in the cockpits
(`src/components/universe/sounds.js`). Each engine file holds three identical
periods of a seamless loop and the site loops the middle one, so the mp3
encoder's padding at either end never lands in it; its pitch, tone and
volume follow the ship's speed.

| File | What | From |
| --- | --- | --- |
| xwing-run.mp3 | an X-wing's engines in flight, 6 s looped, its join crossfaded: what plays | Star Wars (Lucasfilm), the [Star Wars SFX Archive](https://archive.org/details/swsfx-free-.wav-files-from-star-wars-sfx-archive)'s `Rebel/X-Wing`, 77.48 to 83.48 s |
| falcon-run.mp3 | the Millennium Falcon's engines in flight, 7 s looped, its join crossfaded: what plays | Star Wars (Lucasfilm), the same archive's `Rebel/Millenium Falcon`, 96.46 to 103.46 s |
| xwing.mp3 | an X-wing's roar, its loudness evened out and looped: plays if xwing-run.mp3 won't | Star Wars (Lucasfilm), from [Myinstants](https://www.myinstants.com) (`x-wing.mp3`) |
| xwing-pass.mp3 | an X-wing going past: the boost | the same recording, whole |
| falcon.mp3 | the Millennium Falcon's engines, looped, the top end rolled off: plays if falcon-run.mp3 won't | Star Wars (Lucasfilm), from [Myinstants](https://www.myinstants.com) (`millenium-falcon.mp3`) |
| falcon-pass.mp3 | the Falcon's roar: its boost after the first jump | the same recording, its first burst |
| rv.mp3 | an engine idling, looped, for the RV | from [Myinstants](https://www.myinstants.com) (`car-engine.mp3`) |
| cruiser.mp3 | a warbling space engine for Rick's cruiser, until the show's own turns up | Kenney's [Sci-Fi Sounds](https://kenney.nl/assets/sci-fi-sounds) (`spaceEngine_000`), CC0 |
| thruster.mp3 | a thruster firing: the cruiser's and the RV's boost | Kenney's [Sci-Fi Sounds](https://kenney.nl/assets/sci-fi-sounds) (`thrusterFire_000`), CC0 |

To swap one, keep the three-period layout and put its period, in seconds, in
`ENGINES` in `sounds.js`, with the one it had as its `was`, which plays if
the new won't. The two long runs were each chosen as the steadiest window of
a steady stretch whose end sounds most like its start, the next 0.6 s
crossfaded into its head with equal power, and levelled to the loops before
them (about −20.9 LUFS, the peak held under −1 dBFS); `scripts/sounds-check.mjs`
measures where each wraps.

## Designed layers (matches, by class)

Under each ship's recording, and for every ship that has none going past,
layers designed for its class of ship: made from what that class of engine
is, not cut from any recording, so each is a match and is labelled as one.
They are rendered from seeds by `node scripts/ship-sounds.mjs`
(`scripts/audio/engineDesigns.mjs`, on `scripts/audio/synth.mjs`): the same
files every run, nothing fetched. A recording of the real thing goes over its
match, which stays behind it.

| File | What | Class's ships |
| --- | --- | --- |
| fighter-body / -burn / -retro.mp3 | a starfighter's howl: a narrow roar high up over a hard low hum; its afterburner; its retros' hiss (loops, 2 s, three periods) | the X-wing (under its recording); a Y-wing, an A-wing, a TIE bomber, a patrol fighter, Slave I going past (`fighter-pass.mp3`) |
| freighter-body / -burn / -retro.mp3 | a freighter's rumble: deep beating tones under a wide low roar; its burn; its retros | the Falcon (under its recording); a freighter, a gunship going past |
| saucer-body / -burn / -retro.mp3 | a small saucer's whine: a pure tone and its octaves, wobbling slowly | Rick's cruiser (under its stand-in); a saucer, the Gromflomites', the Council's and the rest of the Curve's going past |
| ground-body / -burn / -retro.mp3 | a big engine's idle: a V8's firing pulses and its exhaust; revving; air brakes | the RV (under its stand-in); the cars and vans of Albuquerque going past |
| capital-body / -burn / -retro.mp3 | a capital ship's drone: a sub-bass hum and its slow throb under a dark, wide roar; its drive pushed; its manoeuvring jets | the Star Destroyer (under the Falcon's run played two fifths lower) |
| <class>-pass.mp3 | one of the class going past, its pitch falling through the middle (2.8 s) | as above |
