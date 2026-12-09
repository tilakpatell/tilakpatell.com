// The gate's flowers, every head of them instanced: marigolds (orange and
// yellow), jasmine buds (white, strung tight in the Tamil and Telugu way),
// and roses (red), three draws for the lot. Garlands are swagged between
// two points or hung as strands; heaps sit in the sellers' baskets. What
// hangs, sways: each head carries how free it is (`swing`: none where it's
// tied, most at a strand's foot or a swag's middle), and the vertex shader
// moves it by that in a slow draught, so nothing is sent to the chip again.
//
// flowers(keep, { low }) → { swag(kind, a, b, sag, every, scale), strand(kind, top,
//   length, every, scale), heap(kind, at, radius, count), mesh(), update(t) }
//   kinds: 'marigold', 'jasmine', 'rose', or 'mixed' (marigold and jasmine
//   in turn, a rose now and then: a temple's garland)

import * as THREE from 'three';
import { rng } from './textures';

// (on the lowest tier a head is the plain twenty-sided ball: the commonest
// shape at the gate, 800 of them, four times fewer triangles. Its normals
// are a ball's, not its faces', so it shades round and soft, as a flower
// head does, and never as a cut gem)
const round = (geo) => {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) n.setXYZ(i, ...v.fromBufferAttribute(p, i).normalize().toArray());
  return geo;
};
const HEADS = {
  marigold: (low) => round(new THREE.IcosahedronGeometry(0.075, low ? 0 : 1)),
  jasmine: () => new THREE.SphereGeometry(0.03, 5, 3).scale(1, 1.9, 1),
  rose: (low) => round(new THREE.IcosahedronGeometry(0.06, low ? 0 : 1)),
};
const COLOURS = { marigold: [0xff8a10, 0xffc21a, 0xff7a0a], jasmine: [0xfbf7ec, 0xf4f0e2], rose: [0xc8102e, 0xa50d26] };

function sway(material, time) {
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float swing;\nuniform float uTime;')
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
vec3 ip = instanceMatrix[3].xyz;
mvPosition.x += sin(uTime * 1.3 + ip.x * 0.7 + ip.z * 0.4) * 0.04 * swing;
mvPosition.z += cos(uTime * 1.05 + ip.x * 0.5 + ip.y) * 0.06 * swing;
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,
      );
  };
  material.customProgramCacheKey = () => 'dk-flower-sway';
  return material;
}

export function flowers(keep, { low = false } = {}) {
  const r = rng(909);
  const sets = { marigold: [], jasmine: [], rose: [] };
  const time = { value: 0 };
  const put = (kind, p, swing, scale = 1) => sets[kind].push({ p, swing, scale, turn: [r() * 6, r() * 6, r() * 6] });
  const pick = (kind, i) => (kind !== 'mixed' ? kind : i % 11 === 5 ? 'rose' : i % 2 ? 'jasmine' : 'marigold');
  return {
    swag(kind, a, b, sag, every = 0.11, scale = 1) {
      const n = Math.max(2, Math.round(a.distanceTo(b) / every));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const p = new THREE.Vector3().lerpVectors(a, b, t);
        p.y -= Math.sin(t * Math.PI) * sag;
        put(pick(kind, i), p, Math.sin(t * Math.PI) * Math.min(1, sag * 1.6), scale);
      }
    },
    strand(kind, top, length, every = 0.1, scale = 1) {
      const n = Math.max(1, Math.round(length / every));
      for (let i = 0; i <= n; i++) put(pick(kind, i), new THREE.Vector3(top.x, top.y - (i / n) * length, top.z), (i / n) * Math.min(1, length / 1.2), scale);
    },
    heap(kind, at, radius, count) {
      // (a mound: thick in the middle, thinning to the basket's rim)
      for (let i = 0; i < count; i++) {
        const a = r() * Math.PI * 2;
        const d = Math.sqrt(r()) * radius;
        put(pick(kind, i), new THREE.Vector3(at.x + Math.cos(a) * d, at.y + (1 - (d / radius) ** 2) * radius * 0.55 + r() * 0.02, at.z + Math.sin(a) * d), 0, 0.85);
      }
    },
    mesh() {
      const group = new THREE.Group();
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const s = new THREE.Vector3();
      const col = new THREE.Color();
      for (const [kind, list] of Object.entries(sets)) {
        if (!list.length) continue;
        const geo = keep(HEADS[kind](low));
        geo.setAttribute('swing', new THREE.InstancedBufferAttribute(new Float32Array(list.map((f) => f.swing)), 1));
        const mat = keep(sway(new THREE.MeshStandardMaterial({ roughness: kind === 'jasmine' ? 0.55 : 0.7, emissive: kind === 'jasmine' ? 0x222018 : 0x301000 }), time));
        const mesh = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((f, i) => {
          q.setFromEuler(e.set(...f.turn));
          mesh.setMatrixAt(i, m4.compose(f.p, q, s.setScalar(f.scale)));
          mesh.setColorAt(i, col.set(COLOURS[kind][i % COLOURS[kind].length]));
        });
        mesh.computeBoundingSphere();
        mesh.castShadow = kind !== 'jasmine';
        group.add(mesh);
      }
      return group;
    },
    update(t) {
      time.value = t;
    },
  };
}
