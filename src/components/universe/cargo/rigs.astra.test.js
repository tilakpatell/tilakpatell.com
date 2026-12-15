// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { UNIVERSE, fullSector, workingsOf } from '../../expanse/shared/gen';
import { spinAngle, spinOf, spinQuat } from '../../../lib/space/spin';
import { SHED_MOST, SPIN_UP, inRing, ringCoords, ringFrame, ringPoint, struckAt } from './rigs';

const moons = fullSector(UNIVERSE, 1, 0, 0, { lattice: false }).systems.flatMap((s) => (s.planets ?? []).flatMap((p) => p.moonList ?? []));
// (the biggest mined moon with hulks, so its face turns fast enough to measure the carry by: since 2026-12-15 the
// moons are Astra's and the first one found is a small one)
const moon = moons.filter((m) => m.mined && workingsOf(m).hulks.length > 0).sort((a, b) => b.radius - a.radius)[0];
const plain = moons.find((m) => !m.mined);
const centre = [1000, -40, 2500];
const t = 777.25;
// (each part where the scene draws it: the workings' mesh, scaled by the radius, in the moon's group, turned by spinQuat)
function drawn(m, local, at) {
  const spin = spinOf(m.id, { kind: 'moon' });
  const q = spinQuat(spin, spinAngle(spin, at), SPIN_UP);
  const group = new THREE.Object3D();
  group.position.set(...centre);
  group.quaternion.set(q[0], q[1], q[2], q[3]);
  const mesh = new THREE.Object3D();
  mesh.scale.setScalar(m.radius);
  group.add(mesh);
  group.updateMatrixWorld(true);
  return new THREE.Vector3(...local).applyMatrix4(mesh.matrixWorld).toArray();
}
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

describe('where a mined-out moon’s workings are struck', () => {
  it('is nothing for a moon not mined, or with no ship', () => {
    expect(struckAt(plain, centre, { x: 0, y: 0, z: 0 }, t)).toBeNull();
    expect(struckAt(moon, centre, null, t)).toBeNull();
  });

  it('is the rig nearest the ship, where the drawn moon has it at that moment, on its face toward the ship', () => {
    const w = workingsOf(moon);
    const rig = w.rigs[0];
    const mid = drawn(moon, rig.up.map((u) => u * (1 + rig.tall / 2)), t);
    // (the ship parked out over the rig, in the band a press is made from)
    const out = sub(mid, centre).map((u) => u / len(sub(mid, centre)));
    const off = (rig.tall / 2) * moon.radius * 1.5; // (just off its face: the camp's other rigs stand further)
    const ship = { x: mid[0] + out[0] * off, y: mid[1] + out[1] * off, z: mid[2] + out[2] * off };
    const hit = struckAt(moon, centre, ship, t);
    expect(hit.part).toBe('rig');
    expect(len(sub(hit.at, mid))).toBeCloseTo(hit.r, 6);
    expect(hit.r).toBeCloseTo((rig.tall / 2) * moon.radius, 6);
    // (its face looks at the ship, and it is on the rig, not ten units off the ship)
    const toShip = sub([ship.x, ship.y, ship.z], hit.at);
    expect(hit.out[0] * toShip[0] + hit.out[1] * toShip[1] + hit.out[2] * toShip[2]).toBeCloseTo(len(toShip), 6);
    expect(len(toShip)).toBeCloseTo(off - hit.r, 6);
  });

  it('is a hulk when the ship is out by one', () => {
    const h = workingsOf(moon).hulks[0];
    const at = drawn(moon, h.at, t);
    const out = sub(at, centre).map((u) => u / len(sub(at, centre)));
    const off = 0.75 * h.size * moon.radius + 3;
    const ship = { x: at[0] + out[0] * off, y: at[1] + out[1] * off, z: at[2] + out[2] * off };
    const hit = struckAt(moon, centre, ship, t);
    expect(hit.part).toBe('hulk');
    expect(len(sub(hit.face, at))).toBeCloseTo(hit.r, 6);
    expect(hit.at).toEqual(hit.face);
  });

  it('starts a spill within the tractor’s reach when the face is further, on the line toward it', () => {
    // (the sector's largest mined moon, the ship out at the band's edge, 2.2 radii, on the side whose nearest part is furthest)
    const big = moons.filter((m) => m.mined).sort((a, b) => b.radius - a.radius)[0];
    let pick = null;
    for (let i = 0; i < 64; i++) {
      const y = 1 - (2 * (i + 0.5)) / 64;
      const a = i * 2.39996;
      const r = Math.sqrt(1 - y * y);
      const s = [0, 1, 2].map((k) => centre[k] + [Math.cos(a) * r, y, Math.sin(a) * r][k] * big.radius * 2.2);
      const hit = struckAt(big, centre, { x: s[0], y: s[1], z: s[2] }, t);
      const far = len(sub(hit.face, s));
      if (!pick || far > pick.far) pick = { s, hit, far };
    }
    const { s, hit, far } = pick;
    expect(far).toBeGreaterThan(SHED_MOST);
    expect(len(sub(hit.at, s))).toBeCloseTo(SHED_MOST, 6);
    // (on the line from the ship to the face)
    const a = sub(hit.at, s).map((v) => v / SHED_MOST);
    const b = sub(hit.face, s).map((v) => v / far);
    for (let k = 0; k < 3; k++) expect(a[k]).toBeCloseTo(b[k], 6);
    expect(SHED_MOST).toBeLessThan(12);
    expect(len(hit.carry)).toBeGreaterThan(0);
  });

  it('carries the moon’s spin at the face: the speed the drawn rig goes round at', () => {
    const rig = workingsOf(moon).rigs[0];
    const local = rig.up.map((u) => u * (1 + rig.tall / 2));
    const mid = drawn(moon, local, t);
    const out = sub(mid, centre).map((u) => u / len(sub(mid, centre)));
    const off = (rig.tall / 2) * moon.radius * 1.5; // (just off its face: the camp's other rigs stand further)
    const ship = { x: mid[0] + out[0] * off, y: mid[1] + out[1] * off, z: mid[2] + out[2] * off };
    const hit = struckAt(moon, centre, ship, t);
    // (the rig's middle a hundredth of a second on, against the face's carry: the face is the middle less a rig's half-height in, so its speed is a little under)
    const dt = 0.01;
    const moved = sub(drawn(moon, local, t + dt), mid).map((u) => u / dt);
    const scale = len(sub(hit.at, centre)) / len(sub(mid, centre));
    expect(len(moved)).toBeGreaterThan(0.05);
    for (let a = 0; a < 3; a++) expect(hit.carry[a]).toBeCloseTo(moved[a] * scale, 3);
  });
});

describe('a mined-out moon’s ring of tailings, where its dust is', () => {
  it('holds every drawn piece of the ring inside its volume, where the moon’s spin has it', () => {
    const w = workingsOf(moon);
    for (const at of [t, t + 61.5]) {
      const f = ringFrame(moon, centre, at);
      for (const piece of w.tailings) {
        const p = drawn(moon, piece.at, at);
        expect(inRing(f, p), 'a piece').toBe(true);
      }
    }
  });

  it('leaves out the moon’s middle, the space past the ring and the space over it', () => {
    const f = ringFrame(moon, centre, t);
    const mid = (f.inner + f.outer) / 2;
    expect(inRing(f, centre)).toBe(false);
    expect(inRing(f, ringPoint(f, mid, 0, 0))).toBe(true);
    expect(inRing(f, ringPoint(f, f.outer + 1, 0, 0))).toBe(false);
    expect(inRing(f, ringPoint(f, f.inner - 1, 0, 0))).toBe(false);
    expect(inRing(f, ringPoint(f, 0, mid, f.half + 0.5))).toBe(false);
    expect(inRing(f, ringPoint(f, 0, mid, f.half + 0.5), 1)).toBe(true);
    const c = ringCoords(f, ringPoint(f, 3, 4, -0.2));
    expect(c.rho).toBeCloseTo(5, 9);
    expect(c.h).toBeCloseTo(-0.2, 9);
    expect(ringFrame(plain, centre, t)).toBeNull();
  });
});

