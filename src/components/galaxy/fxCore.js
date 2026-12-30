// Pure GLSL-free and TSL-free core shared by ./fx.js (WebGL/GLSL) and
// ./nodes/fx.js (WebGPU/TSL): laser palette, instanced bolt pool, and
// instanced flash pool lifecycle.

import * as THREE from 'three';
import { loadLook } from '../../lib/three/fx/gameLook';

export const LASER = {
  empire: [0.5, 5.5, 0.9], // green
  rebel: [5.8, 0.75, 0.55], // red
  republic: [0.7, 2.4, 6.5], // blue
  separatist: [6.2, 0.7, 0.4], // red
  remnant: [0.5, 5.5, 0.9], // green, as the Empire's were
  mandalorian: [5.6, 1.2, 0.5], // red-orange
  naboo: [5.4, 1.4, 0.5],
  ion: [7.5, 3.2, 1.2], // the ion cannon's, orange-white
};

const Z = new THREE.Vector3(0, 0, 1);

export function createBoltsCore(parent, { count = 160 } = {}, BasicMat) {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 6, 1).rotateX(Math.PI / 2); // along z, 1 long
  const mat = new BasicMat({ color: '#ffffff', toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // (the instance colours made now, not at the first shot: the shader is built with them or without, and a first shot would build it again)
  mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.count = 0;
  parent.add(mesh);
  const live = [];
  const free = Array.from({ length: count }, () => {
    const lightAt = new THREE.Vector3();
    const lightColour = [1, 1, 1];
    return { from: new THREE.Vector3(), dir: new THREE.Vector3(), at: 0, len: 0, speed: 0, width: 0, size: 0, color: new THREE.Color(), onHit: null, lightAt, lightColour, lightEntry: { at: lightAt, colour: lightColour } };
  });
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  return {
    mesh,
    // from and to: Vector3s (copied); onHit(point) when it gets there
    fire(from, to, { color = LASER.empire, speed = 60, width = 0.05, length = 2.4, onHit = null } = {}) {
      const b = free.pop();
      if (!b) return false;
      b.from.copy(from);
      b.dir.copy(to).sub(from);
      b.len = b.dir.length();
      if (b.len < 1e-3) {
        free.push(b);
        return false;
      }
      b.dir.divideScalar(b.len);
      b.at = 0;
      b.speed = speed;
      b.width = width;
      b.size = length;
      b.color.setRGB(...color);
      b.lightColour[0] = color[0];
      b.lightColour[1] = color[1];
      b.lightColour[2] = color[2];
      b.lightAt.copy(from);
      b.onHit = onHit;
      live.push(b);
      return true;
    },
    get busy() {
      return live.length > 0;
    },
    *bolts() {
      for (let i = 0; i < live.length; i++) yield live[i].lightEntry;
    },
    update(dt) {
      let n = 0;
      for (let i = live.length - 1; i >= 0; i--) {
        const b = live[i];
        b.at += b.speed * dt;
        if (b.at >= b.len) {
          live.splice(i, 1);
          free.push(b);
          b.onHit?.(p.copy(b.from).addScaledVector(b.dir, b.len));
          continue;
        }
      }
      for (const b of live) {
        const len = Math.min(b.size, b.at, b.len - b.at + b.size);
        p.copy(b.from).addScaledVector(b.dir, b.at - len / 2);
        b.lightAt.copy(p);
        q.setFromUnitVectors(Z, b.dir);
        m.compose(p, q, s.set(b.width, b.width, Math.max(0.01, len)));
        mesh.setMatrixAt(n, m);
        mesh.setColorAt(n, b.color);
        n += 1;
      }
      mesh.count = n;
      // (nothing to draw, nothing to send up)
      if (n) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      mat.dispose();
      mesh.dispose();
    },
  };
}

export function createFlashesCore(parent, { count = 48, look = 'game' } = {}, makeFlashMat) {
  const geo = new THREE.PlaneGeometry(2, 2);
  const flash = new Float32Array(count * 4);
  const tint = new Float32Array(count * 3);
  geo.setAttribute('aFlash', new THREE.InstancedBufferAttribute(flash, 4));
  geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  const mat = makeFlashMat();
  const uniforms = mat.uniforms;
  const setLook = ({ burst = null, ramp = null } = {}) => {
    uniforms.uMap.value = burst;
    uniforms.uHasMap.value = burst ? 1 : 0;
    const ch = burst?.userData.look?.channels?.burst ?? 'g';
    uniforms.uChan.value.set(ch === 'r' ? 1 : 0, ch === 'g' ? 1 : 0, ch === 'b' ? 1 : 0, 0);
    uniforms.uRamp.value = ramp;
    uniforms.uHasRamp.value = ramp ? 1 : 0;
    uniforms.uRampV.value = ramp?.userData.look?.rampV ?? 0.5;
  };
  let gone = false;
  if (look === 'game') Promise.all([loadLook('impact'), loadLook('ramp.blackbody')]).then(([burst, ramp]) => !gone && setLook({ burst, ramp }));
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.count = 0;
  parent.add(mesh);
  const live = [];
  const free = Array.from({ length: count }, () => ({ at: new THREE.Vector3(), age: 0, life: 1, size: 1, bright: 1, tint: new THREE.Color() }));
  const m = new THREE.Matrix4();
  return {
    setLook,
    at(point, { size = 1, color = [2.6, 1.3, 0.4], life = 0.8, bright = 1 } = {}) {
      const f = free.pop() ?? live.shift();
      if (!f) return;
      f.at.copy(point);
      f.age = 0;
      f.life = life;
      f.size = size;
      f.bright = bright;
      f.tint.setRGB(...color);
      live.push(f);
    },
    get busy() {
      return live.length > 0;
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const f = live[i];
        f.age += dt / f.life;
        if (f.age >= 1) {
          live.splice(i, 1);
          free.push(f);
        }
      }
      for (let i = 0; i < live.length; i++) {
        const f = live[i];
        m.makeTranslation(f.at.x, f.at.y, f.at.z);
        mesh.setMatrixAt(i, m);
        flash[i * 4] = f.age;
        flash[i * 4 + 1] = f.size;
        flash[i * 4 + 2] = f.bright;
        flash[i * 4 + 3] = 0;
        tint[i * 3] = f.tint.r;
        tint[i * 3 + 1] = f.tint.g;
        tint[i * 3 + 2] = f.tint.b;
      }
      mesh.count = live.length;
      // (nothing to draw, nothing to send up)
      if (live.length) {
        mesh.instanceMatrix.needsUpdate = true;
        geo.attributes.aFlash.needsUpdate = true;
        geo.attributes.aTint.needsUpdate = true;
      }
    },
    dispose() {
      gone = true;
      mesh.removeFromParent();
      geo.dispose();
      mat.dispose();
      mesh.dispose();
    },
  };
}
