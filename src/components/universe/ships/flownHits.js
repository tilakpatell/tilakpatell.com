// A hit on the Star Destroyer flown on the map is the one ship's (lib/capital/flown.js), by the
// tour's own rule for a bolt landing on her (runtime/imperial/capital/damageRules.js's takeHit): her
// shields take it while they stand and the system nearest where it landed the rest, or all of it once
// they are down, so what she loses outside is lost aboard (the decks' lamps, consoles and alarm read
// the same ship). Pure, no three.js; the scene calls `strikeHer` where a hit on her is taken.
//
//   BOX: her body's box in her own frame (metres; bow −z, starboard +x, up +y: the tour's), from the
//     parts table's hull sections (lib/combat/shipParts.js, lib/capital/sections.js) at her true length
//   inHerFrame(pose, at) → a place on the map ([x, y, z]) in her frame, in metres; pose: the map's
//     { x, y, z, heading, pitch, bank }, her size on the map MAP_METRE's (data/hulls.js)
//   entryPoint(from, box) → where the line from `from` (her frame) toward her middle first meets the
//     box; `from` itself when it is inside
//   strikeHer(holder, { pose, from, kind = 'heavy' }) → { system, shield, amount, at, section }
//     from: where the shot came from, on the map; kind: battle.js's BOLTS (heavy, ion, defence,
//     fighter); at: where it landed, her frame; section: the hull section it fell in (sections.js's
//     sectionAt), told back for whoever keeps her sections' health
//   panelOf(holder) → { engines, wings, guns, shields }   her systems under the shared damage names
//     (lib/capital/sharedNames.js), the state the map's panel lamps already read (frame.damage)

import { HULLS, MAP_METRE } from '../../../data/hulls';
import { sectionAt, sectionsOf } from '../../../lib/capital/sections';
import { sharedNames } from '../../../lib/capital/sharedNames';
import { partsOf } from '../../../lib/combat/shipParts';
import { conj, fromAngles, rotate } from '../../../lib/flight/orient';
import { mountsOf, nearestSystem, takeHit } from '../../../runtime/imperial/capital/damageRules';

const L = HULLS.destroyer.metres;
const SECTIONS = sectionsOf(partsOf('destroyer'));
// (the parts table's frame is one long, nose +z; hers is metres, bow −z: fight.js's toParts)
const toParts = (p) => [p[0] / L, p[1] / L, -p[2] / L];

export const BOX = Object.freeze(
  SECTIONS.hull.reduce(
    (b, h) => [Math.min(b[0], h.box[0] * L), Math.min(b[1], h.box[1] * L), Math.min(b[2], -h.box[5] * L), Math.max(b[3], h.box[3] * L), Math.max(b[4], h.box[4] * L), Math.max(b[5], -h.box[2] * L)],
    [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity],
  ),
);

export function inHerFrame(pose, at) {
  const back = conj(fromAngles(pose.heading || 0, pose.pitch || 0, pose.bank || 0));
  return rotate(back, [at[0] - pose.x, at[1] - pose.y, at[2] - pose.z]).map((v) => v / MAP_METRE);
}

export function entryPoint(from, box) {
  const inside = from.every((v, i) => v >= box[i] && v <= box[i + 3]);
  if (inside) return [...from];
  // (the slabs: the ray from `from` toward the middle, p = from − t·from, t from 0 to 1, enters the box at the latest of the entries)
  let enter = 0;
  for (let i = 0; i < 3; i++) {
    const d = -from[i];
    if (Math.abs(d) < 1e-12) continue;
    const t0 = (box[i] - from[i]) / d;
    const t1 = (box[i + 3] - from[i]) / d;
    enter = Math.max(enter, Math.min(t0, t1));
  }
  return from.map((v) => v - enter * v);
}

export function strikeHer(holder, { pose, from, kind = 'heavy' }) {
  const at = entryPoint(inHerFrame(pose, from), BOX);
  const system = nearestSystem(at, mountsOf(holder.ship()));
  const r = takeHit({ ship: () => holder.ship(), holder }, system, kind);
  return { ...r, at, section: sectionAt(SECTIONS, toParts(at)) };
}

export const panelOf = (holder) => sharedNames(holder.ship().systems);
