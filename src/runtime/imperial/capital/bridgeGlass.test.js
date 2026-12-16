import { describe, expect, it } from 'vitest';
import { Group, Vector3 } from 'three';
import { spaceInShip } from './bridgeGlass';
import { toShip } from './space';

const OFFSET = new Vector3(0, -285, -498.5);
// where a point of space stands in the room, through the group
const seen = (pose, p) => {
  const g = spaceInShip(pose, OFFSET, new Group());
  g.updateMatrixWorld(true);
  return new Vector3(...p).applyMatrix4(g.matrixWorld).toArray();
};
const near = (a, b) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));

describe('the fight beyond the bridge glass', () => {
  it('puts a thing of space where it is from the ship, moved by where the hull stands in the room', () => {
    const pose = { at: [300, -40, 900], yaw: 0.6, pitch: -0.1 };
    const foe = [5200, 100, -300];
    near(seen(pose, foe), toShip(pose, foe).map((v, i) => v + OFFSET.toArray()[i]));
  });

  it('with the ship on her first heading, a ship off the starboard beam is to starboard of the bridge', () => {
    const p = seen({ at: [0, 0, 0], yaw: 0, pitch: 0 }, [5000, 285, 498.5]);
    near(p, [5000, 0, 0]);
  });

  it('brings the enemy round the windows as the helm is put over', () => {
    // a quarter turn to starboard: what was abeam to starboard is now dead ahead (−z)
    const p = seen({ at: [0, 0, 0], yaw: Math.PI / 2, pitch: 0 }, [5000, 0, 0]);
    expect(p[2] - OFFSET.z).toBeCloseTo(-5000, 6);
    expect(p[0]).toBeCloseTo(0, 6);
  });

  it('follows the ship as she moves: a thing she closes on comes nearer the glass', () => {
    const far = seen({ at: [0, 0, 0], yaw: 0, pitch: 0 }, [0, 0, -6000]);
    const nearer = seen({ at: [0, 0, -2000], yaw: 0, pitch: 0 }, [0, 0, -6000]);
    expect(nearer[2]).toBeCloseTo(far[2] + 2000, 6);
  });
});
