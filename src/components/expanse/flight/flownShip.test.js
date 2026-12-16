import { describe, expect, it, vi } from 'vitest';
import { CHASE, PARKED, chaseOf, createFlownShip, throttleOf } from './flownShip';
import { SHIP } from './flightRules';
import { HULLS } from '../../../data/hulls';
import { LAND } from '../../../lib/land/flight/touchdown';
import { METRE } from '../../universe/shared/foot';

const tick = () => new Promise((r) => setTimeout(r, 0));

// a view that keeps what it was asked to wear, and a hero ship that keeps what it was told
function fakes({ whole = Promise.resolve(true) } = {}) {
  const worn = { fit: vi.fn(), off: vi.fn() };
  const view = { wear: vi.fn(() => worn), hideStandIn: vi.fn(), showStandIn: vi.fn() };
  const hero = { kind: 'cruiser', group: { name: 'hero' }, whole, park: vi.fn(), seated: vi.fn(), setThrottle: vi.fn(), update: vi.fn(), dispose: vi.fn() };
  const face = { loadHeroShip: vi.fn(async () => hero) };
  return { worn, view, hero, face };
}

describe('the flown ship’s numbers', () => {
  it('burns its engines by its speed, between the slowest it flies and the fastest', () => {
    expect(throttleOf(SHIP.speedMin)).toBe(0);
    expect(throttleOf(SHIP.speedMax)).toBe(1);
    expect(throttleOf((SHIP.speedMin + SHIP.speedMax) / 2)).toBeCloseTo(0.5, 6);
    expect([throttleOf(0), throttleOf(9999), throttleOf(undefined)]).toEqual([0, 1, 0]);
  });

  it('stands on the ground once it is down, and while someone is out', () => {
    expect([...PARKED]).toEqual(['down', 'walk']);
    expect(CHASE).toBeGreaterThan(0.5);
    expect(CHASE).toBeLessThan(1);
  });
});

describe('the flown ship', () => {
  it('wears the map’s ship in the wedge’s place only once its own model is on: never the wedge, never the built hull first', async () => {
    let mount;
    const { view, hero, face } = fakes({ whole: new Promise((r) => (mount = r)) });
    const warm = vi.fn(async () => {});
    const flown = createFlownShip(view, { load: async () => face, warm });
    // (the wedge hidden at once)
    expect(view.hideStandIn).toHaveBeenCalledTimes(1);
    expect(flown.kind).toBeNull();
    await tick();
    // (its model's shaders are the loader's to ask for, through `ready`)
    expect(face.loadHeroShip).toHaveBeenCalledWith({ ready: warm });
    expect(view.wear).not.toHaveBeenCalled();
    mount(true);
    expect(await flown.ready).toBe(true);
    expect(view.wear).toHaveBeenCalledWith(hero.group, { scale: 1 / METRE, rest: LAND.rest, chase: CHASE });
    expect(flown.kind).toBe('cruiser');
    expect(view.showStandIn).not.toHaveBeenCalled();
  });

  it('flies on its built hull, warmed first, where its model never comes; and the wedge only where no ship does', async () => {
    const order = [];
    const { view, hero, face } = fakes({ whole: Promise.resolve(false) });
    view.wear.mockImplementation(() => (order.push('worn'), { fit: vi.fn(), off: vi.fn() }));
    const flown = createFlownShip(view, { load: async () => face, warm: async (o) => void order.push(o) });
    expect(await flown.ready).toBe(true);
    expect(order).toEqual([hero.group, 'worn']);
    const none = fakes();
    const lost = createFlownShip(none.view, { load: async () => null });
    expect(await lost.ready).toBe(false);
    await tick();
    expect(none.view.showStandIn).toHaveBeenCalledTimes(1);
  });

  it('glows with its speed, goes out when parked, and puts its crew away while someone walks', async () => {
    const { view, hero, face } = fakes();
    const flown = createFlownShip(view, { load: async () => face });
    await flown.ready;
    await tick();
    flown.step(0.5, { speed: SHIP.speedMax }, 'fly');
    expect(hero.park).toHaveBeenLastCalledWith(false);
    expect(hero.seated).toHaveBeenLastCalledWith(true);
    expect(hero.setThrottle).toHaveBeenLastCalledWith(1);
    expect(hero.update).toHaveBeenLastCalledWith(0.5);
    flown.step(0.5, { speed: 0 }, 'down');
    expect(hero.park).toHaveBeenLastCalledWith(true);
    expect(hero.seated).toHaveBeenLastCalledWith(true);
    expect(hero.setThrottle).toHaveBeenLastCalledWith(0);
    flown.step(0.5, { speed: 0 }, 'walk');
    expect(hero.park).toHaveBeenLastCalledWith(true);
    expect(hero.seated).toHaveBeenLastCalledWith(false);
    // (its clock runs on: the crew breathe, the glow flickers)
    expect(hero.update).toHaveBeenLastCalledWith(1.5);
    const calls = hero.park.mock.calls.length;
    flown.step(0.5, { speed: 0 }, 'walk');
    expect(hero.park.mock.calls.length).toBe(calls); // (told as the phase changes, not every frame)
  });

  it('lights the Destroyer’s engines at its own cruising speed', async () => {
    const { view, hero, face } = fakes();
    hero.kind = 'destroyer';
    const flown = createFlownShip(view, { load: async () => face });
    await flown.ready;
    flown.step(0.5, { speed: HULLS.destroyer.cruise }, 'fly');
    expect(hero.setThrottle).toHaveBeenLastCalledWith(1);
    flown.dispose();
  });

  it('comes into the phase the flight is already in', async () => {
    let give;
    const { view, hero, face } = fakes();
    face.loadHeroShip.mockImplementation(() => new Promise((r) => (give = r)));
    const flown = createFlownShip(view, { load: async () => face });
    await tick();
    flown.step(0.1, { speed: 0 }, 'walk'); // (not in yet: the wedge is parked)
    expect(hero.update).not.toHaveBeenCalled();
    give(hero);
    await flown.ready;
    expect(hero.park).toHaveBeenLastCalledWith(true);
    expect(hero.seated).toHaveBeenLastCalledWith(false);
  });

  it('flies the wedge on where there is no ship to be had', async () => {
    const view = { wear: vi.fn() };
    for (const load of [async () => null, async () => Promise.reject(new Error('offline')), async () => ({ loadHeroShip: async () => Promise.reject(new Error('no hull')) })]) {
      const flown = createFlownShip(view, { load });
      expect(await flown.ready).toBe(false);
      flown.step(0.1, { speed: 100 }, 'fly');
      flown.dispose();
    }
    expect(view.wear).not.toHaveBeenCalled();
  });

  it('asks for no ship where there is nowhere to draw one', async () => {
    expect(typeof document).toBe('undefined');
    const view = { wear: vi.fn() };
    expect(await createFlownShip(view).ready).toBe(false);
    expect(view.wear).not.toHaveBeenCalled();
  });

  it('gives the wedge back and frees the ship on dispose, and one that comes after', async () => {
    const a = fakes();
    const flown = createFlownShip(a.view, { load: async () => a.face });
    await flown.ready;
    flown.dispose();
    expect(a.worn.off).toHaveBeenCalledTimes(1);
    expect(a.hero.dispose).toHaveBeenCalledTimes(1);
    expect(flown.kind).toBeNull();

    let give;
    const b = fakes();
    b.face.loadHeroShip.mockImplementation(() => new Promise((r) => (give = r)));
    const late = createFlownShip(b.view, { load: async () => b.face });
    await tick();
    late.dispose();
    give(b.hero);
    expect(await late.ready).toBe(false);
    expect(b.view.wear).not.toHaveBeenCalled();
    expect(b.hero.dispose).toHaveBeenCalledTimes(1);
  });
  it('sits the chase camera back by the ship’s size, never nearer than a one-length ship’s', () => {
    expect(chaseOf({ size: 1 })).toBe(CHASE);
    expect(chaseOf({})).toBe(CHASE);
    expect(chaseOf({ size: 0.62 })).toBe(CHASE); // (a ship smaller than one length: framed as before)
    expect(chaseOf({ size: 3.6 })).toBeCloseTo(CHASE * 3.6, 12); // (a Falcon at its true length: as much of the picture as a ten-metre ship)
  });
});

describe('a Destroyer holds while its fighter flies', () => {
  it('keeps the map’s hull through the flight and lights the fighter only on release', async () => {
    const { view, hero, face, worn } = fakes();
    const { hero: fighter } = fakes();
    hero.kind = 'destroyer';
    fighter.kind = 'tie';
    const flown = createFlownShip(view, { load: async () => face, capital: 'hover', fighter: async () => fighter });
    await flown.ready;
    expect(view.wear).not.toHaveBeenCalled();
    const site = { mode: 'hover', x: 0, z: 0, heading: 0, keel: 400 };
    await flown.deploy(site);
    expect(face.loadHeroShip).toHaveBeenCalledWith(expect.objectContaining({ kind: 'destroyer' }));
    expect(view.wear).toHaveBeenCalledWith(hero.group, expect.objectContaining({ site }));
    expect(view.wear).toHaveBeenCalledWith(fighter.group, expect.objectContaining({ scale: 1 / METRE }));
    expect(await flown.whole).toBe(true);
    expect(flown.kind).toBe('tie');
    flown.step(0.1, { engines: false, speed: 20 }, 'arrive');
    expect(fighter.park).toHaveBeenLastCalledWith(true);
    flown.step(0.1, { engines: true, speed: 75 }, 'arrive');
    expect(fighter.park).toHaveBeenLastCalledWith(false);
    flown.step(0.1, { speed: 0 }, 'down');
    expect(fighter.park).toHaveBeenLastCalledWith(true);
    expect(hero.park).not.toHaveBeenCalledWith(true);
    flown.dispose();
    expect(worn.off).toHaveBeenCalledTimes(2);
    expect(fighter.dispose).toHaveBeenCalledTimes(1);
    expect(hero.dispose).toHaveBeenCalledTimes(1);
  });

  it('waits for the carrier and fighter in either order and adopts each exactly once', async () => {
    for (const hullFirst of [true, false]) {
      let finish;
      const { view, face, hero, worn } = fakes({ whole: new Promise((r) => { finish = r; }) });
      hero.kind = 'destroyer';
      const tie = fakes().hero;
      tie.kind = 'tie';
      tie.group.name = 'fighter';
      const fighter = vi.fn(async () => tie);
      const warm = vi.fn();
      const flown = createFlownShip(view, { load: async () => face, capital: 'hover', fighter, warm });
      const completed = vi.fn();
      flown.whole.then(completed);
      expect(view.hideStandIn).toHaveBeenCalledOnce();
      const site = { mode: 'hover', x: 0, z: 0, keel: 450 };
      if (hullFirst) finish(true);
      else flown.deploy(site);
      await tick();
      expect(completed).not.toHaveBeenCalled();
      expect(view.wear).not.toHaveBeenCalled();
      expect(warm).not.toHaveBeenCalledWith(hero.group);
      finish(true);
      await Promise.all([flown.deploy(site), flown.deploy(site)]);
      expect(await flown.whole).toBe(true);
      expect(view.wear).toHaveBeenCalledTimes(2);
      expect(view.wear.mock.calls[0][0]).toBe(hero.group);
      expect(fighter).toHaveBeenCalledOnce();
      expect(warm).toHaveBeenCalledExactlyOnceWith(tie.group);
      expect(worn.fit).not.toHaveBeenCalled();
      flown.dispose();
    }
  });

  it('fails the arrival without a temporary hull when either model is missing', async () => {
    for (const carrier of [true, false]) {
      const { view, face, hero } = fakes({ whole: Promise.resolve(carrier) });
      hero.kind = 'destroyer';
      const flown = createFlownShip(view, { load: async () => face, capital: 'hover', fighter: async () => carrier ? null : fakes().hero });
      await flown.deploy({ mode: 'hover' });
      expect(await flown.whole).toBe(false);
      expect(view.wear).not.toHaveBeenCalled();
      flown.dispose();
      expect(hero.dispose).toHaveBeenCalledOnce();
    }
  });

  it('releases a capital model when the route closes mid-load and never attaches it later', async () => {
    let finish;
    const { view, face, hero } = fakes({ whole: new Promise((r) => { finish = r; }) });
    hero.kind = 'destroyer';
    const flown = createFlownShip(view, { load: async () => face, capital: 'setdown' });
    flown.deploy({ mode: 'setdown' });
    await tick();
    flown.dispose();
    expect(hero.dispose).toHaveBeenCalledOnce();
    finish(true);
    expect(await flown.whole).toBe(false);
    expect(hero.dispose).toHaveBeenCalledOnce();
    expect(view.wear).not.toHaveBeenCalled();
  });

  it('never fetches a fighter on a flat site and waits for the fitted hull', async () => {
    const { view, hero, face } = fakes();
    hero.kind = 'destroyer';
    const fighter = vi.fn();
    const flown = createFlownShip(view, { load: async () => face, capital: 'setdown', fighter });
    await flown.deploy({ mode: 'setdown', ground: 80 });
    await flown.whole;
    expect(view.wear).toHaveBeenCalledTimes(1);
    expect(view.wear).toHaveBeenCalledWith(hero.group, { scale: 1 / METRE, rest: LAND.rest, chase: CHASE });
    expect(fighter).not.toHaveBeenCalled();
    flown.dispose();
  });
});
