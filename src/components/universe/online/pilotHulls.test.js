import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { segmentHit } from '../../../lib/combat/hulls';
import { drawnPose } from '../../../lib/three/drawnHull';
import { createPilotHulls } from './pilotHulls';

// a ship as pilots.js holds one: a flat wing 0.4 wide and 0.3 long under a pivot, flown off somewhere
const ship = (extra = {}) => {
  const group = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.02, 0.3), new THREE.MeshStandardMaterial()));
  group.add(pivot);
  group.position.set(30, 4, -12);
  group.rotation.set(0.2, 1.3, 0, 'YXZ');
  return { kind: 'xwing', hull: '', mounted: false, model: { group, pivot }, ...extra };
};
const queue = () => {
  const jobs = [];
  return { idle: (fn) => jobs.push(fn), run: () => jobs.splice(0).forEach((fn) => fn()), jobs };
};

describe('the other pilots’ hulls', () => {
  it('are made in spare time, never in the frame that asked, and once a ship', () => {
    const q = queue();
    const hulls = createPilotHulls({ idle: q.idle });
    const sh = ship();
    expect(hulls.of(sh)).toBeNull();
    expect(hulls.of(sh)).toBeNull();
    expect(q.jobs.length).toBe(1);
    q.run();
    const hull = hulls.of(sh);
    expect(hull.rays.count).toBeGreaterThan(0);
    expect(hulls.of(ship())).toBe(hull); // (another pilot in the same ship)
    expect(q.jobs.length).toBe(0);
  });

  it('are met where the ship is drawn, wherever it has flown and however it is turned', () => {
    const q = queue();
    const hulls = createPilotHulls({ idle: q.idle });
    const sh = ship();
    hulls.of(sh);
    q.run();
    const g = sh.model.group;
    const at = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(g.matrix);
    g.updateMatrix();
    const pose = drawnPose(g, g.scale.x);
    // down onto the wing’s tip, 0.18 out; and past it, 0.25 out
    expect(segmentHit(hulls.of(sh), pose, at(0.18, 1, 0), at(0.18, -1, 0))).not.toBeNull();
    expect(segmentHit(hulls.of(sh), pose, at(0.25, 1, 0), at(0.25, -1, 0))).toBeNull();
  });

  it('are made level, whatever bank the ship had on when its turn came, and leave the bank as it was', () => {
    const q = queue();
    const hulls = createPilotHulls({ idle: q.idle });
    const sh = ship();
    sh.model.pivot.rotation.z = 1.2;
    hulls.of(sh);
    q.run();
    expect(sh.model.pivot.rotation.z).toBeCloseTo(1.2, 6);
    const b = hulls.of(sh).rays.box;
    expect(b[4] - b[1]).toBeCloseTo(0.02, 4); // (as thin as the wing lying flat)
  });

  it('are made again for another build, and for the model once it has loaded', () => {
    const q = queue();
    const hulls = createPilotHulls({ idle: q.idle });
    hulls.of(ship());
    hulls.of(ship({ hull: '3,1,2' }));
    hulls.of(ship({ mounted: true }));
    hulls.of(ship({ kind: 'tie' }));
    expect(q.jobs.length).toBe(4);
  });

  it('are none for a ship with nothing solid, and none once disposed', () => {
    const q = queue();
    const hulls = createPilotHulls({ idle: q.idle });
    const bare = { kind: 'ghost', hull: '', model: { group: new THREE.Group(), pivot: new THREE.Object3D() } };
    hulls.of(bare);
    q.run();
    expect(hulls.of(bare)).toBeNull();
    expect(q.jobs.length).toBe(0); // (not asked again)
    const sh = ship();
    hulls.of(sh);
    hulls.dispose();
    q.run();
    expect(hulls.of(sh)).toBeNull();
  });
});
