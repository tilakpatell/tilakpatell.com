import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { sectorKey } from '../../../lib/space/address.js';
import { UNIVERSE, wormholeExit } from '../../expanse/shared/gen';
import { SIDES } from '../sides';
import { EVENT } from '../words';
import { createSignalsPlay } from './playSignals';
import { createSceneEvents } from './sceneEvents';
import { wormholeFrom } from './signals';

// Where you came from: the last way you came in from far away (a wormhole
// event's, or one of lane 4a's wormholes), kept by the scene's events in the
// shape the map reads, past what a jump or the rift clears. (Beside
// sceneEvents.test.js, which is near the size a file may be.)

beforeAll(() => {
  const g = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => g }) });
});
afterAll(() => vi.unstubAllGlobals());

// the set pieces' one rift, as a fake: open where it's told (or 150 ahead), one at a time
function riftFake() {
  const f = { open: null };
  f.rift = vi.fn((ship, o = {}) => {
    if (f.open) return false;
    f.open = new THREE.Vector3(...(o.at ?? [ship.x, ship.y, ship.z - 150]));
    return true;
  });
  Object.defineProperty(f, 'riftAt', { get: () => f.open });
  f.closeRift = vi.fn(() => (f.open = null));
  return f;
}

// the scene's events with the signals' own player and, first in the list,
// a stand-in for the existing events' that answers every rift out there
// with a system round you (as playExisting.js's does)
function rig() {
  const st = { kind: 'xwing', heat: 0, shield: 100, clock: 0, ship: { x: 130000, y: 2000, z: -9000, heading: 0.3, pitch: 0, speed: 0 } };
  const pieces = riftFake();
  const system = { park: { x: 1, y: 2, z: 3, heading: 0 }, exit: 'E:1,0:4' };
  const play = { kinds: ['rift'], busy: false, start: () => false, update: () => false, running: () => [], riftExit: vi.fn(() => system), drop() {}, clear() {}, dispose() {} };
  const r = { st, pieces, system, play };
  const signals = createSignalsPlay({ group: new THREE.Group(), hunters: { count: 0, pack: () => [], wire: () => [] }, traffic: { escort: () => null }, pieces, universe: UNIVERSE, npcs: null, side: () => SIDES.starwars, emit: vi.fn(), deed() {}, pay() {}, note: vi.fn(), prepare() {}, pick() {}, setCameFrom: (o) => r.ev.setCameFrom(o), solids: () => [] });
  r.ev = createSceneEvents({ play, players: [signals], hunters: {}, device: { tier: 'high' }, state: () => st, side: () => SIDES.starwars });
  return r;
}

describe('where you came from', () => {
  it('keeps the last way you came in, as the map reads it, past a clear', () => {
    const { ev } = rig();
    expect(ev.cameFrom()).toBeNull();
    ev.setCameFrom({ id: 'E:1,0:w8', name: 'Selula', at: [1, 2, 3], sector: [1, 0, 0] });
    expect(ev.cameFrom()).toEqual({ id: 'E:1,0:w8', name: 'Selula', at: [1, 2, 3], key: 'E:1,0' });
    ev.setCameFrom({ id: 'E:-3,-55,24:w8', name: 'Orrin', at: [4, 5, 6], sector: [-3, 24, -55] });
    expect(ev.cameFrom()).toEqual({ id: 'E:-3,-55,24:w8', name: 'Orrin', at: [4, 5, 6], key: sectorKey(-3, 24, -55) });
    ev.clear();
    expect(ev.cameFrom()).toMatchObject({ id: 'E:-3,-55,24:w8', key: 'E:-3,-55,24' });
    expect(ev.debug.cameFrom()).toEqual(ev.cameFrom());
  });

  it('is marked by a wormhole flown into, before the clear the rift makes after', () => {
    const { st, ev } = rig();
    expect(ev.happen('wormhole', st.ship, { force: true })).toBe(true);
    const [run] = ev.running();
    const exit = wormholeExit(wormholeFrom(UNIVERSE, st.ship, 1), UNIVERSE);
    const out = ev.riftExit(st.ship);
    expect(out).toEqual({ park: { x: exit.at[0], y: exit.at[1], z: exit.at[2], heading: exit.heading }, exit: null });
    expect(ev.cameFrom()).toEqual({ id: 'wormhole:1', name: EVENT.name.wormhole, at: run.at, key: sectorKey(1, 0, 0) });
    ev.clear(); // (riftThrough's, among the rest)
    expect(ev.cameFrom()).toMatchObject({ id: 'wormhole:1' });
  });

  it('asks the wormhole first while the rift open is its own, and the rest as ever when it isn’t', () => {
    const r = rig();
    r.ev.happen('wormhole', r.st.ship, { force: true });
    expect(r.ev.riftExit(r.st.ship).exit).toBeNull();
    expect(r.play.riftExit).not.toHaveBeenCalled();
    r.pieces.open = null;
    r.pieces.rift(r.st.ship); // (an ordinary rift)
    expect(r.ev.riftExit(r.st.ship)).toBe(r.system);
    expect(r.play.riftExit).toHaveBeenCalledTimes(1);
  });
});
