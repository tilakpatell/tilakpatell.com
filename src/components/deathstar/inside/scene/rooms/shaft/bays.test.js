import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { furnish } from '../../../rules/furnish';
import { buildLayout } from '../../../../../../lib/rooms/layout';
import { DS1 } from '../../../rules/stations/ds1';
import { boundsOf } from '../deep/parts';
import { vaderOf } from './plan';
import { BAY_PROPS, buildTiebay } from './bays';

const layout = buildLayout(DS1);
const SLACK = 0.03;

describe('the chasm’s and the TIE bay’s things, drawn', () => {
  it('draws the fighters, the bridge’s controls and the grapple’s outcrop inside what they are given', () => {
    for (const id of ['chasm', 'tiebay']) {
      const props = furnish(layout.rooms.get(id), DS1).props.filter((p) => BAY_PROPS[p.kind]);
      expect(props.length, id).toBeGreaterThan(0);
      for (const p of props) {
        const b = boundsOf(BAY_PROPS[p.kind](p));
        expect(b.x0, p.kind).toBeGreaterThanOrEqual(-p.w / 2 - SLACK);
        expect(b.x1, p.kind).toBeLessThanOrEqual(p.w / 2 + SLACK);
        expect(b.z0, p.kind).toBeGreaterThanOrEqual(-p.d / 2 - SLACK);
        expect(b.z1, p.kind).toBeLessThanOrEqual(p.d / 2 + SLACK);
        expect(b.y0, p.kind).toBeGreaterThanOrEqual(-SLACK);
        expect(b.y1, p.kind).toBeLessThanOrEqual(p.h + SLACK);
      }
    }
  });

  it('hangs a bay full of fighters', () => {
    expect(furnish(layout.rooms.get('tiebay'), DS1).props.filter((p) => p.kind === 'tie').length).toBeGreaterThan(4);
  });
});

describe('the fighters on the launch racks', () => {
  const room = layout.rooms.get('tiebay');
  const ties = furnish(room, DS1).props.filter((p) => p.kind === 'tie');
  const kit = { shell: () => [], merge: () => new THREE.Group(), free: () => {} };
  const build = (load) => {
    let tracked;
    const bay = buildTiebay(kit, room, layout, { load, track: (job) => (tracked = job) });
    return { ...bay, tracked };
  };
  function fighter() {
    const scene = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(6.1, 7.8, 6.2), new THREE.MeshStandardMaterial());
    hull.position.set(-1, 3, 2);
    scene.add(hull);
    return { scene };
  }

  it('hangs one instanced hull at every cradle, without the stand-ins showing through', async () => {
    const got = fighter();
    const asked = [];
    const bay = build(async (url) => { asked.push(url); return got; });
    await bay.tracked;
    expect(asked).toEqual(['/models/imperial/tie-fighter.glb', '/models/imperial/tie-advanced.glb']);
    expect(bay.group.getObjectByName('rack:stand-ins')).toBeUndefined();
    const ship = bay.group.getObjectByName('rack:tie');
    expect(ship.isInstancedMesh).toBe(true);
    expect(ship.count).toBe(ties.length - 1);
    const advanced = bay.group.getObjectByName('rack:tieadvanced');
    expect(advanced.count).toBe(1);
    expect(ship.material).not.toBe(got.scene.children[0].material);
    ship.geometry.computeBoundingBox();
    const lead = vaderOf(ties, layout.doors.get('tiebay-field'));
    let row = 0;
    ties.forEach((p, i) => {
      const matrix = new THREE.Matrix4();
      if (i === lead) advanced.getMatrixAt(0, matrix);
      else ship.getMatrixAt(row++, matrix);
      const box = ship.geometry.boundingBox.clone().applyMatrix4(matrix);
      expect(box.getCenter(new THREE.Vector3()).distanceTo(new THREE.Vector3(p.x, p.y + p.h / 2, p.z))).toBeLessThan(0.001);
      const size = box.getSize(new THREE.Vector3());
      expect(size.x).toBeLessThanOrEqual(p.w + SLACK);
      expect(size.y).toBeLessThanOrEqual(p.h + SLACK);
      expect(size.z).toBeLessThanOrEqual(p.d + SLACK);
    });
    bay.dispose();
    expect(ship.parent).toBeNull();
    expect(advanced.parent).toBeNull();
  });

  it('keeps the built fighters if the file is unavailable and ignores a late delivery', async () => {
    const failed = build(async () => null);
    await failed.tracked;
    expect(failed.group.getObjectByName('rack:stand-ins')).toBeDefined();
    failed.dispose();
    const late = build(async () => fighter());
    late.dispose();
    await late.tracked;
    expect(late.group.getObjectByName('rack:tie')).toBeUndefined();
  });
});
