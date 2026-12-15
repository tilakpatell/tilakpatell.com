import { describe, expect, it, vi } from 'vitest';
import { HERO_MAPS, heroFit, heroKind, loadHeroShip } from './heroShip';
import { SHIP_KEY } from './crews';
import { STOCK_LOADOUT } from './outfit';
import { PAINTS, paintById } from './paint';
import { MAP_NAMES } from './planetMaps';
import { LENGTH } from './shipModels';

const store = (v) => ({ get: (k) => (k === SHIP_KEY ? v : null) });
const tick = () => new Promise((r) => setTimeout(r, 0));

// a built ship that keeps what it was told (shipModelsCore.js's face)
function built({ mounts = true } = {}) {
  const told = [];
  const model = {
    group: { name: 'ship' },
    paint: (p) => told.push(['paint', p.id]),
    dress: (root) => (told.push(['dress', root]), root),
    mount: (root, extra) => (told.push(['mount', root, extra]), mounts),
    update: vi.fn(),
    setThrottle: vi.fn(),
    park: vi.fn(),
    dispose: vi.fn(),
  };
  return { model, told };
}
// a model file's copy: an Object3D's traverse, with a material to free
const copyOf = () => {
  const material = { dispose: vi.fn() };
  return { material, traverse: (fn) => fn({ material }) };
};

describe('which ship the visitor flies', () => {
  it('is the one picked on the map, the Falcon with none picked', () => {
    expect(heroKind(store('cruiser'))).toBe('cruiser');
    expect(heroKind(store(null))).toBe('falcon');
    expect(heroKind(store('a ship that never was'))).toBe('falcon');
  });

  it('wears the paint picked in the hangar, stock with none', () => {
    const paint = PAINTS.find((p) => p.id !== 'stock');
    const fit = heroFit('falcon', { loadouts: { falcon: { ...STOCK_LOADOUT, paint: paint.id } } });
    expect(fit.loadout.paint).toBe(paint.id);
    expect(fit.paint).toBe(paint);
    const none = heroFit('rv', null);
    expect(none).toEqual({ loadout: STOCK_LOADOUT, paint: paintById('stock') });
  });

  it('flies the crew’s own ship whatever an old save kept of a garage build', () => {
    expect(heroFit('falcon', { hulls: { falcon: { hull: 'needle' } }, loadouts: { falcon: { paint: 'aws', booster: 'srb' } } })).toEqual({ loadout: { paint: 'aws' }, paint: paintById('aws') });
  });

  it('asks for the maps a built hull wears, and no planet’s', () => {
    for (const name of HERO_MAPS) expect(MAP_NAMES).toContain(name);
    expect(HERO_MAPS.every((n) => /^(plates|hull)/.test(n))).toBe(true);
  });
});

describe('the ship you fly, for a world that is not the map', () => {
  const saves = { loadouts: {} };
  const T = { plates: 1 };

  it('builds the hull and paints it, then mounts its own model once its shaders are made', async () => {
    const { model, told } = built();
    const made = copyOf();
    const order = [];
    const build = vi.fn(() => model);
    const ship = await loadHeroShip({
      kind: 'falcon',
      saves,
      textures: async () => T,
      build,
      take: async (kind) => (order.push(`take:${kind}`), made),
      ready: async (root) => void order.push(root === made ? 'ready' : 'ready:other'),
    });
    expect(build).toHaveBeenCalledWith('falcon', T);
    expect(ship).toMatchObject({ kind: 'falcon', group: model.group, length: LENGTH });
    expect(told.slice(0, 1)).toEqual([['paint', 'stock']]);
    expect(await ship.whole).toBe(true);
    expect(order).toEqual(['take:falcon', 'ready']);
    expect(told.slice(1)).toEqual([['dress', made], ['mount', made, undefined]]);
    ship.update(3);
    ship.setThrottle(0.5);
    ship.park(true);
    ship.seated(false); // (no crew aboard a Falcon's model: nothing to do)
    expect([model.update.mock.calls, model.setThrottle.mock.calls, model.park.mock.calls]).toEqual([[[3]], [[0.5]], [[true]]]);
    ship.dispose();
    expect(model.dispose).toHaveBeenCalledTimes(1);
    // (the copy's own materials go with it; its shapes are the file's)
    expect(made.material.dispose).toHaveBeenCalledTimes(1);
  });

  it('keeps the Destroyer hidden until its actual model has been prepared and mounted once', async () => {
    const { model, told } = built();
    const made = copyOf();
    const textures = vi.fn();
    let warmed;
    const ready = vi.fn(() => new Promise((resolve) => { warmed = resolve; }));
    const ship = await loadHeroShip({ kind: 'destroyer', saves, textures, build: () => model, take: async () => made, ready });
    await tick();
    expect(ready).toHaveBeenCalledExactlyOnceWith(made);
    expect(textures).not.toHaveBeenCalled();
    expect(ship.group.visible).toBe(false);
    expect(told.some(([what]) => what === 'mount')).toBe(false);
    warmed();
    expect(await ship.whole).toBe(true);
    expect(ship.group.visible).toBe(true);
    expect(told.filter(([what]) => what === 'mount')).toHaveLength(1);
    ship.dispose();
  });

  it('keeps a missing or unprepared Destroyer hidden and frees an unmounted copy', async () => {
    for (const made of [null, copyOf()]) {
      const { model, told } = built();
      const ready = async () => { throw new Error('upload failed'); };
      const ship = await loadHeroShip({ kind: 'destroyer', saves, build: () => model, take: async () => made, ready });
      expect(await ship.whole).toBe(false);
      expect(ship.group.visible).toBe(false);
      expect(told.some(([what]) => what === 'mount')).toBe(false);
      ship.dispose();
      if (made) expect(made.material.dispose).toHaveBeenCalledTimes(1);
    }
  });

  it('mounts the cruiser with what it brings: its crew’s clock, its own glow, its seats', async () => {
    const { model, told } = built();
    const cruiser = { group: { name: 'cruiser' }, drive: vi.fn(), update: vi.fn(), dispose: vi.fn(), tint: vi.fn(), setLooks: vi.fn(), seated: vi.fn() };
    const ship = await loadHeroShip({ kind: 'cruiser', saves, textures: async () => T, build: () => model, take: async () => cruiser });
    expect(await ship.whole).toBe(true);
    const [, root, extra] = told.at(-1);
    expect(root).toBe(cruiser.group);
    expect(extra).toMatchObject({ update: cruiser.update, drive: cruiser.drive, dispose: cruiser.dispose, ownGlow: true, tint: cruiser.tint, setLooks: cruiser.setLooks });
    ship.seated(false);
    expect(cruiser.seated).toHaveBeenCalledWith(false);
  });

  it('keeps the built hull where there is no model, or none comes', async () => {
    for (const take of [async () => null, async () => Promise.reject(new Error('404'))]) {
      const { model, told } = built();
      const ship = await loadHeroShip({ kind: 'xwing', saves, textures: async () => T, build: () => model, take });
      expect(await ship.whole).toBe(false);
      expect(told.some(([what]) => what === 'mount')).toBe(false);
    }
  });

  it('takes no model for a ship that has none', async () => {
    const { model } = built();
    const take = vi.fn();
    const ship = await loadHeroShip({ kind: 'nobody', saves, textures: async () => T, build: () => model, take });
    expect(await ship.whole).toBe(false);
    expect(take).not.toHaveBeenCalled();
  });

  it('builds a plain hull where the maps don’t come', async () => {
    const { model } = built();
    const build = vi.fn(() => model);
    await loadHeroShip({ kind: 'rv', saves, textures: async () => Promise.reject(new Error('offline')), build, take: async () => null });
    expect(build).toHaveBeenCalledWith('rv', {});
  });

  it('frees a model that comes after the ship has gone, or that the hull won’t take', async () => {
    let give;
    const a = built();
    const late = copyOf();
    const ship = await loadHeroShip({ kind: 'falcon', saves, textures: async () => T, build: () => a.model, take: () => new Promise((r) => (give = r)) });
    await tick();
    ship.dispose();
    give(late);
    expect(await ship.whole).toBe(false);
    expect(late.material.dispose).toHaveBeenCalledTimes(1);
    expect(a.told.some(([what]) => what === 'mount')).toBe(false);

    const b = built({ mounts: false });
    const cruiser = { group: {}, dispose: vi.fn() };
    const refused = await loadHeroShip({ kind: 'cruiser', saves, textures: async () => T, build: () => b.model, take: async () => cruiser });
    expect(await refused.whole).toBe(false);
    expect(cruiser.dispose).toHaveBeenCalledTimes(1);
  });
});
