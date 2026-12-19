// The castle’s windows from inside: tall pointed lights of leaded glass, a
// lattice of diamond quarries in lead, each pane a little different (old
// glass is never one colour), lit from outside by the hour: a cold grey-blue
// at night with the moon somewhere in it, pale and bright by day, amber at
// sunset. Every window in a room is one instanced draw.
//
//   archShape(w, h, { point }) → THREE.Shape: a pointed-arch light, its foot at y 0 (pure geometry)
//   archPanel(w, h, depth) → geometry: a slab of wall w × h with that arch cut through it,
//     centred on its depth (the stone round a window, its spandrels filled)
//   createWindows(spots, { quarry }) → { group, set({ day, dusk }), dispose() }  (the lattice is drawn in the shader)
//     spots: [{ at: [x, y, z] (the foot’s middle), w, h, ry }]

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, attribute, clamp, float, floor, fract, fwidth, hash, min, mix, smoothstep, step, uniform, uv, vec2, vec3 } from 'three/tsl';

export function archShape(w, h, { point = 0.62 } = {}) {
  // two arcs meeting at the crown: the springing at h − w·point
  const a = w / 2;
  const spring = h - w * point;
  const s = new THREE.Shape();
  s.moveTo(-a, 0);
  s.lineTo(-a, spring);
  const N = 10;
  // (each side an arc whose centre sits on the springing line, past the middle)
  const r = (a * a + (w * point) ** 2) / (2 * a);
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    const ang = Math.PI - t * Math.asin((w * point) / r);
    s.lineTo(-a + r + r * Math.cos(ang), spring + r * Math.sin(ang));
  }
  for (let i = N - 1; i >= 0; i--) {
    const t = i / N;
    const ang = Math.PI - t * Math.asin((w * point) / r);
    s.lineTo(a - r - r * Math.cos(ang), spring + r * Math.sin(ang));
  }
  s.lineTo(a, 0);
  s.closePath();
  return s;
}

export function archPanel(w, h, depth = 1, { point = 0.62, frame = 0.02 } = {}) {
  const outer = new THREE.Shape();
  outer.moveTo(-w / 2 - frame, 0);
  outer.lineTo(w / 2 + frame, 0);
  outer.lineTo(w / 2 + frame, h + frame);
  outer.lineTo(-w / 2 - frame, h + frame);
  outer.closePath();
  const hole = archShape(w, h, { point });
  outer.holes.push(new THREE.Path(hole.getPoints().slice().reverse()));
  const g = new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -depth / 2);
  return g;
}

// The leaded lattice drawn in the shader, in the window’s own metres (so a
// quarry is the same size in a small light and a great one, and far off it
// settles to its mean rather than shimmering): diamonds of old glass, each
// its own tint and its own brightness, the lead between, an iron saddle bar
// across every so often. At night a pane now and then catches the candles.
export function createWindows(spots, { quarry = 0.16 } = {}) {
  const group = new THREE.Group();
  group.name = 'hogwarts:windows';
  // one unit light (1 wide, 2.6 high), scaled to each window
  const geo = new THREE.ShapeGeometry(archShape(1, 2.6), 8);
  const uDay = uniform(0);
  const uDusk = uniform(0);
  const mat = new MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false });
  mat.userData.noHouse = true;
  // (the shape’s uv is its own units: x −0.5…0.5 across, y 0…2.6 up; the instance’s size makes them metres)
  const size = attribute('aSize', 'vec2');
  const m = uv().mul(vec2(size.x, size.y.div(2.6)));
  const a = m.x.div(quarry).add(m.y.div(quarry * 1.5));
  const b = m.x.div(quarry).sub(m.y.div(quarry * 1.5));
  const edge = min(min(fract(a), fract(a).oneMinus()), min(fract(b), fract(b).oneMinus()));
  const wide = fwidth(a).add(fwidth(b));
  const far = clamp(wide.mul(1.4).sub(0.35), 0, 1);
  const lead = mix(smoothstep(float(0.09), float(0.09).add(wide.mul(0.7)), edge), float(0.7), far);
  const bar = mix(smoothstep(float(0.035), float(0.05), abs(fract(m.y.div(0.92)).sub(0.5)).oneMinus().sub(0.5).abs()), float(0.94), far);
  const cell = floor(a).add(floor(b).mul(57.0));
  const h1 = hash(cell.add(11));
  const h2 = hash(cell.add(71));
  // old glass: most panes pale, a few green or amber, none quite the brightness of the next
  const tint = mix(vec3(1, 1, 1), mix(vec3(0.78, 0.95, 0.8), vec3(1.0, 0.86, 0.6), step(0.5, h2)), smoothstep(0.72, 0.95, h1).mul(0.7));
  const pane = mix(tint.mul(h2.mul(0.75).add(0.45)), vec3(0.82), far);
  const up = uv().y.div(2.6);
  // (by night the glass is lit from outside by the moon: a cool silver-blue, brightest toward the crown, a sheen the bloom can take)
  const night = mix(vec3(0.2, 0.32, 0.58), vec3(0.42, 0.56, 0.9), up).mul(up.mul(0.7).add(0.75));
  const day = vec3(0.8, 0.86, 0.96).mul(1.05);
  const dusk = vec3(1.0, 0.62, 0.36).mul(1.25);
  const sky = mix(mix(night, day, uDay), dusk, uDusk);
  // (the candles in the glass by night: a warm glint in a pane here and there)
  const glint = vec3(1.0, 0.62, 0.3).mul(smoothstep(0.9, 1.0, h1.mul(0.5).add(h2.mul(0.5)))).mul(0.05).mul(uDay.oneMinus()).mul(far.oneMinus());
  mat.colorNode = sky.mul(pane).add(glint).mul(lead).mul(bar);
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(Float32Array.from(spots.flatMap((s) => [s.w, s.h])), 2));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  spots.forEach((s, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.ry ?? 0);
    m4.compose(new THREE.Vector3(...s.at), q, new THREE.Vector3(s.w, s.h / 2.6, 1));
    mesh.setMatrixAt(i, m4);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  group.add(mesh);
  return {
    group,
    // day: 0 at night … 1 at noon; dusk: how much of a sunset is in it
    set({ day: d = 0, dusk: k = 0 } = {}) {
      uDay.value = d;
      uDusk.value = k;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      mesh.dispose?.();
      group.removeFromParent();
    },
  };
}
