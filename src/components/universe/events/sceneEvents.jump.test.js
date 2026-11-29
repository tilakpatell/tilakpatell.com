import { describe, expect, it, vi } from 'vitest';
import { UNIVERSE, fullSector } from '../../expanse/shared/gen';
import { createDirector } from '../director';
import { parkPlace } from '../places/park';
import { resolvePlace } from '../places/resolve';
import { SIDES } from '../sides';
import { WAYLAY } from './fights';
import { createFightsPlay } from './playFights';
import { createSceneEvents } from './sceneEvents';

// A jump and the scene's events: the players told of a jump as it spools
// (once a jump, with the director's say), where it comes out, and what's
// said of it once the jump's own clears are done. (Beside
// sceneEvents.test.js, which is near the size a file may be.)

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const xyz = (p) => [p.x, p.y, p.z];
const s = fullSector(UNIVERSE, 1, 0, 0);
const PLANET = 'E:1,0:0:0';
const dest = resolvePlace(PLANET, { t: 0 });

// a player that only listens for the spool (and plays the waylay, so the director has its row)
const listener = () => ({ kinds: ['waylay'], busy: false, count: 0, spool: vi.fn(), start: () => false, update: () => false, running: () => [], drop() {}, clear() {}, dispose() {} });

function rig({ players = null, hunters = {} } = {}) {
  const r = {};
  r.st = { kind: 'xwing', heat: 0, shield: 100, clock: 0, then: null, arrived: null, jump: null, ship: { x: dest.at[0] + 14000, y: dest.at[1] + 600, z: dest.at[2] - 14000, heading: 0, pitch: 0, speed: 0 } };
  r.packs = [];
  r.hunters = hunters && { pack: vi.fn((f, ship, o) => (r.packs.push({ faction: f, ...o }), [])), clear: () => (r.packs.length = 0), strength: () => 3 };
  r.places = { docked: () => null, sector: (key) => (key === s.id ? s : null) };
  r.fights = createFightsPlay({ hunters: r.hunters || null, traffic: null, places: r.places, state: () => r.st, side: () => SIDES.starwars, emit() {}, note() {}, flash() {}, spaceT: () => 0, solids: () => [] });
  r.director = createDirector();
  r.ev = createSceneEvents({ play: null, players: players ?? [r.fights], hunters: r.hunters || null, places: r.places, device: { tier: 'high' }, director: r.director, state: () => r.st, side: () => SIDES.starwars, jumping: () => r.st.jump });
  r.jump = (id = PLANET) => ({ id, park: parkPlace(dest, [r.st.ship.x, r.st.ship.z], 0), phase: 'spool', age: 0, dir: [0, 0, -1], at: Infinity, name: null, place: null });
  return r;
}

describe('a jump and the scene’s events', () => {
  it('tells the players of a jump once as it spools, with the director’s say', () => {
    const p = listener();
    const r = rig({ players: [p] });
    r.st.jump = { ...r.jump(), phase: 'align' };
    r.ev.step(0.1, r.st.ship);
    expect(p.spool).not.toHaveBeenCalled();
    r.st.jump.phase = 'spool';
    r.ev.step(0.1, r.st.ship);
    r.ev.step(0.1, r.st.ship);
    expect(p.spool).toHaveBeenCalledTimes(1);
    const [j, ship, ctx] = p.spool.mock.calls[0];
    expect(j).toBe(r.st.jump);
    expect(ship).toBe(r.st.ship);
    expect(ctx.side).toBe(SIDES.starwars);
    expect(ctx.director.arriving).toBe(false);
    expect(ctx.director.allows('waylay')).toBe(true); // (a jump going, and the side's pirates)
    r.st.jump = r.jump();
    r.ev.arrive();
    r.ev.step(0.1, r.st.ship);
    expect(p.spool).toHaveBeenCalledTimes(2);
    const later = p.spool.mock.calls[1][2];
    expect(later.director.arriving).toBe(true);
    expect(later.director.allows('waylay')).toBe(false); // (not in the arrival’s minute)
  });

  it('tells nobody with reduced motion, and comes out at the park as ever with no player to say', () => {
    const p = listener();
    const r = rig({ players: [p], hunters: null });
    r.st.jump = r.jump();
    r.ev.step(0.1, r.st.ship);
    expect(p.spool).not.toHaveBeenCalled();
    const j = r.jump();
    expect(r.ev.outOfJump(j, j.park)).toBe(j.park);
    expect(r.ev.afterJump(j, j.park)).toEqual({ type: 'jumped', id: PLANET });
    expect(r.ev.debug.markJump()).toBe(false);
  });

  it('pulls a check’s marked jump up short, in the arrival’s minute, through the clear between', () => {
    const r = rig();
    const noted = vi.spyOn(r.director, 'noted');
    r.ev.arrive();
    expect(r.ev.debug.markJump()).toBe(true);
    const j = r.jump();
    r.st.jump = j;
    r.ev.step(0.1, r.st.ship);
    // (scene.js's way out: the park, arriveAt, the clears, then what's said)
    r.st.jump = null;
    r.st.arrived = { id: j.id };
    const park = r.ev.outOfJump(j, j.park);
    const short = len(xyz(park), xyz(j.park));
    expect(short).toBeGreaterThanOrEqual(WAYLAY.short[0] - 1e-6);
    expect(short).toBeLessThanOrEqual(WAYLAY.short[1] + 1e-6);
    Object.assign(r.st.ship, park);
    r.hunters.clear();
    r.ev.clear();
    expect(r.ev.afterJump(j, park)).toEqual({ type: 'arrived', id: PLANET, done: false });
    expect(r.packs).toHaveLength(1);
    expect(r.packs[0]).toMatchObject({ faction: SIDES.starwars.distress.pirates, ahead: true, interdict: true });
    expect(r.st.arrived).toBeNull();
    expect(noted).toHaveBeenCalledWith('waylay');
    expect(r.ev.running().map((x) => x.kind)).toEqual(['waylay']);
    expect(r.ev.busy).toBe(true);
    // (the next jump, unmarked and in the arrival’s minute, comes out as ever)
    const k = r.jump();
    r.st.jump = k;
    r.ev.step(0.1, r.st.ship);
    r.st.jump = null;
    expect(r.ev.outOfJump(k, k.park)).toBe(k.park);
    expect(r.ev.afterJump(k, k.park)).toEqual({ type: 'jumped', id: PLANET });
  });

  it('gives a check no mark with no fights player', () => {
    expect(rig({ players: [listener()] }).ev.debug.markJump()).toBe(false);
  });
});
