import { beforeAll, describe, expect, it, vi } from 'vitest';
import { UNIVERSE, fullSector } from '../../expanse/shared/gen';
import { FAR } from '../farFights';
import { SIDES } from '../sides';
import { EVENT } from '../words';
import { fightOf, fightsAround } from './fightsOut';
import { createFarPlay } from './playFar';
import { ZONE, zonesAround } from './zones';

// The far play over the generated sector E:1,0: its fights out (fightsOut.js's,
// among the loaded sectors' systems, round the camera in the map's frame, on
// the shared clock), a skirmish where you come up on one, the skirmish out
// ahead and its spot, with fakes for the Expanse, the scene's skirmishes and
// the rest.

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const seeded = (seed = 7) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const systemsOf = (zones) => zones.filter((z) => z.what === 'system');

let s = null;
let three = null; // { at, t, zones }: a point and a time with three fights on round it, and one within the zones
beforeAll(() => {
  s = fullSector(UNIVERSE, 1, 0, 0);
  for (const sys of s.systems) {
    const zones = zonesAround([s], sys.at);
    const t = [...Array(60).keys()].map((k) => k * 15).find((k) => fightsAround(systemsOf(zones), sys.at, k, { far: FAR }).length && fightsAround(s.systems, sys.at, k, { far: FAR }).length === 3);
    if (t === undefined) continue;
    three = { at: sys.at, t, zones };
    break;
  }
}, 120000);
// lane 2's drawn Expanse, as the far play reads it: the sectors loaded round the ship
const expanseOf = (list) => ({ loaded: () => list.map((x) => x.id), sectors: () => new Map(list.map((x) => [x.id, x])) });

// the scene's skirmishes, as the far play sees them: one at a time, started where it's told
const fakeSkirmishes = () => {
  const sk = {
    active: false,
    opts: null,
    start: vi.fn((opts) => {
      sk.active = true;
      sk.opts = opts;
      return true;
    }),
    update: vi.fn(() => []),
    hit: vi.fn(() => null),
    targets: [],
    bodies: [],
    clear: vi.fn(() => (sk.active = false)),
    get info() {
      return sk.active ? { freighter: { kind: sk.opts.civil, hp: 16, at: [sk.opts.at.x, sk.opts.at.y, sk.opts.at.z] }, hunters: ['tie', 'tie'], escort: ['xwing'], over: false } : null;
    },
  };
  return sk;
};

function rig({ at = three.at, t = three.t, side = SIDES.starwars, ...more } = {}) {
  const r = { t, st: { clock: 0, skirmishAt: Infinity, skirmishHelped: 0, skirmishFamily: null, view: 'fly', held: false, auto: null, then: null, fights: null, fightsAt: 0 } };
  r.cam = { x: at[0], y: at[1], z: at[2] };
  r.skirmishes = fakeSkirmishes();
  r.emit = vi.fn();
  r.deps = {
    skirmishes: r.skirmishes,
    hunters: { count: 0 },
    pieces: { destroyerHere: false },
    leviathans: { busy: false },
    meteors: { count: 0 },
    pops: { hit: vi.fn() },
    burn: vi.fn(),
    crashFx: { arrive: vi.fn() },
    deed: vi.fn(),
    camLocal: r.cam,
    expanse: expanseOf([s]),
    side: () => side,
    look: null,
    rand: seeded(5),
    state: () => r.st,
    emit: r.emit,
    solids: () => [],
    spaceT: () => r.t,
    ...more,
  };
  r.play = createFarPlay(r.deps);
  r.ctx = (o = {}) => ({ side, here: { system: null, holder: null, core: false }, zones: three.zones, life: null, solids: [], force: false, rand: Math.random, budget: { events: 1 }, at: null, ...o });
  // a frame of the scene's clock (the fights are read again four times a second)
  r.frame = (live = null, ctx = r.ctx(), dt = 0.3) => {
    r.st.clock += dt;
    return r.play.update(dt, r.st.clock, live, ctx);
  };
  return r;
}
const outs = (list) => list.filter((f) => f.id.startsWith('fight:'));

describe('far fights out, among the generated systems', () => {
  it('lists the fights round the camera among the loaded sectors on the shared clock, each named for its system and at its height', () => {
    expect(three).not.toBeNull();
    const r = rig();
    r.frame();
    const want = fightsAround(s.systems, three.at, three.t, { far: FAR });
    expect(want).toHaveLength(3);
    const got = outs(r.play.fights());
    expect(got.map((f) => f.id)).toEqual(want.map((f) => f.id));
    for (const [i, f] of got.entries()) {
      expect(f.at).toEqual(want[i].at);
      expect(f.at[1]).toBeGreaterThan(three.at[1] - 1e5);
      expect(f.label).toBe(`Fighting near ${want[i].name}`);
      expect(f.size).toBe(want[i].size);
      expect(f.hot).toBe(want[i].hot);
    }
    // (what the scene draws and the map lists: state.fights)
    expect(r.st.fights).toEqual(r.play.fights());
    // two pilots on the same shared clock see the same fights
    const other = rig();
    other.frame();
    expect(outs(other.play.fights())).toEqual(got);
    // and none of them on a clock where they're out
    const later = rig({ t: three.t + 300 });
    later.frame();
    expect(outs(later.play.fights()).map((f) => f.id)).toEqual(fightsAround(s.systems, three.at, three.t + 300, { far: FAR }).map((f) => f.id));
    // (with no Expanse, the systems round the ship alone)
    const zonesOnly = rig({ expanse: null });
    zonesOnly.frame();
    expect(outs(zonesOnly.play.fights()).map((f) => f.id)).toEqual(fightsAround(systemsOf(three.zones), three.at, three.t, { far: FAR }).map((f) => f.id));
  });

  it('reads them again as the camera moves and the clock goes on, once a second at most standing still', () => {
    const r = rig();
    r.frame();
    const ids = () => outs(r.play.fights()).map((f) => f.id);
    const was = ids();
    const want = (t) => fightsAround(s.systems, [r.cam.x, r.cam.y, r.cam.z], t, { far: FAR }).map((f) => f.id);
    // (a far fight's place is fixed: a second of the clock, or 2,000 of the camera's way, before they're looked for again)
    r.t = three.t + 300;
    expect(want(r.t)).not.toEqual(was);
    r.cam.x += 1500;
    r.frame(null, r.ctx(), 0.3);
    expect(ids()).toEqual(was);
    r.frame(null, r.ctx(), 0.8);
    expect(ids()).toEqual(want(r.t));
    r.cam.y += 30000;
    expect(want(r.t)).not.toEqual(ids());
    r.frame(null, r.ctx(), 0.3);
    expect(ids()).toEqual(want(r.t));
  });

  it('shows none while a pose is held, none in the core, and none with reduced motion', () => {
    const held = rig();
    held.st.held = true;
    held.frame();
    expect(outs(held.play.fights())).toEqual([]);
    const still = rig({ t: 0 });
    still.st.held = true; // (a held pose: the shared clock is 0 there)
    still.frame();
    expect(outs(still.play.fights())).toEqual([]);
    const core = rig();
    core.frame(null, core.ctx({ here: { system: null, holder: null, core: true } }));
    expect(outs(core.play.fights())).toEqual([]);
    const reduced = rig({ reduced: true, skirmishes: null });
    reduced.frame();
    expect(outs(reduced.play.fights())).toEqual([]);
    // (and with none of those, three)
    const free = rig();
    free.frame();
    expect(outs(free.play.fights())).toHaveLength(3);
    // a pose held from there (it clears what's going on, then holds): none from the first frame, not a quarter-second on
    free.play.clear();
    free.st.held = true;
    expect(free.play.fights()).toEqual([]);
    free.frame(null, free.ctx(), 0.05);
    expect(outs(free.play.fights())).toEqual([]);
  });

  it('lists no fight out, nor starts one, where `gone` says none burns (the Maw’s tear, a point of no return)', () => {
    const f = fightsAround(systemsOf(three.zones), three.at, three.t, { far: FAR })[0];
    const sys = systemsOf(three.zones).find((z) => z.id === f.system);
    let t0 = three.t;
    while (fightOf(sys, t0 - 1)) t0 -= 1;
    const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
    const listed = rig({ gone: (at) => same(at, f.at) });
    listed.frame();
    expect(outs(listed.play.fights()).map((x) => x.id)).not.toContain(f.id);
    expect(outs(listed.play.fights())).toHaveLength(3); // (the next nearest takes its place)
    const ship = { x: f.at[0] + 1500, y: f.at[1], z: f.at[2], heading: 0, pitch: 0 };
    const zones = zonesAround([s], [ship.x, ship.y, ship.z]);
    const r = rig({ at: [ship.x, ship.y, ship.z], t: t0 + 1, gone: (at) => same(at, f.at) });
    r.frame(ship, r.ctx({ zones }));
    expect(r.skirmishes.start).not.toHaveBeenCalled();
  });

  it('starts a skirmish where you come up on one, the holder’s side’s, once a window', () => {
    // a fight on, from the start of its window
    const f = fightsAround(systemsOf(three.zones), three.at, three.t, { far: FAR })[0];
    const sys = systemsOf(three.zones).find((z) => z.id === f.system);
    let t0 = three.t;
    while (fightOf(sys, t0 - 1)) t0 -= 1;
    const ship = { x: f.at[0] + 1500, y: f.at[1], z: f.at[2], heading: 0, pitch: 0 };
    const zones = zonesAround([s], [ship.x, ship.y, ship.z]);
    expect(zones.some((z) => z.id === sys.id)).toBe(true);
    // (in an Empire system's hold, a Rick and Morty crew: the fight is the Empire's side's)
    const r = rig({ at: [ship.x, ship.y, ship.z], t: t0 + 1, side: SIDES.rickmorty });
    const ctx = r.ctx({ side: SIDES.starwars, zones });
    r.frame(ship, ctx);
    expect(r.skirmishes.start).toHaveBeenCalledTimes(1);
    const opts = r.skirmishes.start.mock.calls[0][0];
    expect(opts).toMatchObject(SIDES.starwars.skirmish);
    expect(len([opts.at.x, opts.at.y, opts.at.z], f.at)).toBeLessThan(400);
    expect(r.st.skirmishFamily).toBe('starwars');
    // The pilot can ignore the distant fighting or close in to identify it.
    r.frame(ship, ctx, 2);
    expect(r.emit).not.toHaveBeenCalled();
    const passing = { ...ship, x: opts.at.x + 240, y: opts.at.y, z: opts.at.z };
    r.frame(passing, ctx);
    r.frame(passing, ctx);
    expect(r.emit.mock.calls).toEqual([[{ type: 'event', id: 'skirmish', sub: 'starwars' }]]);
    // its impostor gives way to the real one: seen from afar, the skirmish, named for the system, and not the fight out
    r.cam.x += 10000;
    r.frame(ship, ctx);
    const seen = r.play.fights();
    expect(seen.find((x) => x.id === 'skirmish')?.label).toBe(`Fighting near ${f.name}`);
    expect(seen.map((x) => x.id)).not.toContain(f.id);
    // over, and still in its window: not again
    r.skirmishes.active = false;
    r.t = t0 + 100;
    r.frame(ship, ctx);
    expect(r.skirmishes.start).toHaveBeenCalledTimes(1);
    // its next window: again
    r.t = t0 + 900 + 1;
    expect(fightOf(sys, r.t)).not.toBeNull();
    r.frame(ship, ctx);
    expect(r.skirmishes.start).toHaveBeenCalledTimes(2);
  });

  it('steps the skirmish on the ship’s clock: one step of the frame’s time at full speed, a slow frame’s wall-clock time in short steps, drawn on the last', () => {
    const f = fightsAround(systemsOf(three.zones), three.at, three.t, { far: FAR })[0];
    const sys = systemsOf(three.zones).find((z) => z.id === f.system);
    let t0 = three.t;
    while (fightOf(sys, t0 - 1)) t0 -= 1;
    const ship = { x: f.at[0] + 1500, y: f.at[1], z: f.at[2], heading: 0, pitch: 0 };
    const zones = zonesAround([s], [ship.x, ship.y, ship.z]);
    const r = rig({ at: [ship.x, ship.y, ship.z], t: t0 + 1, side: SIDES.rickmorty });
    const ctx = r.ctx({ side: SIDES.starwars, zones });
    r.frame(ship, ctx, 0.02);
    expect(r.skirmishes.active).toBe(true);
    const calls = () => r.skirmishes.update.mock.calls.map(([dt, , , draw]) => [+dt.toFixed(6), draw]);
    r.skirmishes.update.mockClear();
    r.frame(ship, ctx, 0.02);
    expect(calls()).toEqual([[0.02, true]]);
    // (15 a second: the runtime's 50 ms frame, given 66.7 ms of the wall clock)
    r.st.catchUp = 1000 / 15 / 50;
    r.skirmishes.update.mockClear();
    r.frame(ship, ctx, 0.05);
    expect(calls()).toEqual([
      [+(1 / 30).toFixed(6), false],
      [+(1 / 30).toFixed(6), true],
    ]);
  });

  it('never starts one at a fight in the core, nor while a pose is held', () => {
    const f = fightsAround(systemsOf(three.zones), three.at, three.t, { far: FAR })[0];
    const ship = { x: f.at[0] + 1500, y: f.at[1], z: f.at[2], heading: 0, pitch: 0 };
    const zones = zonesAround([s], [ship.x, ship.y, ship.z]);
    const core = rig({ at: [ship.x, ship.y, ship.z] });
    core.frame(ship, core.ctx({ zones, here: { system: null, holder: null, core: true } }));
    expect(core.skirmishes.start).not.toHaveBeenCalled();
    const held = rig({ at: [ship.x, ship.y, ship.z] });
    held.st.held = true;
    held.frame(ship, held.ctx({ zones }));
    expect(held.skirmishes.start).not.toHaveBeenCalled();
  });

  it('waits while something else is on you or the map is up, as the one out ahead does, and gives up no window it couldn’t start in', () => {
    const f = fightsAround(systemsOf(three.zones), three.at, three.t, { far: FAR })[0];
    const ship = { x: f.at[0] + 1500, y: f.at[1], z: f.at[2], heading: 0, pitch: 0 };
    const zones = zonesAround([s], [ship.x, ship.y, ship.z]);
    // hunters on you, a capital ship here, leviathans passing, meteors, the map view
    const ons = [
      ['hunters', { count: 2 }, { count: 0 }],
      ['pieces', { destroyerHere: true }, { destroyerHere: false }],
      ['leviathans', { busy: true }, { busy: false }],
      ['meteors', { count: 3 }, { count: 0 }],
    ];
    for (const [dep, on, off] of ons) {
      const r = rig({ at: [ship.x, ship.y, ship.z], [dep]: on });
      r.frame(ship, r.ctx({ zones }));
      r.frame(ship, r.ctx({ zones }));
      expect(r.skirmishes.start, dep).not.toHaveBeenCalled();
      // (gone, and you still there in its window: the skirmish)
      Object.assign(on, off);
      r.frame(ship, r.ctx({ zones }));
      expect(r.skirmishes.start, dep).toHaveBeenCalledTimes(1);
    }
    const map = rig({ at: [ship.x, ship.y, ship.z] });
    map.st.view = 'map';
    map.frame(ship, map.ctx({ zones }));
    expect(map.skirmishes.start).not.toHaveBeenCalled();
    map.st.view = 'fly';
    map.frame(ship, map.ctx({ zones }));
    expect(map.skirmishes.start).toHaveBeenCalledTimes(1);
    // one that couldn't start: tried again, not given up till its next window
    const r = rig({ at: [ship.x, ship.y, ship.z] });
    r.skirmishes.start.mockReturnValueOnce(false);
    r.frame(ship, r.ctx({ zones }));
    expect(r.skirmishes.start).toHaveBeenCalledTimes(1);
    expect(r.emit).not.toHaveBeenCalled();
    r.frame(ship, r.ctx({ zones }));
    expect(r.skirmishes.start).toHaveBeenCalledTimes(2);
    expect(r.skirmishes.active).toBe(true);
  });

  it('looks for a fight to come up on four times a second, not every frame', () => {
    const f = fightsAround(systemsOf(three.zones), three.at, three.t, { far: FAR })[0];
    const ship = { x: f.at[0] + 1500, y: f.at[1], z: f.at[2], heading: 0, pitch: 0 };
    const zones = zonesAround([s], [ship.x, ship.y, ship.z]);
    // (one that never starts: every look tries it)
    const r = rig({ at: [ship.x, ship.y, ship.z] });
    r.skirmishes.start.mockReturnValue(false);
    for (let k = 0; k < 20; k++) r.frame(ship, r.ctx({ zones }), 0.05);
    expect(r.skirmishes.start.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(r.skirmishes.start.mock.calls.length).toBeLessThanOrEqual(5);
  });

  it('sends the skirmish out ahead to a system round you, out among the generated ones', () => {
    // (by a system, past its reach, at a time no fight's on within FAR)
    const sys = s.systems[3];
    const at = [sys.at[0] + sys.reach + 500, sys.at[1], sys.at[2]];
    const zones = zonesAround([s], at);
    const t = [...Array(90).keys()].map((k) => k * 10).find((k) => systemsOf(zones).every((z) => !fightOf(z, k) || len(fightOf(z, k).at, at) > FAR));
    expect(t).toBeDefined();
    const ship = { x: at[0], y: at[1], z: at[2], heading: 0, pitch: 0 };
    for (let k = 0; k < 8; k++) {
      const r = rig({ at, t, rand: seeded(11 + k) });
      r.st.clock = 100;
      r.st.skirmishAt = 50;
      r.frame(ship, r.ctx({ zones }));
      expect(r.skirmishes.start).toHaveBeenCalledTimes(1);
      const { at: there } = r.skirmishes.start.mock.calls[0][0];
      const d = len([there.x, there.y, there.z], at);
      expect(d).toBeGreaterThan(FAR - 400);
      expect(d).toBeLessThan(ZONE.near + 400);
      expect(r.st.skirmishAt).toBeGreaterThan(100);
    }
  });

  it('keeps the skirmish’s and a character’s spot out ahead clear of what is there now', () => {
    const ship = { x: 1e6, y: 0, z: 0, heading: 0, pitch: 0 }; // (nose along −z)
    // a generated planet right across the way: no room (the map's own solids are nowhere near)
    const across = rig({ solids: () => [{ id: 'E:9,0:1:p0', at: [1e6, 0, -90], r: 40 }] });
    for (let k = 0; k < 20; k++) expect(across.play.spot(ship)).toBeNull();
    // one off to the side: the spot is clear of it
    const moon = { id: 'E:9,0:1:p1', at: [1e6 - 60, 0, -90], r: 5 };
    const beside = rig({ solids: () => [moon] });
    let found = 0;
    for (let k = 0; k < 40; k++) {
      const p = beside.play.spot(ship);
      if (!p) continue;
      found += 1;
      expect(len([p.x, p.y, p.z], moon.at)).toBeGreaterThan(moon.r + 50);
      expect(len([p.x, p.y, p.z], [ship.x, ship.y, ship.z])).toBeLessThan(140);
    }
    expect(found).toBeGreaterThan(5);
  });

  it('plays the battle and nothing else of the director’s, and holds nothing at rest', () => {
    const r = rig();
    expect(r.play.kinds).toEqual(['battle']);
    expect(r.play.start('hunt', { x: 0, y: 0, z: 0 }, r.ctx())).toBe(false);
    expect(r.play.running()).toEqual([]);
    expect(r.play.count).toBe(0);
    expect(r.play.busy).toBe(false);
    expect(r.play.targets).toEqual([]);
    for (const f of [() => r.play.drop('x:1'), () => r.play.clear(), () => r.play.dispose()]) expect(f).not.toThrow();
  });
});

describe('a battle you can join', () => {
  // the scene's skirmish plays fight one; fight two is a second one, made the first time a battle comes
  const battleRig = (o = {}) => {
    const made = [];
    const makeFight = vi.fn(() => {
      const f = fakeSkirmishes();
      made.push(f);
      return f;
    });
    const r = rig({ makeFight, note: vi.fn(), ...o });
    r.made = made;
    r.makeFight = makeFight;
    r.ship = { x: three.at[0], y: three.at[1], z: three.at[2], heading: 0, pitch: 0 };
    return r;
  };
  const shot = (id, down = false) => ({ id, kind: 'tie', at: { x: 1, y: 2, z: 3 }, size: 0.3, down });

  it('starts both fights out ahead, the holder’s side’s on the other’s and the other’s on its, and says so', () => {
    const r = battleRig();
    expect(r.play.start('battle', r.ship, r.ctx({ side: SIDES.starwars }))).toBe(true);
    expect(r.skirmishes.start).toHaveBeenCalledTimes(1);
    expect(r.skirmishes.start.mock.calls[0][0]).toMatchObject({ faction: SIDES.starwars.skirmish.faction, civil: SIDES.rickmorty.skirmish.civil, escort: SIDES.rickmorty.skirmish.escort });
    expect(r.makeFight).toHaveBeenCalledTimes(1);
    const [two] = r.made;
    expect(two.start).toHaveBeenCalledTimes(1);
    expect(two.start.mock.calls[0][0]).toMatchObject({ faction: SIDES.rickmorty.skirmish.faction, civil: SIDES.starwars.skirmish.civil, escort: SIDES.starwars.skirmish.escort });
    const a = r.skirmishes.start.mock.calls[0][0].at;
    const b = two.start.mock.calls[0][0].at;
    expect(len([a.x, a.y, a.z], [b.x, b.y, b.z])).toBeCloseTo(320, 6);
    const [run] = r.play.running();
    expect(run).toMatchObject({ id: 'battle:1', kind: 'battle', name: EVENT.name.battle, big: true, from: [r.ship.x, r.ship.y, r.ship.z] });
    expect(r.play.count).toBe(1);
    expect(r.play.busy).toBe(true);
    expect(r.deps.note).toHaveBeenCalledWith(EVENT.battle(SIDES.starwars.label, SIDES.rickmorty.label));
    expect(r.emit).toHaveBeenCalledWith({ type: 'event', id: 'battle', sub: 'out' });
    // one at a time; each fight listed; fight two's attackers a target
    expect(r.play.start('battle', r.ship, r.ctx({ side: SIDES.starwars }))).toBe(false);
    two.targets = [{ id: 2e6, at: b, kind: 'patrol' }];
    expect(r.play.targets).toEqual(two.targets);
    r.frame(r.ship);
    expect(r.play.fights().map((f) => f.id)).toEqual(expect.arrayContaining(['skirmish', 'battle']));
    // cleared, and another: the second fight made once
    r.play.clear();
    expect(two.clear).toHaveBeenCalled();
    expect(r.play.running()).toEqual([]);
    r.skirmishes.active = false;
    expect(r.play.start('battle', r.ship, r.ctx({ side: SIDES.breakingbad }))).toBe(true);
    expect(r.makeFight).toHaveBeenCalledTimes(1);
    expect(two.start).toHaveBeenCalledTimes(2);
  });

  it('puts you with the side whose fight you’ve hit two of the attackers in, and thanks you when it wins', () => {
    const r = battleRig();
    r.play.start('battle', r.ship, r.ctx({ side: SIDES.starwars }));
    const [two] = r.made;
    r.skirmishes.hit.mockReturnValue(shot(1e6 + 1));
    const from = { x: 0, y: 0, z: 0 };
    const to = { x: 0, y: 0, z: -1 };
    const h = r.play.strike(from, to, 1);
    expect(h).toMatchObject({ id: 1e6 + 1, kind: 'tie', size: 0.3, down: false });
    expect([h.at.x, h.at.y, h.at.z]).toEqual([1, 2, 3]);
    expect(r.st.skirmishHelped).toBe(1);
    expect(r.deps.note).not.toHaveBeenCalledWith(EVENT.picked(SIDES.rickmorty.label));
    r.play.strike(from, to, 1);
    // (fight one's attackers are the Empire's, on Dimension C-137's freighter: you're with C-137)
    expect(r.deps.note).toHaveBeenCalledWith(EVENT.picked(SIDES.rickmorty.label));
    expect(r.emit).toHaveBeenCalledWith({ type: 'event', id: 'picked' });
    // fight two's after that changes nothing; a shot into neither is nobody's
    r.skirmishes.hit.mockReturnValue(null);
    two.hit.mockReturnValue(shot(2e6 + 1));
    for (let k = 0; k < 3; k++) expect(r.play.strike(from, to, 1)).not.toBeNull();
    two.hit.mockReturnValue(null);
    expect(r.play.strike(from, to, 1)).toBeNull();
    expect(r.deps.note.mock.calls.filter(([t]) => t.startsWith('You’re with'))).toHaveLength(1);
    // the side you picked wins its fight: helped, once
    r.skirmishes.update.mockReturnValueOnce([{ type: 'over', winner: 'escort' }]);
    r.frame(r.ship);
    expect(r.deps.deed).toHaveBeenCalledTimes(1);
    expect(r.deps.deed).toHaveBeenCalledWith('helped');
    two.update.mockReturnValueOnce([{ type: 'over', winner: 'escort' }]);
    r.frame(r.ship);
    expect(r.deps.deed).toHaveBeenCalledTimes(1);
  });

  it('counts a ram on either fight’s attackers as a shot, and lets the battle go once both fights are over', () => {
    const r = battleRig();
    r.play.start('battle', r.ship, r.ctx({ side: SIDES.rickmorty }));
    const [two] = r.made;
    r.play.helped(shot(2e6 + 4));
    const h = r.play.helped(shot(2e6 + 5, true));
    expect(h.down).toBe(true);
    // (fight two's attackers are Albuquerque's, on Dimension C-137's: with C-137)
    expect(r.deps.note).toHaveBeenCalledWith(EVENT.picked(SIDES.rickmorty.label));
    two.bodies = [{ key: 'sk:h:2000004' }];
    r.skirmishes.bodies = [{ key: 'sk:h:1000004' }];
    expect(r.play.bodies.map((b) => b.key)).toEqual(['sk:h:1000004', 'sk:h:2000004']);
    r.frame(r.ship);
    expect(r.play.count).toBe(1);
    r.skirmishes.active = false;
    two.active = false;
    r.frame(r.ship);
    expect(r.play.count).toBe(0);
    expect(r.play.bodies).toEqual([]);
  });

  it('needs the scene’s skirmish free, and room out ahead', () => {
    const busy = battleRig();
    busy.skirmishes.active = true;
    expect(busy.play.start('battle', busy.ship, busy.ctx())).toBe(false);
    expect(busy.makeFight).not.toHaveBeenCalled();
    const walled = battleRig({ solids: () => [{ id: 'wall', at: [three.at[0], three.at[1], three.at[2] - 750], r: 2000 }] });
    expect(walled.play.start('battle', walled.ship, walled.ctx({ solids: [{ id: 'wall', at: [three.at[0], three.at[1], three.at[2] - 750], r: 2000 }] }))).toBe(false);
    expect(walled.play.running()).toEqual([]);
    const reduced = battleRig({ skirmishes: null, reduced: true });
    expect(reduced.play.start('battle', reduced.ship, reduced.ctx())).toBe(false);
  });
});
