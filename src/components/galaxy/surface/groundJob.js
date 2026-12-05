// The free roam's new ground, all of it, from a middle: the grid's heights,
// the mesh's arrays, the ground map's texels and its heights, as roam.js
// makes them over frames, made in one go so a worker can (ground.worker.js)
// and the frame only puts them in. The same functions the frame's own path
// calls, so the ground is the same to the last bit whichever made it.
//
//   siteSlice(site, ground) → what of a site its ground and its paint read,
//     plain data a worker can be sent (`ground`: the land as the roam has it)
//   createGroundJobs({ site, relief, grid, map: { size, heightSize }, shade })
//     → (centre) → { heights, pos, nor, index, texels, lifted }
//     (`site` a slice; `texels` and `lifted` null with no map)

import { groundArrays } from './groundArrays';
import { groundPainter } from './groundPaint';
import { areaAt } from './roam';
import { heightGrid, makeHeight } from './terrain';

const pad = (t) => (t.kind === 'pad' && t.at ? [{ kind: 'pad', at: t.at, opts: { r: t.opts?.r, shape: t.opts?.shape } }] : []);

export const siteSlice = (site, ground = site.ground) => ({
  id: site.id,
  ground,
  grass: site.grass ?? null,
  water: site.water ? { level: site.water.level, kind: site.water.kind } : null,
  paving: site.paving ?? null,
  land: { at: site.land?.at ?? [0, 0] },
  // (what the grass keeps off: the places' flats and the landing pads)
  things: (site.things ?? []).flatMap(pad),
  places: (site.places ?? []).map((p) => ({ at: p.at, flat: p.flat ?? null, things: (p.things ?? []).flatMap(pad) })),
});

const clamp01 = (v) => (v > 0 ? (v < 1 ? v : 1) : 0); // (NaN goes to 0)
const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

export function createGroundJobs({ site, relief = 0, grid: gridOpts = {}, map = null, shade = [] }) {
  const height = makeHeight(site.ground, { relief });
  return (centre) => {
    const grid = heightGrid(height, { ...gridOpts, centre });
    const arrays = groundArrays(grid);
    arrays.step(Infinity);
    const out = { heights: grid.heights, pos: arrays.pos, nor: arrays.nor, index: arrays.index, texels: null, lifted: null };
    if (!map) return out;
    // (the map as lib/three/groundmap paints it: sRGB bytes, the grass in the alpha)
    const painter = groundPainter(site, grid, { shade });
    const area = areaAt(centre);
    const { size, heightSize: hs } = map;
    const texels = new Uint8Array(size * size * 4);
    const c = [0, 0, 0];
    for (let j = 0; j < size; j++) {
      const z = area.z0 + ((j + 0.5) / size) * area.d;
      for (let i = 0; i < size; i++) {
        const g = painter.paint(area.x0 + ((i + 0.5) / size) * area.w, z, c);
        const k = (j * size + i) * 4;
        texels[k] = Math.round(toSrgb(clamp01(c[0])) * 255);
        texels[k + 1] = Math.round(toSrgb(clamp01(c[1])) * 255);
        texels[k + 2] = Math.round(toSrgb(clamp01(c[2])) * 255);
        texels[k + 3] = Math.round(clamp01(g) * 255);
      }
    }
    const lifted = new Float32Array(hs * hs);
    for (let j = 0; j < hs; j++) for (let i = 0; i < hs; i++) lifted[j * hs + i] = painter.height(area.x0 + ((i + 0.5) / hs) * area.w, area.z0 + ((j + 0.5) / hs) * area.d);
    return { ...out, texels, lifted };
  };
}
