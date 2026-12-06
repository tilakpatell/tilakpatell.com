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
//   createFarCastle({ house, ground, night }) → { mesh, group (the same: Lane A’s name), material, set(night), dispose }
//     night: a uniform node to share (the near castle’s uNight), else its own;
//     set takes the windows’ 0…1, or a light with its `windows` (rules/clock.js’s light())

import * as THREE from 'three';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import { attribute, float, fwidth, max, min, mix, sin, smoothstep, step, texture, uniform, uv, vec3 } from 'three/tsl';
import { onColor } from '../../../../lib/three/hookNodes';
import { loadTexture } from '../../../../lib/three/textures';
import { createMesh } from './mesh';
import { PARTS } from './parts';
import { PLAN } from './plan';
import { heightAt } from '../terrain';
import { seeded } from '../../../../lib/seeded';

export const FAR = { low: 0, mid: 150, high: 300, ultra: 420 };

export function buildFarGeometry({ ground = heightAt } = {}) {
  const mesh = createMesh({ unitUV: 'glass' });
  const ctx = { mesh, ground, far: true, rng: seeded(11) };
  for (const p of PLAN) PARTS[p.kind](ctx, p);
  return mesh.merged({ glass: ['glass'], surfaces: { ashlar: 1, dressed: 1, rubble: 2, slate: 3 } });
}

export function createFarCastle({ house = null, ground = heightAt, night = null } = {}) {
  const geometry = buildFarGeometry({ ground });
  const uNight = night ?? uniform(0);
  const material = house ? house.material({ vertexColors: true }) : new MeshLambertNodeMaterial({ vertexColors: true });
  // (the stone a touch darker than its tone: the near castle’s scans and its weathering darken it about so much)
  material.color.setScalar(0.86);
  // The low tier can walk right up to this mesh. Its walls and roof use the
  // same scans as the close castle, packed into one small mipmapped read.
  const neutral = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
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
  const glow = float(3.2).div(panesPerPixel.mul(panesPerPixel).mul(4).add(1));
  // At the jambs and sill a pixel centred on the boundary is half lit.
  // The arch silhouette itself is still covered by the geometric samples.
  const edge = min(uv(), uv().oneMinus()).div(footprint.max(0.0001)).add(0.5).clamp(0, 1);
  material.emissiveNode = hue.mul(on).mul(glow).mul(edge.x).mul(edge.y);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'hogwarts:castle:far';
  return {
    mesh,
    group: mesh,
    material,
    uNight,
    set(n) {
      if (!night) uNight.value = typeof n === 'number' ? n : (n?.windows ?? 0);
    },
    dispose() {
      disposed = true;
      neutral.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
