// One instanced draw per level for blades beneath the larger plants. Each patch
// has several loose bunches. Each blade widens at the root, folds towards
// the light and ends in a single point. No alpha cards or extra maps.
import * as THREE from 'three';
import { seeded } from '../../../lib/seeded';
import { bladeColour } from '../../../lib/land/flight/floraLook';
import { TUFT, fadeOf, tuftRadius } from '../../../lib/land/flight/tufts';
import { surfaceGrain } from './astraSurface';

function patch(spec, bunches, distant = false) {
  const rnd = seeded(spec.seed ^ 0x43ad2b76);
  const leaf = new THREE.Color(bladeColour(spec) ?? spec.palette.high);
  const root = leaf.clone().lerp(new THREE.Color(spec.palette.deep ?? spec.palette.low), .48).multiplyScalar(.32);
  const straw = new THREE.Color('#e4cc83');
  const pos = [], colours = [], indices = [];
  const height = .45 + .29 * rnd();
  const spread = 1.08 + .2 * rnd();
  function vertex(x, y, z, colour) {
    pos.push(x, y, z);
    colours.push(colour.r, colour.g, colour.b);
  }
  for (let i = 0; i < bunches; i++) {
    const angle = i * 2.39996 + rnd() * .9;
    const radius = spread * Math.sqrt(i / bunches);
    const cx = radius * Math.cos(angle), cz = radius * Math.sin(angle);
    const stalk = height * (.57 + .76 * rnd());
    const hue = leaf.clone().lerp(straw, .03 + .15 * rnd());
    for (let j = 0; j < 8; j++) {
      const a = (j + rnd()) * Math.PI / 4;
      const dx = Math.cos(a), dz = Math.sin(a);
      const r = .23 * rnd(), x = cx + r * dx, z = cz + r * dz;
      const h = stalk * (.51 + .55 * rnd());
      const bend = h * (.14 + .63 * rnd());
      const w = .012 + .018 * rnd();
      const mid = hue.clone().multiplyScalar(.83 + rnd() * .58);
      const tip = mid.clone().lerp(straw, .15 + .32 * rnd());
      const b = pos.length / 3;
      // Preserve the sequence of draws so each distant triangle stands
      // in for an actual bunch, with its own bend, orientation and tip.
      if (distant) {
        if (j !== i % 8) continue;
        const width = .065 + 3 * w;
        vertex(x - dz*width, -.055, z + dx*width, root);
        vertex(x + dz*width, -.055, z - dx*width, root);
        vertex(x + bend*dx, h, z + bend*dz, tip);
        indices.push(b, b+1, b+2);
        continue;
      }
      vertex(x - dz*w, -.045, z + dx*w, root);
      vertex(x + dz*w, -.045, z - dx*w, root);
      vertex(x + .22*bend*dx - .62*dz*w, .6*h, z + .22*bend*dz + .62*dx*w, mid);
      vertex(x + .22*bend*dx + .62*dz*w, .6*h, z + .22*bend*dz - .62*dx*w, mid);
      vertex(x + bend*dx, h, z + bend*dz, tip);
      indices.push(b, b+1, b+2, b+2, b+1, b+3, b+2, b+3, b+4);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function grassRadius(tier, touch = false) {
  if (tier === 'low') return 0;
  if (touch || tier === 'mid') return 20;
  return tier === 'ultra' ? 36 : 30;
}

function layer(name, geometry, material, radius) {
  // At most one root per 3 m cell, including the two partial edge cells.
  const capacity = (Math.ceil(2 * radius / TUFT.cell) + 2) ** 2;
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = name;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.receiveShadow = true;
  mesh.visible = false;
  mesh.count = 0;
  const scaled = new THREE.Matrix4(), scale = new THREE.Vector3();
  let count = 0;
  return {
    mesh,
    add(transform, fade) {
      mesh.setMatrixAt(count++, fade === 1 ? transform : scaled.copy(transform).scale(scale.setScalar(fade)));
    },
    finish() {
      mesh.count = count;
      mesh.visible = count > 0;
      if (count) {
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, count * 16);
        mesh.instanceMatrix.needsUpdate = true;
        mesh.boundingSphere = null;
      }
      count = 0;
    },
    triangles: () => mesh.count * geometry.index.count / 3,
    dispose() {
      mesh.dispose();
      geometry.dispose();
    },
  };
}

export function tuftGrass(spec, tier, touch, heightUnder) {
  const radius = grassRadius(tier, touch);
  const reach = tuftRadius(tier, touch);
  const bunches = touch || tier === 'mid' ? 5 : tier === 'ultra' ? 20 : 16;
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  // The same bearing as the ripples in the ground. Project it into the
  // rotated patch and phase it from the root's persistent chart position,
  // so shifting the camera origin never sends wind through the grass.
  const { ripple } = surfaceGrain(spec);
  const wind = new THREE.Vector4(0, 0, ripple.z, ripple.w);
  material.customProgramCacheKey = () => 'flight-grass-wind';
  material.onBeforeCompile = sh => {
    sh.uniforms.uTuftWind = { value: wind };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uTuftWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 across = vec2(dot(instanceMatrix[0].xz, uTuftWind.zw), dot(instanceMatrix[2].xz, uTuftWind.zw));
          float along = dot(instanceMatrix[3].xz, uTuftWind.zw) + dot(position.xz, across);
          float blade = max(position.y, 0.);
          float gust = .45 + .55 * sin(uTuftWind.x - along * .67);
          transformed.xz += across * (blade * blade * gust * uTuftWind.y);
        #endif`);
  };
  const near = layer('flight-grass', patch(spec, bunches), material, radius);
  const far = reach > radius ? layer('flight-grass-far', patch(spec, bunches, true), material, reach) : null;
  const transform = new THREE.Matrix4();
  return {
    mesh: near.mesh, farMesh: far?.mesh, radius,
    setWind(t, strength) {
      wind.x = Number.isFinite(t) ? t * 1.8 : 0;
      wind.y = .08 + .39 * (Number.isFinite(strength) ? Math.min(1, Math.max(0, strength)) : 0);
    },
    add(chunk, i, distance) {
      const r = chunk.rows;
      const fade = fadeOf(distance, r[i + 5]);
      if (!fade) return;
      const detail = fadeOf(distance, radius);
      if (!detail && !far) return;
      // Read the local gradient once from the drawn leaf. Tilt the roots
      // with the land while the stalks keep growing towards the sky.
      const x = r[i], y = r[i+1], z = r[i+2];
      const k = i / 3;
      const slopes = chunk.slopes ??= new Float32Array(r.length / 3).fill(NaN);
      if (Number.isNaN(slopes[k])) {
        slopes[k] = heightUnder(x+.5, z) - heightUnder(x-.5, z) || 0;
        slopes[k+1] = heightUnder(x, z+.5) - heightUnder(x, z-.5) || 0;
      }
      const s = r[i+4];
      // Keep the spread tight on banks where a wide patch can bridge a ledge.
      const span = (1.06 + .41 * s) / (1 + Math.abs(slopes[k]) + Math.abs(slopes[k+1]));
      const a = Math.cos(r[i+3]) * span, b = Math.sin(r[i+3]) * span;
      transform.set(a, 0, b, x, a*slopes[k]-b*slopes[k+1], s, b*slopes[k]+a*slopes[k+1], y, -b, 0, a, z, 0, 0, 0, 1);
      if (detail) near.add(transform, Math.min(detail, fade));
      if (far && detail < 1) far.add(transform, fade * Math.sqrt(1 - detail));
    },
    finish() {
      near.finish();
      far?.finish();
    },
    triangles: () => near.triangles() + (far?.triangles() ?? 0),
    dispose() {
      near.dispose();
      far?.dispose();
      material.dispose();
    },
  };
}
