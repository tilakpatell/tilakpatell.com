// Every sound in src/lib/sfx.js by its name, and by the force of a hit.

import { createImpacts } from '../impact';
import { boom, superlaser, hyperspace, fanfare, torpedo, hitSound, flyby, imperial, victory } from './starwars';
import { saber, coin, repulsor, ding, knock, transform, thunder, beeps, oneUp } from './themes';
import { stone, drum, roar, crumble, sizzle, applause, ring, clang, twang, fusion, bridge, zip, alarm, buzz, decode, ghanta, laser, pop } from './worlds';
import { repulse, blast, unibeam, warn, shatter, creak, thunk, crunch, splash, oof } from './games';
import { stinger, crackle, shutter } from './cues';

// ── a sound by name, and a sound by force ──
// play(name, { gain, pitch }) → what the sound returns (its length), 0 for
// none. hit(name, force, rules) plays it at the hit law’s gain and pitch
// (lib/impact.js) and says whether it did; under the law’s threshold, or
// within its gap, nothing. `hit` with anything but a name first is still the
// heavy hit it always was (the Death Star inside, Cybertron).
const SOUNDS = {
  boom,
  superlaser,
  hyperspace,
  fanfare,
  torpedo,
  hit: hitSound,
  flyby,
  imperial,
  victory,
  saber,
  coin,
  repulsor,
  ding,
  knock,
  transform,
  thunder,
  beeps,
  oneUp,
  stone,
  drum,
  roar,
  crumble,
  sizzle,
  applause,
  ring,
  clang,
  twang,
  fusion,
  bridge,
  zip,
  alarm,
  buzz,
  decode,
  ghanta,
  laser,
  stinger,
  crackle,
  shutter,
  pop,
  repulse,
  blast,
  unibeam,
  warn,
  shatter,
  creak,
  thunk,
  crunch,
  splash,
  oof,
};

export function play(name, voice) {
  const sound = Object.hasOwn(SOUNDS, name) ? SOUNDS[name] : null;
  if (!sound) return 0;
  return voice ? sound(voice) : sound();
}

export function hit(...args) {
  if (typeof args[0] !== 'string') return hitSound(...args);
  const [name, force, rules = createImpacts()] = args;
  const r = rules.hit(force, name);
  if (!r) return false;
  return play(name, { gain: r.gain, pitch: r.pitch }) > 0;
}
