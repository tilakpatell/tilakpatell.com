import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { drawnHull } from '../../lib/three/drawnHull';
import { createSectorFleet } from './sectorFleetView';
import { sectorShips } from './sectorFleet';

// models whose every ship is a flat wing, 1 long and 0.6 wide, with a hull made from it
const fakeModels = ({ hulled = true } = {}) => {
  const wing = () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.02, 1), new THREE.MeshStandardMaterial()));
    return g;
  };
  const hull = drawnHull(wing());
  return {
    slot(kind, size) {
      const holder = new THREE.Group();
      const inner = wing();
      inner.scale.setScalar(size);
      holder.add(inner);
      return { kind, size, holder, inner };
    },
    hulls: { get: () => (hulled ? hull : null) },
  };
};
const fleetOf = (models) => {
  const fleet = createSectorFleet(new THREE.Group(), () => models);
  fleet.update(0, true);
  return fleet;
};
// a point in a ship's own frame (x to starboard, z along its nose, in its lengths), in the map's
const at = (s, x, y, z) => {
  const v = new THREE.Vector3(x * s.size, y * s.size, z * s.size).applyEuler(new THREE.Euler(0, s.heading + Math.PI, 0));
  return new THREE.Vector3(s.at[0] + v.x, s.at[1] + v.y, s.at[2] + v.z);
};

describe('the standing fleets’ hulls', () => {
  const lead = sectorShips(0)[0];

  it('take a shot on the wing it was aimed at, well out from the ball at the ship’s middle', () => {
    const fleet = fleetOf(fakeModels());
    // down onto the wing’s edge: 0.28 of its length out, where the 0.16 ball never was
    const h = fleet.hit(at(lead, 0.28, 1, 0.3), at(lead, 0.28, -1, 0.3));
    expect(h.id).toBe(lead.id);
    expect(h.normal.y).toBeCloseTo(1, 4);
    expect(h.at.y).toBeCloseTo(lead.at[1] + 0.01 * lead.size, 3);
    expect(h.on.isObject3D).toBe(true);
  });

  it('let a shot by past the wing’s edge, and through the ball where the ship is thin', () => {
    const fleet = fleetOf(fakeModels());
    expect(fleet.hit(at(lead, 0.4, 1, 0), at(lead, 0.4, -1, 0))).toBeNull();
    // across over its back, 0.1 of its length up: inside the old ball, over the plating
    expect(fleet.hit(at(lead, -1, 0.1, 0), at(lead, 1, 0.1, 0))).toBeNull();
  });

  it('hand the scene a shape for each ship, under the id its ball has', () => {
    const fleet = fleetOf(fakeModels());
    const shapes = fleet.shapes();
    expect(shapes.map((s) => s.id)).toEqual(fleet.solids.map((s) => s.id));
    expect(shapes[0].pose.scale).toBe(lead.size);
    expect(shapes[0].pose.at0).toEqual(lead.at);
    expect(shapes[0].reach).toBeGreaterThan(lead.size * 0.5);
  });

  it('are nothing without a hull (the ball stays), or out of the sector', () => {
    const bare = fleetOf(fakeModels({ hulled: false }));
    expect(bare.shapes()).toEqual([]);
    expect(bare.hit(at(lead, 0, 1, 0), at(lead, 0, -1, 0))).toBeNull();
    const fleet = fleetOf(fakeModels());
    fleet.update(1, false);
    expect(fleet.shapes()).toEqual([]);
    expect(fleet.hit(at(lead, 0, 1, 0), at(lead, 0, -1, 0))).toBeNull();
  });
});
