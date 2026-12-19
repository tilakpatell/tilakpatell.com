import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createEntryBurn } from './entryBurn';

const meta = {
  ship: 'xwing',
  size: 64,
  segments: 2,
  metres: 13.4,
  hull: [-6.7, 6.7],
  tail: 6.7,
  nose: -6.7,
  box: { x: [-10.72, 10.72], y: [-6.7, 6.7], z: [-11.39, 46.23] },
  standOff: 0.08,
  beta: 0.1745,
  hullRange: 5.36,
  speedMax: 40,
};
const cube = () => new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);

// a hull 2 long down z, its nose at −z, sitting at (0, 10, 0)
function hull() {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 2), new THREE.MeshBasicMaterial());
  root.add(mesh);
  root.position.set(0, 10, 0);
  root.updateMatrixWorld(true);
  return root;
}

describe('the burn solved in Houdini, drawn round the hull', () => {
  it('draws nothing till its bake has come', () => {
    const burn = createEntryBurn({ level: 'low' });
    burn.wear(hull());
    burn.update({ ship: new THREE.Vector3(0, 10, 0), dir: new THREE.Vector3(0, 0, -1), size: 2, burn: 1 });
    expect(burn.group.visible).toBe(false);
  });

  it('fits the baked box to the hull as drawn: its middle, its length, the wake down the flow', () => {
    const burn = createEntryBurn({ level: 'ultra' });
    burn.bake({ field: cube(), flow: cube(), meta });
    burn.wear(hull());
    // (flying toward −z: the air streams to +z, the wake behind)
    burn.update({ ship: new THREE.Vector3(0, 10, 0), dir: new THREE.Vector3(0, 0, -1), size: 99, burn: 1 });
    expect(burn.group.visible).toBe(true);
    const m = burn.box().matrixWorld;
    const k = 2 / 13.4;
    const centre = new THREE.Vector3().setFromMatrixPosition(m);
    expect(centre.x).toBeCloseTo(0);
    expect(centre.y).toBeCloseTo(10);
    expect(centre.z).toBeCloseTo(((-11.39 + 46.23) / 2) * k);
    const scale = new THREE.Vector3().setFromMatrixScale(m);
    expect(scale.z).toBeCloseTo((46.23 + 11.39) * k);
    expect(scale.x).toBeCloseTo(21.44 * k);
    // the box's own +z is down the flow
    const z = new THREE.Vector3().setFromMatrixColumn(m, 2).normalize();
    expect(z.z).toBeCloseTo(1);
  });

  it('turns with the ship: the wake streams back whichever way it flies', () => {
    const burn = createEntryBurn();
    burn.bake({ field: cube(), flow: cube(), meta });
    const root = hull();
    root.rotation.y = Math.PI / 2; // (its nose now at −x)
    root.updateMatrixWorld(true);
    burn.wear(root);
    burn.update({ ship: new THREE.Vector3(0, 10, 0), dir: new THREE.Vector3(-1, 0, 0), size: 2, burn: 1 });
    const m = burn.box().matrixWorld;
    const z = new THREE.Vector3().setFromMatrixColumn(m, 2).normalize();
    expect(z.x).toBeCloseTo(1);
    const centre = new THREE.Vector3().setFromMatrixPosition(m);
    expect(centre.x).toBeGreaterThan(0.5);
    expect(new THREE.Vector3().setFromMatrixScale(m).z).toBeCloseTo((46.23 + 11.39) * (2 / 13.4));
  });
});
