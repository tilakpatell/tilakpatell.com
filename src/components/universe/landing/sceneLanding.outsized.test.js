import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { airTop } from '../entry';
import { spawn } from '../ship';
import { HOLD_LINES, holdAt, holdOff } from '../holdOff';
import { mapLength } from '../../../data/hulls';
import { createSceneLanding } from './sceneLanding';

// The Star Destroyer you fly, at its true 1,600 m, flown straight at a generated planet in the
// Expanse: the landing's own lookup (near(): the bodies it keeps, where they are now, the top of
// their air) is what the scene holds it off, as it holds off the map's own (holdOff.js)
const fakeShow = () => ({ group: new THREE.Group(), start: vi.fn(), stop: vi.fn(), update: vi.fn(), dispose: vi.fn() });
const fakeLink = () => ({ orbit: vi.fn(() => null), landable: () => true, release: vi.fn(), dispose: vi.fn() });
const build = (look, opts) => ({ group: new THREE.Group(), radius: opts.r, dispose: () => {} });

describe('a ship too big for any bay, flown at a generated planet', () => {
  it('stops nose-in, its own length clear of the air, and says why', () => {
    const map = new THREE.Group();
    const state = { ship: { ...spawn(null), x: 0, y: 0, z: 1200, heading: 0, pitch: 0, speed: 4 } }; // (heading 0: toward −z, at the planet)
    const landing = createSceneLanding({ map, link: fakeLink(), things: () => [], ship: () => state.ship, setShip: (s) => (state.ship = s), makeShow: fakeShow });
    const world = landing.dress('moon-dust', { r: 200, of: { id: 'E:1,0:3:0', row: { id: 'E:1,0:3:0', type: 'rock' } } }, build);
    map.add(world.group);
    map.updateMatrixWorld(true);
    const near = landing.near();
    expect(near.map((b) => b.id)).toEqual(['E:1,0:3:0']);
    expect(near[0]).toMatchObject({ at: [0, 0, 0], r: 200, air: airTop({ r: 200 }) });
    const length = mapLength('destroyer');
    let held = null;
    for (let t = 0; t < 600 && state.ship.speed > 0; t += 1) {
      const s = state.ship;
      const moved = { ...s, z: s.z - s.speed }; // (a second's flight along its nose)
      const h = holdOff(moved, landing.near(), length);
      state.ship = h.ship;
      held = h.body ?? held;
    }
    expect(held).toBe('E:1,0:3:0');
    expect(state.ship.speed).toBe(0);
    expect(Math.hypot(state.ship.x, state.ship.y, state.ship.z)).toBeCloseTo(holdAt(near[0], length), 9);
    expect(state.ship.z).toBeGreaterThan(airTop({ r: 200 }) + length - 1e-9);
    expect(HOLD_LINES.land).toBe('Too large to land: holding station outside.');
  });
});

const heldOver = ({ type = 'rock', pocket = false, reduced = false, kind = 'destroyer', busy = false } = {}) => {
  const map = new THREE.Group();
  const id = 'E:1,0:3:0';
  const length = mapLength(kind);
  const model = { length, group: new THREE.Group() };
  const radius = 200;
  const point = airTop({ r: radius }) + length;
  const state = { ship: { ...spawn(null), x: 0, y: 0, z: point, heading: 0, pitch: 0, speed: 0 }, t: 0 };
  const events = [];
  const link = {
    ...fakeLink(),
    canEnter: (ship) => (ship === 'destroyer' ? ['hover', 'setdown'] : ['land']),
    route: (of, { arrival }) => ({ to: '/to/' + of.id, state: { from: 'universe', row: of.row, arrival } }),
    cover: () => '#ffffff',
  };
  const landing = createSceneLanding({
    map, link, pocket, reduced, busy: () => busy, hull: () => kind, model: () => model,
    ship: () => state.ship, setShip: (s) => (state.ship = s), makeShow: fakeShow,
    emit: (e) => events.push(e), clock: () => state.t,
  });
  const world = landing.dress('moon-dust', { r: radius, of: { id, row: { id, type, name: 'Arden' } } }, build);
  map.add(world.group);
  return { id, state, landing, events, world };
};

describe('choosing how to descend from the hold', () => {
  it.each([['hover', false], ['setdown', false], ['hover', true], ['setdown', true]])('keeps %s on both sides of the handover, reduced motion %s', (mode, reduced) => {
    const { id, state, landing, events } = heldOver({ reduced });
    expect(landing.capitalOffer()).toEqual({ id, name: 'Arden' });
    expect(landing.capital(id, mode)).toBe(true);
    expect(landing.capitalOffer()).toBeNull();
    expect(landing.capital(id, mode)).toBe(false);
    expect(events[0]).toMatchObject({ what: 'begin', state: { capital: mode, arrival: 'smooth' } });
    if (!reduced) {
      state.t = 5;
      landing.ride(1 / 60, state.t);
    }
    expect(events.at(-1)).toMatchObject({ what: 'hand', state: events[0].state });
  });

  it('rechecks the world, range and choice before it commits', () => {
    const { id, state, landing, events, world } = heldOver();
    expect(landing.capital('marvel', 'hover')).toBe(false);
    expect(landing.capital(id, 'land')).toBe(false);
    expect(landing.capital(id, 'unknown')).toBe(false);
    world.group.visible = false;
    expect(landing.capital(id, 'hover')).toBe(false);
    world.group.visible = true;
    state.ship.z += 500;
    expect(landing.capitalOffer()).toBeNull();
    expect(landing.capital(id, 'setdown')).toBe(false);
    expect(events).toEqual([]);
  });

  it.each([{ type: 'gas' }, { type: 'ringed' }, { pocket: true }, { kind: 'falcon' }, { busy: true }])('refuses the capital approach for %j', (options) => {
    const { id, landing } = heldOver(options);
    expect(landing.capitalOffer()).toBeNull();
    expect(landing.capital(id, 'hover')).toBe(false);
    expect(landing.capital(id, 'setdown')).toBe(false);
  });
});
