// The walls of a common room that is a ring (docs/superpowers/specs/
// 2026-12-03-hogwarts-houses-design.md): a round tower room is a ring of
// many short sides, Ravenclaw’s octagon a ring of eight. Each side is a run
// of the kit’s boxes, or, where it has an opening, its piers, a sill under
// it, a slab of wall with an arch cut through it (../parts/glass.js) and the
// wall over the head: a window to set a pane of the view in, a doorway to
// set a door in, or a bay (a deep window in a thick tower wall, with a seat).
//
//   ringWalls(kit, { r, n, h, thick, mat, start, at, open: { [side]: { w, sill, head, point } | { none, head } } })
//     → sides: [{ i, a, at: [x, z] (the inner face’s middle), len, ry (facing in), open }]
//     r: the inner faces’ distance from the middle (`at`: [x, z], the origin by default; an n-gon’s apothem),
//     a side i’s middle at angle
//     start + (i + ½)·2π/n (atan2(x, z): 0 is +z); ry turns a thing to face the middle from it; a side
//     `none` is left out (a wide opening of several sides: an alcove off the room), its wall from `head` up
//   onSide(side, along, out) → [x, z]: a point on a side, `along` its tangent, `out` from its face

import { archPanel } from '../parts/glass';

export function ringWalls(kit, { r, n, h, thick = 0.7, mat = 'ashlar', start = 0, at = [0, 0], open = {} }) {
  const step = (Math.PI * 2) / n;
  const len = 2 * (r + thick) * Math.tan(step / 2) + 0.04;
  const sides = [];
  for (let i = 0; i < n; i++) {
    const a = start + (i + 0.5) * step;
    const s = Math.sin(a);
    const c = Math.cos(a);
    const mid = [at[0] + s * (r + thick / 2), at[1] + c * (r + thick / 2)];
    const tan = [c, -s];
    const o = open[i] ?? null;
    if (!o) kit.box(mat, mid[0], 0, mid[1], len, h, thick, { ry: a });
    else if (o.none) {
      if (o.head != null && o.head < h) kit.box(mat, mid[0], o.head, mid[1], len, h - o.head, thick, { ry: a });
    }
    else {
      const w = Math.min(o.w, len - 0.3);
      const pier = (len - w) / 2;
      for (const k of [-1, 1]) {
        const off = k * (w / 2 + pier / 2);
        kit.box(mat, mid[0] + tan[0] * off, 0, mid[1] + tan[1] * off, pier, h, thick, { ry: a });
      }
      const sill = o.sill ?? 0;
      const head = Math.min(o.head ?? 2.6, h - 0.05);
      if (sill > 0) kit.box(mat, mid[0], 0, mid[1], w + 0.02, sill, thick, { ry: a });
      kit.add(mat, archPanel(w, head - sill - 0.02, thick, { point: o.point ?? 0.55, frame: 0.01 }), { at: [mid[0], sill, mid[1]], ry: a });
      if (head < h) kit.box(mat, mid[0], head, mid[1], w + 0.02, h - head, thick, { ry: a });
    }
    sides.push({ i, a, at: [at[0] + s * r, at[1] + c * r], len: 2 * r * Math.tan(step / 2), ry: a + Math.PI, open: o, thick });
  }
  return sides;
}

export const onSide = (side, along = 0, out = 0) => {
  const s = Math.sin(side.a);
  const c = Math.cos(side.a);
  return [side.at[0] + c * along + s * out, side.at[1] - s * along + c * out];
};

// the wall as the walk feels it: a ring of circles just behind the inner face, every `every` metres, none where
// `gaps` leave the way open ([angle, half-width in radians]); `bare` (no dark drawn under them)
export function ringSolids({ r, at = [0, 0], gaps = [], every = 0.7, pad = 0.35 }) {
  const n = Math.max(8, Math.ceil((Math.PI * 2 * r) / every));
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (gaps.some(([g, half]) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < half)) continue;
    out.push({ kind: 'circle', at: [at[0] + Math.sin(a) * (r + pad), at[1] + Math.cos(a) * (r + pad)], r: pad + 0.05, bare: true });
  }
  return out;
}

// a cone or a dome to be seen from inside: mirrored (its faces turned in) and its normals turned in with them,
// so the room’s light falls on the side you see
export function inward(geometry) {
  geometry.scale(-1, 1, 1);
  const n = geometry.attributes.normal;
  if (n) for (let i = 0; i < n.array.length; i++) n.array[i] = -n.array[i];
  return geometry;
}
