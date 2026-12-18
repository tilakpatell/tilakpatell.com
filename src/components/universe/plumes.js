// The engines' plumes as they were solved in Houdini (lib/flight/plumeField.js, lib/three/plumeVolume.js): one
// instanced draw a kind of engine, an instance a nozzle, written each frame by engines.js where it would have
// drawn a flame. A kind's bake is fetched the first time a ship of it asks; till it is here (or where it never
// comes) that ship keeps what it drew before. Which ships take the baked plume so far: PLUMED.
// The page: docs/architecture/engines.md.
//
// createPlumes({ parent, max, steps }) → {
//   wants(ship) → whether the ship takes a baked plume and its kind's bake is loaded (asked for, if not yet),
//   begin(), put(ship, matrix, { thrust, flow, air, colour, seed, kelvin }), end(t, key),
//   meshes, dispose() }
//   `matrix` places a nozzle's plume in the parent's space: at its mouth, its +z the way the gas leaves, scaled
//   by its radius; `flow` the scroll down the detail's window (0 … 1, carried by the caller as the gas moves);
//   `key` the key light's way, in the parent's space, for an air plume's smoke

import * as THREE from 'three';
import { bakeOf, levelPair, mediumMix } from '../../lib/flight/plumeField';
import { ENGINE_KINDS, kindOf } from '../../lib/flight/engineKinds';
import { PLUME_STEPS, createPlumeMaterial, loadPlumeBake, plumeBox } from '../../lib/three/plumeVolume';
import { withFallback } from '../../lib/assetBase';

// the ships that take the baked plume so far (the rest keep engines.js's flame till theirs is judged). Only a
// rocket's or a plasma drive's: an ion drive has no plume (engineKinds.js; the owner: "a star destroyer does
// not have a tail"), so its work is the throat (nozzleGlow.js)
export const PLUMED = new Set([]);

// the plumes' brightness over the bake's: its hottest gas at the lip well past the film's white, so it alone
// blooms, and the cooled gas a few bell widths down at a few per cent of it
export const PLUME_GAIN = 6;

// (fetched through the bucket where it has them, the site's own copy where it doesn't)
const fetched = withFallback((url) =>
  fetch(url).then((res) => {
    if (!res.ok) throw Object.assign(new Error(`${url}: ${res.status}`), { status: res.status });
    return res;
  }),
);

export function createPlumes({ parent, max = 64, steps = 18 }) {
  const level = steps <= 8 ? PLUME_STEPS.low : PLUME_STEPS.ultra;
  const kinds = new Map(); // kind → { state: 'loading' | 'ready' | 'failed', mesh, thrust, flow, n }
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();

  function ask(kind) {
    const k = { state: 'loading', mesh: null, n: 0 };
    kinds.set(kind, k);
    const vacuum = bakeOf(kind, 'vacuum');
    const air = bakeOf(kind, 'air');
    Promise.all([vacuum && loadPlumeBake(vacuum, { load: fetched }), air && loadPlumeBake(air, { load: fetched })])
      .then(([v, a]) => {
        if (k.state === 'gone') {
          for (const b of new Set([v, a])) {
            b?.mean?.dispose?.();
            b?.detail?.dispose?.();
          }
          return;
        }
        const box = plumeBox(v?.meta, a?.meta);
        const geo = new THREE.BoxGeometry(2 * box.width, 2 * box.width, box.length).translate(0, 0, box.length / 2);
        const thrust = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
        const flow = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('aThrust', thrust);
        geo.setAttribute('aFlow', flow);
        const mat = createPlumeMaterial({ vacuum: v ?? a, air: a ?? v, steps: level, gas: Boolean(ENGINE_KINDS[kind]?.temperature) });
        mat.uniforms.uGain.value = PLUME_GAIN;
        const mesh = new THREE.InstancedMesh(geo, mat, max);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.renderOrder = 4;
        mesh.name = `plumes-${kind}`;
        mesh.setColorAt(0, col.set(1, 1, 1));
        parent?.add(mesh);
        Object.assign(k, { state: 'ready', mesh, thrust, flow, meta: v?.meta ?? a?.meta });
      })
      .catch((e) => {
        k.state = 'failed';
        if (import.meta.env?.DEV) console.warn(`plume ${kind}: no bake (${e.message ?? e}); its ships keep their flame`);
      });
    return k;
  }

  return {
    wants(ship) {
      if (!PLUMED.has(ship)) return false;
      const kind = kindOf(ship);
      if (!kind || !bakeOf(kind, 'vacuum')) return false;
      const k = kinds.get(kind) ?? ask(kind);
      return k.state === 'ready';
    },
    // the gas's speed down the plume at a thrust, in nozzle radii a second (the bake's, between its thrusts)
    speedOf(ship, thrust) {
      const k = kinds.get(kindOf(ship));
      const speeds = k?.meta?.solve?.speeds;
      if (!speeds) return 0;
      return speeds.boost * Math.sqrt(Math.max(0, Math.min(1, thrust)));
    },
    windowOf(ship) {
      return kinds.get(kindOf(ship))?.meta?.detail?.window ?? 1;
    },
    begin() {
      for (const k of kinds.values()) k.n = 0;
    },
    put(ship, matrix, { thrust, flow = 0, air = 0, colour = '#ffffff', seed = 0, kelvin = 0 }) {
      const k = kinds.get(kindOf(ship));
      if (k?.state !== 'ready' || k.n >= max) return false;
      const i = k.n++;
      k.mesh.setMatrixAt(i, m4.copy(matrix));
      const { lo, hi, k: between, fade } = levelPair(thrust);
      k.thrust.setXYZW(i, lo, hi, between, fade);
      k.flow.setXYZW(i, flow, mediumMix(air), seed, kelvin);
      k.mesh.setColorAt(i, col.set(colour));
      return true;
    },
    end(t, key) {
      for (const k of kinds.values()) {
        if (k.state !== 'ready') continue;
        k.mesh.count = k.n;
        k.mesh.visible = k.n > 0;
        k.mesh.instanceMatrix.needsUpdate = true;
        k.thrust.needsUpdate = true;
        k.flow.needsUpdate = true;
        if (k.mesh.instanceColor) k.mesh.instanceColor.needsUpdate = true;
        k.mesh.material.uniforms.uTime.value = t;
        if (key) k.mesh.material.uniforms.uKey.value.copy(key);
      }
    },
    get meshes() {
      return [...kinds.values()].filter((k) => k.mesh).map((k) => k.mesh);
    },
    dispose() {
      for (const k of kinds.values()) {
        k.state = 'gone';
        if (!k.mesh) continue;
        k.mesh.removeFromParent();
        k.mesh.geometry.dispose();
        for (const tex of new Set(['uMeanV', 'uMeanA', 'uDetailV', 'uDetailA'].map((u) => k.mesh.material.uniforms[u].value))) tex?.dispose?.();
        k.mesh.material.dispose();
        k.mesh.dispose();
      }
      kinds.clear();
    },
  };
}
