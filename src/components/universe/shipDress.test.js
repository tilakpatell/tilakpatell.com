import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { readLoadout } from './outfit';
import { STOCK, paintById } from './paint';
import { buildShip } from './shipModels';
import { dressShip } from './shipDress';

// (the stand-in's own paint and fit, watched as it's made)
vi.mock('./shipModels', async (real) => {
  const m = await real();
  return {
    ...m,
    buildShip: (...args) => {
      const ship = m.buildShip(...args);
      vi.spyOn(ship, 'paint');
      vi.spyOn(ship, 'outfit');
      return ship;
    },
  };
});

// (the RV, a ship whose model comes over its stand-in: the X-wing and the Falcon paint their panels on a
// canvas, which Node has not)
const loadout = readLoadout({ paint: STOCK, booster: 'srb' }); // (the factory paint: an old save's booster is left behind)
const tiers = { engines: 2, hold: 3 };
const plumes = () => ({ mount: vi.fn(), paint: vi.fn(), mounted: vi.fn() });
const modelFile = () => {
  const g = new THREE.Group();
  g.name = 'model';
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.3, 2), new THREE.MeshStandardMaterial()));
  return g;
};
const cruiserFile = () => ({ group: modelFile(), engines: [], seated: vi.fn(), update: vi.fn(), dispose: vi.fn(), tint: vi.fn(), setLooks: vi.fn() });
const dress = (over = {}) => {
  const made = modelFile();
  const exhaust = plumes();
  const take = vi.fn(async () => made);
  const prepare = vi.fn(async () => {});
  const ship = dressShip({ kind: 'rv', T: {}, loadout, tiers, exhaust, take, prepare, ...over });
  return { ship, made, exhaust, take, prepare, ...over };
};

describe('dressShip, the ship the map and the cutscene both draw', () => {
  // (imported above with no page about it, as a worker has none)
  it('loads where there is no window and no document', () => {
    expect(typeof globalThis.window).toBe('undefined');
    expect(typeof globalThis.document).toBe('undefined');
  });

  it('dresses the stand-in in the paint and the tiers that show', () => {
    const { ship, exhaust } = dress();
    const { model } = ship;
    expect(model.group.children).toContain(model.pivot);
    let meshes = 0;
    model.pivot.traverse((o) => o.isMesh && meshes++);
    expect(meshes).toBeGreaterThan(0);
    expect(model.paint).toHaveBeenCalledWith(paintById(loadout.paint));
    expect(exhaust.paint).toHaveBeenCalledWith(paintById(loadout.paint).glow, tiers.engines);
    expect(loadout).toEqual({ paint: STOCK });
    expect(model.outfit).toHaveBeenCalledWith(tiers);
    expect(model.modules.group.getObjectByName('cargo').children.length).toBeGreaterThan(0); // (the hold's Mk III: its pods)
    // (the map's order: the plumes on the ship, then the tiers that show, then the paint)
    expect(exhaust.mount).toHaveBeenCalledWith('rv', model);
    const order = [exhaust.mount, model.outfit, model.paint, exhaust.paint].map((f) => f.mock.invocationCallOrder[0]);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('mounts the model over the stand-in once it is ready', async () => {
    const { ship, made, exhaust, take, prepare } = dress();
    expect(take).toHaveBeenCalledWith('rv');
    await expect(ship.ready).resolves.toEqual({ made });
    expect(ship.model.pivot.getObjectByName('model')).toBe(made);
    expect(prepare).toHaveBeenCalledWith(made); // (its pictures sent and its shaders made before it's mounted)
    expect(prepare.mock.invocationCallOrder[0]).toBeLessThan(exhaust.mounted.mock.invocationCallOrder[0]);
    expect(exhaust.mounted).toHaveBeenCalledWith(undefined);
  });

  it('only offers a capital descent after the actual model has mounted', async () => {
    const { ship } = dress({ kind: 'destroyer' });
    expect(ship.mounted).toBe(false);
    await ship.ready;
    expect(ship.mounted).toBe(true);
    ship.dispose();
    expect(ship.mounted).toBe(false);
    const missing = dress({ kind: 'destroyer', take: async () => null }).ship;
    await missing.ready;
    expect(missing.mounted).toBe(false);
    missing.dispose();
  });

  it('a ship with no model of its own has none to come', async () => {
    const { ship, take } = dress({ kind: 'nobody' });
    await expect(ship.ready).resolves.toEqual({ none: true });
    expect(take).not.toHaveBeenCalled();
  });

  it('the cruiser wears its crew’s looks', async () => {
    const looks = { rick: { body: 'rick' }, morty: { body: 'morty', hat: 'cap' } };
    const made = cruiserFile();
    const { ship, exhaust } = dress({ kind: 'cruiser', looks, take: async () => made });
    await expect(ship.ready).resolves.toEqual({ made });
    expect(made.setLooks).toHaveBeenCalledWith(looks);
    expect(ship.model.pivot.getObjectByName('model')).toBe(made.group);
    expect(exhaust.mounted).toHaveBeenCalledWith(made.engines); // (its cans, where its plumes go)
  });

  // (the worker hands the page’s looks in: the crew it shows are the ones warmed, not the take’s)
  it('readies the cruiser only once the looks handed in are worn', async () => {
    const looks = { rick: { body: 'rick' }, morty: { body: 'morty', hat: 'cap' } };
    const made = cruiserFile();
    let worn;
    made.setLooks = vi.fn(() => new Promise((resolve) => (worn = resolve)));
    const prepare = vi.fn(async () => {});
    const { ship } = dress({ kind: 'cruiser', looks, take: async () => made, prepare });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(made.setLooks).toHaveBeenCalledWith(looks);
    expect(prepare).not.toHaveBeenCalled();
    worn();
    await expect(ship.ready).resolves.toEqual({ made });
    expect(prepare).toHaveBeenCalledWith(made.group);
  });

  it('a ship let go while its looks are put on is never readied', async () => {
    const made = cruiserFile();
    let worn;
    made.setLooks = vi.fn(() => new Promise((resolve) => (worn = resolve)));
    const prepare = vi.fn(async () => {});
    const { ship } = dress({ kind: 'cruiser', looks: {}, take: async () => made, prepare });
    await new Promise((resolve) => setTimeout(resolve, 0));
    ship.dispose();
    worn();
    await expect(ship.ready).resolves.toBeNull();
    expect(prepare).not.toHaveBeenCalled();
    expect(made.dispose).toHaveBeenCalled();
  });

  it('with no looks given, the crew keep the ones the take gave them', async () => {
    const made = cruiserFile();
    const { ship } = dress({ kind: 'cruiser', take: async () => made });
    await ship.ready;
    expect(made.setLooks).not.toHaveBeenCalled();
  });

  it('puts the stand-in in its place before its plumes go on', () => {
    const place = vi.fn();
    const { ship, exhaust } = dress({ place });
    expect(place).toHaveBeenCalledWith(ship.model);
    expect(place.mock.invocationCallOrder[0]).toBeLessThan(exhaust.mount.mock.invocationCallOrder[0]);
  });

  it('wears a stand-in readied ahead, its model already on its way', async () => {
    const model = buildShip('rv', {}, { build: null });
    const made = modelFile();
    const { ship, take } = dress({ ahead: { model, made: Promise.resolve({ made }) } });
    expect(ship.model).toBe(model);
    await expect(ship.ready).resolves.toEqual({ made });
    expect(take).not.toHaveBeenCalled();
    expect(model.pivot.getObjectByName('model')).toBe(made);
  });

  it('a model that comes after the ship is gone is never mounted', async () => {
    const { ship, made } = dress();
    ship.dispose();
    await expect(ship.ready).resolves.toBeNull();
    expect(made.parent).toBeNull();
  });

  // (the cutscene’s: once its scene has begun with the stand-in, it plays the scene out with it)
  it.each([
    ['as it comes', false],
    ['as it is readied', true],
  ])('a model no longer wanted %s is never mounted, and is let go', async (_, readied) => {
    let wanted = true;
    let arrive;
    const made = modelFile();
    const freed = vi.spyOn(made.children[0].geometry, 'dispose');
    const prepare = vi.fn(async () => {
      wanted = false; // (the scene begun while its pictures were sent)
    });
    const { ship, exhaust } = dress({ take: vi.fn(() => new Promise((resolve) => (arrive = resolve))), prepare, wanted: () => wanted });
    if (!readied) wanted = false;
    arrive(made);
    await expect(ship.ready).resolves.toBeNull();
    expect(prepare).toHaveBeenCalledTimes(readied ? 1 : 0);
    expect(ship.model.pivot.getObjectByName('model')).toBeUndefined();
    expect(exhaust.mounted).not.toHaveBeenCalled();
    expect(freed).toHaveBeenCalled();
  });
});
