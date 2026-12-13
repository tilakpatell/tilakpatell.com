// The deep field: every galaxy out there, not the biggest few alone.
// ./galaxyField.js draws the ones biggest on the sky, with their arms and
// their dust; this is the rest of them, out to the field's reach, each a
// real galaxy of lib/space/galaxies.js where it lies, drawn small and faint
// as it is far (./deepField.js). So the dark between the stars is full of
// them, as a long exposure's is, and every smudge is a place: fly at one and
// it grows into one of the near field's, then the band round you.
//
// Its rows are made once a galaxy's cell (GALAXY_CELL sectors) is crossed,
// a slab of cells a step so no frame pays for the whole walk, and written
// about the place they were made from. Where each one is on the sky, how big
// and how bright, is worked out on the chip from the ship's place
// (DEEP_GLSL: the near field's own rules, ./galaxies.js's galaxyDrawn and
// galaxyLight), so flying moves none of the work here.
//
// A galaxy behind the band's own plane is dimmed (avoidance): a disc of
// stars and dust hides what is behind it, and the band's dark lanes would
// otherwise have far galaxies shining through them.
//
// DEEP_SKY → { rings: cells each way a tier walks, soft: of the field's reach (its rings, in cells) where a
//   galaxy starts to fade, avoid: how much of one the band's plane hides at its middle, avoidWide: that
//   dimming's width over the band's, inside: how much fainter the whole deep field is from inside a galaxy
//   (its own glow over them, as the night's over the faint stars), band: the band's width far from its
//   heart and at it (./shaders.js) }
// deepRings({ small, level }) → cells each way; deepMost(rings) → (2·rings + 1)³, one galaxy a cell at most
// deepBuild(point, { rings, home }) → { origin, cell, rows, done, step(slabs = 1) → done }: every galaxy the cells
//   round the point's cell show (galaxyShown: home's is the near field's), a slab of cells a step; a row is
//   { id, at: [x, y, z] less origin, reach, kind, axis, u, v (its disc's two ways), arms, wind, seed, old, young }
// deepFade(dist, rings) → 1 … 0: whole to DEEP_SKY.soft of the field's reach, none at it
// deepInside(band) → 1 … 1 − DEEP_SKY.inside: the deep field out between the galaxies, and inside one
// bandWidth(near) → the band's width, as ./shaders.js's lookFrag has it
// avoidance(lat, width, band) → 1 − DEEP_SKY.avoid … 1 (lat: the way to it along the band's axis; band: how much
//   band there is, 0 out between the galaxies)
// DEEP_GLSL → deepDrawn, deepLight, deepFade, deepInside and avoidance, for the chip

import { SECTOR } from '../../../lib/space/address';
import { GALAXY_CELL, galaxyCell, galaxyShown } from '../../../lib/space/galaxies';
import { GALAXY_LIGHT_LEAST, GALAXY_SKY, discWays } from './galaxies';

export const DEEP_SKY = Object.freeze({
  rings: Object.freeze({ ultra: 9, high: 9, mid: 7, low: 5 }),
  soft: 0.7,
  avoid: 0.95,
  avoidWide: 1.8,
  inside: 0.5,
  band: Object.freeze([0.11, 0.2]),
});

const CELL = GALAXY_CELL * SECTOR;

export const deepRings = ({ small = false, level = null } = {}) => (small ? DEEP_SKY.rings.low : (DEEP_SKY.rings[level] ?? DEEP_SKY.rings.mid));
export const deepMost = (rings) => (2 * rings + 1) ** 3;

const num = (v) => (Number.isFinite(v) ? v : 0);

export function deepBuild(point, { rings = DEEP_SKY.rings.mid, home = null } = {}) {
  const origin = [0, 1, 2].map((i) => num(point?.[i]));
  const cell = galaxyCell(origin);
  const rows = [];
  let z = -rings;
  const b = {
    origin,
    cell,
    rows,
    done: false,
    step(slabs = 1) {
      for (let n = 0; n < slabs && z <= rings; n++, z++)
        for (let y = -rings; y <= rings; y++)
          for (let x = -rings; x <= rings; x++) {
            const g = galaxyShown(cell[0] + x, cell[1] + y, cell[2] + z, { home });
            if (!g) continue;
            const { u, v } = discWays(g.axis);
            rows.push({ id: g.id, at: [g.at[0] - origin[0], g.at[1] - origin[1], g.at[2] - origin[2]], reach: g.reach, kind: g.kind, axis: g.axis, u, v, arms: g.arms, wind: g.wind, seed: g.seed, old: g.old, young: g.young });
          }
      b.done = z > rings;
      return b.done;
    },
  };
  return b;
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const deepFade = (dist, rings) => 1 - smooth(DEEP_SKY.soft * rings * CELL, rings * CELL, dist);

export const deepInside = (band) => 1 - DEEP_SKY.inside * Math.min(1, Math.max(0, band));

export const bandWidth = (near) => DEEP_SKY.band[0] + (DEEP_SKY.band[1] - DEEP_SKY.band[0]) * near;

export function avoidance(lat, width, band) {
  const w = width * DEEP_SKY.avoidWide;
  return 1 - DEEP_SKY.avoid * Math.min(1, Math.max(0, band)) * Math.exp(-(lat * lat) / (w * w));
}

const glsl = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
// (deepFade's reach is the field's, in the map's units: a uniform, as a tier's rings are its own)
export const DEEP_GLSL = /* glsl */ `
float deepDrawn(float span) {
  return span >= ${glsl(GALAXY_SKY.near)} ? span : ${glsl(GALAXY_SKY.near)} * pow(span / ${glsl(GALAXY_SKY.near)}, ${glsl(GALAXY_SKY.grow)});
}
float deepLight(float span) {
  return ${glsl(GALAXY_LIGHT_LEAST)} + (1.0 - ${glsl(GALAXY_LIGHT_LEAST)}) * clamp(log(max(span, 1e-12) / ${glsl(GALAXY_SKY.least)}) / log(${glsl(GALAXY_SKY.near)} / ${glsl(GALAXY_SKY.least)}), 0.0, 1.0);
}
float deepFade(float dist, float reach) {
  return 1.0 - smoothstep(${glsl(DEEP_SKY.soft)} * reach, reach, dist);
}
float deepInside(float band) {
  return 1.0 - ${glsl(DEEP_SKY.inside)} * clamp(band, 0.0, 1.0);
}
float avoidance(float lat, float width, float band) {
  float w = width * ${glsl(DEEP_SKY.avoidWide)};
  return 1.0 - ${glsl(DEEP_SKY.avoid)} * clamp(band, 0.0, 1.0) * exp(-lat * lat / (w * w));
}`;
