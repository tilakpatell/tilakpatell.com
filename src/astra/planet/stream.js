// Which chunks to make next, which to keep and which to let go
// (docs/superpowers/specs/2026-12-16-astra-planet-engine-design.md,
// section 2). The selection (./select.js) asks `bounds` for every node it
// visits; a node that is not built yet is wished for, and drawn by its parent
// meanwhile (so a level's children are wished for only once it stands).
// Wishes go to the workers by distance over size, nearest first: a chunk
// near the eye and a coarse one far off, which look the same size, are as
// urgent as each other; a few are in flight at a time. The
// chunks kept are the ones used most lately, up to a count; the six faces'
// roots are never let go, so there is always a planet to draw.
//
// Pure: no worker, no GPU; the host sends the jobs and hands back the chunks.
//
//   createStream({ R, maxResident, maxInFlight }) → {
//     begin(eye) → starts a frame (eye: [x, y, z] metres from the planet's centre),
//     bounds(face, L, i, j) → the built chunk, or null (and wished for),
//     jobs() → [{ id, face, level, i, j }] to send now, best first,
//     done(chunk) → [chunks let go] (the host frees what it drew them with),
//     resident() → how many are kept, inFlight() → how many are being made }

import { dirOf, nodeKey } from './cubeface.js';

export function createStream({ R, maxResident = 3000, maxInFlight = 8 }) {
  const kept = new Map(); // key → { chunk, used }
  const flying = new Set();
  let wished = new Map();
  let frame = 0, eye = [0, 0, 0], ids = 0;
  const d = [0, 0, 0];

  const distance2 = ({ face, level, i, j }) => {
    const m = 2 ** level;
    dirOf(face, (2 * i + 1 - m) / m, (2 * j + 1 - m) / m, d);
    return (d[0] * R - eye[0]) ** 2 + (d[1] * R - eye[1]) ** 2 + (d[2] * R - eye[2]) ** 2;
  };

  return {
    begin(at) {
      frame++;
      eye = at;
      wished = new Map();
    },
    bounds(face, L, i, j) {
      const key = nodeKey(face, L, i, j);
      const k = kept.get(key);
      if (k) { k.used = frame; return k.chunk; }
      if (!flying.has(key)) wished.set(key, { face, level: L, i, j });
      return null;
    },
    jobs() {
      const room = maxInFlight - flying.size;
      if (room <= 0 || !wished.size) return [];
      // distance over the node's size: d · 2^L (squared)
      const list = [...wished.entries()].map(([key, n]) => ({ key, n, rank: distance2(n) * 4 ** n.level }));
      list.sort((a, b) => a.rank - b.rank || a.n.level - b.n.level);
      return list.slice(0, room).map(({ key, n }) => {
        flying.add(key);
        wished.delete(key);
        return { id: ++ids, ...n };
      });
    },
    done(chunk) {
      flying.delete(chunk.key);
      kept.set(chunk.key, { chunk, used: frame });
      if (kept.size <= maxResident) return [];
      // let go of the least lately used, never this frame's and never a root
      const old = [...kept.entries()].filter(([, v]) => v.used < frame && v.chunk.level > 0).sort((a, b) => a[1].used - b[1].used);
      const out = [];
      for (const [key, v] of old) {
        if (kept.size <= maxResident) break;
        kept.delete(key);
        out.push(v.chunk);
      }
      return out;
    },
    resident: () => kept.size,
    inFlight: () => flying.size,
  };
}
