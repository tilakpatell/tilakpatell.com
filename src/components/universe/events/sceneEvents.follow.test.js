import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BUDGET } from '../budget';
import { EVENTS, createDirector } from '../director';
import { SIDES } from '../sides';
import { createSignalsPlay } from './playSignals';
import { createSceneEvents } from './sceneEvents';

// A beacon followed (lane 4a's, pressed with E): the scene's events start
// what it leads to beside it, with the signals' own player and fakes for the
// rest, forced, over the arrival's minute and a full budget. (Beside
// sceneEvents.test.js, which is near the size a file may be.)

beforeAll(() => {
  const g = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => g }) });
});
afterAll(() => vi.unstubAllGlobals());

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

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
  const hunters = { count: 0, pack: vi.fn(() => []), wire: () => [] };
  const traffic = { escort: vi.fn(() => ({ ship: new THREE.Object3D(), arrived: false, kill: () => null })) };
  const signals = createSignalsPlay({ group: new THREE.Group(), hunters, traffic, burn: vi.fn(), side: () => SIDES.starwars, emit: vi.fn(), deed: vi.fn(), pay: vi.fn(), note: vi.fn(), prepare: vi.fn(), solids: () => [] });
  const director = createDirector();
  const ev = createSceneEvents({ play: bigOne(), players: [signals], hunters, expanse: null, places: null, device: { tier }, director, state: () => st, side: () => SIDES.starwars });
  // out in the open, far from anything hand-made, by a beacon of E:1,0's
  const beacon = { id: 'E:1,0:w9', kind: 'beacon', at: [160000, -55000, -57000], size: 30 };
  st.ship = { x: beacon.at[0], y: beacon.at[1], z: beacon.at[2] + 200, heading: 0, pitch: 0, speed: 0 };
  return { st, ev, beacon, director };
}

describe('a beacon followed', () => {
  it('starts the stranded ship beside the beacon, not out ahead along the nose, even in the arrival’s minute', () => {
    const { st, ev, beacon, director } = rig('high');
    ev.arrive();
    expect(director.arriving).toBe(true);
    expect(ev.follow(beacon, 'distress')).toBe(true);
    const [run] = ev.running();
    expect(run.kind).toBe('stranded');
    expect(len(run.at, beacon.at)).toBeLessThanOrEqual(61);
    expect(len(run.at, [st.ship.x, st.ship.y, st.ship.z])).toBeLessThan(200);
  });

  it('starts it on a phone over a big one already running (the beacon is yours to answer)', () => {
    const { st, ev, beacon } = rig('low');
    expect(BUDGET.low.events).toBe(1);
    expect(ev.happen('hunt', st.ship, { force: true })).toBe(true);
    expect(ev.running().map((r) => [r.kind, r.big])).toEqual([['hunt', true]]);
    expect(ev.follow(beacon, 'distress')).toBe(true);
    expect(ev.running().map((r) => r.kind)).toEqual(['hunt', 'stranded']);
  });

  it('finds the cache there with a treasure signal, and follows no other lead', () => {
    const a = rig('high');
    expect(a.ev.follow(a.beacon, 'treasure')).toBe(true);
    const [run] = a.ev.running();
    expect(run.kind).toBe('treasure');
    expect(len(run.at, a.beacon.at)).toBeLessThanOrEqual(61);
    const b = rig('high');
    expect(b.ev.follow(b.beacon, 'hunt')).toBe(false);
    expect(b.ev.follow(b.beacon, undefined)).toBe(false);
    expect(b.ev.running()).toEqual([]);
  });

  it('starts nothing with no ship, or with no room beside the beacon', () => {
    const a = rig('high');
    a.st.ship = null;
    expect(a.ev.follow(a.beacon, 'distress')).toBe(false);
    const b = rig('high');
    const crowded = createSceneEvents({ play: null, players: [createSignalsPlay({ group: new THREE.Group(), hunters: { count: 0, pack: () => [], wire: () => [] }, traffic: { escort: () => null }, side: () => SIDES.starwars, emit() {}, deed() {}, pay() {}, note() {}, prepare() {}, solids: () => [] })], hunters: {}, device: { tier: 'high' }, state: () => b.st, side: () => SIDES.starwars, solids: () => [{ id: 'a rock', at: [b.beacon.at[0], b.beacon.at[1], b.beacon.at[2] + 60], r: 20 }] });
    expect(crowded.follow(b.beacon, 'distress')).toBe(false);
    expect(crowded.running()).toEqual([]);
  });
});
