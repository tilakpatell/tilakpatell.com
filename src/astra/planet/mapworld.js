// A world for the engine (./lattice.js) from a published planet map: the
// height tiles that scripts/houdini/world/planet/publish.py writes under
// planet/map/vNNN/tiles/ (docs/worldmaking/planet.md, "The published map").
//
// Level L of the map has T·2^L samples a face side (T = 256), cell-centred:
// sample (i, j) of a face sits at s = −1 + (2i + 1)/M, t = −1 + (2j + 1)/M
// (./cubeface.js's faces and (s, t)). Tile (L, face, tj, ti) holds samples
// [ti·T, ti·T + T) by [tj·T, tj·T + T), row 0 first, as uint16:
// h = heightMinM + v·heightStepM. Levels 0…4 cover every face; finer ones
// only round the region, so a direction falls back to the finest level whose
// tiles are there.
//
// heightFn(dir, footprint) reads the level whose cells are about the
// footprint (never finer, so a coarse lattice level does not alias), bilinear
// between the four samples round the direction, across tile edges; at a
// face's edge the samples are clamped to the face. A tile not (yet) loaded
// sends the read to the next coarser level, so the world is whole at once
// from level 0 and sharpens as tiles arrive.
//
// Pure: runs in Node and in a worker. Fetching is the caller's (mapTiles).
//
//   mapWorld({ R, tile = 256, levels, heightMinM, heightStepM, hmin, hmax, getTile })
//     → { R, heightFn, hmin, hmax, levelFor }; getTile(L, face, tj, ti) → Uint16Array | null
//   mapTiles(fetchBytes) → { getTile, need(L, face, tj, ti), pending }: a cache; need starts a
//     fetch of tiles/<L>/<face>/<tj>_<ti>.h.bin by fetchBytes(path) → Promise<ArrayBuffer>

import { faceOf } from './cubeface.js';

export function mapWorld({ R, tile = 256, levels, heightMinM, heightStepM, hmin, hmax, getTile }) {
  const ARC = Math.PI / 2;
  const cell0 = (R * ARC) / tile; // metres a sample at level 0
  const at = { face: 0, s: 0, t: 0 };

  // one sample at level L, or undefined when its tile is missing
  function sample(L, face, i, j) {
    const M = tile << L;
    i = i < 0 ? 0 : i >= M ? M - 1 : i;
    j = j < 0 ? 0 : j >= M ? M - 1 : j;
    const data = getTile(L, face, (j / tile) | 0, (i / tile) | 0);
    if (!data) return undefined;
    return heightMinM + data[(j % tile) * tile + (i % tile)] * heightStepM;
  }

  function levelFor(footprint) {
    if (!(footprint > 0)) return levels - 1;
    const L = Math.floor(Math.log2(cell0 / footprint));
    return L < 0 ? 0 : L >= levels ? levels - 1 : L;
  }

  function readAt(L, face, s, t) {
    const M = tile << L;
    const x = ((s + 1) * M) / 2 - 0.5, y = ((t + 1) * M) / 2 - 0.5;
    const i0 = Math.floor(x), j0 = Math.floor(y);
    const ax = x - i0, ay = y - j0;
    const a = sample(L, face, i0, j0), b = sample(L, face, i0 + 1, j0);
    const c = sample(L, face, i0, j0 + 1), d = sample(L, face, i0 + 1, j0 + 1);
    if (a === undefined || b === undefined || c === undefined || d === undefined) return undefined;
    return (a * (1 - ax) + b * ax) * (1 - ay) + (c * (1 - ax) + d * ax) * ay;
  }

  function heightFn(dir, footprint) {
    faceOf(dir, at);
    for (let L = levelFor(footprint); L >= 0; L--) {
      const h = readAt(L, at.face, at.s, at.t);
      if (h !== undefined) return h;
    }
    return 0;
  }

  return { R, heightFn, hmin, hmax, levelFor };
}

export function mapTiles(fetchBytes) {
  const have = new Map();
  const pending = new Map();
  const key = (L, face, tj, ti) => `${L}/${face}/${tj}_${ti}`;
  return {
    pending,
    getTile: (L, face, tj, ti) => have.get(key(L, face, tj, ti)) || null,
    need(L, face, tj, ti) {
      const k = key(L, face, tj, ti);
      if (have.has(k) || pending.has(k)) return pending.get(k) || Promise.resolve(have.get(k));
      const p = fetchBytes(`tiles/${k}.h.bin`).then(
        (buf) => {
          pending.delete(k);
          if (!buf) return null;
          const v = new Uint16Array(buf);
          have.set(k, v);
          return v;
        },
        () => {
          pending.delete(k);
          return null;
        },
      );
      pending.set(k, p);
      return p;
    },
  };
}
