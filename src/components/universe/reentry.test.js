import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createReentry } from './reentry';
import { drawables } from '../../lib/three/gpuWork';

// a ship of three parts: a hull, a wing, a greeble too small to wrap, and a glow of its own
const shipModel = () => {
  const group = new THREE.Group();
  const solid = new THREE.MeshStandardMaterial();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.26), solid);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.01, 0.08), solid);
  const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.004), solid);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.05), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
  group.add(hull, wing, bolt, glow);
  return { group, hull, wing, bolt, glow };
};

const cam = (pos, look) => ({ pos: new THREE.Vector3(...pos), look: new THREE.Vector3(...look), up: new THREE.Vector3(0, 1, 0) });
const ship = new THREE.Vector3(0, 10, 0);
const along = { ship, dir: new THREE.Vector3(0, -0.5, -1).normalize(), up: new THREE.Vector3(0, 1, 0), size: 0.26, cam: cam([0, 10.2, 0.8], [0, 10, 0]), t: 1 };

describe('the entry show', () => {
  it('is drawn of volumes and the hull: no card, sprite, plane, point or light', () => {
    const show = createReentry({ small: false });
    show.wear(shipModel());
    const kinds = [];
    show.group.traverse((o) => kinds.push(o));
    expect(kinds.some((o) => o.isLight)).toBe(false);
    expect(kinds.some((o) => o.isSprite || o.isPoints)).toBe(false);
    expect(kinds.some((o) => o.geometry?.type === 'PlaneGeometry')).toBe(false);
    expect(kinds.filter((o) => o.isMesh).every((o) => o.material.isShaderMaterial)).toBe(true);
    show.dispose();
  });

  it('readies every program it draws from its group alone, before the first dive', () => {
    const show = createReentry({ small: false });
    // (the warm-up compiles a thing of each kind under a root: the shell's layers instanced, the skin,
    // and the cloud's two passes, all there before any hull is worn)
    const found = drawables([show.group]);
    const mats = new Set(found.map((o) => o.material));
    expect(found.some((o) => o.isInstancedMesh)).toBe(true);
    expect(mats.size).toBe(4);
    show.dispose();
  });

  it('wraps the ship’s own hull: its parts’ geometry shared, its glows and specks left out', () => {
    const show = createReentry({ small: false });
    const m = shipModel();
    expect(show.wear(m)).toBe(2);
    expect(show.parts()).toEqual([m.hull, m.wing]);
    const shells = [];
    show.group.traverse((o) => o.isInstancedMesh && o.geometry !== undefined && o.parent?.name === 'entry:shell' && shells.push(o));
    expect(shells.map((o) => o.geometry)).toEqual([m.hull.geometry, m.wing.geometry]);
    expect(shells.every((o) => o.count === 3)).toBe(true);
    // (worn again, the same model is the same wrap)
    expect(show.wear(m)).toBe(2);
    show.dispose();
  });

  it('wraps fewer parts in fewer layers on a small screen', () => {
    const show = createReentry({ small: true });
    show.wear(shipModel());
    const shells = [];
    show.group.traverse((o) => o.isInstancedMesh && o.parent?.name === 'entry:shell' && shells.push(o));
    expect(shells.every((o) => o.count === 2)).toBe(true);
    show.dispose();
  });

  it('draws the plasma only while it burns, the cloud only while there is cloud, murk or white', () => {
    const show = createReentry({ small: false });
    show.wear(shipModel());
    show.start({ cloud: '#dfe6ee', glow: '#ff9050' });
    const shell = show.group.getObjectByName('entry:shell');
    const far = show.group.getObjectByName('entry:cloud:far');
    show.update(0.016, { ...along, fx: { burn: 0.8, cloud: 0, white: 0 } });
    expect([shell.visible, far.visible]).toEqual([true, false]);
    show.update(0.016, { ...along, fx: { burn: 0, cloud: 0.7, white: 0 } });
    expect([shell.visible, far.visible]).toEqual([false, true]);
    show.update(0.016, { ...along, fx: { burn: 0, cloud: 0, white: 0, murk: 0.4 } });
    expect(far.visible).toBe(true);
    show.update(0.016, { ...along, fx: { burn: 0, cloud: 0, white: 0, murk: 0 } });
    expect(show.group.visible).toBe(false);
    show.stop();
    show.dispose();
  });

  it('places each shell on its hull part as it is drawn', () => {
    const show = createReentry({ small: false });
    const m = shipModel();
    m.group.position.set(0, 10, 0);
    m.group.rotation.set(0.3, 1.1, -0.2);
    m.group.updateMatrixWorld(true);
    show.wear(m);
    const shell = show.group.getObjectByName('entry:shell').children.find((o) => o.isInstancedMesh && o.geometry === m.hull.geometry);
    shell.onBeforeRender();
    expect(shell.matrixWorld.equals(m.hull.matrixWorld)).toBe(true);
    show.dispose();
  });
});
