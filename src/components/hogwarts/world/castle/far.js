// The castle far off: the whole of it as one mesh and one draw, the plan
// (plan.js) built at the kit’s far cut (fewer sides round a tower, no
// merlons, sills, steps or pinnacles), every part’s colour baked into its
// vertices, and its windows in the same mesh, lit by the same night as the
// near castle’s (each window on its own threshold, so the far castle comes
// on at dusk one window at a time too). Past `FAR` metres from the castle
// this is all that is drawn of it, and on low it is the castle at every
// distance. The landing (the planet’s shore, far across the water) draws
// the same.
//
//   FAR: { low, mid, high, ultra }: metres from the castle past which only this is drawn (0: always)
//   buildFarGeometry({ ground }) → BufferGeometry (its `aLit` 2 where nothing shines)
//   buildFarParts({ ground, apart }) → { main, pieces: { kind: BufferGeometry } }: the kinds in `apart` each a geometry
//     of its own, the rest in `main`, the windows the same draws of one sequence as in buildFarGeometry
//   createFarCastle({ house, ground, night, eye, apart }) → { mesh, group (the same: Lane A’s name), pieces: { kind: Mesh },
//     full (the whole castle in one geometry, for the lake’s mirror), material, set(night), dispose }
//     apart: the kinds that stand as models where the grounds are (castle.js’s MODELLED): each a mesh under
//     `mesh`, to be put away while its model is drawn in its place. Built into the one mesh, the greenhouses
//     stood inside the greenhouse models at every distance on low, their glass fighting the models’ and
//     their ridge bars standing out over the roofs as black slots in the sky.
//     night: a uniform node to share (the near castle’s uNight), else its own;
//     eye: a uniform node, the hour’s exposure (the near castle’s uEye): given, the windows’ light is set against
//     it as the near castle’s is, a candle’s amber at any hour; without one (the universe map’s landing) as it was;
//     set takes the windows’ 0…1, or a light with its `windows` (rules/clock.js’s light())

import * as THREE from 'three';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { attribute, float, fwidth, max, min, mix, sin, smoothstep, step, texture, uniform, uv, vec3 } from 'three/tsl';
import { onColor } from '../../../../lib/three/hookNodes';
import { loadTexture } from '../../../../lib/three/textures';
import { createMesh } from './mesh';
import { PARTS } from './parts';
import { PLAN } from './plan';
import { heightAt } from '../terrain';
import { seeded } from '../../../../lib/seeded';

export const FAR = { low: 0, mid: 150, high: 300, ultra: 420 };

const SURFACES = { ashlar: 1, dressed: 1, rubble: 2, slate: 3 };

export function buildFarParts({ ground = heightAt, apart = [] } = {}) {
  const main = createMesh({ unitUV: 'glass' });
  const pieces = new Map(apart.map((kind) => [kind, createMesh({ unitUV: 'glass' })]));
  // (one pass in the plan’s order whichever mesh a part goes to, so each window’s threshold is the draw it
  // always was: the boathouse’s windows take theirs from the same sequence as every part after it)
  const rng = seeded(11);
  for (const p of PLAN) PARTS[p.kind]({ mesh: pieces.get(p.kind) ?? main, ground, far: true, rng }, p);
  const merge = (m) => m.merged({ glass: ['glass'], surfaces: SURFACES });
  return { main: merge(main), pieces: Object.fromEntries([...pieces].map(([kind, m]) => [kind, merge(m)])) };
}

export function buildFarGeometry({ ground = heightAt } = {}) {
  return buildFarParts({ ground }).main;
}

export function createFarCastle({ house = null, ground = heightAt, night = null, eye = null, apart = [] } = {}) {
  const built = buildFarParts({ ground, apart });
  const geometry = built.main;
  const parts = Object.values(built.pieces);
  // (the lake mirrors the whole castle, the pieces with it: their models are not all mirrored)
  const full = parts.length ? mergeGeometries([geometry, ...parts]) : geometry;
  const uNight = night ?? uniform(0);
  const material = house ? house.material({ vertexColors: true }) : new MeshLambertNodeMaterial({ vertexColors: true });
  // (the stone a touch darker than its tone: the near castle’s scans and its weathering darken it about so much)
  material.color.setScalar(0.86);
  // The low tier can walk right up to this mesh. Its walls and roof use the
  // same scans as the close castle, packed into one small mipmapped read.
  const neutral = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  // (linear, as the masonry that takes its place: nearest is unfilterable, no sampler, and a program built across
  // the swap was declared for one and bound for the other)
  neutral.minFilter = neutral.magFilter = THREE.LinearFilter;
  neutral.needsUpdate = true;
  const masonry = texture(neutral);
  const surface = attribute('aSurface', 'float').mul(3);
  onColor(material, (d) => {
    const roof = surface.greaterThan(2.5);
    const sample = masonry.sample(uv().mul(roof.select(1 / 3, 1 / 2.5)));
    const stone = surface.lessThan(1.5).select(sample.r, sample.g);
    const signal = roof.select(sample.b, stone).sub(128 / 255);
    return d.rgb.mul(surface.greaterThan(0.5).select(signal.mul(1.25).add(1), 1));
  }, 'castle:distant-masonry', { masonry });
  let disposed = false;
  if (typeof document !== 'undefined')
    loadTexture('/cc0/castle/masonry.png', { color: false, wrap: true }).then((t) => {
      if (!disposed) masonry.value = t;
    }).catch(() => {});
  const aLit = attribute('aLit', 'float');
  const glass = step(aLit, 1.5);
  const on = smoothstep(aLit.sub(0.05), aLit.add(0.05), uNight).mul(glass);
  const hue = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.62, 0.3), sin(aLit.mul(97.3)).mul(0.5).add(0.5));
  // A single sample of a subpixel window used to flash at full HDR intensity
  // as the camera bobbed. Taper the light by the pane's narrowest projected
  // dimension, including on edge-on towers and the lake's smaller mirror.
  const footprint = fwidth(uv());
  const panesPerPixel = max(footprint.x, footprint.y);
  const glow = (eye ? float(1.7).div(eye.max(0.5)) : float(3.2)).div(panesPerPixel.mul(panesPerPixel).mul(4).add(1));
  // At the jambs and sill a pixel centred on the boundary is half lit.
  // The arch silhouette itself is still covered by the geometric samples.
  const edge = min(uv(), uv().oneMinus()).div(footprint.max(0.0001)).add(0.5).clamp(0, 1);
  material.emissiveNode = hue.mul(on).mul(glow).mul(edge.x).mul(edge.y);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'hogwarts:castle:far';
  const pieces = {};
  for (const [kind, g] of Object.entries(built.pieces)) {
    const piece = new THREE.Mesh(g, material);
    piece.name = `hogwarts:castle:far:${kind}`;
    mesh.add(piece);
    pieces[kind] = piece;
  }
  return {
    mesh,
    group: mesh,
    pieces,
    full,
    material,
    uNight,
    set(n) {
      if (!night) uNight.value = typeof n === 'number' ? n : (n?.windows ?? 0);
    },
    dispose() {
      disposed = true;
      neutral.dispose();
      geometry.dispose();
      for (const g of parts) g.dispose();
      if (full !== geometry) full.dispose();
      material.dispose();
    },
  };
}
