// How a blow feels in the duel: for each of the fight's events, how long the
// picture holds on it (hit-stop), whether time slows after it, how hard the
// camera is shaken, kicked and its lens punched, how many sparks fly and how
// bright the flash and the clash's starburst are. A perfect parry holds
// longest of the parries and throws the most; a broken guard slows the fight
// a moment; a heavy blow thuds. Pure numbers, tested; ./roomDuel.js plays them.
//
//   impactFor(event) → { hitStop, slow, slowScale, trauma, kickDeg, fovPunch, sparks, flashPeak, flareSize, clash } | null

import { HITSTOP } from '../../../lib/combat/sevenFormsFight';

export function impactFor(e) {
  if (!e) return null;
  if (e.type === 'parry') {
    const perfect = Boolean(e.perfect);
    return {
      hitStop: perfect ? 0.075 : 0.055,
      slow: e.broken ? 0.22 : 0,
      slowScale: e.broken ? 0.58 : 1,
      trauma: perfect ? 0.34 : 0.22,
      kickDeg: perfect ? 0.58 : 0.36,
      fovPunch: perfect ? -2.0 : -1.2,
      sparks: perfect ? 175 : 115,
      flashPeak: perfect ? 22 : 16,
      flareSize: perfect ? 0.52 : 0.38,
      clash: perfect ? 1.4 : 1.05,
    };
  }
  if (e.type === 'guardBroken') {
    return {
      hitStop: 0.085,
      slow: 0.24,
      slowScale: 0.58,
      trauma: 0.42,
      kickDeg: 0.65,
      fovPunch: -2.4,
      sparks: 200,
      flashPeak: 24,
      flareSize: 0.58,
      clash: 1.45,
    };
  }
  if (e.type === 'crushed') {
    return {
      hitStop: 0.055,
      slow: 0,
      slowScale: 1,
      trauma: 0.28,
      kickDeg: 0.42,
      fovPunch: 1.1,
      sparks: 135,
      flashPeak: 15,
      flareSize: 0.4,
      clash: 1.0,
    };
  }
  if (e.type === 'block') {
    return {
      hitStop: 0.024,
      slow: 0,
      slowScale: 1,
      trauma: 0.12,
      kickDeg: 0.22,
      fovPunch: 0,
      sparks: 80,
      flashPeak: 11,
      flareSize: 0.28,
      clash: 0.85,
    };
  }
  if (e.type === 'hit') {
    const big = Boolean(e.heavy) || (e.dmg ?? 0) >= 18;
    return {
      hitStop: big ? 0.055 : 0,
      slow: 0,
      slowScale: 1,
      trauma: big ? 0.36 : 0.14,
      kickDeg: big ? 0.5 : 0.22,
      fovPunch: big ? 1.8 : 0,
      sparks: big ? 115 : 68,
      flashPeak: big ? 14 : 8,
      flareSize: big ? 0.36 : 0.22,
      clash: big ? 0.85 : 0.5,
    };
  }
  if (e.type === 'finished') {
    return {
      hitStop: HITSTOP.finished,
      slow: 0.25,
      slowScale: 0.55,
      trauma: 0.48,
      kickDeg: 0.72,
      fovPunch: -2.5,
      sparks: 210,
      flashPeak: 26,
      flareSize: 0.6,
      clash: 1.5,
    };
  }
  return null;
}
