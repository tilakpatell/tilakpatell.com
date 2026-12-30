// The tunnel to fly down (../tunnel.js) on the node renderer: shared path,
// containment and geometry core in ../tunnelCore.js; TSL wall shader and node
// materials here.

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { Fn, abs, dot as dotN, float, floor, fract, mix, sin, smoothstep, uniform, uv, vec2, vec3 } from 'three/tsl';
import { rev } from '../surface/nodes/common';
import { buildTunnelCore, frameOf, keepIn, nearestOn, tunnelPath } from '../tunnelCore';

export { frameOf, keepIn, nearestOn, tunnelPath };

const hash = Fn(([p]) => fract(sin(dotN(p, vec2(127.1, 311.7))).mul(43758.5453))).setLayout({ name: 'tunnelHash', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });

function wallMaterial(L) {
  const u = { uMetal: uniform(new THREE.Color(...L.metal)), uLight: uniform(new THREE.Color(...L.light)), uAlarm: uniform(0), uTime: uniform(0) };
  const wall = Fn(() => {
    const vUv = uv();
    // along the tube (u, in metres-ish) and round it (v)
    const g = vec2(vUv.x.mul(220), vUv.y.mul(12));
    const cell = floor(g);
    const f = fract(g);
    const shade = hash(cell).mul(0.45).add(0.55);
    const seam = smoothstep(0, 0.06, f.x).mul(smoothstep(0, 0.06, f.y)).mul(rev(1, 0.94, f.x)).mul(rev(1, 0.94, f.y));
    const c = u.uMetal.mul(shade).mul(seam.mul(0.65).add(0.35)).toVar();
    // four strips of light round it, and every so often a band
    const strip = rev(0.035, 0, abs(fract(vUv.y.mul(4)).sub(0.5)));
    const band = rev(0.08, 0, abs(fract(vUv.x.mul(18)).sub(0.5)));
    const flick = sin(u.uTime.mul(9).add(cell.x)).mul(0.25).add(0.75);
    const light = mix(u.uLight, vec3(3, 0.5, 0.25), u.uAlarm.mul(sin(u.uTime.mul(8)).mul(0.5).add(0.5)));
    c.addAssign(light.mul(strip.mul(1.4).add(band.mul(0.6))).mul(flick));
    return c;
  }, 'vec3');
  const mat = new MeshBasicNodeMaterial({ side: THREE.BackSide, toneMapped: false, fog: false });
  mat.colorNode = wall();
  mat.opacityNode = float(1);
  mat.uniforms = u;
  return mat;
}

const BACKEND = {
  makeWallMat: wallMaterial,
  StandardMat: MeshStandardNodeMaterial,
  BasicMat: MeshBasicNodeMaterial,
};

export function buildTunnel(path, opts) {
  return buildTunnelCore(path, opts, BACKEND);
}
