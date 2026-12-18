// A side's capital ships laid as a line that makes sense, by their true lengths and widths (the capital
// engagement's design, docs/superpowers/specs/2026-12-17-capital-engagement-design.md, §2). Pure, no
// three.js; every place and size in metres on the one ruler (data/hulls.js's HULLS[kind].metres), a
// ship's beam and height from its own parts row (lib/combat/shipParts.js's body box, one long), so
// nothing is placed by a hand-tuned number where a length or a beam gives it. A scene multiplies by
// MAP_METRE as it places; the line never holds a map unit.
//
//   GAP_MIN, gapOf(a, b) → metres kept between two hulls of those lengths: the larger of GAP_MIN and a
//     quarter of the longer (the room a 3° a second turn needs to come round without fouling)
//   SCREEN_LENGTH, SCREEN_OUT, CARRIER_BACK, BOW_CONE: the design's numbers (metres, shares of the
//     range, radians)
//   beamOf(kind), heightOf(kind) → metres; a kind with no parts row is refused (throws)
//   bearingOf(kind, guns) → { bearing: 'bow' | 'beam', angle, weight }   where the weight of its heavy
//     batteries points: the angle off the bow (0 … π) at the middle of the widest spread over which
//     the most of them bear at once, and that count over all of them. guns: batteries (batteries.js's
//     createBattery shape), bare mounts ([[x, y, z]], one long, bow −z: the galaxy's gunsOf), or none
//     (batteries.js's layoutFor of its length). A bare mount bears to its own side over a half circle,
//     one on the centre line all round.
//   roleOf(kind, guns) → { role: 'bow' | 'beam' | 'screen', carrier, bearing }   a screen: a hull under
//     SCREEN_LENGTH or of mostly point defence; a carrier: a parts row with a hangar, whatever else
//   layLine(side, { at, toward, range, seed, guide }) → [{ id, kind, name, role, carrier, bearing,
//     station: [x, y, z], heading: [x, y, z], frame: { across, toward, up }, metres, beam, height, guide }]
//     side: foeSide's { ships: [{ kind, metres?, guns?, name? }] }; at: the guide's place (metres in
//     space); toward: the way to the enemy; range: the heavy guns' fighting range; seed: anything, the
//     same seed the same line; guide: 'flown' when the first ship is the visitor's (never moved),
//     else the largest capital is. Beam-bearing ships lie in a line ahead across the enemy's bearing
//     on the guide, stepped up and down by a quarter of their heights; bow-bearing ships in an
//     echelon toward the enemy on one flank, each back by its own length and out by its beam, plus
//     GAP; carriers keep back CARRIER_BACK of the range while there are screens; one screen keeps at
//     each carrier, under her by her length, the rest stand SCREEN_OUT of the range out across the
//     line's front, four of their own lengths apart. Whatever is laid, no two hulls come within GAP of
//     each other across the line's plane, or meet above and below (a ship found fouling is moved back).
//   boxesOf(laid) → [{ mid: [across, toward, up], half: [across, toward, up] }]   each hull's box in
//     the line's own frame (for a check, and the test)

import { HULLS } from '../../data/hulls';
import { partsOf } from '../combat/shipParts';
import { layoutFor } from './batteries';

export const GAP_MIN = 300;
export const SCREEN_LENGTH = 400;
export const SCREEN_OUT = 0.3;
export const CARRIER_BACK = 0.25;
export const BOW_CONE = (35 * Math.PI) / 180;

export const gapOf = (a, b) => Math.max(GAP_MIN, Math.max(a, b) / 4);

const metresOf = (kind) => {
  const m = HULLS[kind]?.metres;
  if (!(m > 0)) throw new Error(`hulls.js has no length for “${kind}”`);
  return m;
};
const bodyOf = (kind) => {
  const body = partsOf(kind)?.parts?.find((p) => p.kind === 'body');
  if (!body) throw new Error(`no parts row with a body for “${kind}”: a line is laid by its true beam`);
  return body.box;
};
export const beamOf = (kind) => (bodyOf(kind)[3] - bodyOf(kind)[0]) * metresOf(kind);
export const heightOf = (kind) => (bodyOf(kind)[4] - bodyOf(kind)[1]) * metresOf(kind);
const hangarsOf = (kind) => (partsOf(kind)?.parts ?? []).filter((p) => p.kind === 'hangar').length;

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// (bare mounts: one long, bow −z; a mount within this share of the length of the centre line bears all round)
const CENTRE = 0.03;
function batteriesOf(kind, guns) {
  if (!guns) return layoutFor(metresOf(kind));
  return guns.map((g) =>
    Array.isArray(g)
      ? Math.abs(g[0]) < CENTRE
        ? { kind: 'heavy', facing: 0, arc: { yaw: Math.PI } }
        : { kind: 'heavy', facing: Math.sign(g[0]) * (Math.PI / 2), arc: { yaw: Math.PI / 2 } }
      : g,
  );
}

const STEPS = 180;
export function bearingOf(kind, guns) {
  const all = batteriesOf(kind, guns);
  const heavy = all.filter((b) => b.kind === 'heavy');
  const counted = heavy.length ? heavy : all.filter((b) => b.kind !== 'defence').length ? all.filter((b) => b.kind !== 'defence') : all;
  if (!counted.length) return { bearing: 'beam', angle: Math.PI / 2, weight: 0 };
  // (how many bear at each angle off the bow, an arc's own edge left out: a gun at the very edge of its arc is not bearing)
  const counts = [];
  for (let i = 0; i <= STEPS; i++) {
    const a = (i / STEPS) * Math.PI;
    counts.push(counted.filter((b) => Math.abs(wrap(a - (b.facing ?? 0))) < (b.arc?.yaw ?? Math.PI / 2) - 1e-6).length);
  }
  const most = Math.max(...counts);
  // (the widest run of angles at that count, and its middle)
  let best = [0, 0];
  for (let i = 0; i <= STEPS; i++) {
    if (counts[i] !== most) continue;
    let j = i;
    while (j + 1 <= STEPS && counts[j + 1] === most) j++;
    if (j - i > best[1] - best[0]) best = [i, j];
    i = j;
  }
  const angle = (((best[0] + best[1]) / 2) / STEPS) * Math.PI;
  return { bearing: angle <= BOW_CONE ? 'bow' : 'beam', angle, weight: most / counted.length };
}

export function roleOf(kind, guns) {
  const all = batteriesOf(kind, guns);
  const defence = all.filter((b) => b.kind === 'defence').length;
  const b = bearingOf(kind, guns);
  const screen = metresOf(kind) < SCREEN_LENGTH || (all.length > 0 && defence / all.length > 0.5);
  return { role: screen ? 'screen' : b.bearing, carrier: hangarsOf(kind) > 0, bearing: b };
}

// a seed as a number (the same seed the same line)
const hash = (seed) => {
  let h = 2166136261;
  for (const c of String(seed ?? '')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
const unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function frameOf(toward) {
  const f = unit(toward ?? [0, 0, -1]);
  const up0 = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const across = unit(cross(f, up0));
  return { across, toward: f, up: cross(across, f) };
}

// a hull's half-extents across the line, toward the enemy and up: lying across the bearing (beam), or bow on
const halfOf = (s) => (s.along === 'across' ? [s.metres / 2, s.beam / 2, s.height / 2] : [s.beam / 2, s.metres / 2, s.height / 2]);
// whether two placed hulls foul: closer than GAP across the line's plane, and meeting above and below
const fouls = (a, b) => {
  const ha = halfOf(a), hb = halfOf(b);
  const gap = gapOf(a.metres, b.metres);
  const apart = [0, 1].some((k) => Math.abs(a.p[k] - b.p[k]) - ha[k] - hb[k] >= gap - 1e-6) || Math.abs(a.p[2] - b.p[2]) - ha[2] - hb[2] >= 0;
  return !apart;
};

export function layLine(side, { at = [0, 0, 0], toward = [0, 0, -1], range = 6000, seed = '', guide = null } = {}) {
  const ships = (side?.ships ?? []).map((s, i) => {
    const metres = metresOf(s.kind);
    const r = roleOf(s.kind, s.guns);
    return { i, id: s.id ?? `${s.kind}-${i}`, kind: s.kind, name: s.name ?? null, metres, beam: beamOf(s.kind), height: heightOf(s.kind), ...r, along: r.role === 'beam' ? 'across' : 'toward', p: null };
  });
  if (!ships.length) return [];
  const lead = guide === 'flown' ? ships[0] : ships.reduce((a, b) => (b.metres > a.metres ? b : a));
  lead.p = [0, 0, 0];
  const flank = hash(seed) % 2 ? 1 : -1; // (the echelon's side)
  const placed = [lead];
  const ext = (s) => halfOf(s)[0];

  // the beam-bearing line ahead on the guide, across the enemy's bearing, each side in turn
  const ends = { 1: lead, '-1': lead };
  let step = 0;
  for (const s of ships) {
    if (s === lead || s.role !== 'beam') continue;
    const way = step % 2 ? -1 : 1;
    const by = ends[way];
    s.p = [by.p[0] + way * (ext(by) + ext(s) + gapOf(by.metres, s.metres)), 0, (step % 2 ? -1 : 1) * (s.height / 4)];
    ends[way] = s;
    placed.push(s);
    step++;
  }
  // the bow-bearing echelon on one flank: each back by its own length and out by its beam, plus GAP
  let prev = ends[flank];
  for (const s of ships) {
    if (s === lead || s.role !== 'bow') continue;
    const gap = gapOf(prev.metres, s.metres);
    s.p = [prev.p[0] + flank * (ext(prev) + ext(s) + gap), prev.p[1] - (s.metres + gap), 0];
    placed.push(s);
    prev = s;
  }
  const screens = ships.filter((s) => s !== lead && s.role === 'screen');
  // carriers keep back while there are screens to stand between them and the enemy
  if (screens.length) for (const s of placed) if (s !== lead && s.carrier) s.p[1] -= CARRIER_BACK * range;
  // one screen keeps at each carrier (under her, her length off), while one is left for the front
  const front = [...screens];
  for (const c of placed.filter((s) => s.carrier)) {
    if (front.length < 2) break;
    const s = front.pop();
    s.p = [c.p[0], c.p[1], c.p[2] - c.metres];
    placed.push(s);
  }
  // the rest across the front, SCREEN_OUT of the range out, four of their lengths apart
  const spread = 4 * Math.max(0, ...front.map((s) => s.metres));
  front.forEach((s, k) => {
    s.p = [(k - (front.length - 1) / 2) * spread, halfOf(lead)[1] + SCREEN_OUT * range, 0];
    placed.push(s);
  });

  // nothing fouls: a ship found within GAP of one laid before it is moved back, away from the enemy
  const laidSoFar = [lead];
  for (const s of placed) {
    if (s === lead) continue;
    for (let tries = 0; tries < 200 && laidSoFar.some((o) => fouls(o, s)); tries++) {
      const o = laidSoFar.find((x) => fouls(x, s));
      s.p[1] = o.p[1] - halfOf(o)[1] - halfOf(s)[1] - gapOf(o.metres, s.metres);
    }
    laidSoFar.push(s);
  }

  const fr = frameOf(toward);
  const place = (p) => [0, 1, 2].map((k) => at[k] + fr.across[k] * p[0] + fr.toward[k] * p[1] + fr.up[k] * p[2]);
  return ships.map((s) => ({
    id: s.id,
    kind: s.kind,
    name: s.name,
    role: s.role,
    carrier: s.carrier,
    bearing: s.bearing,
    station: s === lead ? [...at] : place(s.p),
    heading: s.along === 'across' ? fr.across.map((v) => v * flank) : [...fr.toward],
    frame: fr,
    metres: s.metres,
    beam: s.beam,
    height: s.height,
    guide: s === lead,
  }));
}

export function boxesOf(laid) {
  return laid.map((s) => {
    const { across, toward, up } = s.frame;
    const o = laid[0].station;
    const d = [s.station[0] - o[0], s.station[1] - o[1], s.station[2] - o[2]];
    const proj = (v) => d[0] * v[0] + d[1] * v[1] + d[2] * v[2];
    const lying = Math.abs(s.heading[0] * across[0] + s.heading[1] * across[1] + s.heading[2] * across[2]) > 0.5;
    return { mid: [proj(across), proj(toward), proj(up)], half: lying ? [s.metres / 2, s.beam / 2, s.height / 2] : [s.beam / 2, s.metres / 2, s.height / 2] };
  });
}
