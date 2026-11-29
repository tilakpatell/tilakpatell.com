import { beforeAll, describe, expect, it, vi } from 'vitest';
import { UNIVERSE, fullSector } from '../../expanse/shared/gen';
import { FAR } from '../farFights';
import { SIDES } from '../sides';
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
  r.later = [];
  r.play = createFarPlay({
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
    later: r.later,
    look: null,
    rand: seeded(5),
    state: () => r.st,
    emit: r.emit,
    front: () => null,
    solids: () => [],
    spaceT: () => r.t,
    ...more,
  });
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
    expect(r.later).toHaveLength(1); // (the crew's word a moment on)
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
    expect(r.later).toHaveLength(0);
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

  it('plays no event of the director’s yet, and holds nothing', () => {
    const r = rig();
    expect(r.play.kinds).toEqual([]);
    expect(r.play.start('battle', { x: 0, y: 0, z: 0 }, r.ctx())).toBe(false);
    expect(r.play.running()).toEqual([]);
    expect(r.play.count).toBe(0);
    expect(r.play.busy).toBe(false);
    for (const f of [() => r.play.drop('x:1'), () => r.play.clear(), () => r.play.dispose()]) expect(f).not.toThrow();
  });
});
