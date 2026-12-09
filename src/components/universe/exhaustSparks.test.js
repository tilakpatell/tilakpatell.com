import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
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
  it('sheds a theme’s own kinds: portal fluid’s sparks and bubbles, and rings only boosting', () => {
    const { sparks, run } = fixture();
    const bank = sparks.bank(pair, ['portal', 'portal']);
    run(bank, 60);
    let seen = sparks.census();
    expect(seen.spark).toBeGreaterThan(20);
    expect(seen.blob).toBeGreaterThan(3);
    expect(seen.ring).toBe(0);
    expect(seen.arc).toBe(0);
    run(bank, 30, { boost: 1 });
    seen = sparks.census();
    expect(seen.ring).toBeGreaterThan(0);
  });

  it('crackles with ion and glitters, a Star Wars drive’s, but blows no rings', () => {
    const { sparks, run } = fixture();
    const bank = sparks.bank(pair, ['ion', 'ion']);
    let arcs = 0;
    for (let i = 0; i < 120; i++) {
      run(bank, 1, { boost: 1 });
      arcs = Math.max(arcs, sparks.census().arc);
    }
    const seen = sparks.census();
    expect(seen.spark).toBeGreaterThan(20);
    expect(seen.mote).toBeGreaterThan(20);
    expect(arcs).toBeGreaterThan(0);
    expect(seen.ring + seen.blob).toBe(0);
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

  it('keeps the ship’s motion it was shed with, so it isn’t left standing as the ship flies on', () => {
    const still = fixture();
    const flying = fixture();
    const v = new THREE.Vector3(0, 0, -3);
    still.run(still.sparks.bank(pair, ['embers', 'embers']), 1);
    flying.run(flying.sparks.bank(pair, ['embers', 'embers']), 1, { velocity: v });
    const middle = (s) => {
      const p = s.mesh.geometry.attributes.iPos;
      let z = 0;
      for (let i = 0; i < s.mesh.geometry.instanceCount; i++) z += p.getZ(i);
      return z / s.mesh.geometry.instanceCount + s.mesh.position.z;
    };
    const before = [middle(still.sparks), middle(flying.sparks)];
    for (let i = 0; i < 20; i++) {
      still.sparks.update(1 / 60, i / 60, still.camera);
      flying.sparks.update(1 / 60, i / 60, flying.camera);
    }
    const drift = middle(flying.sparks) - before[1] - (middle(still.sparks) - before[0]);
    expect(drift).toBeCloseTo(-3 * (20 / 60), 1);
  });

  it('writes its quads round the camera, small numbers even far out on the map', () => {
    const { sparks, run } = fixture({ at: [400782, 12, -3000] });
    run(sparks.bank(pair, ['ion', 'ion']), 30, { boost: 1 });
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

  it('colours an ion drive’s sparks its engine’s own colour', () => {
    const { sparks } = fixture();
    const red = sparks.bank([{ at: [0, 0, 0.1], r: 0.02, colour: '#ff2020' }], ['ion']);
    const blue = sparks.bank([{ at: [0, 0, 0.1], r: 0.02, colour: '#2040ff' }], ['ion']);
    const engineStop = (bank) => bank.groups[0].ramps[0].spark[2];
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
