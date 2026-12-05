// The castle’s pennants: a long tapering flag on a pole above the finial of
// each lesser tower’s cone (a great tower carries a vane instead), in the
// four houses’ colours by turns, plain cloth with a darker hem, all streaming
// the one way the wind blows up there and rippling down their length, the
// tip most. One mesh and one draw for every flag; the ripple is in the
// vertex shader on the castle’s own clock. Cloth answers the light as cloth:
// matte, lit through from behind a little (a thin flag against the sun
// glows), both faces the same. Mid and up; low has none.
//
//   FLAG: { pole, len, w, segs } the pennant’s measure, m
//   flagSites(plan) → [{ at: [x, y, z] (the pole’s foot, on the finial), house }] (pure)
//   createFlags({ house, time }) → { mesh, dispose() }   time: the castle’s uTime node

import * as THREE from 'three';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import { attribute, float, sin, vec3 } from 'three/tsl';
import { onPosition } from '../../../../lib/three/hookNodes';
import { CASTLE_FLOOR } from '../../rules/places';
import { PLAN } from './plan';

export const FLAG = { pole: 3.4, len: 3.6, w: 1.15, segs: 10 };
// (the houses’ cloth, sRGB: a scarlet, a blue, a yellow ochre, a green; dyed, not bright)
const CLOTH = [0x8c1c1c, 0x1d3466, 0xb8892a, 0x1e4a2c];
const WIND = Math.PI * 0.62; // the way they stream, x and z: off the mountains behind the castle, out over the lake
const GREAT = 5.5; // a tower this wide or wider has a vane (parts.js’s cone), not a flag

// The finial’s top on each lesser tower’s cone (parts.js’s tower: its cone stands on the wall’s top, or on its
// battlement’s lead, 0.3 m up; the finial rises 3.1 m over the cone’s point).
export function flagSites(plan = PLAN) {
  return plan
    .filter((p) => p.kind === 'tower' && (p.roof ?? 'cone') !== 'flat' && p.cone !== false && p.r + (p.stage?.out ?? 0) <= GREAT)
    .map((p, i) => {
      const both = (p.roof ?? 'cone') === 'both';
      const h = p.cone?.h ?? p.r * (both ? 2.4 : 2.6);
      const y = (p.base ?? CASTLE_FLOOR) + p.h + (both ? 0.3 : 0) + h + 2.6;
      return { id: p.id, at: [p.at[0], y, p.at[1]], house: i % CLOTH.length };
    });
}

// A pennant’s strip in its own frame: x along it from the pole (0…len), y up; its uv.x the share along it,
// for the ripple; a pole under it, its uv.x 0 so it stands still.
function pennant(geo, { at, house }) {
  const { len, w, segs, pole } = FLAG;
  const c = new THREE.Color(CLOTH[house]).convertSRGBToLinear();
  const hem = c.clone().multiplyScalar(0.55);
  const dir = [Math.cos(WIND), Math.sin(WIND)];
  const top = at[1] + pole;
  const P = (u, v) => [at[0] + dir[0] * u * len, top - w * 0.5 - v * w * 0.5 * (1 - u * 0.92), at[2] + dir[1] * u * len];
  const base = geo.pos.length / 3;
  for (let k = 0; k <= segs; k++) {
    const u = k / segs;
    for (const v of [-1, -0.8, 0.8, 1]) {
      geo.pos.push(...P(u, v));
      geo.along.push(u);
      const col = Math.abs(v) > 0.9 || k === segs ? hem : c;
      geo.col.push(col.r, col.g, col.b);
    }
  }
  for (let k = 0; k < segs; k++)
    for (let s = 0; s < 3; s++) {
      const a = base + k * 4 + s;
      geo.idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
    }
  // the pole: a thin square staff from the finial to over the flag, dark iron
  const iron = [0.02, 0.02, 0.022];
  const r = 0.045;
  const b = geo.pos.length / 3;
  for (const y of [at[1], top + 0.25])
    for (const [dx, dz] of [[-r, -r], [r, -r], [r, r], [-r, r]]) {
      geo.pos.push(at[0] + dx, y, at[2] + dz);
      geo.along.push(0);
      geo.col.push(...iron);
    }
  for (let s = 0; s < 4; s++) {
    const a = b + s;
    const n = b + ((s + 1) % 4);
    geo.idx.push(a, n, a + 4, n, n + 4, a + 4);
  }
}

export function createFlags({ house = null, time = null, plan = PLAN } = {}) {
  const geo = { pos: [], along: [], col: [], idx: [] };
  for (const site of flagSites(plan)) pennant(geo, site);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(geo.pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(geo.col, 3));
  g.setAttribute('aAlong', new THREE.Float32BufferAttribute(geo.along, 1));
  g.setIndex(geo.idx);
  g.computeVertexNormals();
  const opts = { vertexColors: true, side: THREE.DoubleSide };
  const material = house ? house.material(opts) : new MeshLambertNodeMaterial(opts);
  const t = time ?? float(0);
  // the ripple: a wave running down the flag from the pole, across it (sideways to the wind) and a little up
  // and down, growing toward the tip; each flag its own phase from where it stands
  onPosition(
    material,
    (p) => {
      const u = attribute('aAlong', 'float');
      const phase = p.x.mul(0.37).add(p.z.mul(0.61));
      const wave = sin(t.mul(5.2).sub(u.mul(7.5)).add(phase)).mul(u.pow(1.2)).mul(0.32);
      const flap = sin(t.mul(8.3).sub(u.mul(11)).add(phase.mul(1.7))).mul(u.pow(2)).mul(0.1);
      const side = vec3(-Math.sin(WIND), 0, Math.cos(WIND));
      return p.add(side.mul(wave)).add(vec3(0, flap, 0)).sub(vec3(Math.cos(WIND), 0, Math.sin(WIND)).mul(u.mul(u).mul(0.18)));
    },
    'castle:flags:wind',
  );
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'castle:flags';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return {
    mesh,
    dispose() {
      g.dispose();
      material.dispose();
    },
  };
}
