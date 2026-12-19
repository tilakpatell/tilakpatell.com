// The next Rebel wave the hologram offers once an engagement is won: a row of one table, handed to the
// fight as the side foeLine.js’s lineFrom takes, so the fight’s own arm lays it and its own rules give
// every ship her strength. Pure: the same wave from the same seed is the same wave (no Math.random, no clock).
//
//   WAVES: [{ moncal, nebulon, corvette, xwing }]   each row at least the last in every kind and more in one;
//     at most twelve capitals and sixty-four fighters (what the holotable draws). The kinds are the fleet’s,
//     their lengths HULLS’ (data/hulls.js); a wave past the last is the last again
//   waveOf(n) → its row (the first for n below 1)
//   spawnNextWave(wave, pose, { seed = 0 }) → { wave, side, opts, frame }
//     side: { ships: [{ kind, metres, name }] (the heaviest first), fighters: [{ kind, metres }] }, opts:
//     { squadron } (lineFrom’s), frame: { at, yaw, beam } where the line is laid from: the ship’s place and
//     heading, and her beam (1 starboard, −1 port) turning about wave on wave and with the seed
//   layLine(line, frame) → [foe]   lineFrom’s line (laid off her starboard beam as though she lay at the
//     origin heading −z) turned onto her heading and beam and set at her place, level; the fighters left as
//     the line has them (they circle her by the line’s own `round`); the line itself is not changed

import { HULLS } from '../../../data/hulls';
import { fromShip, turnFromShip } from './space';

const row = (moncal, nebulon, corvette, xwing) => Object.freeze({ moncal, nebulon, corvette, xwing });

export const FLEET_BUDGET = Object.freeze({ maxCapitals: 12, maxFighters: 64 });

export const WAVES = Object.freeze([
  row(0, 0, 2, 4),
  row(0, 1, 2, 8),
  row(1, 1, 3, 8),
  row(1, 1, 4, 12),
  row(1, 2, 4, 16),
  row(2, 2, 5, 20),
  row(2, 3, 6, 28),
  row(3, 3, 6, 36),
]);

const CAPITALS = Object.freeze(['moncal', 'nebulon', 'corvette']);

export const waveOf = (n) => WAVES[Math.min(WAVES.length, Math.max(1, Math.floor(n) || 1)) - 1];

export function spawnNextWave(wave, pose, { seed = 0 } = {}) {
  const r = waveOf(wave);
  const kinds = [...CAPITALS].sort((a, b) => HULLS[b].metres - HULLS[a].metres);
  const ships = kinds.flatMap((kind) => Array.from({ length: r[kind] }, () => ({ kind, metres: HULLS[kind].metres, name: null })));
  const fighters = r.xwing ? [{ kind: 'xwing', metres: HULLS.xwing.metres }] : [];
  const beam = (wave + seed) % 2 ? 1 : -1;
  return { wave, side: { ships, fighters }, opts: { squadron: r.xwing }, frame: { at: [...pose.at], yaw: pose.yaw, beam } };
}

export function layLine(line, frame) {
  const pose = { at: frame.at, yaw: frame.yaw, pitch: 0 };
  const b = frame.beam < 0 ? -1 : 1;
  return line.map((f) => {
    if (f.small) return f;
    return { ...f, at: fromShip(pose, [f.at[0] * b, f.at[1], f.at[2]]), velocity: turnFromShip(pose, [f.velocity[0] * b, f.velocity[1], f.velocity[2]]) };
  });
}
