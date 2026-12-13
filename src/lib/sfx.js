// Cinema sound effects, synthesised with Web Audio: nothing to download.
// Every function takes an optional context and destination so the same code can
// be rendered offline for testing; by default it plays through the site's
// master volume (which respects the sound setting).
//
// All of these are original sounds, built from noise, oscillators and filters.

// The sounds are kept by what they play, under sfx/: the Star Wars ones
// (starwars.js), the theme switches and the easter eggs (themes.js), the
// worlds' (worlds.js), the HQ games' and the Minecraft tribute's (games.js),
// the small cues and a thing knocked (cues.js), all made with core.js's
// envelopes, noise, reverb and guards; and every one by name or by force
// (byName.js). This file is the one the site imports.

export { boom, superlaser, hyperspace, fanfare, torpedo, flyby, imperial, victory } from './sfx/starwars';
export { saber, coin, repulsor, ding, knock, transform, thunder, beeps, oneUp } from './sfx/themes';
export { wraith, stone, drum, roar, crumble, sizzle, applause, ring, clang, twang, fusion, bridge, zip, alarm, buzz, decode, ghanta, laser, pop } from './sfx/worlds';
export { repulse, blast, unibeam, warn, shatter, creak, thunk, crunch, splash, oof } from './sfx/games';
export { stinger, crackle, shutter, thud } from './sfx/cues';
export { play, hit } from './sfx/byName';
