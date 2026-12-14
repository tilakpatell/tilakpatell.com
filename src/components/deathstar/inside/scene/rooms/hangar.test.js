import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { FULL, SMALL } from '../../../../../lib/heroFile';
import { buildLayout } from '../../../../../lib/rooms/layout';
import { PACK } from '../../pack';
import { DS1 } from '../../rules/stations/ds1';
import { dockFalcon } from './hangar';

const layout = buildLayout(DS1);
const hold = layout.rooms.get('hold');
const hatch = layout.doors.get('hold-hatch');
const spot = DS1.spots.falcon;
const bay = { box: vi.fn(), post: vi.fn(), beam: vi.fn(), merge: () => new THREE.Group(), free: vi.fn() };

describe('the Falcon in Bay 327', () => {
  it.each([['low', SMALL], ['mid', SMALL], ['high', FULL], ['ultra', FULL]])('berths the %s hull facing the field with gear on the deck', async (level, url) => {
    const model = new THREE.Group();
    model.add(new THREE.Mesh(new THREE.BoxGeometry(24.5, 6.66, 34.15), new THREE.MeshStandardMaterial()));
    const load = vi.fn(async () => ({ scene: model }));
    const ship = await dockFalcon({ ...bay, level }, spot, hold, hatch, 0, null, load);
    expect(PACK.urls).toContain(url);
    expect(load).toHaveBeenCalledWith(url, { renderer: null, fresh: true });
    const bounds = new THREE.Box3().setFromObject(ship.holder);
    expect(bounds.getSize(new THREE.Vector3()).z).toBeCloseTo(34.15);
    expect(bounds.getCenter(new THREE.Vector3()).x).toBeCloseTo(spot.x);
    expect(bounds.min.y).toBeGreaterThan(0);
    expect(bounds.min.y).toBeLessThan(hatch.y);
    expect(model.localToWorld(new THREE.Vector3(0, 0, 17.075)).z).toBeCloseTo(spot.z + 17.075);
    expect(ship.holder.name).toBe('falcon');
    expect(ship.gear.name).toBe('falcon-gear');
    ship.dispose();
  });

  it('tries the smaller file if the full one cannot load', async () => {
    const load = vi.fn(async () => null);
    expect(await dockFalcon({ ...bay, level: 'high' }, spot, hold, hatch, 0, null, load)).toBeNull();
    expect(load.mock.calls.map(([url]) => url)).toEqual([FULL, SMALL]);
  });
});
