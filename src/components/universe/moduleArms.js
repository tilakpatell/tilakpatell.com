// The weapons bolted on (modules.js's): a pair of barrels under the nose on
// a mount, or Megatron's cannon slung forward of the rack; the secondary's
// pod either side under the wing roots; the ordnance's launcher on the
// belly, each its own kind. Each records the mouths its shots leave from
// (modules.js's muzzles, and launch.secondary and launch.ordnance), so a
// weapon fires from the part that carries it.
//
// buildArms(kit): kit is modules.js's: { u, at (the stations), looks(slot),
//   loadout, begin(slot), seatAs(dir), add(geometry, material), glow(geometry,
//   colour, o), port(list, point), muzzles, launch, metal, band, dark, glass }

import * as THREE from 'three';
import { turned } from './hulls';
import { LAY, both, merge, rounded, tube } from './moduleShapes';
import { STOCK } from './outfit';

// each secondary's light, at its emitter's mouth
const SECOND_COLOR = { ion: '#7ec8ff', flak: '#ffb347', darkmatter: '#9a6bff', energon: '#ff6fd8' };

export function buildArms({ u, at, looks, loadout, begin, seatAs, add, glow, port, muzzles, launch, metal, band, dark, glass }) {
  // Guns: a pair of barrels under the nose on a mount (cooled for the burst
  // lasers, a sensor on it for the Incom computer), or a slung cannon
  const twinAt = ([x, y, z], { cooled = false, sensor = false, len = at.gunLen } = {}) => {
    const r = u * 0.42;
    const barrel = turned(
      [
        [0.0, -len],
        [r, -len + len * 0.01],
        [r, -len + len * 0.13],
        [r * 0.8, -len + len * 0.15],
        [r * 0.8, -len * 0.2],
        [r * 1.1, -len * 0.16],
        [r * 1.1, 0.0],
        [0.0, len * 0.01],
      ],
      20,
    );
    add(merge(both([[barrel, [x, y, z]], [tube(r * 1.25, len * 0.06, 20), [x, y, z - len * 0.9], LAY]])), dark);
    add(merge(both([[rounded(u * 1.6, u * 1.3, len * 0.32, u * 0.3), [x, y + u * 0.2, z + len * 0.1]], [rounded(u * 0.7, u * 1.2, len * 0.24, u * 0.2), [x, y + u * 1.2, z + len * 0.1]]])), metal);
    if (cooled) add(merge(both([0.28, 0.36, 0.44, 0.52, 0.6].map((f) => [tube(r * 1.7, len * 0.012, 20), [x, y, z - len * f], LAY]))), dark);
    if (sensor) {
      add(merge(both([[tube(u * 0.5, u * 0.35, 20), [x, y + u * 1.0, z - len * 0.02]]])), dark);
      glow(merge(both([[new THREE.CircleGeometry(u * 0.32, 18), [x, y + u * 1.0, z - len * 0.02 - u * 0.36], [0, Math.PI, 0]]])), '#ff5a4d', { idle: 1.4, hot: 1.4, additive: false });
    }
    return [
      [x, y, z - len - 0.003],
      [-x, y, z - len - 0.003],
    ];
  };
  const fusionAt = ([x, y, z]) => {
    // Megatron's: a fat barrel slung under the belly, tapering to its muzzle, its coils lit purple
    const k = (u / 0.0118) * 0.85; // (its sizes are the X-wing's: other ships' by their part size; moduleMounts.js's CANNON_LONG its tail)
    const body = turned(
      [
        [0.0, -0.082 * k],
        [0.0105 * k, -0.081 * k],
        [0.0125 * k, -0.074 * k],
        [0.0145 * k, -0.05 * k],
        [0.017 * k, 0.02 * k],
        [0.0165 * k, 0.06 * k],
        [0.012 * k, 0.072 * k],
        [0.0, 0.074 * k],
      ],
      36,
    );
    add(merge([[body, [x, y - 0.017 * k, z]], [rounded(0.022 * k, 0.02 * k, 0.06 * k, 0.004 * k), [x, y, z + 0.02 * k]]]), metal);
    add(merge([[tube(0.0098 * k, 0.006 * k, 32), [x, y - 0.017 * k, z - 0.081 * k], LAY]]), dark);
    glow(merge([-0.045, -0.025, -0.005].map((dz, i) => [new THREE.TorusGeometry((0.0152 + i * 0.0006) * k, 0.0024 * k, 12, 48), [x, y - 0.017 * k, z + dz * k]])), '#b07cff', { idle: 1.2, hot: 1.2, by: 'fire' });
    glow(new THREE.CircleGeometry(0.0085 * k, 28).rotateX(Math.PI).translate(x, y - 0.017 * k, z - 0.0845 * k), '#c9a6ff', { idle: 1.5, hot: 1.5, by: 'fire' });
    return [[x, y - 0.017 * k, z - 0.088 * k]];
  };
  begin('guns');
  const guns = looks('guns');
  const shots = guns === 'fusion' ? fusionAt(at.cannon) : guns === 'twin' || guns === 'burst' || guns === 'incom' ? twinAt(at.gun, { cooled: guns === 'burst', sensor: guns === 'incom' }) : [];
  for (const p of shots) port(muzzles, p);
  if (shots.length) seatAs('up');

  // the secondary: a pod either side under the wing roots, its emitter lit the weapon's colour
  begin('secondary');
  const second = loadout.secondary && loadout.secondary !== STOCK ? looks('secondary') : null;
  if (second) {
    const lit = SECOND_COLOR[second] ?? '#cfe2ff';
    const [x, y, z] = at.second;
    const r = u * 0.78;
    const L = u * 5.4;
    const pod = turned(
      [
        [r * 0.55, -L / 2],
        [r * 0.92, -L / 2 + L * 0.1],
        [r, -L / 2 + L * 0.2],
        [r, L / 2 - L * 0.2],
        [r * 0.7, L / 2 - L * 0.04],
        [0, L / 2],
      ],
      24,
    );
    add(merge(both([[pod, [x, y, z]], [rounded(r * 0.5, r * 1.3, L * 0.45, r * 0.15), [x, y + r * 1.1, z + L * 0.05]]])), metal);
    add(merge(both([[tube(r * 1.04, L * 0.06, 24), [x, y, z - L * 0.36], LAY], [tube(r * 0.62, L * 0.08, 20), [x, y, z - L / 2 - L * 0.03], LAY]])), dark);
    if (second === 'flak') add(merge(both([0, 1, 2].map((i) => [tube(r * 0.16, L * 0.22, 10), [x + Math.cos((i * 2 * Math.PI) / 3) * r * 0.32, y + Math.sin((i * 2 * Math.PI) / 3) * r * 0.32, z - L / 2 - L * 0.12], LAY]))), dark);
    if (second === 'energon') glow(merge(both([0.1, 0.22].map((f) => [new THREE.TorusGeometry(r * 1.08, r * 0.07, 8, 28), [x, y, z - L * f]]))), SECOND_COLOR.energon, { idle: 1.1, hot: 1.6, by: 'fire', additive: false });
    if (second === 'darkmatter') add(merge(both([[new THREE.SphereGeometry(r * 0.58, 20, 12), [x, y, z - L / 2 - L * 0.04]]])), glass, { noPaint: true });
    glow(merge(both([[new THREE.CircleGeometry(r * 0.5, 20), [x, y, z - L / 2 - L * 0.071], [0, Math.PI, 0]]])), lit, { idle: 1.2, hot: 2, by: 'fire', additive: false });
    const mouth = z - L / 2 - L * (second === 'flak' ? 0.24 : 0.12);
    port(launch.secondary, [x, y, mouth]);
    port(launch.secondary, [-x, y, mouth]);
    seatAs('up');
  }

  // ordnance: slung on the belly behind the guns, each its own kind of launcher
  begin('ordnance');
  const ordnance = loadout.ordnance && loadout.ordnance !== STOCK ? looks('ordnance') : null;
  if (ordnance) {
    const [x, y, z] = at.rack;
    if (ordnance === 'missiles') {
      // a box launcher: six tubes in its face, their warheads showing
      const [w, h, d] = [u * 4.2, u * 2.2, u * 6];
      add(merge([[rounded(w, h, d, u * 0.4), [x, y - h / 2, z]], [rounded(w * 0.5, u * 0.8, d * 0.5, u * 0.2), [x, y + u * 0.3, z]]]), metal);
      const holes = [];
      const tips = [];
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 2; j++) {
          const hx = x + (i - 1) * w * 0.3;
          const hy = y - h / 2 + (j - 0.5) * h * 0.46;
          holes.push([tube(u * 0.5, u * 0.5, 16), [hx, hy, z - d / 2 - u * 0.05], LAY]);
          tips.push([new THREE.ConeGeometry(u * 0.36, u * 0.7, 14), [hx, hy, z - d / 2 - u * 0.12], [-Math.PI / 2, 0, 0]]);
          port(launch.ordnance, [hx, hy, z - d / 2 - u * 0.6]);
        }
      add(merge([...holes, [rounded(w * 1.04, u * 0.22, d * 0.94, u * 0.08), [x, y - h - u * 0.05, z]]]), dark);
      add(merge(tips), band);
    } else if (ordnance === 'mk2' || ordnance === 'heavy') {
      // a pair of fat torpedo tubes in a fairing, the torpedoes' noses at their mouths
      const r = u * 1.0;
      const L = u * 8;
      add(merge([[rounded(u * 2.6, u * 1.8, L * 0.8, u * 0.4), [x, y - u * 0.7, z]]]), metal);
      add(merge([-1, 1].map((s) => [tube(r, L, 24), [x + s * r * 1.1, y - r * 1.2, z], LAY])), dark);
      add(merge([-1, 1].map((s) => [turned([[0, -r * 1.6], [r * 0.6, -r * 1.1], [r * 0.86, -r * 0.4], [r * 0.86, 0]], 20), [x + s * r * 1.1, y - r * 1.2, z - L / 2 + r * 0.3]])), band);
      for (const s2 of [-1, 1]) port(launch.ordnance, [x + s2 * r * 1.1, y - r * 1.2, z - L / 2 - r * 1.5]);
    } else if (ordnance === 'seismic') {
      // a dropper aft of the rack's middle: a flat housing, its two charges side by side in the cradle under it, each with its light
      const zz = z + u * 2;
      add(merge([[rounded(u * 3.4, u * 1.2, u * 4.4, u * 0.4), [x, y - u * 0.6, zz]]]), metal);
      add(merge([-1, 1].map((k) => [new THREE.SphereGeometry(u * 0.72, 20, 14), [x + k * u * 0.86, y - u * 1.6, zz + u * 0.4]])), dark);
      add(merge([-1, 1].map((k) => [new THREE.TorusGeometry(u * 0.74, u * 0.08, 8, 24), [x + k * u * 0.86, y - u * 1.6, zz + u * 0.4], [0, Math.PI / 2, 0]])), band);
      glow(merge([-1, 1].map((k) => [new THREE.SphereGeometry(u * 0.15, 8, 6), [x + k * u * 0.86, y - u * 1.6, zz + u * 1.1]])), '#7fd0ff', { idle: 1.2, hot: 1.2, by: 'fire', additive: false });
      for (const k of [-1, 1]) port(launch.ordnance, [x + k * u * 0.86, y - u * 2.2, zz + u * 1.2]);
    } else if (ordnance === 'crystal') {
      // a six-sided housing, three blue shards out of its face
      add(merge([[new THREE.CylinderGeometry(u * 1.6, u * 1.6, u * 5, 6), [x, y - u * 1.4, z], [Math.PI / 2, 0, Math.PI / 6]], [rounded(u * 1.8, u * 0.8, u * 3, u * 0.2), [x, y + u * 0.2, z]]]), metal);
      add(merge([[tube(u * 1.68, u * 0.4, 6), [x, y - u * 1.4, z - u * 2.4], [Math.PI / 2, 0, Math.PI / 6]]]), dark);
      // faceted: crystal shards, drawn in the glow
      glow(merge([0, 1, 2].map((i) => [new THREE.OctahedronGeometry(u * 0.62, 0), [x + Math.cos((i * 2 * Math.PI) / 3) * u * 0.7, y - u * 1.4 + Math.sin((i * 2 * Math.PI) / 3) * u * 0.7, z - u * 2.9], [0, 0, 0], [1, 1, 2.2]])), '#7fd8ff', { idle: 1.3, hot: 2, by: 'fire', additive: false });
      for (let i = 0; i < 3; i++) port(launch.ordnance, [x + Math.cos((i * 2 * Math.PI) / 3) * u * 0.7, y - u * 1.4 + Math.sin((i * 2 * Math.PI) / 3) * u * 0.7, z - u * 4.4]);
    } else {
      // (a rack drawn as a gun: the slung cannon, below where a fusion primary hangs)
      for (const p of fusionAt([x, y - u * 2, z])) port(launch.ordnance, p);
    }
    seatAs('up');
  }
}
