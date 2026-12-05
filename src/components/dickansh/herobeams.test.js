import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createKit } from './herokit';
import { beamGeometry, movingHeads, searchlight } from './herobeams';

// where a beam starts, and which way it goes (its cone runs down its own −y)
const ray = (beam) => {
  beam.updateWorldMatrix(true, false);
  const from = new THREE.Vector3().setFromMatrixPosition(beam.matrixWorld);
  const way = new THREE.Vector3(0, -1, 0).transformDirection(beam.matrixWorld);
  return { from, way };
};

describe('the party’s beams and their lamps', () => {
  it('runs a beam from its lamp at the origin down −y', () => {
    const kit = createKit();
    const g = beamGeometry(kit, 0.2, 3, 40);
    g.computeBoundingBox();
    expect(g.boundingBox.max.y).toBeCloseTo(0, 5);
    expect(g.boundingBox.min.y).toBeCloseTo(-40, 5);
    kit.dispose();
  });

  it('puts the searchlight’s beam out of its lens, and leans it where it’s aimed', () => {
    const kit = createKit();
    const scene = new THREE.Scene();
    const s = searchlight(kit, scene, [-13, 49], { time: { value: 0 } });
    s.aim(0, 0);
    let { from, way } = ray(s.beam);
    expect(way.y).toBeCloseTo(1, 5);
    expect(from.x).toBeCloseTo(-13, 5);
    expect(from.z).toBeCloseTo(49, 5);
    expect(from.y).toBeGreaterThan(2.4); // (up on its trailer, at the lens)
    s.aim(Math.PI / 2, 0.4); // (leaning over towards +x: across the gate)
    ({ way } = ray(s.beam));
    expect(way.x).toBeCloseTo(Math.sin(0.4), 5);
    expect(way.y).toBeCloseTo(Math.cos(0.4), 5);
    expect(way.z).toBeCloseTo(0, 5);
    s.dispose();
    kit.dispose();
  });

  it('swings each of a rig’s beams round as its yoke turns, all in one draw', () => {
    const kit = createKit();
    const group = new THREE.Group();
    const lamps = [
      { at: [10, 0, 0], hex: 0xff2fa0 },
      { at: [-10, 0, 0], hex: 0x2fd0ff },
    ];
    const rig = movingHeads(kit, group, lamps, { time: { value: 0 } });
    const meshes = group.children.filter((o) => o.isInstancedMesh);
    expect(meshes.every((im) => im.count === 2)).toBe(true);
    // (one beam each, its own colour)
    const c = new THREE.Color();
    rig.beams.getColorAt(1, c);
    expect(c.getHex()).toBe(0x2fd0ff);
    // where lamp i's beam starts, and which way it goes
    const ray = (i) => {
      const m = new THREE.Matrix4();
      rig.beams.getMatrixAt(i, m);
      m.premultiply(rig.beams.matrixWorld);
      return { from: new THREE.Vector3().setFromMatrixPosition(m), way: new THREE.Vector3(0, -1, 0).transformDirection(m) };
    };
    rig.aim(0, 0, 0.3);
    rig.aim(1, Math.PI, 0.3);
    group.updateMatrixWorld(true);
    expect(ray(0).from.x).toBeCloseTo(10, 5);
    expect(ray(0).from.y).toBeGreaterThan(0.5);
    expect(ray(0).way.z).toBeCloseTo(Math.sin(0.3), 5);
    expect(ray(1).from.x).toBeCloseTo(-10, 5);
    expect(ray(1).way.z).toBeCloseTo(-Math.sin(0.3), 5);
    rig.dispose();
    expect(group.children.filter((o) => o.isInstancedMesh)).toHaveLength(0);
    kit.dispose();
  });
});
