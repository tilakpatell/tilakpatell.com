// The generated bodies within the far plane, as discs or points of light
// (expanse/scene/levels.js): every star, every planet on its orbit round
// it, and the middle layer's wonders, of the systems not built whole
// (near.js builds those). Fed to the far layer's disc writer
// (universe/farStars.js) every frame: nothing is made a frame.
//
// pickDiscs(xyzr: Float64Array, n, cam: [x, y, z], { far, max }) → Int32Array:
//   the indices of the n bodies (x, y, z, r each) within far + r of the camera,
//   the nearest `max` kept, ordered far to near (ties by index)
// createDiscs(writer, { budget, far = FAR, keyed = false, disturb = null }) → { feed(sectors, cam, t, built, sectorAt, shownOf), count }
//   disturb: near.js's, so a disturbed world's disc is where its body would be, and a gone one has none;
//   a gone star (its star(system)) has none either, nor a thing, list row, wonder or gargantuan
//   where its optional eaten(at) says something has eaten it (universe/mawEats.js's)
//   shownOf(sector) → 0 … 1: how much of a sector shows (its far-layer slot's), each of its discs times that;
//   dt: the frame's seconds, for the ease after a jump
//   sectors: [Sector] (fullSector's, absolute places), cam: the camera in the map's
//   space, t: the shared clock (orbits.js), built: a Set of system ids drawn whole,
//   sectorAt(sx, sy, sz): a loaded sector, for the lattice's things (nearThings.js): a disc
//   each past where it's a mesh and within THING_DISC, fading over the last fifth.
//   A star shines by itself; a planet is lit from its star; a wonder from the way home.
//   `keyed`: each disc is pushed with a hash of its id, so the far layer can count pops (dev).
//   giants: the gargantuans in view (gen/gargantuans.js's rows), drawn past the far plane too.
// Lane 4a's: a lattice thing's disc is the catalogue's (discRadius, never bigger than its body),
//   and so is a list row's, at where it is now (rowAt), handing
//   over to its mesh within THING_NEAR of its sizes; a kind with no disc (a field, a cloud) is
//   none. A binary's companions are discs beside its star, faded with it and given way with it
//   where near.js builds the system. A gargantuan has its own approach and fade in giants.js.

import { discRadius, lookOf } from '../gen/catalogue';
import { companionAt, companionsOf } from '../gen/companions';
import { rowAt } from '../gen/paths';
import { THING_KINDS, THING_NEAR } from '../gen/things';
import { giantK, giantParts } from './giants';
import { orbitAt } from '../gen/orbits';
import { FAR, LET_GO, buildReach, levelWeights, planetShown } from './levels';
import { planetLook, planetRowOf, planetSwatch, rogueLookRow, rogueSwatch } from '../../../lib/space/planetLook';
import { giantTracks } from '../../../lib/space/giantWeather';
import { WONDER_DRAWN } from '../gen/tables';
import { rogueContext } from '../shared/rogues';
import { MESH_NEAR, THING_DISC, latticeRow, thingsAround } from './nearThings';
import { fullOf, lightShare } from '../../../lib/space/starlight';

// how a middle-layer wonder looks as a disc (sectors.js's WONDER: a pulsar a
// small bright ball, a derelict or a rogue world a dark one); a nebula is
// lane 1's, never a disc
const WONDER = {
  pulsar: { color: '#b8f4ff', r: WONDER_DRAWN.pulsar, glow: true },
  derelict: { color: '#2a2d33', r: WONDER_DRAWN.derelict },
  rogue: { color: '#1e1a18', r: WONDER_DRAWN.rogue },
};
const LUMPY = new Set(['rock', 'ice', 'derelict', 'outpost', 'relay', 'monolith', 'debris', 'rig', 'shipyard', 'fleet']);
const THING_LIFT = 1.2;
const DISC_LEAST = 0.08; // (a planet's disc at the least of its star's light)
const ROGUE_DISC = 0.3; // (a rogue world's: the light of space, a little over what its body shows by, so it is found)
const JUMP = 3000; // (further than this in a frame is a jump, not flight: the pulse drive is 300 a second)
const EASE_IN = 0.5;

export function pickDiscs(xyzr, n, cam, { far, max }) {
  const keep = [];
  const d2 = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const dx = xyzr[i * 4] - cam[0];
    const dy = xyzr[i * 4 + 1] - cam[1];
    const dz = xyzr[i * 4 + 2] - cam[2];
    const r = far + xyzr[i * 4 + 3];
    d2[i] = dx * dx + dy * dy + dz * dz;
    if (d2[i] <= r * r) keep.push(i);
  }
  keep.sort((a, b) => d2[a] - d2[b] || a - b);
  const kept = keep.slice(0, max);
  kept.sort((a, b) => d2[b] - d2[a] || a - b);
  return Int32Array.from(kept);
}

// Keep the finite palette of stars and things here. Each generated world's
// own colour and weather can go when its sector goes.
const readRgb = (hex) => {
  const v = parseInt(hex.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};
const rgbs = new Map();
const rgb = (hex) => {
  let c = rgbs.get(hex);
  if (!c) rgbs.set(hex, (c = readRgb(hex)));
  return c;
};

const worlds = new WeakMap();
function worldDisc(row, kind) {
  let disc = worlds.get(row);
  if (disc) return disc;
  const rogue = kind === 'planet' ? null : rogueContext(kind === 'wonder' ? { wonder: row } : { row });
  const type = rogue?.type ?? row.type;
  const giant = type === 'gas' || type === 'ringed' ? planetLook(rogue ? rogueLookRow(rogue.row, type) : planetRowOf(row)) : null;
  const swatch = giant?.swatch ?? (rogue ? rogueSwatch(row.id, row.seed, type) : planetSwatch(row));
  disc = { colour: readRgb(swatch), weather: null };
  // A greenhouse world is a cloud deck but has no giant storms.
  if (giant && giant.astra.k !== 5) {
    // The broad belts and primary oval are all that resolve at this distance.
    // Use the orbital deck's seed, jet rate and first track at rest. A negative
    // frequency identifies an ice giant in the far layer.
    const { astra } = giant;
    const [storm] = giantTracks(astra);
    disc.weather = {
      seed: astra.seed,
      longitude: storm.longitude,
      y: Math.sin(storm.latitude),
      r: storm.radius / astra.radiusKm,
      bands: (astra.k === 4 ? -34 : 56) * astra.jet,
    };
  }
  worlds.set(row, disc);
  return disc;
}

// (FNV-1a over an id: a stable number for it, nothing made)
const keyOf = (id) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  return h >>> 0;
};

export function createDiscs(writer, { budget, far = FAR, keyed = false, disturb = null } = {}) {
  const max = budget?.discs ?? 1200;
  // the candidates this frame: x y z r, then which body
  let room = 256;
  let xyzr = new Float64Array(room * 4);
  let what = new Array(room); // { kind, row, star? }
  let n = 0;
  let count = 0;
  let shownNow = 1; // (the sector being looked through: how much of it shows)
  // after a jump (the camera further in a frame than JUMP), every disc eases in again: a place
  // arrived at fades in, as its sectors' specks do; over EASE_IN seconds, and never fewer than
  // ten frames (a slow frame's time counted as a twentieth of a second at most)
  let jumpK = 1;
  const giantList = []; // (a gargantuan's disc, its weight, …)
  let was = null;
  const add = (x, y, z, r, kind, row, star) => {
    if (n === room) {
      room *= 2;
      const was = xyzr;
      xyzr = new Float64Array(room * 4);
      xyzr.set(was);
      what.length = room;
    }
    xyzr[n * 4] = x;
    xyzr[n * 4 + 1] = y;
    xyzr[n * 4 + 2] = z;
    xyzr[n * 4 + 3] = r;
    let w = what[n];
    if (!w) w = what[n] = { kind: '', row: null, star: null, shown: 1 };
    w.kind = kind;
    w.row = row;
    w.star = star;
    w.shown = shownNow;
    n++;
  };
  const near = (p, cam, reach) => {
    const dx = p[0] - cam[0];
    const dy = p[1] - cam[1];
    const dz = p[2] - cam[2];
    return dx * dx + dy * dy + dz * dz <= reach * reach;
  };

  // (a thing, a list's row, a wonder or a gargantuan something has eaten has no disc: universe/mawEats.js's `eaten`)
  const pt = [0, 0, 0];
  const eatenAt = (x, y, z) => {
    if (!disturb?.eaten) return false;
    pt[0] = x;
    pt[1] = y;
    pt[2] = z;
    return disturb.eaten(pt);
  };

  return {
    feed(sectors, cam, t, built = null, sectorAt = null, shownOf = null, dt = 1 / 60, giants = []) {
      n = 0;
      if (was && Math.hypot(cam[0] - was[0], cam[1] - was[1], cam[2] - was[2]) > JUMP) jumpK = 0;
      else jumpK = Math.min(1, jumpK + Math.min(dt, 1 / 20) / EASE_IN);
      was = [cam[0], cam[1], cam[2]];
      if (sectorAt)
        thingsAround(sectorAt, cam, THING_DISC, (sector, i, d) => {
          const th = sector.things;
          if (d <= th.size[i] * MESH_NEAR) return;
          shownNow = shownOf ? shownOf(sector) : 1;
          if (!(shownNow > 0)) return;
          const o = sector.origin;
          const x = o[0] + th.at[i * 3];
          const y = o[1] + th.at[i * 3 + 1];
          const z = o[2] + th.at[i * 3 + 2];
          if (eatenAt(x, y, z)) return;
          add(x, y, z, discRadius(THING_KINDS[th.kind[i]].kind, th.size[i]), 'thing', sector, i);
        });
      for (const sector of sectors) {
        shownNow = shownOf ? shownOf(sector) : 1;
        if (!(shownNow > 0)) continue;
        for (const s of sector.systems) {
          if (built?.has(s.id)) continue;
          if (!near(s.at, cam, far + (s.reach ?? s.star.size))) continue;
          // (a star something has blown has no disc, nor have its companions, gone with it: cosmos.js's star; its worlds answer gone to place)
          if (!s.host && !disturb?.star?.(s)?.gone) {
            add(s.at[0], s.at[1], s.at[2], s.star.size, 'star', s, null);
            for (const c of companionsOf(s)) {
              const a = companionAt(c, s, t);
              add(a[0], a[1], a[2], c.size, 'companion', c, s);
            }
          }
          // (its planets only near it: from further, the system is its star alone, levels.js)
          const seen = planetShown(Math.hypot(s.at[0] - cam[0], s.at[1] - cam[1], s.at[2] - cam[2]), s.reach ?? s.star.size * 3);
          if (seen > 0)
            for (const p of s.planets) {
              const o = p.centre ? orbitAt(p, t) : disturb ? [p.at[0], p.at[1], p.at[2]] : p.at;
              if (disturb && disturb.place(p, null, s, o, t) === 2) continue;
              add(o[0], o[1], o[2], p.radius, 'planet', p, s);
              what[n - 1].shown *= seen;
            }
        }
        for (const w of sector.wonders) {
          const look = WONDER[w.kind];
          if (!look) continue;
          if (near(w.at, cam, w.size * look.r * MESH_NEAR)) continue; // (a mesh there: nearThings.js)
          if (eatenAt(w.at[0], w.at[1], w.at[2])) continue;
          add(w.at[0], w.at[1], w.at[2], w.size * look.r, 'wonder', w, null);
        }
        for (const rows of Object.values(sector.extras ?? {}))
          for (const row of rows) {
            const r = discRadius(row.kind, row.size);
            if (!r || row.gargantuan) continue;
            const at = rowAt(row, t);
            if (!near(at, cam, far + r) || eatenAt(at[0], at[1], at[2])) continue;
            add(at[0], at[1], at[2], r, 'extra', row, null);
          }
      }
      // (the writer sorts and keeps what it has room for; only a frame with more
      // than the budget's worth is picked first, the nearest kept)
      // (the gargantuans' discs first, so the room the writer keeps the nearest of has a place for them)
      giantList.length = 0;
      for (const g of giants) {
        if (g.gargantuan && eatenAt(g.at[0], g.at[1], g.at[2])) continue;
        const k = giantK(Math.hypot(g.at[0] - cam[0], g.at[1] - cam[1], g.at[2] - cam[2]), g).disc * jumpK;
        if (k > 0) for (const p of giantParts(g, cam)) giantList.push(p, k);
      }
      const room = Math.max(0, max - giantList.length / 2);
      const order = n > room ? pickDiscs(xyzr, n, cam, { far, max: room }) : null;
      const m = order ? order.length : n;
      writer.begin();
      for (let k = 0; k < m; k++) {
        const i = order ? order[k] : k;
        const x = xyzr[i * 4];
        const y = xyzr[i * 4 + 1];
        const z = xyzr[i * 4 + 2];
        const r = xyzr[i * 4 + 3];
        const dist = Math.hypot(x - cam[0], y - cam[1], z - cam[2]);
        if (dist > far + r) continue;
        // (whole within the far plane, a speck's past it: levels.js, with no reach of its own, since
        // what's built whole is skipped above)
        const w = what[i];
        // (and as much as its sector's specks show: a sector coming in fades its discs in with them)
        const reach = w.kind === 'extra' ? THING_NEAR * w.row.size : 0;
        const alpha = levelWeights(dist, { reach, far: w.kind === 'thing' ? THING_DISC : far }).disc * w.shown * jumpK;
        let c;
        let weather = null;
        // Both members resolve on the same approach. Stay at flight scale
        // throughout the range where near.js can still hold the mesh.
        const system = w.kind === 'star' ? w.row : w.kind === 'companion' ? w.star : null;
        const stellarNear = system ? Math.max(3000, buildReach(system) * LET_GO) : w.kind === 'wonder' && w.row.kind === 'pulsar' ? MESH_NEAR * r : 0;
        let lx = 0;
        let ly = 0;
        let lz = 0;
        let lift = 1;
        if (w.kind === 'thing' || w.kind === 'extra') {
          const kind = w.kind === 'thing' ? THING_KINDS[w.row.things.kind[w.star]].kind : w.row.kind;
          const l = lookOf(kind);
          if (w.kind === 'thing' && kind === 'rogue') ({ colour: c, weather } = worldDisc(latticeRow(w.row, w.star), w.kind));
          else c = rgb(l.color);
          if (kind === 'rogue') lift = ROGUE_DISC; // (no star: as dim as the body it gives way to, rogues.js)
          if (l.lit) {
            lx = -x;
            ly = -y;
            lz = -z;
          } else lift = THING_LIFT; // (a lamp or a glow: lit by itself, but never as bright as a star)
        } else if (w.kind === 'companion') {
          c = rgb(w.row.color);
        } else if (w.kind === 'star') {
          c = rgb(w.row.star.color);
        } else if (w.kind === 'planet') {
          ({ colour: c, weather } = worldDisc(w.row, w.kind));
          lx = w.star.at[0] - x;
          ly = w.star.at[1] - y;
          lz = w.star.at[2] - z;
          // (in as much of its star's light as it is built in, near.js: by the square of how far out it is,
          // so the disc hands over to a body as bright; never under DISC_LEAST, a far world still a mark to steer by)
          lift = Math.max(DISC_LEAST, lightShare(Math.hypot(lx, ly, lz), fullOf(w.star.star)));
        } else {
          const look = WONDER[w.row.kind];
          if (w.row.kind === 'rogue' && w.row.seed != null) ({ colour: c, weather } = worldDisc(w.row, w.kind));
          else c = rgb(look.color);
          if (!look.glow) {
            if (w.row.kind === 'rogue') lift = ROGUE_DISC; // (no star: as dim as the body it gives way to, rogues.js)
            lx = -x; // (lit from the way home, where the light of the middle is)
            ly = -y;
            lz = -z;
          }
        }
        // (a rock, ice or a derelict lumpy, seeded by where it is; a rogue world, a star or a planet a smooth ball)
        const lumpy = (w.kind === 'thing' && LUMPY.has(THING_KINDS[w.row.things.kind[w.star]].kind)) || (w.kind === 'extra' && LUMPY.has(w.row.kind)) || (w.kind === 'wonder' && w.row.kind === 'derelict');
        const rough = lumpy ? 0.05 + 0.95 * (((Math.abs(x * 0.0137 + z * 0.0291 + y * 0.0071) % 1) + 1) % 1) : 0;
        const id = w.kind === 'companion' ? `${w.star.id}:c${w.row.k}` : w.row.id;
        writer.push(x, y, z, r, c[0] * lift, c[1] * lift, c[2] * lift, lx, ly, lz, alpha, keyed ? (w.kind === 'thing' ? (keyOf(w.row.id) ^ Math.imul(w.row.things.slot[w.star] + 1, 0x9e3779b1)) >>> 0 : keyOf(id)) : -1, rough, weather, stellarNear);
      }
      // (the gargantuans: no key, so a sector coming in doesn't count them as pops; they fade
      // in on approach, before their meshes take over)
      for (let i = 0; i < giantList.length; i += 2) {
        const p = giantList[i];
        const l = p.light;
        writer.push(p.at[0], p.at[1], p.at[2], p.r, p.color[0], p.color[1], p.color[2], l ? l[0] : 0, l ? l[1] : 0, l ? l[2] : 0, giantList[i + 1], -1, p.rough);
      }
      writer.end();
      count = writer.count?.() ?? m;
    },
    count: () => count,
  };
}
