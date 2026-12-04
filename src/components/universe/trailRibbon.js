// Shared ribbon geometry and nozzle history for both trail renderers. A flight
// scene supplies a unit stern direction in the nozzle’s coordinate space.
import * as THREE from 'three';

const POINTS = 36; // samples along the plume
// (a square root, not Math.hypot, which makes garbage of its arguments: this
// runs for every sample of every plume, every frame)
const dist = (ax, ay, az, bx, by, bz) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by) + (az - bz) * (az - bz));

export function createTrailRibbon({ width = 0.026, life = 0.5, length = 0.35, wobble = 0, cap = null }, mat, cloud) {
  const pos = new Float32Array(POINTS * 2 * 3);
  const fade = new Float32Array(POINTS * 2);
  const along = new Float32Array(POINTS * 2);
  const side = new Float32Array(POINTS * 2);
  const index = [];
  for (let i = 0; i < POINTS; i++) {
    side[i * 2] = -1;
    side[i * 2 + 1] = 1;
    if (i < POINTS - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aFade', new THREE.BufferAttribute(fade, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aAlong', new THREE.BufferAttribute(along, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  // the sparks ride alongside the plume, not inside it (so they show while it's hidden)
  const holder = new THREE.Group();
  holder.add(mesh);
  if (cloud) holder.add(cloud.points);
  const sparkColour = new THREE.Color();
  const colour = new THREE.Color();
  const hot = new THREE.Color();
  const path = []; // newest first: { x, y, z, age, run }
  const spare = []; // samples that have gone, to be used again (nothing made each frame)
  // the path at even steps along it, as drawn
  const evenX = new Float64Array(POINTS);
  const evenY = new Float64Array(POINTS);
  const evenZ = new Float64Array(POINTS);
  const evenAge = new Float64Array(POINTS);
  const evenRun = new Float64Array(POINTS);
  const dir = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  const across = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3(1, 0, 0);
  const previousAcross = new THREE.Vector3();
  const centre = new THREE.Vector3();
  let since = 0;
  let level = 0;
  const phase = Math.random() * 6.28;

  return {
    mesh: holder,
    // its colour, and the white-hot core's (both brighter than white, so they bloom a little)
    setColors(color, core = '#ffffff') {
      colour.set(color).multiplyScalar(1.5);
      hot.set(core).multiplyScalar(1.9);
      sparkColour.set(color).lerp(new THREE.Color(core), 0.35).multiplyScalar(2.2);
    },
    // amount: 0 (engines idle) … 1 (flat out); stretch: 1, up to 2 or so boosting
    update(dt, t, nozzle, amount, camera, stretch = 1, aft = null) {
      level += (amount - level) * Math.min(1, dt * 5);
      const reachOut = cap ? Math.min(cap.length, length * stretch) : length * stretch;
      for (const p of path) p.age += dt;
      while (path.length && path[path.length - 1].age > life) spare.push(path.pop());
      since += dt;
      if (level > 0.02 && since > life / POINTS) {
        since = 0;
        const p = spare.pop() ?? { x: 0, y: 0, z: 0, age: 0, run: 0 };
        p.x = nozzle.x;
        p.y = nozzle.y;
        p.z = nozzle.z;
        p.age = 0;
        p.run = 0;
        path.unshift(p);
        while (path.length > POINTS) spare.push(path.pop());
      } else if (path.length) {
        // the newest point rides with the nozzle between samples
        path[0].x = nozzle.x;
        path[0].y = nozzle.y;
        path[0].z = nozzle.z;
      }
      if (cloud) {
        const emission = aft ? level * THREE.MathUtils.clamp(stretch - 1, 0, 1) : Math.max(0, level - 0.55);
        cloud.update(dt, nozzle, 90 * emission, sparkColour, aft, reachOut);
      }
      mesh.visible = path.length > 1 && level > 0.01;
      if (!mesh.visible) return;
      const u = mat.uniforms;
      if (cap) {
        // (as bright as cruising whatever the stretch, and under the cap)
        u.uColor.value.copy(colour).multiplyScalar(level);
        u.uCore.value.copy(hot).multiplyScalar(level);
        const c = u.uColor.value;
        const k = u.uCore.value;
        const peak = 0.2126 * (c.r + k.r) + 0.7152 * (c.g + k.g) + 0.0722 * (c.b + k.b);
        if (peak > cap.peak) {
          c.multiplyScalar(cap.peak / peak);
          k.multiplyScalar(cap.peak / peak);
        }
      } else {
        u.uColor.value.copy(colour).multiplyScalar(level * (0.75 + 0.25 * stretch));
        u.uCore.value.copy(hot).multiplyScalar(level * (0.6 + 0.4 * stretch));
      }
      // Small jets need nozzle-local vertices to retain their shape far out on the map.
      // Free trails without a supplied engine axis keep their parent-space path.
      if (aft) mesh.position.copy(nozzle);
      else mesh.position.set(0, 0, 0);
      const eye = u.uCam.value.copy(camera).sub(mesh.position);
      u.uTime.value = t;
      const reach = Math.max(1e-6, camera.distanceTo(nozzle)); // engine to lens
      // no longer than a flame: the samples past `length` along it go
      let run = 0;
      for (let i = 1; i < path.length; i++) {
        run += dist(path[i].x, path[i].y, path[i].z, path[i - 1].x, path[i - 1].y, path[i - 1].z);
        path[i].run = run;
        if (run > reachOut) {
          while (path.length > i + 1) spare.push(path.pop());
          break;
        }
      }
      path[0].run = 0;
      // drawn at even steps along the path, ending at the flame's length
      // exactly: at the galaxy's speeds a sample lands further back than a
      // flame is long, and drawn sample to sample the plume would be a
      // sample's spacing long, a different length every frame (a flicker)
      const n = path.length;
      const recorded = path[n - 1].run;
      const end = aft ? reachOut * Math.min(1, level) : Math.min(recorded, reachOut);
      let seg = 1;
      for (let i = 0; i < POINTS; i++) {
        const fraction = i / (POINTS - 1);
        const s = end * fraction;
        const sample = Math.min(recorded, s);
        while (seg < n - 1 && path[seg].run < sample) seg++;
        const a = path[seg - 1];
        const b = path[seg];
        const span = b.run - a.run;
        const f = span > 1e-9 ? Math.min(1, Math.max(0, (sample - a.run) / span)) : 0;
        centre.set(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f);
        if (aft) {
          // Fresh gas leaves along the nozzle. Only the cooling tail bends into
          // the ship’s wake. Even a full sideways slide cannot blow it through the hull.
          centre.sub(nozzle);
          centre.addScaledVector(aft, -centre.dot(aft)).multiplyScalar(0.5 * fraction * fraction);
          centre.addScaledVector(aft, Math.sqrt(Math.max(0, s * s - centre.lengthSq())));
        }
        evenX[i] = centre.x;
        evenY[i] = centre.y;
        evenZ[i] = centre.z;
        evenAge[i] = a.age + (b.age - a.age) * f;
        evenRun[i] = s;
      }
      for (let i = 0; i < POINTS; i++) {
        const px = evenX[i];
        const py = evenY[i];
        const pz = evenZ[i];
        const prev = Math.max(0, i - 1);
        const next = Math.min(POINTS - 1, i + 1);
        dir.set(evenX[next] - evenX[prev], evenY[next] - evenY[prev], evenZ[next] - evenZ[prev]).normalize();
        toCam.set(eye.x - px, eye.y - py, eye.z - pz);
        across.crossVectors(dir, toCam);
        if (across.lengthSq() < 1e-12) across.crossVectors(dir, Math.abs(dir.y) < 0.9 ? up : right);
        across.normalize();
        // Keep the same edge on each side as a bent tail crosses the sight line.
        if (i && across.dot(previousAcross) < 0) across.negate();
        previousAcross.copy(across);
        // 0 at the nozzle, 1 where it's gone: by age, or by coming too near the lens
        const lens = toCam.length() / reach;
        const progress = aft ? i / (POINTS - 1) : evenRun[i] / reachOut;
        const nearLens = 1 - THREE.MathUtils.clamp((lens - 0.2) / 0.3, 0, 1);
        const k = Math.min(1, Math.max(evenAge[i] / life, progress, nearLens));
        // a flame's shape: a little narrow right at the nozzle, swelling,
        // then thinning away (faster than it fades)
        const w = width * (0.6 + 0.4 * Math.sin(Math.min(1, k * 5) * Math.PI * 0.5)) * (1 - k) ** 1.6 * (0.5 + 0.5 * level) * (0.8 + 0.2 * stretch);
        // the plasma's ripple: the middle line weaving side to side, more as it goes
        const wave = aft ? progress * (1 - progress) * level : k;
        const weave = wobble ? Math.sin(evenAge[i] * 26 + phase) * width * wobble * wave : 0;
        const cx = px + across.x * weave;
        const cy = py + across.y * weave;
        const cz = pz + across.z * weave;
        const o = i * 6;
        pos[o] = cx - across.x * w;
        pos[o + 1] = cy - across.y * w;
        pos[o + 2] = cz - across.z * w;
        pos[o + 3] = cx + across.x * w;
        pos[o + 4] = cy + across.y * w;
        pos[o + 5] = cz + across.z * w;
        fade[i * 2] = fade[i * 2 + 1] = 1 - k;
        along[i * 2] = along[i * 2 + 1] = Math.min(1, k);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aFade.needsUpdate = true;
      geo.attributes.aAlong.needsUpdate = true;
    },
    clear() {
      while (path.length) spare.push(path.pop());
      since = 0;
      level = 0;
      mesh.visible = false;
      cloud?.clear();
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      cloud?.dispose();
    },
  };
}

// GLSL points and node sprites share the same pool. Flight embers inherit the
// nozzle’s motion and spend their short life travelling down the jet.
export function animateTrailSparks(points, geo) {
  const { position, aLife } = geo.attributes;
  const axis = new THREE.Vector3(0, 0, 1);
  const motes = Array.from({ length: aLife.count }, () => ({ v: new THREE.Vector3(), age: 1, max: 1 }));
  let next = 0;
  let owed = 0;
  points.frustumCulled = false;
  points.visible = false;
  return {
    points,
    update(dt, nozzle, rate, colour, aft, reach) {
      points.material.uniforms.uColor.value.copy(colour);
      if (aft) {
        points.position.copy(nozzle);
        points.quaternion.setFromUnitVectors(axis, aft);
      }
      owed += rate * dt;
      while (owed >= 1) {
        owed -= 1;
        const i = next;
        next = (next + 1) % motes.length;
        const m = motes[i];
        m.age = 0;
        m.max = 0.25 + Math.random() * 0.35;
        m.v.set((Math.random() - 0.5) * 0.5, (Math.random() - 0.3) * 0.4, (Math.random() - 0.5) * 0.5);
        if (aft) {
          m.v.z += 1;
          m.v.setLength((reach / m.max) * (0.65 + 0.35 * Math.random()));
          position.setXYZ(i, 0, 0, 0);
        } else {
          position.setXYZ(i, nozzle.x, nozzle.y, nozzle.z);
        }
      }
      let any = false;
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.age += dt;
        const k = Math.max(0, 1 - m.age / m.max);
        if (k > 0) {
          any = true;
          position.setXYZ(i, position.getX(i) + m.v.x * dt, position.getY(i) + m.v.y * dt, position.getZ(i) + m.v.z * dt);
        }
        aLife.setX(i, k);
      }
      position.needsUpdate = true;
      aLife.needsUpdate = true;
      points.visible = any;
    },
    clear() {
      for (const m of motes) m.age = m.max;
      owed = 0;
      aLife.array.fill(0);
      points.visible = false;
    },
    dispose() {
      geo.dispose();
      points.material.dispose();
    },
  };
}
