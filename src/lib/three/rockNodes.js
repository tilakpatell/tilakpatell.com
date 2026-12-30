// rock.js on the node renderer: one material for every rock on the
// universe map, pitted by 3D noise in the rock's own space on `high` and
// `mid` (the pits darker and a little rougher, the light catching their
// edges), now a node material and hooks (./hookNodes.js) over the noise's
// TSL twin (./noiseNodes.js), with the same names, arguments and uniforms.
// What differs on the node renderer: ROCK_RELIEF is a uniform node (the
// pace still writes its .value), and rockHook returns the material's node
// twin (asNode), the one to draw with; on `low` it leaves the material be,
// as rock.js does.
//
// rng and rock (and mergeByPosition) are rock.js's, copied: rock.js holds
// its GLSL beside them, so importing them would bring it into a 'nodes'
// world's closure (FL4 deletes the original, and this copy is the one left).
//
// rockMaterial({ scale }) → a MeshStandardNodeMaterial in two tones (rock.js's `stone` layers,
//   like its cracks and grit, are not yet twinned: FL4's port takes them with the rest)
// ROCK_RELIEF: a uniform node, 1; every rock's relief at once
// rockHook(material, { scale }) → the node material, pitted after any hook on it
// rock(seed, { craters }) → a lumpy rock's geometry, about a unit across; rng(seed)

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { abs, cross, dFdx, dFdy, dot, float, fwidth, length, materialRoughness, min, modelWorldMatrix, normalize, positionGeometry, positionView, sign, smoothstep, uniform, varying, vec3, vec4 } from 'three/tsl';
import { asNode, instanceMatrixOf, keyed, onColor, onNormal } from './hookNodes';
import { noiseWith } from './noiseNodes';

export { grained, rng, rock, stone } from './stone';

// GLSL's smoothstep(a, b, x) with a > b (falling), as the GLSL read it
const fall = (a, b, x) => smoothstep(b, a, x).oneMinus();

export const ROCK_RELIEF = uniform(1);
// (rock.js's, held equal: on the node renderer nothing reads the fill yet, the space light's finish being GLSL)
export { AIRLESS, airless, surge } from './airless'; // (the node material is not yet taught them: the asteroids' hand-off)
export const ROCK_FILL = 0; // (rock.js's: no fill since 2026-12-14)

// (a `tier` given is not read: every tier is pitted alike, as rock.js's)
export function rockMaterial({ scale = 1, paint = 1 } = {}) {
  return rockHook(
    new MeshStandardNodeMaterial({
      roughness: 0.92,
      metalness: 0,
      envMapIntensity: 0.4,
    }),
    { scale, paint },
  );
}

export function rockHook(mat, { scale = 1, paint = 1 } = {}) {
  // (stone, whatever the tier, as rock.js's)
  mat.metalness = 0;
  mat.userData.fill = ROCK_FILL;
  const m = asNode(mat);
  m.metalness = 0;
  m.userData.fill = ROCK_FILL;
  // (the pits shade it: its faces needn't be flat to read as rock)
  m.flatShading = false;
  const u = {
    uRockScale: uniform(4 * scale),
    uSeed: uniform(new THREE.Vector3(17, 3, 41)),
    uRockRelief: ROCK_RELIEF,
    uRockPaint: uniform(paint), // (rock.js's: how much of the pits is laid on, their colour, roughness and relief)
  };
  m.userData.rock = u;
  const { noise } = noiseWith(u.uSeed);
  const rockPits = (p) =>
    noise(p.mul(u.uRockScale))
      .mul(0.7)
      .add(noise(p.mul(u.uRockScale).mul(2.7).add(11.0)).mul(0.3));

  // what the color, roughness and normal steps share, made once a build
  // (the instance's matrix is the builder's to give)
  const builds = new WeakMap();
  const parts = (builder) => {
    let k = builds.get(builder);
    if (k) return k;
    // where on the noise: the rock's own space, each instance moved along
    // it by where it is, so no two rocks of a shape are pitted the same
    // (and how big the rock is in the world, so the pits' slope is the same at any size)
    const im = instanceMatrixOf(builder);
    const obj = varying(im ? positionGeometry.add(im.mul(vec4(0, 0, 0, 1)).xyz.mul(0.37)) : positionGeometry, 'vRockObj');
    const size = varying(length(modelWorldMatrix.mul(vec4(im ? im.mul(vec4(1, 0, 0, 0)).xyz : vec3(1, 0, 0), 0)).xyz), 'vRockSize');
    const h = rockPits(obj).toVar('rockH');
    const pit = fall(0.05, -0.45, h).mul(u.uRockPaint).toVar('rockPit');
    // (the pits' colour whatever the pace; their relief, below, flat from its step 3)
    const show = fall(0.6, 0.2, length(fwidth(obj)).mul(u.uRockScale)).toVar('rockShow');
    k = { h, pit, show, size };
    builds.set(builder, k);
    return k;
  };

  // the pits: darker, as far as they're fine enough on the screen to show
  // (none where one's under a pixel)
  onColor(
    m,
    (diffuse, builder) => {
      const { pit, show } = parts(builder);
      return diffuse.rgb.mul(
        float(1.0).sub(
          float(0.45)
            .mul(pit)
            .mul(float(0.4).add(float(0.6).mul(show))),
        ),
      );
    },
    'rock',
    u,
  );
  // a little rougher: roughnessmap_fragment's factor, before three clamps
  // it and adds the geometry's own (as lights_physical_fragment did after)
  const variants = m.setupVariants;
  m.setupVariants = function (builder) {
    const own = this.roughnessNode;
    this.roughnessNode = min(1.0, (own ? float(own) : materialRoughness).add(float(0.05).mul(parts(builder).pit)));
    try {
      return variants.call(this, builder);
    } finally {
      this.roughnessNode = own;
    }
  };
  // the light catching the pits' edges: a bump from the noise's slope
  onNormal(
    m,
    (normal, builder) => {
      const { h: rockH, show, size } = parts(builder);
      const h = rockH.mul(0.6).mul(u.uRockPaint).mul(show).mul(size).div(u.uRockScale).mul(u.uRockRelief);
      const sx = dFdx(positionView);
      const sy = dFdy(positionView);
      const r1 = cross(sy, normal);
      const r2 = cross(normal, sx);
      const det = dot(sx, r1);
      const grad = sign(det).mul(dFdx(h).mul(r1).add(dFdy(h).mul(r2)));
      return normalize(abs(det).mul(normal).sub(grad));
    },
    'rock-bump',
  );
  return keyed(m, 'rock-rough');
}
