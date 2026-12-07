import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { UNIVERSE, bodiesAt, fullSector, nearestOfKind } from '../../expanse/shared/gen';
import { BUDGET } from '../budget';
import { EVENTS, createDirector } from '../director';
import { FAR } from '../farFights';
import { ORDER, POSITIONS, SECTORS, SECTOR_RADIUS, mapSectorOf } from '../layout';
import { MAW } from '../maw';
import { SIDES, lawAt, sideAt, sideFor } from '../sides';
import { byId } from '../universes';
import { fightsAround } from './fightsOut';
import { HERE } from './holder';
import { createFarPlay } from './playFar';
import { createSceneEvents } from './sceneEvents';
import { ZONE } from './zones';

// The scene's events over a fake expanse holding the generated sector E:1,0
// (and fakes of the rest): a fake player plays every kind there is, each
// running for the least its row says, and the real director picks unless a
// test hands it a spy.

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const seeded = (seed = 7) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const forwardOf = (h) => [-Math.sin(h), -Math.cos(h)];

let s = null;
let empire = null; // an Empire system of E:1,0 with a station
let pirate = null; // a system of E:1,0 whose hazard is pirates
let voidAt = null; // 40,000 over the highest station of E:1,0: nobody's, no station, the void
beforeAll(() => {
  s = fullSector(UNIVERSE, 1, 0, 0);
  empire = s.systems.find((x) => x.faction?.id === 'empire' && s.stations.some((st) => st.system === x.id));
  pirate = s.systems.find((x) => x.hazard === 'pirates');
  const top = s.stations.reduce((a, b) => (b.at[1] > a.at[1] ? b : a));
  voidAt = [top.at[0], top.at[1] + 40000, top.at[2]];
}, 120000);

const expanseOf = (list) => ({
  sectors: () => new Map(list.map((x) => [x.id, x])),
  loaded: () => list.map((x) => x.id),
  nearestSystem(at) {
    let best = null;
    for (const sec of list)
      for (const sys of sec.systems ?? []) {
        const d = len(sys.at, at);
        if (!best || d < best.dist) best = { system: sys, sector: sec, dist: d };
      }
    return best;
  },
});
// lane 3's park beside a station: out past it, on the far side from its star
const placesOf = (list) => ({
  docked: () => null,
  park: vi.fn((id) => {
    for (const sec of list) {
      const st = sec.stations?.find((x) => x.id === id);
      if (!st) continue;
      const star = sec.systems.find((x) => x.id === st.system).at;
      const d = len(st.at, star) || 1;
      const k = (st.size * 3 + 100) / d;
      return { x: st.at[0] + (st.at[0] - star[0]) * k, y: st.at[1] + (st.at[1] - star[1]) * k, z: st.at[2] + (st.at[2] - star[2]) * k, heading: 1 };
    }
    return null;
  }),
});

// a player of every kind: each starts unless `ok` says no, runs the least its
// row lasts, and notes what was going on when it started (`counted`: it says
// how many it has running, as the real players do)
function fakePlayer({ kinds = Object.keys(EVENTS), ok = () => true, by = () => null, counted = false } = {}) {
  let n = 0;
  let now = 0;
  const list = [];
  const p = {
    kinds,
    busy: false,
    log: [],
    start: vi.fn((id, ship, ctx) => {
      if (!ok(id, ship, ctx)) return false;
      n += 1;
      p.log.push({ id, by: by(), force: ctx.force, bigBefore: list.some((r) => r.big), count: list.length + 1 });
      list.push({ id: `${id}:${n}`, kind: id, name: id, at: [ship.x, ship.y, ship.z], big: EVENTS[id].big, from: [ship.x, ship.y, ship.z], until: now + EVENTS[id].lasts[0] });
      return true;
    }),
    update: vi.fn((dt, t) => {
      now = t;
      for (let i = list.length - 1; i >= 0; i--) if (list[i].until <= now) list.splice(i, 1);
      return false;
    }),
    running: () => [...list],
    drop: vi.fn((id) => {
      const i = list.findIndex((r) => r.id === id);
      if (i >= 0) list.splice(i, 1);
    }),
    clear: vi.fn(() => {
      list.length = 0;
    }),
    dispose: vi.fn(),
  };
  if (counted) Object.defineProperty(p, 'count', { get: () => list.length });
  return p;
}

// a director that keeps its own clock (the arrival's minute) but picks nothing
const quiet = (director = createDirector()) => {
  const update = director.update;
  vi.spyOn(director, 'update').mockImplementation((dt, o) => {
    update(dt, o);
    return null;
  });
  return director;
};

// the scene round the events: a ship, its state and a frame (the players'
// update, then the director's step, as adventure runs them)
function rig({ tier = 'high', at = null, crew = 'xwing', shield = 100, director = createDirector({ rand: seeded() }), player = null, hunters = {}, list = null, busyElse = () => false, ...more } = {}) {
  const sectors = list ?? [s];
  const r = { holder: null, t: 0, stepping: false, director, st: { kind: crew, heat: 0, shield, clock: 0, ship: null } };
  r.player = player ?? fakePlayer({ by: () => (r.stepping ? 'director' : 'happen') });
  r.setHolder = vi.fn((h) => (r.holder = h));
  r.side = () => sideAt(r.st.kind, r.st.ship ? mapSectorOf(r.st.ship.x, r.st.ship.y, r.st.ship.z) : 'main', r.holder);
  r.places = placesOf(sectors);
  r.ev = createSceneEvents({
    play: r.player,
    players: [],
    hunters,
    expanse: expanseOf(sectors),
    places: r.places,
    device: { tier },
    small: false,
    rand: seeded(3),
    director,
    state: () => r.st,
    side: () => r.side(),
    busyElse: (live) => busyElse(live),
    setHolder: r.setHolder,
    jumping: () => null,
    atStation: () => false,
    inGate: () => false,
    hurtNow: () => 0,
    spaceT: () => 0,
    diff: () => ({ pace: 1 }),
    standing: { wanted: false },
    litKey: () => null,
    travelling: () => false,
    solids: () => [],
    ...more,
  });
  r.director = r.ev.director;
  r.at = (p) => (r.st.ship = { x: p[0], y: p[1], z: p[2], heading: 0, pitch: 0, speed: 0 });
  r.frame = (dt = 0.5) => {
    r.t += dt;
    r.st.clock = r.t;
    r.ev.update(dt, r.t, r.st.ship);
    r.stepping = true;
    r.ev.step(dt, r.st.ship);
    r.stepping = false;
  };
  r.fly = (seconds, dt = 0.5, each = null) => {
    for (let k = 0; k < Math.round(seconds / dt); k++) {
      r.frame(dt);
      each?.(k);
    }
  };
  r.kinds = () => r.ev.running().map((x) => x.kind);
  r.ctx = (kind) => r.player.start.mock.calls.findLast(([id]) => id === kind)?.[2] ?? null;
  if (at) r.at(at);
  return r;
}

afterEach(() => vi.restoreAllMocks());

describe('what is round the ship, and whose space it is', () => {
  it('takes whose space it is from the system round the ship, holds it on the edge, and is nobody’s in the core', () => {
    const others = s.systems.filter((x) => x !== empire);
    const near = others.reduce((a, b) => (len(b.at, empire.at) < len(a.at, empire.at) ? b : a));
    const away = [empire.at[0] - near.at[0], 0, empire.at[2] - near.at[2]];
    const k = 1 / Math.hypot(away[0], away[2]);
    const r = rig({ at: [empire.at[0] + 100, empire.at[1], empire.at[2]] });
    r.frame(1);
    expect(r.ev.holder().side).toBe('starwars');
    expect(r.ev.here()).toMatchObject({ system: { id: empire.id }, core: false });
    expect(r.ev.life().side).toBe(SIDES.starwars);
    expect(r.setHolder).toHaveBeenCalledTimes(1);
    const held = r.ev.holder();
    for (let i = 0; i < 300; i++) {
      const out = empire.reach + HERE.in + (i % 2 ? 300 : -300);
      r.at([empire.at[0] + away[0] * k * out, empire.at[1], empire.at[2] + away[2] * k * out]);
      r.frame(1);
      expect(r.ev.holder()).toBe(held);
    }
    expect(r.setHolder).toHaveBeenCalledTimes(1);
    r.at([0, 0, 0]);
    r.frame(1);
    expect(r.ev.here().core).toBe(true);
    expect(r.ev.holder()).toBeNull();
    expect(r.ev.life()).toBeNull();
  });

  it('lets the last holder go in the Rick and Morty pocket, whose law stays the crew’s', () => {
    const o = SECTORS.rickmorty.origin;
    const d = SECTOR_RADIUS.rickmorty + 4000 + 1000 + 10;
    const sys = { id: 'E:0,-1:0', at: [o[0], o[1], o[2] - d], reach: 1000, faction: { id: 'empire', name: 'The Galactic Empire' }, traffic: 0.8, hazard: null, star: { size: 100 }, planets: [] };
    const sec = { id: 'E:0,-1', origin: [0, 0, -120000], systems: [sys], stations: [], wonders: [], extras: {}, things: { count: 0 } };
    expect(mapSectorOf(...sys.at)).toBe('main');
    for (const crew of ['xwing', 'cruiser', 'rv']) {
      const r = rig({ crew, list: [sec], at: sys.at });
      r.frame(1);
      expect(r.ev.holder().side).toBe('starwars');
      for (let z = sys.at[2]; z < o[2]; z += 500) {
        r.at([o[0], o[1], z]);
        r.frame(1);
      }
      r.at(o);
      r.frame(1);
      expect(mapSectorOf(...o)).toBe('rickmorty');
      expect(r.ev.here().core).toBe(true);
      expect(r.ev.holder()).toBeNull();
      expect(r.ev.life()).toBeNull();
      expect(lawAt(crew, r.ev.holder())).toBe(sideFor(crew));
    }
  });

  it('tells the director where the ship is: a system’s place and hazard, the void between, a station near', () => {
    const director = createDirector({ rand: seeded() });
    const update = vi.spyOn(director, 'update');
    const last = () => update.mock.calls.at(-1)[1];
    const r = rig({ director, at: pirate.at });
    r.frame(1);
    expect(last()).toMatchObject({ zone: 'place', hazard: 'pirates', big: false });
    const st = s.stations.find((x) => x.system === empire.id);
    r.at([st.at[0], st.at[1], st.at[2] + 100]);
    r.frame(1);
    expect(last().side.has('station')).toBe(true);
    expect(last().near).toContain('station');
    r.at(voidAt);
    r.frame(1);
    expect(last()).toMatchObject({ zone: 'void', hazard: null });
    expect(last().side.has('station')).toBe(false);
  });
});

describe('the pace, by the tier', () => {
  for (const [tier, most] of [
    ['low', BUDGET.low.events],
    ['high', BUDGET.high.events],
  ]) {
    it(`never runs more than ${most} at once on ${tier}, and never starts a big one over another`, () => {
      const r = rig({ tier, at: [empire.at[0] + empire.reach + 500, empire.at[1], empire.at[2]] });
      const kinds = Object.keys(EVENTS);
      let next = 0;
      r.fly(600, 0.5, (k) => {
        // (every kind in turn, tried as soon as there's room, every twenty seconds)
        if (k % 40 === 0 && r.ev.running().length < most) r.ev.happen(kinds[next++ % kinds.length], r.st.ship);
        expect(r.ev.running().length).toBeLessThanOrEqual(most);
      });
      const log = r.player.log;
      expect(log.some((e) => e.by === 'director')).toBe(true);
      expect(log.some((e) => e.by === 'happen')).toBe(true);
      for (const e of log) {
        expect(e.force).toBe(false);
        expect(e.count, e.id).toBeLessThanOrEqual(most);
        if (EVENTS[e.id].big) expect(e.bigBefore, e.id).toBe(false);
      }
    });
  }

  it('brings only a gentle one that isn’t big in the arrival’s first minute', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const director = createDirector({ rand: seeded(seed) });
      const update = vi.spyOn(director, 'update');
      const r = rig({ director, at: seed % 2 ? empire.at : voidAt });
      r.ev.arrive();
      r.fly(60);
      const first = update.mock.results.map((x) => x.value).find(Boolean);
      expect(first, `seed ${seed}`).toBeTruthy();
      expect(EVENTS[first].gentle && !EVENTS[first].big, `seed ${seed}: ${first}`).toBe(true);
    }
  });
});

describe('starting one', () => {
  it('starts a forced one whatever the director says, and refuses an unforced one while anything holds it', () => {
    let held = true;
    const r = rig({ tier: 'mid', at: voidAt, director: quiet(), busyElse: () => held });
    r.frame();
    const ship = r.st.ship;
    expect(r.ev.happen('convoy', ship, { force: true })).toBe(true);
    expect(r.kinds()).toEqual(['convoy']);
    r.ev.clear();
    expect(r.ev.happen('convoy', ship)).toBe(false);
    held = false;
    r.player.busy = true;
    expect(r.ev.happen('convoy', ship)).toBe(false);
    r.player.busy = false;
    r.ev.happen('comet', ship, { force: true });
    r.ev.happen('supernova', ship, { force: true });
    expect(r.ev.running()).toHaveLength(BUDGET.mid.events);
    expect(r.ev.happen('convoy', ship)).toBe(false);
    expect(r.player.start.mock.calls.filter(([id]) => id === 'convoy')).toHaveLength(1);
    r.ev.clear();
    expect(r.ev.happen('convoy', ship)).toBe(true);
  });

  it('starts a forced hunt in the void at once, arriving and over a big one; unforced, only at a place', () => {
    const r = rig({ at: voidAt, director: quiet() });
    r.frame();
    r.ev.arrive();
    expect(r.ev.happen('destroyer', r.st.ship, { force: true })).toBe(true);
    expect(r.ev.happen('hunt', r.st.ship, { force: true })).toBe(true);
    expect(r.kinds()).toEqual(['destroyer', 'hunt']);
    const calm = rig({ at: voidAt, director: quiet() });
    calm.frame();
    expect(calm.ev.happen('hunt', calm.st.ship)).toBe(false);
    const there = rig({ at: empire.at, director: quiet() });
    there.frame();
    expect(there.ev.happen('hunt', there.st.ship)).toBe(true);
  });

  it('sends the law’s bounty hunter past the zone and the calm, but after a big one, the arrival’s minute and a full budget', () => {
    const r = rig({ at: empire.at, shield: 40, director: quiet() });
    r.frame();
    const ship = r.st.ship;
    expect(r.ev.happen('bounty', ship)).toBe(false);
    expect(r.ev.happen('bounty', ship, { force: true, hold: true })).toBe(true);
    expect(r.kinds()).toEqual(['bounty']);
    r.ev.clear();
    // (a big one running: kept, and started the step after it's over)
    r.ev.happen('destroyer', ship, { force: true });
    expect(r.ev.happen('bounty', ship, { force: true, hold: true })).toBe(true);
    expect(r.kinds()).toEqual(['destroyer']);
    r.fly(EVENTS.destroyer.lasts[0] - 1);
    expect(r.kinds()).toEqual(['destroyer']);
    r.fly(1.5);
    expect(r.kinds()).toEqual(['bounty']);
    r.ev.clear();
    // (the arrival's minute)
    r.ev.arrive();
    expect(r.ev.happen('bounty', ship, { force: true, hold: true })).toBe(true);
    r.fly(59);
    expect(r.kinds()).toEqual([]);
    r.fly(2);
    expect(r.kinds()).toEqual(['bounty']);
    // (a phone, with a flare going)
    const low = rig({ tier: 'low', at: empire.at, shield: 40, director: quiet() });
    low.frame();
    low.ev.happen('flare', low.st.ship, { force: true });
    expect(low.ev.happen('bounty', low.st.ship, { force: true, hold: true })).toBe(true);
    expect(low.kinds()).toEqual(['flare']);
    low.fly(EVENTS.flare.lasts[0] + 1);
    expect(low.kinds()).toEqual(['bounty']);
    // (and a clear while it's kept lets it go)
    low.ev.clear();
    low.ev.happen('flare', low.st.ship, { force: true });
    low.ev.happen('bounty', low.st.ship, { force: true, hold: true });
    low.ev.clear();
    low.fly(30);
    expect(low.kinds()).toEqual([]);
  });

  it('starts a check’s soon on the next step, in the arrival’s minute and over a full budget', () => {
    const r = rig({ at: voidAt });
    r.frame();
    r.ev.arrive();
    r.ev.debug.soon('rift');
    expect(r.kinds()).toEqual([]);
    r.frame();
    expect(r.kinds()).toEqual(['rift']);
    expect(r.director.arriving).toBe(true);
    const low = rig({ tier: 'low', at: empire.at });
    low.frame();
    low.ev.happen('flare', low.st.ship, { force: true });
    low.ev.debug.director.soon('meteors');
    low.frame();
    expect(low.kinds()).toEqual(['flare', 'meteors']);
    expect(low.ev.debug.director.intensity).toBe(low.director.intensity);
    expect(low.ev.director).toBe(low.director);
  });

  it('plays for the side a check names, else the side of the space you’re in', () => {
    const r = rig({ crew: 'rv', at: voidAt, director: quiet() });
    r.frame();
    r.ev.happen('council', r.st.ship, { force: true, side: 'rickmorty' });
    expect(r.ctx('council').side).toBe(SIDES.rickmorty);
    r.ev.debug.soon('trader', { side: 'starwars' });
    r.frame();
    expect(r.ctx('trader').side).toBe(SIDES.starwars);
    r.ev.happen('convoy', r.st.ship, { force: true, at: [1, 2, 3] });
    const ctx = r.ctx('convoy');
    expect(ctx.side).toBe(SIDES.breakingbad);
    expect(ctx.side).toBe(r.side());
    expect(ctx).toMatchObject({ force: true, at: [1, 2, 3], here: { system: null, holder: null, core: false } });
    expect(ctx.budget.events).toBe(BUDGET.high.events);
    expect(Array.isArray(ctx.zones)).toBe(true);
    expect(Array.isArray(ctx.solids)).toBe(true);
    expect(typeof ctx.rand).toBe('function');
    expect(ctx.species).toBe(null);
  });

  it('hands a check’s species on to the migration it starts, held or not', () => {
    const r = rig({ at: voidAt, director: quiet() });
    r.frame();
    r.ev.happen('migration', r.st.ship, { force: true, species: 'ray' });
    expect(r.ctx('migration').species).toBe('ray');
    r.ev.debug.soon('migration', { species: 'whale' });
    r.frame();
    expect(r.ctx('migration').species).toBe('whale');
  });

  it('gives back a pick that couldn’t start', () => {
    const director = quiet();
    director.update.mockReturnValueOnce('flare');
    const refused = vi.spyOn(director, 'refused');
    const player = fakePlayer({ ok: (id) => id !== 'flare' });
    const r = rig({ director, player, at: voidAt });
    r.fly(2);
    expect(refused).toHaveBeenCalledTimes(1);
    expect(refused).toHaveBeenCalledWith('flare');
  });

  it('never has the director pick a kind no player here plays', () => {
    const player = fakePlayer({ kinds: ['convoy', 'comet'] });
    const r = rig({ player, director: null, at: voidAt }); // (the events' own director)
    const refused = vi.spyOn(r.ev.director, 'refused');
    r.fly(600);
    expect(new Set(player.start.mock.calls.map(([id]) => id))).toEqual(new Set(['convoy', 'comet']));
    expect(player.start.mock.calls.length).toBeGreaterThan(3);
    expect(refused).not.toHaveBeenCalled();
  });

  it('runs no director with reduced motion, and still knows whose space it is', () => {
    const director = createDirector();
    const update = vi.spyOn(director, 'update');
    const r = rig({ hunters: null, director, at: empire.at });
    r.ev.debug.soon('rift');
    r.fly(5);
    expect(update).not.toHaveBeenCalled();
    expect(r.ev.running()).toEqual([]);
    expect(r.ev.holder().side).toBe('starwars');
  });
});

describe('letting go', () => {
  it('lets everything go with the place, and what was left 30,000 behind', () => {
    const director = quiet();
    const busy = () => director.update.mock.calls.at(-1)[1].busy;
    const r = rig({ tier: 'low', director, at: voidAt });
    r.frame();
    r.ev.happen('hunt', r.st.ship, { force: true });
    r.frame();
    expect(busy()).toBe(true);
    expect(r.ev.busy).toBe(true);
    r.ev.clear();
    expect(r.player.clear).toHaveBeenCalled();
    expect(r.ev.running()).toEqual([]);
    r.frame();
    expect(busy()).toBe(false);
    r.ev.happen('hunt', r.st.ship, { force: true });
    const [{ id }] = r.ev.running();
    r.at([voidAt[0] + ZONE.near + 1, voidAt[1], voidAt[2]]);
    r.frame();
    r.frame();
    expect(r.player.drop).toHaveBeenCalledTimes(1);
    expect(r.player.drop).toHaveBeenCalledWith(id);
    expect(busy()).toBe(false);
    expect(r.ev.busy).toBe(false);
  });

  it('takes the events cap down with the quality steps', () => {
    const mid = rig({ tier: 'mid', at: voidAt, director: quiet() });
    mid.frame();
    expect(mid.ev.happen('convoy', mid.st.ship)).toBe(true);
    expect(mid.ev.happen('comet', mid.st.ship)).toBe(true);
    mid.ev.clear();
    mid.ev.setStep(2, false);
    expect(mid.ev.happen('convoy', mid.st.ship)).toBe(true);
    expect(mid.ev.happen('comet', mid.st.ship)).toBe(false);
    const high = rig({ tier: 'high', at: voidAt, director: quiet() });
    high.frame();
    high.ev.setStep(1, false);
    expect(['convoy', 'comet', 'supernova'].map((id) => high.ev.happen(id, high.st.ship))).toEqual([true, true, false]);
  });
});

describe('every player, gathered', () => {
  it('has every method a later task fills in, each with its answer till then', () => {
    const ship = { x: 0, y: 900000, z: 0, heading: 0 }; // (far from everything: nothing round it)
    const ev = createSceneEvents({ play: null, players: [], hunters: {}, expanse: expanseOf([]), places: placesOf([]), device: { tier: 'mid' }, state: () => ({ kind: 'xwing', heat: 0, shield: 100, clock: 0, ship }), side: () => SIDES.starwars });
    expect(ev.update(0.05, 0, ship)).toBe(false);
    expect(() => ev.step(0.05, ship)).not.toThrow();
    expect(ev.happen('flare', ship, { force: true })).toBe(false);
    expect(ev.running()).toEqual([]);
    expect(ev.busy).toBe(false);
    expect(ev.holder()).toBeNull();
    expect(ev.here()).toEqual({ system: null, holder: null, core: false });
    expect(ev.zones()).toEqual([]);
    expect(ev.life()).toMatchObject({ system: null, side: SIDES.starwars, ports: [] }); // (out there with no system in: at its thinnest, not the core's)
    expect(ev.pull(ship)).toBeNull();
    expect(ev.targets).toEqual([]);
    expect(ev.hit([0, 0, 0], [1, 1, 1], 1)).toBeNull();
    expect(ev.riftExit(ship)).toBeNull();
    expect(ev.spot(ship)).toBeNull();
    expect(ev.fights()).toEqual([]);
    expect(ev.follow({ id: 'E:1,0:1:2:3' }, 'distress')).toBe(false);
    expect(ev.cameFrom()).toBeNull();
    expect(() => ev.setCameFrom({ id: 'E:1,0:4', name: 'Somewhere', at: [0, 0, 0], sector: 'E:1,0' })).not.toThrow();
    const park = { x: 1, y: 2, z: 3, heading: 0 };
    expect(ev.outOfJump({ id: 'E:1,0:4' }, park)).toBe(park);
    expect(ev.afterJump({ id: 'E:1,0:4' }, park)).toEqual({ type: 'jumped', id: 'E:1,0:4' });
    expect(ev.debug.kinds()).toEqual([]);
    expect(typeof ev.director.update).toBe('function');
    for (const f of [() => ev.arrive(), () => ev.setStep(2, true), () => ev.clear(), () => ev.dispose(), () => ev.debug.clear()]) expect(f).not.toThrow();
  });

  it('gathers every player’s kinds, running, busy, targets, hits and pull, and clears and frees them all', () => {
    const a = fakePlayer({ kinds: ['hunt', 'flare'] });
    const target = { id: 'wreck' };
    const b = { ...fakePlayer({ kinds: ['tidal'] }), targets: [target], hit: vi.fn((from) => (from[0] > 0 ? { id: 'wreck' } : null)), pull: vi.fn(() => ({ v: [1, 0, 0], k: 0.5 })) };
    const r = rig({ player: a, players: [b], at: voidAt, director: quiet() });
    r.frame();
    expect(r.ev.debug.kinds()).toEqual(['hunt', 'flare', 'tidal']);
    r.ev.happen('flare', r.st.ship, { force: true });
    r.ev.happen('tidal', r.st.ship, { force: true });
    expect(r.kinds()).toEqual(['flare', 'tidal']);
    expect(a.start).toHaveBeenCalledTimes(1);
    expect(b.start).toHaveBeenCalledTimes(1);
    b.busy = true;
    expect(r.ev.busy).toBe(true);
    expect(r.ev.targets).toEqual([target]);
    expect(r.ev.hit([1, 0, 0], [2, 0, 0], 1)).toEqual({ id: 'wreck' });
    expect(r.ev.hit([-1, 0, 0], [2, 0, 0], 1)).toBeNull();
    expect(r.ev.pull(r.st.ship)).toEqual({ v: [1, 0, 0], k: 0.5 });
    b.update.mockReturnValueOnce(true);
    expect(r.ev.update(0.5, r.t + 0.5, r.st.ship)).toBe(true);
    expect(a.update).toHaveBeenCalled();
    r.ev.clear();
    expect(a.clear).toHaveBeenCalled();
    expect(b.clear).toHaveBeenCalled();
    r.ev.dispose();
    expect(a.dispose).toHaveBeenCalled();
    expect(b.dispose).toHaveBeenCalled();
  });
});

describe('where a check forces each kind', () => {
  const noHoles = () => ({ ...s, extras: Object.fromEntries(Object.entries(s.extras).map(([k, rows]) => [k, rows.filter((x) => x.kind !== 'hole')])) });
  const facing = (spot, at) => {
    const [fx, fz] = forwardOf(spot.heading);
    const d = Math.hypot(at[0] - spot.x, at[2] - spot.z);
    return (fx * (at[0] - spot.x) + fz * (at[2] - spot.z)) / d;
  };
  // a spot out by a generated system is clear of its bodies and its station
  const clear = (spot, list) => {
    const { system, sector } = expanseOf(list).nearestSystem([spot.x, spot.y, spot.z]);
    const p = [spot.x, spot.y, spot.z];
    for (const b of bodiesAt(system, 0)) expect(len(p, b.at), `${b.id}`).toBeGreaterThan(b.r);
    for (const st of sector.stations.filter((x) => x.system === system.id)) expect(len(p, st.at), st.id).toBeGreaterThan(st.size);
  };

  it('puts the Planet Remover’s by a hand-made planet', () => {
    const r = rig({ at: [5000, 0, 3000] });
    const spot = r.ev.debug.spotFor('remover');
    const planets = ORDER.filter((id) => byId(id).kind !== 'core');
    const id = planets.reduce((a, b) => (len([spot.x, spot.y, spot.z], POSITIONS[b]) < len([spot.x, spot.y, spot.z], POSITIONS[a]) ? b : a));
    expect(len([spot.x, spot.y, spot.z], POSITIONS[id])).toBeLessThan(5 * byId(id).size);
    expect(facing(spot, POSITIONS[id])).toBeGreaterThan(0.99);
    expect(spot).toMatchObject({ side: null, out: false });
  });

  it('puts the tidal pull’s off a black hole out there, else off the Maw', () => {
    const at = [empire.at[0] + 3000, empire.at[1], empire.at[2]];
    const home = rig({ list: [noHoles()], at });
    const maw = home.ev.debug.spotFor('tidal');
    expect(len([maw.x, maw.y, maw.z], MAW.at)).toBeCloseTo(3 * MAW.reach, 6);
    expect(facing(maw, MAW.at)).toBeGreaterThan(0.99);
    expect(maw).toMatchObject({ side: null, out: false });
    const hole = { id: 'E:1,0:w3', kind: 'hole', gargantuan: true, name: 'A hole', at: [150000, 30000, -20000], size: 4000, body: 400 };
    const out = rig({ list: [{ ...noHoles(), extras: { ...noHoles().extras, gargantuan: [hole] } }], at });
    const spot = out.ev.debug.spotFor('tidal');
    expect(len([spot.x, spot.y, spot.z], hole.at)).toBeCloseTo(3 * hole.size, 6);
    expect(facing(spot, hole.at)).toBeGreaterThan(0.99);
    expect(spot.out).toBe(true);
  });

  it('parks the trader’s at the nearest station, for Lando', () => {
    const st = s.stations.find((x) => x.system === empire.id);
    const r = rig({ at: [st.at[0] + 4000, st.at[1], st.at[2] + 2000] });
    const spot = r.ev.debug.spotFor('trader');
    const nearest = nearestOfKind([s], 'station', [r.st.ship.x, r.st.ship.y, r.st.ship.z], 0);
    expect(r.places.park).toHaveBeenCalledWith(nearest.id, [r.st.ship.x, r.st.ship.z]);
    const park = r.places.park.mock.results.at(-1).value;
    expect(spot).toEqual({ x: park.x, y: park.y, z: park.z, heading: park.heading, side: 'starwars', out: true });
  });

  it('gives the council’s to the Council of Ricks, and the eclipse’s over a star', () => {
    const r = rig({ at: [empire.at[0] + 900, empire.at[1], empire.at[2]] });
    expect(r.ev.debug.spotFor('council')).toMatchObject({ side: 'rickmorty', out: true });
    const spot = r.ev.debug.spotFor('eclipse');
    expect([spot.x, spot.z]).toEqual([empire.at[0], empire.at[2]]);
    expect(spot.y).toBeGreaterThan(empire.at[1]);
    expect(spot.y - empire.at[1]).toBeLessThanOrEqual(empire.reach);
    expect(spot.out).toBe(true);
  });

  it('has a spot for every kind, never in a planet, a star or a station; the eclipse’s moved clear of a station over the pole', () => {
    for (const sys of [empire, pirate, s.systems[0]]) {
      const r = rig({ at: [sys.at[0] + sys.reach * 0.8, sys.at[1], sys.at[2]] });
      expect(r.ev.debug.kinds()).toEqual(Object.keys(EVENTS));
      for (const kind of r.ev.debug.kinds()) {
        const spot = r.ev.debug.spotFor(kind);
        expect(spot, kind).toBeTruthy();
        for (const v of [spot.x, spot.y, spot.z, spot.heading]) expect(Number.isFinite(v), kind).toBe(true);
        if (spot.out) clear(spot, [s]);
      }
    }
    // every system of E:1,0 with a station over its pole: the eclipse's spot is clear of it
    let over = 0;
    for (const st of s.stations) {
      const sys = s.systems.find((x) => x.id === st.system);
      if (st.at[1] <= sys.at[1]) continue;
      over += 1;
      const r = rig({ at: [sys.at[0] + 1, sys.at[1], sys.at[2]] });
      clear(r.ev.debug.spotFor('eclipse'), [s]);
    }
    expect(over).toBeGreaterThan(0);
  });

  it('moves a spot out along its line, 200 at a time, till it clears a station in its way', () => {
    // (a small system whose station sits right where half its reach puts the eclipse)
    const sys = { id: 'E:1,0:90', at: [120000, 0, 0], reach: 400, faction: { id: 'empire' }, traffic: 0.5, hazard: null, star: { size: 60 }, planets: [] };
    const st = { id: 'E:1,0:w10090', kind: 'station', system: sys.id, name: 'A station', at: [120000, 210, 0], size: 30, faction: { id: 'empire' } };
    const sec = { id: 'E:1,0', origin: [120000, 0, 0], systems: [sys], stations: [st], wonders: [], extras: {}, things: { count: 0 } };
    const r = rig({ list: [sec], at: [120300, 0, 0] });
    const spot = r.ev.debug.spotFor('eclipse');
    expect([spot.x, spot.z]).toEqual([120000, 0]);
    expect(spot.y).toBe(200 + 200);
    expect(spot.y - st.at[1]).toBeGreaterThan(st.size + 50);
  });
});

describe('out there', () => {
  it('hands a player the traffic the system round the ship keeps', () => {
    const r = rig({ at: [empire.at[0] + 100, empire.at[1], empire.at[2]], director: quiet() });
    r.frame(1);
    r.ev.happen('convoy', r.st.ship, { force: true });
    expect(r.ctx('convoy').life).toBe(r.ev.life());
    expect(r.ctx('convoy').life.system.id).toBe(empire.id);
  });

  it('asks the players where a rift throws you, with what is round the ship; none answering, null', () => {
    const exit = { park: { x: 1, y: 2, z: 3, heading: 0 }, exit: 'E:1,0:4' };
    const a = { ...fakePlayer({ kinds: ['hunt'] }), riftExit: vi.fn(() => null) };
    const b = { ...fakePlayer({ kinds: ['tidal'] }), riftExit: vi.fn(() => exit) };
    const r = rig({ player: a, players: [b], at: [empire.at[0] + 100, empire.at[1], empire.at[2]], director: quiet() });
    r.frame(1);
    expect(r.ev.riftExit(r.st.ship)).toBe(exit);
    const [ship, ctx] = a.riftExit.mock.calls[0];
    expect(ship).toBe(r.st.ship);
    expect(ctx.here).toMatchObject({ system: { id: empire.id }, core: false });
    expect(ctx.zones).toBe(r.ev.zones());
    b.riftExit.mockReturnValue(null);
    expect(r.ev.riftExit(r.st.ship)).toBeNull();
    expect(r.ev.riftExit(null)).toBeNull();
  });

  it('tells the director a generated sun lights the ship', () => {
    const director = createDirector({ rand: seeded() });
    const update = vi.spyOn(director, 'update');
    const sun = { id: empire.id, at: empire.at, r: empire.star.size, colour: empire.star.color, strength: 1.4, reach: empire.reach * 3 };
    const at = [empire.at[0], empire.at[1] + empire.star.size * 40, empire.at[2]]; // (far enough off for it to look small)
    const lit = rig({ director, at, litKey: () => ({ id: empire.id, strength: 2 }), expanse: { ...expanseOf([s]), stars: () => [sun] } });
    lit.frame(1);
    expect(update.mock.calls.at(-1)[1].side.has('sun')).toBe(true);
    // (a neighbourhood's glow lights you, but nothing crosses it)
    const glow = { ...sun, id: 'glow:somewhere', glow: true };
    const lamp = rig({ director, at, litKey: () => ({ id: glow.id, strength: 2 }), expanse: { ...expanseOf([s]), stars: () => [glow] } });
    lamp.frame(1);
    expect(update.mock.calls.at(-1)[1].side.has('sun')).toBe(false);
  });
});

describe('the fights that aren’t yours, gathered', () => {
  it('hands every player a ctx each frame, a live ship or none (the far fights burn while you’re down)', () => {
    const a = fakePlayer({ kinds: ['hunt'] });
    const r = rig({ player: a, at: voidAt, director: quiet() });
    r.frame();
    a.update.mockClear();
    r.ev.update(0.05, r.t, null);
    const [, , live, ctx] = a.update.mock.calls[0];
    expect(live).toBeNull();
    expect(ctx).toMatchObject({ here: r.ev.here(), zones: r.ev.zones() });
  });

  it('hands them the same ctx every frame, set to how things are now, and gathers what’s going on once a frame', () => {
    const a = fakePlayer();
    const r = rig({ player: a, at: voidAt, director: quiet() });
    r.frame();
    r.frame();
    const ctx = a.update.mock.calls.at(-1)[3];
    expect(a.update.mock.calls.at(-2)[3]).toBe(ctx);
    expect(ctx.here).toMatchObject({ system: null, core: false });
    // (into a system: the same one, holding it)
    r.at(empire.at);
    r.frame();
    r.frame();
    expect(a.update.mock.calls.at(-1)[3]).toBe(ctx);
    expect(ctx).toMatchObject({ here: r.ev.here(), zones: r.ev.zones(), life: r.ev.life(), side: r.side() });
    expect(ctx.here.system.id).toBe(empire.id);
    // (a frame's letting go and its director read one list between them)
    r.ev.happen('convoy', r.st.ship, { force: true });
    r.frame();
    const running = vi.spyOn(a, 'running');
    r.frame();
    expect(r.ev.running().map((x) => x.kind)).toEqual(['convoy']);
    expect(running).toHaveBeenCalledTimes(2); // (the frame's once, and the line above's)
  });

  it('asks no player what it has running while nothing is going on', () => {
    const a = fakePlayer({ counted: true });
    const r = rig({ player: a, at: voidAt, director: quiet() });
    const running = vi.spyOn(a, 'running');
    r.fly(3);
    expect(running).not.toHaveBeenCalled();
    r.ev.happen('convoy', r.st.ship, { force: true });
    r.frame();
    expect(running).toHaveBeenCalledTimes(1);
    expect(r.ev.running().map((x) => x.kind)).toEqual(['convoy']);
  });

  // the far play (playFar.js) wired to the events as the scene wires it, over
  // E:1,0, on a clock with fights on there; the camera at home till moved
  const withFar = (o = {}) => {
    const cam = { x: 0, y: 0, z: 0 };
    const t = [...Array(60).keys()].map((k) => k * 15).find((k) => fightsAround(s.systems, [0, 0, 0], k, { far: FAR }).length);
    let r = null;
    const far = createFarPlay({ skirmishes: null, camLocal: cam, expanse: expanseOf([s]), side: () => r.side(), later: [], state: () => r.st, emit: () => {}, spaceT: () => t });
    r = rig({ players: [far], director: quiet(), spaceT: () => t, ...o });
    Object.assign(r.st, { held: false, view: 'fly', fights: null, fightsAt: 0 });
    r.cam = cam;
    r.outs = () => (r.st.fights ?? []).filter((f) => f.id.startsWith('fight:'));
    return r;
  };

  it('burns no fight out in the core before it knows where the ship is: no ship yet, at home', () => {
    const r = withFar();
    for (let k = 0; k < 6; k++) {
      r.st.clock += 0.3;
      r.ev.update(0.3, r.st.clock, null);
    }
    expect(r.st.fights).not.toBeNull();
    expect(r.outs()).toEqual([]);
    expect(r.ev.here().core).toBe(true);
  });

  it('knows the core on the first frame back in it, from out there, before the step', () => {
    const r = withFar({ at: [empire.at[0] + 100, empire.at[1], empire.at[2]] });
    Object.assign(r.cam, r.st.ship);
    r.frame(0.3);
    expect(r.outs().length).toBeGreaterThan(0); // (out there, the fights out burn)
    // (a jump, the rift or a teleport home: what's going on cleared, then the first frame there)
    r.ev.clear();
    r.at([0, 0, 0]);
    Object.assign(r.cam, { x: 0, y: 0, z: 0 });
    r.st.clock += 0.3;
    r.ev.update(0.3, r.st.clock, r.st.ship);
    expect(r.outs()).toEqual([]);
    expect(r.ev.here().core).toBe(true);
    expect(r.ev.life()).toBeNull();
  });

  it('takes the skirmish’s spot and the far fights from the player that has them', () => {
    const spot = { x: 1, y: 2, z: 3 };
    const far = { ...fakePlayer({ kinds: [] }), spot: vi.fn(() => spot), fights: vi.fn(() => [{ id: 'fight:E:1,0:5', at: [0, 9, 0], size: 8, hot: 0.5, label: 'Fighting near Okonkwo' }]) };
    const r = rig({ players: [far], at: voidAt, director: quiet() });
    expect(r.ev.spot(r.st.ship)).toBe(spot);
    expect(far.spot).toHaveBeenCalledWith(r.st.ship);
    expect(r.ev.fights()).toEqual([{ id: 'fight:E:1,0:5', at: [0, 9, 0], size: 8, hot: 0.5, label: 'Fighting near Okonkwo' }]);
    expect(r.ev.spot(null)).toBeNull();
  });
});
