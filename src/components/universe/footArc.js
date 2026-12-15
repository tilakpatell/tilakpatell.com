// Artoo's arc, drawn: a jagged line of light from his body to what it
// strikes, flickering for ARC_LIFE seconds, light itself (toneMapped off,
// added over the scene, so the bloom takes it as it takes a bolt). One line,
// made once and hidden between arcs: nothing is made or compiled at a strike.
//
//   ARC_LIFE → s
//   createFootArc(root) → { fire(from, to, colour) (Vector3s in root's space), step(dt), dispose() }
//   arcPoints(from, to, k, seed) → [x, y, z, …]: the jagged line, pure

import * as THREE from 'three';

export const ARC_LIFE = 0.22;
const N = 10;

// (a point every tenth of the way, each but the ends knocked off the line by up to k of its length)
export function arcPoints(from, to, k = 0.08, seed = 1) {
  const out = [];
  const len = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const j = i === 0 || i === N ? 0 : len * k;
    const r = (a) => Math.sin((i + 1) * 12.9898 * seed + a * 78.233) * j;
    out.push(from[0] + (to[0] - from[0]) * t + r(1), from[1] + (to[1] - from[1]) * t + r(2), from[2] + (to[2] - from[2]) * t + r(3));
  }
  return out;
}

export function createFootArc(root) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((N + 1) * 3), 3));
  const mat = new THREE.LineBasicMaterial({ color: '#9fd8ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const line = new THREE.Line(geo, mat);
  line.name = 'foot-arc';
  line.frustumCulled = false;
  line.visible = false;
  root.add(line);
  let left = 0;
  let a = null;
  let b = null;
  let seed = 1;
  const lay = () => {
    const p = arcPoints(a, b, 0.08, seed);
    geo.attributes.position.array.set(p);
    geo.attributes.position.needsUpdate = true;
  };
  return {
    fire(from, to, colour = '#9fd8ff') {
      a = from.toArray();
      b = to.toArray();
      mat.color.set(colour);
      left = ARC_LIFE;
      seed = 1;
      lay();
      line.visible = true;
    },
    step(dt) {
      if (left <= 0) return;
      left -= dt;
      line.visible = left > 0;
      mat.opacity = Math.max(0, left / ARC_LIFE);
      // (a new jag each frame: it crackles)
      seed += 0.37;
      if (line.visible) lay();
    },
    dispose() {
      line.removeFromParent();
      geo.dispose();
      mat.dispose();
    },
  };
}
