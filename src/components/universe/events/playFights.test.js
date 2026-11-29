import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { UNIVERSE, fullSector } from '../../expanse/shared/gen';
import { EVENTS } from '../director';
import { parkPlace } from '../places/park';
import { resolvePlace } from '../places/resolve';
import { SIDES } from '../sides';
import { EVENT } from '../words';
import { WAYLAY, bodiesOf } from './fights';
import { createFightsPlay } from './playFights';

// The fights played, with fakes for the scene's hunters, traffic, places and
// state: a jump pulled up short by pirates, played through the jump's own
// way out in its order (where it comes out, then every clear, then what's
// said of it), and the law after a runner.

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const xyz = (p) => [p.x, p.y, p.z];
const seeded = (seed = 21) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const HIT = () => 0; // (the roll at the spool: always waylaid…)
const MISS = () => 0.999; // (…never)

const s = fullSector(UNIVERSE, 1, 0, 0);
const PLANET = 'E:1,0:0:0';
const dest = resolvePlace(PLANET, { t: 0 });

function rig({ sector = s, hunters = true, side = SIDES.starwars } = {}) {
  const r = {};
  r.group = new THREE.Group();
  r.packs = [];
  r.hunters = hunters && {
    pack: vi.fn((faction, ship, o = {}) => {
      r.packs.push({ faction, ...o });
      return [];
    }),
    clear: () => (r.packs.length = 0),
    strength: (f) => r.packs.filter((p) => p.faction === f && !p.gone).reduce((n, p) => n + p.size, 0),
    get count() {
      return r.packs.length;
    },
  };
  r.runner = new THREE.Object3D();
  r.run = { ship: r.runner, arrived: false, kill: vi.fn() };
  r.traffic = {
    escort: vi.fn((path) => {
      r.group.add(r.runner);
      r.runner.position.set(...path[0]);
      return r.run;
    }),
  };
  r.places = { sector: vi.fn((key) => (sector && key === sector.id ? sector : null)) };
  // the ship 20,000 out from the planet, level, facing it
  const from = [dest.at[0] + 14000, dest.at[1] + 600, dest.at[2] - 14000];
  r.st = { ship: { x: from[0], y: from[1], z: from[2], heading: 0, pitch: 0, speed: 0 }, then: null, arrived: null, interdicted: false, heat: 0, shield: 100, jump: null, kind: 'xwing' };
  r.deps = { hunters: r.hunters, traffic: r.traffic, places: r.places, state: () => r.st, side: () => side, emit: vi.fn(), note: vi.fn(), flash: vi.fn(), spaceT: () => 0, solids: () => [], rand: seeded() };
  r.p = createFightsPlay(r.deps);
  r.director = { arriving: false, allows: vi.fn(() => true), noted: vi.fn() };
  r.ctx = (o = {}) => ({ side, here: { system: null, holder: null, core: false }, zones: [], life: null, solids: [], force: false, rand: HIT, budget: { events: 3 }, at: null, director: r.director, ...o });
  // a jump to `id`: parked by the place, as trips.js sets one off
  r.jumpTo = (id) => {
    const park = id === PLANET ? parkPlace(dest, [r.st.ship.x, r.st.ship.z], 0) : { x: r.st.ship.x + 9000, y: r.st.ship.y, z: r.st.ship.z, heading: 0 };
    return { id, park, phase: 'align', age: 0, dir: [0, 0, -1], at: Infinity, name: null, place: null };
  };
  // the spool, as the scene's events see it (step: once a jump)
  r.spool = (j, rand = HIT) => {
    r.st.jump = j;
    j.phase = 'spool';
    r.p.spool(j, r.st.ship, r.ctx({ rand }));
  };
  // the jump's way out, in scene.js's order: where it comes out (lane 3's
  // outOfJump, then the events'), arriveAt, the clears, then what's said
  r.out = (j) => {
    r.st.jump = null;
    r.st.arrived = { id: j.id };
    const park = r.p.outOfJump(j, j.park);
    Object.assign(r.st.ship, park);
    r.hunters?.clear();
    r.p.clear();
    r.st.interdicted = false;
    return { park, e: r.p.afterJump(j, park, r.ctx()) };
  };
  return r;
}

describe('a jump pulled up short', () => {
  it('sets a marked jump down short of a generated place, and packs the pirates only after the clears', () => {
    const r = rig();
    const j = r.jumpTo(PLANET);
    r.spool(j);
    const park = r.p.outOfJump(j, j.park);
    expect(r.packs).toEqual([]); // (nothing packed where the park's chosen: the clears would undo it)
    const short = len(xyz(park), xyz(j.park));
    expect(short).toBeGreaterThanOrEqual(WAYLAY.short[0] - 1e-6);
    expect(short).toBeLessThanOrEqual(WAYLAY.short[1] + 1e-6);
    for (const b of bodiesOf(s, 0, xyz(j.park))) expect(len(xyz(park), b.at)).toBeGreaterThan(b.r + WAYLAY.clear);
    expect(r.places.sector).toHaveBeenCalledWith('E:1,0');
    // (the rest of the way out, from the top)
    const t = rig();
    const k = t.jumpTo(PLANET);
    t.spool(k);
    const { e } = t.out(k);
    expect(e).toEqual({ type: 'arrived', id: PLANET, done: false });
    expect(t.packs).toHaveLength(1);
    expect(t.packs[0]).toMatchObject({ faction: SIDES.starwars.distress.pirates, ahead: true, interdict: true });
    expect([3, 4]).toContain(t.packs[0].size);
    expect(t.st.arrived).toBeNull();
    expect(t.director.noted).toHaveBeenCalledTimes(1);
    expect(t.director.noted).toHaveBeenCalledWith('waylay');
    expect(t.deps.note).toHaveBeenCalledWith(EVENT.waylaid);
    expect(t.p.running().map((x) => [x.kind, x.big])).toEqual([['waylay', true]]);
    expect(len(t.p.running()[0].at, xyz(t.st.ship))).toBeLessThan(1e-9);
  });

  it('comes out at the park as ever for a jump left unmarked, or whose sector isn’t at hand', () => {
    const r = rig();
    const j = r.jumpTo(PLANET);
    r.spool(j, MISS);
    const { park, e } = r.out(j);
    expect(park).toBe(j.park);
    expect(e).toEqual({ type: 'jumped', id: PLANET });
    expect(r.packs).toEqual([]);
    expect(r.st.arrived).toEqual({ id: PLANET });
    expect(r.p.running()).toEqual([]);
    const t = rig({ sector: null });
    const k = t.jumpTo(PLANET);
    t.spool(k);
    const out = t.out(k);
    expect(out.park).toBe(k.park);
    expect(out.e).toEqual({ type: 'jumped', id: PLANET });
    expect(t.packs).toEqual([]);
  });

  it('never marks a jump to a pilot, the gate, a hop or a hand-made place, a portal leg, or one in the arrival’s minute', () => {
    for (const id of ['pilot:abc', 'starwars', `hop:${PLANET}`, 'tatooine']) {
      const r = rig();
      const j = r.jumpTo(id);
      r.spool(j);
      expect(r.out(j).e).toEqual({ type: 'jumped', id });
      expect(r.packs).toEqual([]);
    }
    const then = rig();
    then.st.then = { id: PLANET, drive: 'hyper', name: null };
    const j = then.jumpTo(PLANET);
    then.spool(j);
    expect(then.out(j).e.type).toBe('jumped');
    const arriving = rig();
    arriving.director.arriving = true;
    const k = arriving.jumpTo(PLANET);
    arriving.spool(k);
    expect(arriving.out(k).e.type).toBe('jumped');
    // (nor when the director wouldn't bring one now)
    const refused = rig();
    refused.director.allows.mockReturnValue(false);
    const m = refused.jumpTo(PLANET);
    refused.spool(m);
    expect(refused.out(m).e.type).toBe('jumped');
    expect(refused.director.allows).toHaveBeenCalledWith('waylay');
  });

  it('marks the next jump for a check, past the roll and the arrival’s minute, but never one the rules leave out', () => {
    const r = rig();
    r.director.arriving = true;
    expect(r.p.markJump()).toBe(true);
    const j = r.jumpTo(PLANET);
    r.spool(j, MISS);
    expect(r.out(j).e).toEqual({ type: 'arrived', id: PLANET, done: false });
    for (const [what, set] of [
      ['pilot:abc', () => {}],
      ['starwars', () => {}],
      [PLANET, (t) => (t.st.then = { id: PLANET, drive: 'hyper', name: null })],
    ]) {
      const t = rig();
      t.director.arriving = true;
      set(t);
      expect(t.p.markJump()).toBe(true);
      const k = t.jumpTo(what);
      t.spool(k, MISS);
      expect(t.out(k).e.type).toBe('jumped');
      t.st.then = null;
      const after = t.jumpTo(PLANET); // (the flag used up)
      t.spool(after, MISS);
      expect(t.out(after).e.type).toBe('jumped');
    }
    expect(rig({ hunters: false }).p.markJump()).toBe(false);
  });

  it('marks a jump the director picks it for, and with no jump going forces the pirates in where you are', () => {
    const r = rig();
    expect(r.p.start('waylay', r.st.ship, r.ctx())).toBe(false); // (no jump going, unforced)
    const j = r.jumpTo(PLANET);
    r.st.jump = j;
    expect(r.p.start('waylay', r.st.ship, r.ctx({ rand: MISS }))).toBe(true);
    expect(r.p.running()).toEqual([]);
    j.phase = 'spool';
    r.p.spool(j, r.st.ship, r.ctx({ rand: MISS })); // (the roll missing leaves the director's mark)
    expect(r.out(j).e.type).toBe('arrived');
    const f = rig();
    expect(f.p.start('waylay', f.st.ship, f.ctx({ force: true }))).toBe(true);
    expect(f.deps.flash).toHaveBeenCalledTimes(1);
    expect(f.deps.flash.mock.calls[0][0]).toMatchObject({ x: f.st.ship.x, y: f.st.ship.y, z: f.st.ship.z });
    expect(f.packs).toHaveLength(1);
    expect(f.packs[0]).toMatchObject({ ahead: true, interdict: true });
    expect(f.p.running().map((x) => x.kind)).toEqual(['waylay']);
    expect(f.p.busy).toBe(true);
    expect(rig({ hunters: false }).p.start('waylay', f.st.ship, f.ctx({ force: true }))).toBe(false);
  });

  it('lets the waylay go once its pirates are gone, or half again past the most it lasts', () => {
    const r = rig();
    r.p.start('waylay', r.st.ship, r.ctx({ force: true }));
    r.p.update(1, 1, r.st.ship, r.ctx());
    expect(r.p.count).toBe(1);
    for (const p of r.packs) p.gone = true;
    r.p.update(1, 2, r.st.ship, r.ctx());
    expect(r.p.count).toBe(0);
    expect(r.p.running()).toEqual([]);
    // (one held past the most it lasts lets go too)
    const t = rig();
    t.p.start('waylay', t.st.ship, t.ctx({ force: true }));
    for (let k = 0; k < 140; k++) t.p.update(1, k, t.st.ship, t.ctx());
    expect(t.p.count).toBe(0);
    expect(EVENTS.waylay.lasts[1] * 1.5).toBeLessThan(140);
  });
});

describe('the law after a runner', () => {
  it('flies a runner on its lane, outlawed, and packs the police after it', () => {
    const r = rig();
    expect(r.p.kinds).toEqual(['waylay', 'smuggler']);
    expect(r.p.start('smuggler', r.st.ship, r.ctx())).toBe(true);
    expect(r.traffic.escort).toHaveBeenCalledTimes(1);
    const [path, speed, side, o] = r.traffic.escort.mock.calls[0];
    expect(path).toHaveLength(3);
    expect(speed).toBeGreaterThan(0);
    expect(side).toBe(SIDES.starwars);
    expect(o).toEqual({ outlaw: true });
    expect(r.packs).toHaveLength(1);
    expect(r.packs[0].faction).toBe(SIDES.starwars.police.faction);
    expect(r.packs[0].prey).toBe(r.runner);
    expect([2, 3]).toContain(r.packs[0].size);
    expect(r.p.running().map((x) => [x.kind, x.big])).toEqual([['smuggler', true]]);
    expect(r.deps.note).toHaveBeenCalledWith(EVENT.smuggler);
    expect(r.deps.emit).toHaveBeenCalledWith({ type: 'event', id: 'smuggler' });
    expect(r.p.start('smuggler', r.st.ship, r.ctx())).toBe(false); // (one at a time)
  });

  it('ends when the runner’s shot down, gets away or the police are gone, and with a clear', () => {
    const down = rig();
    down.p.start('smuggler', down.st.ship, down.ctx());
    down.p.update(0.5, 0.5, down.st.ship, down.ctx());
    expect(down.p.count).toBe(1);
    down.runner.removeFromParent(); // (shot down: no end of its lane reached)
    down.p.update(0.5, 1, down.st.ship, down.ctx());
    expect(down.p.count).toBe(0);
    const away = rig();
    away.p.start('smuggler', away.st.ship, away.ctx());
    away.run.arrived = true;
    away.runner.removeFromParent();
    away.p.update(0.5, 1, away.st.ship, away.ctx());
    expect(away.p.count).toBe(0);
    const gone = rig();
    gone.p.start('smuggler', gone.st.ship, gone.ctx());
    gone.packs.length = 0;
    gone.p.update(0.5, 1, gone.st.ship, gone.ctx());
    expect(gone.p.count).toBe(0);
    const cleared = rig();
    cleared.p.start('smuggler', cleared.st.ship, cleared.ctx());
    cleared.p.clear();
    expect(cleared.p.running()).toEqual([]);
  });

  it('needs the hunters, the traffic and the side’s police', () => {
    const r = rig({ hunters: false });
    expect(r.p.start('smuggler', r.st.ship, r.ctx())).toBe(false);
    const t = rig({ side: null });
    expect(t.p.start('smuggler', t.st.ship, t.ctx({ side: null }))).toBe(false);
    expect(t.p.running()).toEqual([]);
  });
});
