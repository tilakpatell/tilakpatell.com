import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { UNIVERSE, fullSector } from '../../expanse/shared/gen';
import { EVENTS } from '../director';
import { parkPlace } from '../places/park';
import { resolvePlace } from '../places/resolve';
import { noseOf } from '../ship';
import { SIDES } from '../sides';
import { EVENT } from '../words';
import { DERELICT, WAYLAY, bodiesOf } from './fights';
import { HULK_LONG, createFightsPlay } from './playFights';
import { HullMaterial } from '../../../lib/three/hull/materials';

// The fights played, with fakes for the scene's hunters, traffic, places and
// state: a jump pulled up short by pirates, played through the jump's own
// way out in its order (where it comes out, then every clear, then what's
// said of it), and the law after a runner.

// (a canvas to paint the derelict's lights on, in node: the test only needs it to take the calls)
beforeAll(() => {
  const g = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => g }) });
});
afterAll(() => vi.unstubAllGlobals());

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

function rig({ sector = s, hunters = true, side = SIDES.starwars, solids = [] } = {}) {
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
  r.bolts = { fire: vi.fn(() => true) };
  r.deps = { hunters: r.hunters, traffic: r.traffic, places: r.places, state: () => r.st, side: () => side, emit: vi.fn(), note: vi.fn(), flash: vi.fn(), spaceT: () => 0, solids: () => solids, rand: seeded(), group: r.group, bolts: () => r.bolts, hurt: vi.fn(), burn: vi.fn(), deed: vi.fn(), prepare: vi.fn() };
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
    expect(r.p.kinds).toEqual(['waylay', 'smuggler', 'derelict']);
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

describe('a derelict wakes', () => {
  const shown = (group) => {
    const out = [];
    group.traverse((o) => {
      // (a thing shown is a sprite or the stood-in hulk: a group of the kit's part meshes, one thing)
      if (o !== group && o.visible && (o.isSprite || o.name === 'derelict hulk')) out.push(o);
    });
    return out;
  };
  // a derelict `gap` past its hull off the ship's starboard side, as the zones list one
  const wreck = (r, gap, size = 80, id = 'E:1,0:w99') => ({ id, what: 'derelict', src: 'thing', at: [r.st.ship.x + gap + size, r.st.ship.y, r.st.ship.z], reach: size, gap, name: 'Wreck', row: null });
  const at = (r) => r.p.running()[0]?.at;

  it('wakes the derelict near you, the trap’s where it was sprung, or a hulk stood in out ahead', () => {
    const near = rig();
    const z = wreck(near, 2000);
    expect(near.p.start('derelict', near.st.ship, near.ctx({ zones: [z] }))).toBe(true);
    expect(at(near)).toEqual(z.at);
    expect(near.p.running()[0]).toMatchObject({ id: 'derelict:1', kind: 'derelict', name: EVENT.name.derelict, big: true });
    expect(near.p.busy).toBe(true);
    expect(near.deps.note).toHaveBeenCalledWith(EVENT.derelict);
    expect(near.deps.emit).toHaveBeenCalledWith({ type: 'event', id: 'derelict' });
    expect(shown(near.group).every((o) => o.isSprite)).toBe(true); // (its lights: the wreck itself is the Expanse's)
    expect(shown(near.group).length).toBeGreaterThan(0);
    expect(near.p.start('derelict', near.st.ship, near.ctx({ zones: [z] }))).toBe(false); // (one at a time)
    // a trap sprung: that one, not the nearer
    const trap = rig();
    const nearer = wreck(trap, 500);
    const sprung = wreck(trap, 1500, 60, 'E:1,0:w98');
    expect(trap.p.start('derelict', trap.st.ship, trap.ctx({ zones: [nearer, sprung], at: sprung.at, force: true }))).toBe(true);
    expect(at(trap)).toEqual(sprung.at);
    // none within 4,000 past its hull: a hulk stood in, 900 ahead along the nose
    for (const zones of [[], [wreck(rig(), 5000)]]) {
      const none = rig();
      expect(none.p.start('derelict', none.st.ship, none.ctx({ zones, force: true }))).toBe(true);
      const nose = noseOf(none.st.ship);
      const p = at(none);
      expect((p[0] - none.st.ship.x) * nose[0] + (p[1] - none.st.ship.y) * nose[1] + (p[2] - none.st.ship.z) * nose[2]).toBeCloseTo(900, 6);
      const hulk = shown(none.group).find((o) => o.name === 'derelict hulk');
      expect(hulk).toBeDefined();
      expect(xyz(hulk.position)).toEqual(p);
      // (the wreck field's frigate, built from the hull's kit: part meshes in its weathered materials, HULK_LONG long about its middle)
      const parts = [];
      hulk.traverse((o) => o.isMesh && parts.push(o));
      expect(parts.filter((o) => o.material instanceof HullMaterial).length).toBeGreaterThan(1);
      const box = new THREE.Box3().setFromObject(hulk.children[0]);
      expect(Math.max(...box.getSize(new THREE.Vector3()).toArray())).toBeCloseTo(HULK_LONG, 3);
      expect(box.getCenter(new THREE.Vector3()).length()).toBeLessThan(0.01);
      expect(none.deps.prepare).toHaveBeenCalled();
    }
    // no room for one: nothing started, nothing shown
    const walled = rig({ solids: [{ id: 'wall', at: [rig().st.ship.x, rig().st.ship.y, rig().st.ship.z - 900], r: 3000 }] });
    expect(walled.p.start('derelict', walled.st.ship, walled.ctx({ force: true, solids: walled.deps.solids() }))).toBe(false);
    expect(walled.p.running()).toEqual([]);
    expect(shown(walled.group)).toEqual([]);
    // (and none with reduced motion: no hunters, no events)
    const still = rig({ hunters: false });
    expect(still.p.start('derelict', still.st.ship, still.ctx({ force: true }))).toBe(false);
    expect(shown(still.group)).toEqual([]);
  });

  it('turns its guns on you once it’s awake, sends its pirates out, and is down to your hits after 30', () => {
    const r = rig();
    const z = wreck(r, 300);
    expect(shown(r.group)).toEqual([]);
    r.p.start('derelict', r.st.ship, r.ctx({ zones: [z] }));
    let t = 0;
    const frame = (dt = 0.1) => {
      t += dt;
      r.st.ship.z -= 30 * dt; // (crossing it)
      return r.p.update(dt, t, r.st.ship, r.ctx());
    };
    for (let k = 0; k < 28; k++) expect(frame()).toBe(true); // (its lights blinking)
    expect(r.bolts.fire).not.toHaveBeenCalled();
    expect(r.packs).toEqual([]);
    for (let k = 0; k < 4; k++) frame();
    expect(r.bolts.fire).toHaveBeenCalledTimes(1);
    expect(r.packs).toHaveLength(1);
    expect(r.packs[0]).toMatchObject({ faction: 'weequay', size: DERELICT.drones });
    expect(len(xyz(r.packs[0].from), z.at)).toBeLessThanOrEqual(z.reach + 1e-6);
    // its bolt: from its hull, toward where you'll be; on you, it hurts
    const [from, to, o] = r.bolts.fire.mock.calls[0];
    expect(len(xyz(from), z.at)).toBeLessThanOrEqual(z.reach + 1e-6);
    expect(len(xyz(to), xyz(r.st.ship))).toBeLessThan(400);
    o.onHit(new THREE.Vector3(r.st.ship.x + 50, r.st.ship.y, r.st.ship.z));
    expect(r.deps.hurt).not.toHaveBeenCalled();
    o.onHit(new THREE.Vector3(r.st.ship.x + 0.2, r.st.ship.y, r.st.ship.z));
    expect(r.deps.hurt).toHaveBeenCalledTimes(1);
    expect(r.deps.hurt).toHaveBeenCalledWith(DERELICT.damage);
    // a target for your guns; a shot past it is nothing
    expect(r.p.targets).toHaveLength(1);
    expect(r.p.targets[0]).toMatchObject({ id: 'derelict:1', kind: 'derelict', hp: DERELICT.hp });
    const a = new THREE.Vector3(r.st.ship.x, r.st.ship.y, r.st.ship.z);
    expect(r.p.hit(a, new THREE.Vector3(a.x - 10, a.y, a.z), 1)).toBeNull();
    // 30 hits: down on the last, a burst and one pirate's deed, and nothing left
    const into = new THREE.Vector3(z.at[0] - z.reach * 0.5, z.at[1], z.at[2]);
    const out = new THREE.Vector3(z.at[0] - z.reach * 1.5, z.at[1], z.at[2]);
    for (let k = 0; k < DERELICT.hp - 1; k++) expect(r.p.hit(out, into, 1)).toMatchObject({ kind: 'derelict', down: false });
    expect(r.deps.deed).not.toHaveBeenCalled();
    const last = r.p.hit(out, into, 1);
    expect(last.down).toBe(true);
    expect(last.at).toBeInstanceOf(THREE.Vector3);
    expect(r.deps.deed).toHaveBeenCalledTimes(1);
    expect(r.deps.deed).toHaveBeenCalledWith('killPirate');
    expect(r.deps.burn).toHaveBeenCalledTimes(1);
    expect(r.p.running()).toEqual([]);
    expect(r.p.targets).toEqual([]);
    expect(shown(r.group)).toEqual([]);
    expect(r.p.hit(out, into, 1)).toBeNull();
  });

  it('hides its lights and its hulk when let go or cleared', () => {
    const r = rig();
    r.p.start('derelict', r.st.ship, r.ctx({ force: true }));
    expect(shown(r.group).length).toBeGreaterThan(1);
    r.p.drop(r.p.running()[0].id);
    expect(shown(r.group)).toEqual([]);
    expect(r.p.running()).toEqual([]);
    r.p.start('derelict', r.st.ship, r.ctx({ force: true }));
    r.p.clear();
    expect(shown(r.group)).toEqual([]);
    expect(r.p.targets).toEqual([]);
  });
});
