import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { EVENTS, createDirector } from '../director';
import { SIDES } from '../sides';
import { DERELICT } from './fights';
import { createFightsPlay } from './playFights';
import { createSceneEvents } from './sceneEvents';

// A trapped derelict sprung (lane 4a's, salvaged with E: the scene's
// createThingPlay hands its row to `trap`, which forces the derelict at it):
// the scene's events wake that one, with the fights' own player and fakes
// for the rest, over the arrival's minute and a full budget; and your guns
// reach it through the events' targets and hit. (Beside sceneEvents.test.js,
// which is near the size a file may be.)

beforeAll(() => {
  const g = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => g }) });
});
afterAll(() => vi.unstubAllGlobals());

// a big one of somebody else's, running till it's cleared
function bigOne() {
  const list = [];
  return {
    kinds: ['hunt'],
    busy: false,
    start: vi.fn((id, ship) => {
      list.push({ id: `${id}:1`, kind: id, name: id, at: [ship.x, ship.y, ship.z], big: EVENTS[id].big, from: [ship.x, ship.y, ship.z] });
      return true;
    }),
    update: () => false,
    running: () => [...list],
    drop() {},
    clear: () => (list.length = 0),
    dispose() {},
  };
}

function rig(tier) {
  const st = { kind: 'xwing', heat: 0, shield: 100, clock: 0, ship: null };
  const hunters = { count: 0, pack: vi.fn(() => []), strength: () => 0 };
  const fights = createFightsPlay({ hunters, group: new THREE.Group(), state: () => st, side: () => SIDES.starwars, emit: vi.fn(), note: vi.fn(), deed: vi.fn(), burn: vi.fn(), prepare: vi.fn(), solids: () => [] });
  const director = createDirector();
  const ev = createSceneEvents({ play: bigOne(), players: [fights], hunters, expanse: null, places: null, device: { tier }, director, state: () => st, side: () => SIDES.starwars });
  // out in the open, far from anything hand-made, 300 off a derelict of 80
  const wreck = { at: [160000, -55000, -57000], size: 80 };
  st.ship = { x: wreck.at[0], y: wreck.at[1], z: wreck.at[2] + 380, heading: 0, pitch: 0, speed: 0 };
  return { st, ev, wreck, director };
}

describe('a trapped derelict sprung', () => {
  it('wakes where the trap was, even in the arrival’s minute, and on a phone over a big one', () => {
    for (const tier of ['high', 'low']) {
      const { st, ev, wreck, director } = rig(tier);
      ev.arrive();
      expect(director.arriving).toBe(true);
      if (tier === 'low') expect(ev.happen('hunt', st.ship, { force: true })).toBe(true);
      expect(ev.happen('derelict', st.ship, { force: true, at: wreck.at })).toBe(true);
      const run = ev.running().find((r) => r.kind === 'derelict');
      expect(run.at).toEqual(wreck.at);
      expect(run.big).toBe(true);
    }
  });

  it('is a target for your guns, and goes down to them, through the events', () => {
    const { st, ev, wreck } = rig('high');
    const idle = ev.targets;
    expect(idle).toEqual([]);
    expect(ev.targets).toBe(idle); // (nothing to aim at: no list made)
    ev.happen('derelict', st.ship, { force: true, at: wreck.at });
    expect(ev.targets.map((t) => t.kind)).toEqual(['derelict']);
    const from = new THREE.Vector3(wreck.at[0], wreck.at[1], wreck.at[2] + 300);
    const to = new THREE.Vector3(wreck.at[0], wreck.at[1], wreck.at[2] + 40);
    for (let k = 0; k < DERELICT.hp - 1; k++) expect(ev.hit(from, to, 1)).toMatchObject({ kind: 'derelict', down: false });
    expect(ev.hit(from, to, 1)).toMatchObject({ kind: 'derelict', down: true });
    expect(ev.running().some((r) => r.kind === 'derelict')).toBe(false);
    expect(ev.targets).toEqual([]);
  });
});
