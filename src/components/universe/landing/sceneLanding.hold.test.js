import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { DIVE, HOLD, airTop, descentFx, diveHeldFx } from '../entry';
import { SHIP, headingTo, spawn } from '../ship';
import { HELD, createSceneLanding } from './sceneLanding';

// The one-shot way down (./sceneLanding.js's hold, release and free): a generated planet's dive held in
// its cloud while the page makes its ground behind it, let go once that is ready, and given back to
// its own hand-off when the ground isn't coming that way. The dive itself is ./sceneLanding.dive.test.js.

const R = 40;
const ROCK = { id: 'E:1,0:3:0', row: { id: 'E:1,0:3:0', name: 'Arden', type: 'rock' }, system: { id: 'E:1,0:3' } };
const AIR = { airless: false, burn: 0.8, deck: 0.7, gust: 0.4, glow: '#ff7a52', cloud: '#dde6ee' };
const BARE = { airless: true, burn: 0, deck: 0, gust: 0, glow: '#ff8a3c', cloud: '#fff1dc' };

const world = (o = {}, air = AIR) => {
  const clock = { now: 0 };
  const events = [];
  const state = { ship: { ...spawn(null), x: 0, y: 0, z: 0 } };
  const scene = new THREE.Scene();
  const map = new THREE.Group();
  scene.add(map);
  const camera = new THREE.PerspectiveCamera(56, 1.6, 0.06, 45000);
  camera.position.set(700, 60, 300);
  scene.add(camera);
  scene.updateMatrixWorld(true);
  const group = new THREE.Group();
  const show = { group, updates: [], start: vi.fn(), stop: vi.fn(), dispose: vi.fn() };
  show.update = vi.fn((dt, u) => show.updates.push({ ship: u.ship.clone(), fx: { ...u.fx } }));
  const link = {
    orbit: vi.fn(() => null),
    release: vi.fn(),
    landable: vi.fn(() => true),
    route: vi.fn((of) => ({ to: '/to/' + of.row.id, state: { row: of.row } })),
    cover: vi.fn(() => air?.cloud ?? '#ffffff'),
    air: vi.fn(() => air),
    world: vi.fn(async (to) => ({ module: { id: 'flight' }, props: { to } })),
    ahead: vi.fn(),
    dispose: vi.fn(),
  };
  const d = { map, camera, link, reduced: false, ship: () => state.ship, setShip: (s) => (state.ship = s), clock: () => clock.now, makeShow: () => show, emit: (e) => events.push(e), model: () => null, rumble: vi.fn(), roar: vi.fn(), hush: vi.fn(), begin: vi.fn(), end: vi.fn(), ...o };
  const landing = createSceneLanding(d);
  const at = [1000, 0, 0];
  const body = landing.dress('look', { r: R, of: ROCK }, (look, opts) => ({ group: new THREE.Group(), radius: opts.r, dispose: vi.fn() }));
  body.group.position.set(...at);
  map.add(body.group);
  const dive = () => landing.air({ ...spawn(null), x: at[0] - 0.99 * airTop({ r: R }), y: 0, z: 0, heading: headingTo(1, 0), speed: SHIP.cruise });
  // the frames ridden to a time, a sixtieth apart
  const rideTo = (t) => {
    while (clock.now < t - 1e-9) {
      clock.now = Math.min(t, clock.now + 1 / 60);
      landing.ride(1 / 60, clock.now);
    }
  };
  return { landing, clock, events, state, show, link, at, dive, rideTo, of: (what) => events.filter((e) => e.type === 'land' && e.what === what) };
};

describe('the scene’s landings: a dive held for its ground', () => {
  it('plays the planet’s own air, in its plasma’s colour', () => {
    const w = world();
    expect(w.dive()).toBe(true);
    expect(w.show.start).toHaveBeenCalledWith({ cloud: AIR.cloud, glow: AIR.glow });
    w.rideTo(0.5);
    expect(w.show.updates.at(-1).fx).toEqual(descentFx(w.clock.now, { air: AIR, release: DIVE.hand }));
    expect(w.show.updates.at(-1).fx.burn).toBeLessThan(diveHeldFx(w.clock.now).burn);
    expect(w.landing.debug.state().air).toBe(AIR);
  });

  it('holds past the hand-off: no route goes, it says it holds, and it is never given up while the ground is on its way', () => {
    const w = world();
    w.dive();
    expect(w.landing.hold(ROCK.id)).toBe(true);
    w.rideTo(DIVE.hand + 30);
    expect(w.of('hand')).toEqual([]);
    expect(w.of('hold')).toEqual([{ type: 'land', what: 'hold', id: ROCK.id }]);
    expect(w.of('cancel')).toEqual([]);
    expect(w.landing.diving()).toBe(ROCK.id);
    const fx = w.show.updates.at(-1).fx;
    expect(fx.white).toBeLessThan(HOLD.white + HOLD.breathe + 1e-9);
    expect(fx.white).toBeGreaterThan(0.15);
    expect(fx.murk).toBeCloseTo(HOLD.murk, 6);
    expect(fx.cloud).toBeGreaterThan(0.5);
  });

  it('flies on round the planet at the height it came down to while it holds, and never jumps', () => {
    const w = world();
    w.dive();
    w.landing.hold(ROCK.id);
    w.rideTo(DIVE.T);
    const end = w.show.updates.at(-1).ship.clone();
    let was = end.clone();
    let most = 0;
    while (w.clock.now < DIVE.T + 8) {
      w.rideTo(w.clock.now + 1 / 60);
      const now = w.show.updates.at(-1).ship;
      most = Math.max(most, now.distanceTo(was));
      expect(now.length()).toBeCloseTo(end.length(), 6);
      was = now.clone();
    }
    expect(most).toBeLessThan(HELD.drift * end.length() * (1 / 60) * 1.05);
    expect(was.distanceTo(end)).toBeGreaterThan(0.2 * HELD.drift * end.length() * 8);
    // (the chase and the engines are shown a flying speed, not the drift's crawl)
    expect(w.state.ship.speed).toBeGreaterThan(0.9 * HELD.cruise * SHIP.cruise);
  });

  it('let go, goes whole over DIVE.thicken and says so once; the world then changes under it, or it is given up', () => {
    const w = world();
    w.dive();
    w.landing.hold(ROCK.id);
    w.rideTo(DIVE.hand + 4);
    expect(w.landing.release(ROCK.id)).toBe(true);
    expect(w.of('whole')).toEqual([]);
    w.rideTo(DIVE.hand + 4 + DIVE.thicken + 0.05);
    expect(w.of('whole')).toEqual([{ type: 'land', what: 'whole', id: ROCK.id }]);
    expect(w.show.updates.at(-1).fx.white).toBeCloseTo(1, 6);
    w.rideTo(DIVE.hand + 4 + DIVE.thicken + DIVE.giveUp - 0.2);
    expect(w.of('whole')).toHaveLength(1);
    expect(w.landing.diving()).toBe(ROCK.id);
    w.rideTo(DIVE.hand + 4 + DIVE.thicken + DIVE.giveUp + 0.5);
    expect(w.of('cancel')).toHaveLength(1);
    expect(w.landing.diving()).toBe(null);
  });

  it('let go before the hand-off, goes whole from the hand-off, as a dive never held', () => {
    const w = world();
    w.dive();
    w.landing.hold(ROCK.id);
    w.rideTo(0.6);
    w.landing.release(ROCK.id);
    w.rideTo(DIVE.hand - 0.05);
    expect(w.of('whole')).toEqual([]);
    w.rideTo(DIVE.hand + DIVE.thicken + 0.05);
    expect(w.of('whole')).toHaveLength(1);
    expect(w.of('hand')).toEqual([]);
  });

  it('given back, hands off as it always has: at once when its hand-off is past, with the route it began with', () => {
    const w = world();
    w.dive();
    const begun = w.of('begin')[0];
    w.landing.hold(ROCK.id);
    w.rideTo(DIVE.hand + 2);
    expect(w.landing.free(ROCK.id)).toBe(true);
    expect(w.of('hand')).toEqual([{ type: 'land', what: 'hand', id: ROCK.id, colour: AIR.cloud, to: begun.to, state: begun.state }]);
    expect(w.link.route).toHaveBeenCalledTimes(1);
    // (and from there the dive's own give-up counts)
    w.rideTo(DIVE.hand + 2 + DIVE.giveUp + 0.5);
    expect(w.of('cancel')).toHaveLength(1);
    const early = world();
    early.dive();
    early.landing.hold(ROCK.id);
    early.rideTo(1);
    early.landing.free(ROCK.id);
    expect(early.of('hand')).toEqual([]);
    early.rideTo(DIVE.hand + 0.05);
    expect(early.of('hand')).toHaveLength(1);
  });

  it('is given up at last if the ground never comes', () => {
    const w = world();
    w.dive();
    w.landing.hold(ROCK.id);
    w.rideTo(DIVE.hand + HELD.most + 0.5);
    expect(w.of('cancel')).toHaveLength(1);
  });

  it('holds only a generated planet’s dive that is on, by its id', () => {
    const w = world();
    expect(w.landing.hold(ROCK.id)).toBe(false);
    w.dive();
    expect(w.landing.hold('E:9,9:9:9')).toBe(false);
    expect(w.landing.release(ROCK.id)).toBe(false);
    expect(w.landing.free(ROCK.id)).toBe(false);
    w.rideTo(DIVE.hand + 0.1);
    expect(w.of('hand')).toHaveLength(1);
    expect(w.landing.hold(ROCK.id)).toBe(false); // (its route has gone)
  });

  it('holds with less motion too, asked as it begins: its view still, no route; let go, whole at once', () => {
    let landing = null;
    const still = world({ reduced: true, emit: (e) => (still?.events.push(e), e.what === 'begin' && landing.hold(e.id)) });
    landing = still.landing;
    still.dive();
    expect(still.of('hand')).toHaveLength(0);
    expect(still.of('hold')).toHaveLength(1);
    expect(still.landing.release(ROCK.id)).toBe(true);
    expect(still.of('whole')).toHaveLength(1);
  });

  it('spends a second of the hold on a frame the browser was held in, however long that frame took', () => {
    const w = world();
    w.dive();
    w.landing.hold(ROCK.id);
    w.rideTo(DIVE.hand + 1);
    expect(w.of('hold')).toHaveLength(1);
    // (one frame five minutes late, a driver compiling the ground's program: no word could come meanwhile)
    w.clock.now += 300;
    for (let i = 0; i < 6; i++) w.landing.ride(1 / 60, w.clock.now);
    expect(w.of('cancel')).toHaveLength(0);
    // (and the word that then comes keeps it)
    expect(w.landing.keep(ROCK.id)).toBe(true);
  });

  it('is kept while its ground tells it is coming, and given up only once that stops', () => {
    const w = world();
    w.dive();
    w.landing.hold(ROCK.id);
    expect(w.landing.keep(ROCK.id)).toBe(false); // (not handed yet: nothing to keep)
    // (told every ten seconds well past HELD.most: never given up)
    for (let t = DIVE.hand + 1; t < DIVE.hand + HELD.most * 2; t += 10) {
      w.rideTo(t);
      expect(w.landing.keep(ROCK.id)).toBe(true);
    }
    expect(w.of('cancel')).toHaveLength(0);
    // (and then no word: given up HELD.stall on)
    const last = w.clock.now;
    w.rideTo(last + HELD.stall + 0.5);
    expect(w.of('cancel')).toHaveLength(1);
  });

  it('with no air, holds over the ground with no fire and no cloud, drifting a fifth as fast, till the glare', () => {
    const w = world({}, BARE);
    w.dive();
    expect(w.show.start).toHaveBeenCalledWith({ cloud: BARE.cloud, glow: BARE.glow });
    w.landing.hold(ROCK.id);
    w.rideTo(DIVE.T);
    const end = w.show.updates.at(-1).ship.clone();
    w.rideTo(DIVE.T + 6);
    for (const u of w.show.updates) expect(u.fx.burn + u.fx.cloud + u.fx.white + u.fx.murk).toBe(0);
    const bare = w.show.updates.at(-1).ship.distanceTo(end);
    const airy = world();
    airy.dive();
    airy.landing.hold(ROCK.id);
    airy.rideTo(DIVE.T);
    const from = airy.show.updates.at(-1).ship.clone();
    airy.rideTo(DIVE.T + 6);
    expect(bare).toBeLessThan(0.3 * airy.show.updates.at(-1).ship.distanceTo(from));
    w.landing.release(ROCK.id);
    w.rideTo(DIVE.T + 6 + DIVE.thicken + 0.05);
    expect(w.show.updates.at(-1).fx.white).toBeCloseTo(1, 6);
    expect(w.of('whole')).toHaveLength(1);
  });

  it('lends the flight’s world for a route, and its code ahead, through the link', async () => {
    const w = world();
    expect(await w.landing.world('/to/x', { row: 1 }, { reduced: false })).toEqual({ module: { id: 'flight' }, props: { to: '/to/x' } });
    w.landing.ahead();
    expect(w.link.ahead).toHaveBeenCalledTimes(1);
    const none = world({ link: null });
    expect(await none.landing.world('/to/x', null)).toBeNull();
    expect(() => none.landing.ahead()).not.toThrow();
  });
});

describe('the scene’s landings: the flight’s code ahead', () => {
  it('is asked for once, coming to a world it could land on, and not from far off', () => {
    const w = world();
    const far = { ...spawn(null), x: w.at[0] - 30 * airTop({ r: R }), y: 0, z: 0, heading: headingTo(1, 0), speed: SHIP.cruise };
    w.landing.air(far);
    expect(w.link.ahead).not.toHaveBeenCalled();
    const near = { ...far, x: w.at[0] - 3 * airTop({ r: R }) };
    w.landing.air(near);
    w.landing.air(near);
    expect(w.link.ahead).toHaveBeenCalledTimes(1);
    expect(w.landing.diving()).toBe(null);
  });
});

describe('the scene’s entry film and the handover', () => {
  const film = (air = AIR) => {
    const w = world({}, air);
    const { link, landing } = w;
    link.warm = vi.fn();
    link.shots = vi.fn((of, gate) => {
      let travel = 0;
      return {
        step(dt, { skip }) {
          travel = skip ? 1 : Math.min(1, travel + dt / 10);
          return {
            shot: travel < 1 ? 'wide' : 'site', k: travel, lens: 50, travel, still: travel === 1, control: travel === 1 && gate.passed(),
            entry: air.airless ? null : { plasma: 1 - travel, inCloud: 0, sky: 0, buffet: 0.1 },
          };
        },
      };
    });
    w.dive();
    expect(landing.hold(ROCK.id)).toBe(true);
    expect(link.warm).toHaveBeenCalled();
    return w;
  };

  it('holds for the last shot if the world is ready early', () => {
    const w = film();
    w.landing.release(ROCK.id);
    w.rideTo(1);
    expect(w.landing.debug.state().shot).toBe('wide');
    expect(w.show.updates.at(-1).fx.burn).toBeCloseTo(0.9 * AIR.burn);
    expect(w.landing.shot().quat.length()).toBeCloseTo(1);
    w.rideTo(9.9);
    expect(w.of('whole')).toHaveLength(0);
    w.rideTo(10.1 + DIVE.thicken);
    expect(w.of('whole')).toHaveLength(1);
    expect(w.show.updates.at(-1).fx.white).toBe(1);
  });

  it('cuts to the final framing on skip and glides over a bare world until the real release', () => {
    const w = film(BARE);
    expect(w.landing.skip('elsewhere')).toBe(false);
    expect(w.landing.skip(ROCK.id)).toBe(true);
    w.rideTo(0.1);
    const eye = w.landing.shot().target.clone();
    expect(w.landing.debug.state()).toMatchObject({ shot: 'site', still: true });
    expect(w.landing.shot().fov).toBeCloseTo(62);
    w.rideTo(12);
    expect(w.landing.shot().target.distanceTo(eye)).toBeGreaterThan(0);
    expect(w.show.updates.every(({ fx }) => fx.burn + fx.cloud + fx.shake + fx.white === 0)).toBe(true);
    expect(w.of('whole')).toHaveLength(0);
    w.landing.release(ROCK.id);
    w.rideTo(12.1 + DIVE.thicken);
    expect(w.of('whole')).toHaveLength(1);
    expect(w.landing.skip(ROCK.id)).toBe(false);
  });

  it('can cut straight to a ready ground without a speed spike or waiting for the short dive', () => {
    const w = film();
    w.rideTo(0.1);
    const speed = w.state.ship.speed;
    w.landing.release(ROCK.id);
    expect(w.landing.skip(ROCK.id)).toBe(true);
    w.rideTo(0.1 + 1 / 60);
    expect(w.state.ship.speed).toBeCloseTo(speed);
    expect(w.of('hold')).toHaveLength(1);
    w.rideTo(0.2 + DIVE.thicken);
    expect(w.of('whole')).toHaveLength(1);
    expect(w.of('hand')).toHaveLength(0);
  });

  it('lets the chase take over if the page falls back to its own route', () => {
    const w = film();
    w.rideTo(5);
    expect(w.landing.shot()).toBeTruthy();
    expect(w.landing.free(ROCK.id)).toBe(true);
    expect(w.landing.shot()).toBeNull();
    expect(w.of('hand')).toHaveLength(1);
  });
});
