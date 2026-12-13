import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createExhaustSparks } from './exhaustSparks';

// a ship at `at` in the map, its pivot turned nowhere, its nozzles aft (+z), seen from behind
function fixture({ at = [0, 0, 0], density = 1, max } = {}) {
  const map = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.001, 100);
  camera.position.set(at[0], at[1] + 0.3, at[2] + 1.2);
  camera.lookAt(...at);
  camera.updateMatrixWorld();
  map.updateMatrixWorld();
  const sparks = createExhaustSparks({ parent: map, density, ...(max ? { max } : {}) });
  const local = new THREE.Matrix4().makeTranslation(...at);
  const burn = (extra = {}) => ({ local, throttle: 1, boost: 0, power: 1, lengths: [0.2, 0.2], velocity: new THREE.Vector3(), shipLength: 0.36, rings: true, ...extra });
  const run = (bank, frames, extra = {}) => {
    for (let i = 0; i < frames; i++) {
      sparks.shed(bank, 1 / 60, burn(extra));
      sparks.update(1 / 60, i / 60, camera);
    }
  };
  return { map, camera, sparks, burn, run, local };
}

const pair = [
  { at: [-0.1, 0, 0.16], r: 0.02, colour: '#7dff9a' },
  { at: [0.1, 0, 0.16], r: 0.02, colour: '#7dff9a' },
];

describe('the sparks out of an exhaust', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sheds a theme’s own kinds: portal fluid’s sparks, and portal swirls only boosting', () => {
    const { sparks, run } = fixture();
    const bank = sparks.bank(pair, ['portal', 'portal']);
    run(bank, 60);
    let seen = sparks.census();
    expect(seen.spark).toBeGreaterThan(20);
    expect(seen.ring).toBe(0);
    expect(seen.mote + seen.flare + seen.arc).toBe(0);
    run(bank, 30, { boost: 1 });
    seen = sparks.census();
    expect(seen.ring).toBeGreaterThan(0);
  });

  it('holds a Star Wars drive’s flare at each nozzle and sheds nothing, the flare going with the engine', () => {
    const { sparks, run, camera } = fixture();
    const bank = sparks.bank(pair, ['sublight', 'sublight']);
    run(bank, 120, { boost: 1 });
    const seen = sparks.census();
    expect(seen.flare).toBe(2);
    expect(sparks.count).toBe(0);
    // (at its nozzle, a little out of its mouth, wider than it is tall)
    const geo = sparks.mesh.geometry;
    expect(geo.instanceCount).toBe(2);
    const x = geo.attributes.iPos.getX(0) + sparks.mesh.position.x;
    const z = geo.attributes.iPos.getZ(0) + sparks.mesh.position.z;
    expect(Math.abs(Math.abs(x) - 0.1)).toBeLessThan(1e-6);
    expect(z).toBeGreaterThan(0.16);
    expect(z).toBeLessThan(0.17);
    const wide = new THREE.Vector3().fromBufferAttribute(geo.attributes.iU, 0).length();
    const tall = new THREE.Vector3().fromBufferAttribute(geo.attributes.iV, 0).length();
    // A short horizontal highlight at the nozzle, even at full boost.
    expect(wide / tall).toBeGreaterThan(1);
    expect(wide / tall).toBeLessThanOrEqual(3);
    // (out the moment it isn't burning, and unseen from ahead)
    sparks.update(1 / 60, 3, camera);
    expect(sparks.census().flare).toBe(0);
    expect(sparks.mesh.visible).toBe(false);
    camera.position.set(0, 0.3, -1.2);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    run(bank, 2, { boost: 1 });
    expect(sparks.census().flare).toBe(0);
  });

  it('burns a flare brighter boosting, a band of many sections as four engines', () => {
    const { sparks, camera, burn } = fixture();
    const bank = sparks.bank(pair, ['sublight', 'sublight']);
    const light = (extra) => {
      sparks.shed(bank, 1 / 60, burn(extra));
      sparks.update(1 / 60, 0, camera);
      return sparks.mesh.geometry.attributes.iCol.getX(0);
    };
    const idle = light({ throttle: 0 });
    const full = light({ throttle: 1 });
    const boosting = light({ throttle: 1, boost: 1 });
    expect(full).toBeGreaterThan(idle);
    expect(boosting).toBeGreaterThan(full);
    const band = Array.from({ length: 13 }, (_, i) => ({ at: [-0.12 + i * 0.02, 0, 0.16], r: 0.01, colour: '#7da8ff' }));
    const wide = sparks.bank(band, band.map(() => 'sublight'));
    sparks.shed(wide, 1 / 60, burn({ lengths: band.map(() => 0.2) }));
    sparks.update(1 / 60, 0, camera);
    expect(sparks.census().flare).toBe(13);
    let sum = 0;
    for (let i = 0; i < 13; i++) sum += sparks.mesh.geometry.attributes.iCol.getZ(i);
    const one = sparks.bank([band[6]], ['sublight']);
    sparks.shed(one, 1 / 60, burn({ lengths: [0.2] }));
    sparks.update(1 / 60, 0, camera);
    const single = sparks.mesh.geometry.attributes.iCol.getZ(0);
    expect(sum / single).toBeGreaterThan(3);
    expect(sum / single).toBeLessThan(5);
  });

  it('sheds nothing powered down, and from a nozzle with no theme', () => {
    const { sparks, run } = fixture();
    run(sparks.bank(pair, ['embers', 'embers']), 60, { power: 0 });
    run(sparks.bank(pair, [null, undefined]), 60);
    expect(sparks.count).toBe(0);
    expect(sparks.mesh.visible).toBe(false);
  });

  it('sheds half as many on a weak device', () => {
    const many = fixture();
    const few = fixture({ density: 0.5 });
    many.run(many.sparks.bank(pair, ['embers', 'embers']), 30);
    few.run(few.sparks.bank(pair, ['embers', 'embers']), 30);
    expect(few.sparks.count).toBeGreaterThan(many.sparks.count * 0.3);
    expect(few.sparks.count).toBeLessThan(many.sparks.count * 0.7);
  });

  it('carries what it shed on with the ship, so it isn’t left standing as the ship flies on', () => {
    // both ships shed the same sparks (one seeded sequence each), for long enough that some are out,
    // then fly for less than the shortest life, so the same sparks are measured before and after
    const middle = (s) => {
      const p = s.mesh.geometry.attributes.iPos;
      let z = 0;
      for (let i = 0; i < s.mesh.geometry.instanceCount; i++) z += p.getZ(i);
      return z / s.mesh.geometry.instanceCount + s.mesh.position.z;
    };
    const drift = (velocity) => {
      let seed = 7;
      vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
      const f = fixture();
      const bank = f.sparks.bank(pair, ['embers', 'embers']);
      f.run(bank, 4, { velocity });
      expect(f.sparks.mesh.geometry.instanceCount).toBeGreaterThan(0);
      const before = middle(f.sparks);
      for (let i = 1; i <= 15; i++) {
        f.local.makeTranslation(0, 0, velocity.z * i / 60);
        f.sparks.shed(bank, 1 / 60, f.burn({ velocity, power: 0 }));
        f.sparks.update(1 / 60, (4 + i) / 60, f.camera);
      }
      vi.restoreAllMocks();
      return middle(f.sparks) - before;
    };
    const still = drift(new THREE.Vector3());
    const flying = drift(new THREE.Vector3(0, 0, -3));
    expect(flying - still).toBeCloseTo(-3 * (15 / 60), 2);
  });

  it.each(['embers', 'portal'])('draws the same %s in a moving chase view as at rest', (theme) => {
    const draw = (speed) => {
      let seed = 17;
      vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
      const { sparks, camera, burn, local } = fixture();
      const bank = sparks.bank(pair, [theme, theme]);
      const dt = 1 / 30;
      const velocity = new THREE.Vector3(speed, 0, 0);
      for (let i = 0; i < 8; i++) {
        const x = i * dt * speed;
        local.makeTranslation(x, 0, 0);
        camera.position.x = x;
        camera.updateMatrixWorld();
        sparks.shed(bank, dt, burn({ velocity, boost: 1 }));
        sparks.update(dt, i * dt, camera);
      }
      const geo = sparks.mesh.geometry;
      const read = (attribute) => [...geo.attributes[attribute].array.slice(0, geo.instanceCount * 3)];
      expect(sparks.census().spark).toBeGreaterThan(0);
      const result = [read('iU'), read('iPos')];
      sparks.dispose();
      vi.restoreAllMocks();
      return result;
    };
    const still = draw(0);
    // An oblique view of fast travel makes an incorrect streak easy to measure.
    for (const speed of [12, -300]) {
      const moving = draw(speed);
      for (let a = 0; a < moving.length; a++) {
        expect(moving[a]).toHaveLength(still[a].length);
        const maxError = Math.max(...moving[a].map((x, i) => Math.abs(x - still[a][i])));
        expect(maxError).toBeLessThan(1e-5);
      }
    }
  });

  // The owner, 2026-12-11: “Because of the acceleration and decelerate effect the effects of the
  // exhaust flame unique to the ships are messed up.” A spark carried at the speed it was shed
  // with was flung off behind as the ship sped up and shot out past its nose as it slowed.
  it.each(['embers', 'portal'])('keeps %s on its exhaust as the ship speeds up and slows, never ahead of its nozzle', (theme) => {
    const { sparks, camera, burn, local } = fixture();
    const bank = sparks.bank(pair, [theme, theme]);
    const dt = 1 / 60;
    const velocity = new THREE.Vector3();
    const { attributes } = sparks.mesh.geometry;
    const centre = new THREE.Vector3();
    // (the ship flies its nose, −z; its nozzles aft of its middle by 0.16: map speeds, up to a boost's 150 a second and back)
    const speedAt = (s) => (s < 1 ? 3.3 : s < 2.4 ? 3.3 + 146.7 * (s - 1) / 1.4 : s < 3.4 ? 150 : s < 4.6 ? 150 - 146.7 * (s - 3.4) / 1.2 : s < 5.6 ? 3.3 : Math.max(0, 3.3 - (s - 5.6) * 6.6));
    let z = 0;
    let steady = 0;
    let fewest = Infinity;
    for (let i = 0; i < 6.6 * 60; i++) {
      const s = i * dt;
      const speed = speedAt(s);
      z -= speed * dt;
      local.makeTranslation(0, 0, z);
      camera.position.set(0, 0.3, z + 1.2);
      camera.updateMatrixWorld();
      sparks.shed(bank, dt, burn({ velocity: velocity.set(0, 0, -speed), boost: 1 }));
      sparks.update(dt, s, camera);
      if (s > 0.8 && s < 1) steady = Math.max(steady, sparks.count);
      if (s > 1.2) fewest = Math.min(fewest, sparks.count);
      for (let k = 0; k < sparks.mesh.geometry.instanceCount; k++) {
        if (attributes.iData.getX(k) === 2) continue; // (a flare is held at its nozzle)
        centre.fromBufferAttribute(attributes.iPos, k).add(sparks.mesh.position);
        // (behind the nozzles' plane, a nozzle's radius and a spark's size of slack: never out over the hull)
        expect(centre.z - z).toBeGreaterThan(0.16 - 0.06);
      }
    }
    // (as many out speeding up, boosting and slowing as cruising: none cut away by the change of speed)
    expect(steady).toBeGreaterThan(10);
    expect(fewest).toBeGreaterThan(0.6 * steady);
  });

  it.each(['embers', 'portal'])('retires detached %s on acceleration and braking', (theme) => {
    const { sparks, camera, burn, local } = fixture();
    const bank = sparks.bank(pair, [theme, theme]);
    const dt = 1 / 30;
    const velocity = new THREE.Vector3();
    const { attributes } = sparks.mesh.geometry;
    const centre = new THREE.Vector3();
    const mouth = new THREE.Vector3();
    let x = 0;
    for (const speed of [0, 0, 12, 34, 120, 180, 96, 48, 16, 0, 0]) {
      x += speed * dt;
      local.makeTranslation(x, 0, 0);
      camera.position.x = x;
      camera.updateMatrixWorld();
      sparks.shed(bank, dt, burn({ velocity: velocity.set(speed, 0, 0), boost: 1 }));
      sparks.update(dt, 0, camera);
      expect(sparks.mesh.geometry.instanceCount).toBeGreaterThan(0);
      for (let i = 0; i < sparks.mesh.geometry.instanceCount; i++) {
        centre.fromBufferAttribute(attributes.iPos, i).add(sparks.mesh.position);
        // Two 0.2-unit flame lengths from the nearest nozzle, plus the spark's drawn tail.
        const nearest = Math.min(...pair.map((e) => centre.distanceTo(mouth.fromArray(e.at).applyMatrix4(local))));
        expect(nearest).toBeLessThan(0.43);
      }
    }
  });

  it('writes its quads round the camera, small numbers even far out on the map', () => {
    const { sparks, run } = fixture({ at: [400782, 12, -3000] });
    run(sparks.bank(pair, ['portal', 'portal']), 30, { boost: 1 });
    const p = sparks.mesh.geometry.attributes.iPos;
    expect(sparks.mesh.geometry.instanceCount).toBeGreaterThan(0);
    for (let i = 0; i < sparks.mesh.geometry.instanceCount; i++) expect(Math.abs(p.getX(i)) + Math.abs(p.getY(i)) + Math.abs(p.getZ(i))).toBeLessThan(10);
    expect(sparks.mesh.position.x).toBeCloseTo(400782, 6);
  });

  it('never holds more than its pool, and clears at once', () => {
    const { sparks, run } = fixture({ max: 64 });
    run(sparks.bank(pair, ['embers', 'embers']), 120, { boost: 1 });
    expect(sparks.count).toBeLessThanOrEqual(64);
    expect(sparks.mesh.geometry.instanceCount).toBeLessThanOrEqual(64);
    sparks.clear();
    expect(sparks.count).toBe(0);
    expect(sparks.mesh.visible).toBe(false);
  });

  it('colours a Star Wars drive’s flare its engine’s own colour', () => {
    const { sparks } = fixture();
    const red = sparks.bank([{ at: [0, 0, 0.1], r: 0.02, colour: '#ff2020' }], ['sublight']);
    const blue = sparks.bank([{ at: [0, 0, 0.1], r: 0.02, colour: '#2040ff' }], ['sublight']);
    const engineStop = (bank) => bank.groups[0].ramps[0].flare[2];
    expect(engineStop(red)[0]).toBeGreaterThan(engineStop(red)[2]);
    expect(engineStop(blue)[2]).toBeGreaterThan(engineStop(blue)[0]);
    // (and repainted with the ship's glow)
    sparks.paint(red, [new THREE.Color('#2040ff')]);
    expect(engineStop(red)[2]).toBeGreaterThan(engineStop(red)[0]);
  });

  it('goes with its parent when disposed', () => {
    const { map, sparks } = fixture();
    expect(sparks.mesh.parent).toBe(map);
    sparks.dispose();
    expect(sparks.mesh.parent).toBeNull();
  });
});
