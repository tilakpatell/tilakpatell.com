import { describe, expect, it } from 'vitest';
import { ARRIVAL, EVENTS, INTENSITY, PACE, RETRY, SLIVER, ZONES, canHave, createDirector, createSliver, tiltOf, withWhere, zoneOf } from './director';
import { SIDES } from './sides';
import { regionAt, REGIONS } from './regions';
import { PLACES } from './deep';

// a seeded random, so a run is the same every time
const seeded = (seed = 7) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const run = (d, seconds, state, dt = 0.5) => {
  const got = [];
  for (let t = 0; t < seconds; t += dt) {
    const e = d.update(dt, typeof state === 'function' ? state(t) : state);
    if (e) got.push({ t, e });
  }
  return got;
};

describe('the director', () => {
  it('does nothing without a ship', () => {
    expect(run(createDirector({ rand: seeded() }), 1200, { side: null })).toHaveLength(0);
  });

  it('waits a while, then something happens every minute or two', () => {
    const got = run(createDirector({ rand: seeded() }), 1200, { side: SIDES.starwars });
    expect(got[0].t).toBeGreaterThanOrEqual(PACE.first[0]);
    expect(got[0].t).toBeLessThanOrEqual(PACE.first[1] + 0.5);
    for (let i = 1; i < got.length; i++) {
      const gap = got[i].t - got[i - 1].t;
      expect(gap).toBeGreaterThanOrEqual(PACE.gap[0] - 0.5);
      expect(gap).toBeLessThanOrEqual(PACE.gap[1] + 0.5);
    }
  });

  it('comes sooner on a harder setting (pace)', () => {
    const normal = run(createDirector({ rand: seeded() }), 1200, { side: SIDES.starwars });
    const hard = run(createDirector({ rand: seeded() }), 1200, { side: SIDES.starwars, pace: 1.5 });
    expect(hard.length).toBeGreaterThan(normal.length * 1.3);
  });

  it('only brings what belongs in your universe, and never the same twice running', () => {
    for (const side of Object.values(SIDES)) {
      const got = run(createDirector({ rand: seeded(11) }), 6000, { side });
      expect(got.length).toBeGreaterThan(40);
      for (const { e } of got) expect(canHave(side, EVENTS[e]), `${side.id} ${e}`).toBe(true);
      for (let i = 1; i < got.length; i++) expect(got[i].e).not.toBe(got[i - 1].e);
      const kinds = new Set(got.map((g) => g.e));
      for (const id of ['hunt', 'distress', 'convoy', 'bounty', 'leviathan', 'minefield', 'escort']) expect(kinds.has(id), `${side.id} ${id}`).toBe(true);
      // (every side has a capital ship now: a Star Destroyer, a Federation cruiser, a Madrigal freighter)
      expect(kinds.has('destroyer'), side.id).toBe(true);
      // (and the Federation's NX-5 Planet Remover, Rick's universe's alone)
      expect(kinds.has('remover'), side.id).toBe(side.id === 'rickmorty');
      // (the Star Wars galaxy from either side: the Rebels' and the Empire's)
      if (side.id === 'starwars' || side.id === 'imperial') expect(!kinds.has('council') && !kinds.has('roadblock')).toBe(true);
      else if (side.id === 'rickmorty') expect(kinds.has('council') && !kinds.has('roadblock')).toBe(true);
      else expect(kinds.has('roadblock') && !kinds.has('council')).toBe(true);
    }
  });

  it('lays a minefield for any side, and brings an escort where there are pirates to come for it', () => {
    for (const side of Object.values(SIDES)) expect(canHave(side, EVENTS.minefield), side.id).toBe(true);
    expect(EVENTS.escort.needs).toBe('pirates');
    expect(canHave({ has: () => false }, EVENTS.escort)).toBe(false);
    expect(canHave({ has: () => false }, EVENTS.minefield)).toBe(true);
    for (const side of Object.values(SIDES)) expect(canHave(side, EVENTS.escort), side.id).toBe(side.has('pirates'));
  });

  it('brings an eclipse only where there is a sun to cross: not at a station, not in the gate', () => {
    for (const side of Object.values(SIDES)) {
      // (a side alone has no sun: it's where you are that has one)
      expect(canHave(side, EVENTS.eclipse), side.id).toBe(false);
      expect(canHave(withWhere(side, { sun: true }), EVENTS.eclipse), side.id).toBe(true);
      expect(canHave(withWhere(side, { sun: true, station: true }), EVENTS.eclipse), side.id).toBe(false);
      expect(canHave(withWhere(side, { sun: true, gate: true }), EVENTS.eclipse), side.id).toBe(false);
      expect(canHave(withWhere(side, { sun: false }), EVENTS.eclipse), side.id).toBe(false);
      // (and everything else as the side has it)
      expect(canHave(withWhere(side, { sun: true }), EVENTS.escort)).toBe(canHave(side, EVENTS.escort));
    }
    expect(withWhere(null, { sun: true })).toBeNull();
    const got = run(createDirector({ rand: seeded(11) }), 6000, { side: withWhere(SIDES.starwars, { sun: true }) });
    expect(got.some((g) => g.e === 'eclipse')).toBe(true);
  });

  it('holds off while something is going on, and comes sooner and angrier with heat', () => {
    expect(run(createDirector({ rand: seeded() }), 600, { side: SIDES.rickmorty, busy: true })).toHaveLength(0);
    const calm = run(createDirector({ rand: seeded(3) }), 6000, { side: SIDES.starwars, heat: 0 });
    const hot = run(createDirector({ rand: seeded(3) }), 6000, { side: SIDES.starwars, heat: 6 });
    expect(hot.length).toBeGreaterThan(calm.length * 1.5);
    const share = (got) => got.filter((g) => g.e === 'hunt' || g.e === 'destroyer').length / got.length;
    expect(share(hot)).toBeGreaterThan(share(calm));
  });

  it('comes sooner, and angrier, on the way somewhere', () => {
    const still = run(createDirector({ rand: seeded(5) }), 3000, { side: SIDES.starwars });
    const moving = run(createDirector({ rand: seeded(5) }), 3000, { side: SIDES.starwars, travelling: true });
    expect(moving.length).toBeGreaterThan(still.length * 1.5);
    const hunts = (got) => got.filter((g) => g.e === 'hunt' || g.e === 'destroyer').length / got.length;
    expect(hunts(moving)).toBeGreaterThan(hunts(still));
  });

  it('lets a pilot drop out of cruise to watch a sight for a full quiet interval', () => {
    const d = createDirector({ rand: () => 0, events: { comet: EVENTS.comet, convoy: EVENTS.convoy } });
    const side = SIDES.starwars;
    expect(d.update(PACE.first[0], { side, travelling: true })).toBe('comet');
    expect(run(d, PACE.gap[0] - 1, { side })).toEqual([]);
    expect(d.update(1, { side })).toBe('convoy');
  });

  it('no longer holds off who comes after you while your shields are low: the mercy is a sliver a fight now', () => {
    // (the living cast's lane B: `calm` is gone; createSliver is the scene's mercy)
    const low = run(createDirector({ rand: seeded(7) }), 6000, { side: SIDES.starwars, heat: 6, travelling: true, calm: true });
    const full = run(createDirector({ rand: seeded(7) }), 6000, { side: SIDES.starwars, heat: 6, travelling: true });
    expect(low).toEqual(full);
    expect(low.some((g) => g.e === 'hunt' || g.e === 'destroyer' || g.e === 'council' || g.e === 'roadblock')).toBe(true);
  });

  it('knows the meteors and the bounty hunter, and sends the bounty hunter whatever your shields', () => {
    expect(EVENTS.meteors.heat).toBe(0);
    expect(EVENTS.bounty.heat).toBeGreaterThan(0);
    expect(EVENTS.meteors.needs).toBeNull();
    for (const side of Object.values(SIDES)) expect(canHave(side, EVENTS.bounty), side.id).toBe(true);
    const got = run(createDirector({ rand: seeded(9) }), 6000, { side: SIDES.rickmorty, heat: 4, calm: true });
    expect(got.length).toBeGreaterThan(10);
    expect(got.some((g) => g.e === 'bounty')).toBe(true);
    const hot = run(createDirector({ rand: seeded(9) }), 6000, { side: SIDES.rickmorty, heat: 4 });
    expect(hot.some((g) => g.e === 'bounty')).toBe(true);
    expect(hot.some((g) => g.e === 'meteors')).toBe(true);
  });

  it('brings on what it is asked for next', () => {
    const d = createDirector({ rand: seeded() });
    d.soon('comet');
    expect(d.update(0.1, { side: SIDES.starwars })).toBe('comet');
    d.soon('council'); // not in Star Wars: ignored
    expect(d.update(0.1, { side: SIDES.starwars })).toBeNull();
  });

  it('knows the flare, the rift and the leviathans, for every crew, and none of them is trouble', () => {
    for (const id of ['flare', 'rift', 'leviathan']) {
      for (const side of Object.values(SIDES)) expect(canHave(side, EVENTS[id]), `${side.id} ${id}`).toBe(true);
      expect(EVENTS[id].heat).toBe(0);
    }
    const d = createDirector({ rand: seeded() });
    d.soon('rift');
    expect(d.update(0.1, { side: SIDES.rickmorty, calm: true })).toBe('rift');
  });

  it('can foretell what comes next, and then that is what comes, about when it said', () => {
    for (const side of Object.values(SIDES)) {
      const d = createDirector({ rand: seeded(5) });
      run(d, 10, { side });
      const told = d.foretell(side);
      expect(EVENTS[told.id], side.id).toBeTruthy();
      expect(canHave(side, EVENTS[told.id]), side.id).toBe(true);
      expect(told.in).toBeGreaterThan(0);
      // (asked again, the same answer)
      expect(d.foretell(side).id).toBe(told.id);
      const got = run(d, 200, { side });
      expect(got[0].e, side.id).toBe(told.id);
      expect(Math.abs(got[0].t - told.in), side.id).toBeLessThan(1);
    }
    expect(createDirector({ rand: seeded() }).foretell(null)).toBeNull();
  });

  it('picks only from the events it is given, when a map brings only some', () => {
    const events = { hunt: EVENTS.hunt, comet: EVENTS.comet };
    const got = run(createDirector({ rand: seeded(5), events }), 6000, { side: SIDES.starwars });
    expect(got.length).toBeGreaterThan(40);
    for (const { e } of got) expect(['hunt', 'comet']).toContain(e);
    // (asked for one it wasn't given, it brings nothing of the kind)
    const d = createDirector({ rand: seeded(5), events });
    d.soon('rift');
    expect(run(d, 600, { side: SIDES.starwars }).map((g) => g.e)).not.toContain('rift');
  });
});

describe('the law on your back', () => {
  it('sends more hunts after a pilot the law wants', () => {
    const quiet = run(createDirector({ rand: seeded(21) }), 6000, { side: SIDES.starwars });
    const wanted = run(createDirector({ rand: seeded(21) }), 6000, { side: SIDES.starwars, wanted: true });
    const share = (got) => got.filter((g) => g.e === 'hunt' || g.e === 'destroyer' || g.e === 'bounty').length / got.length;
    expect(share(wanted)).toBeGreaterThan(share(quiet) * 1.3);
    // (and low shields don't hold them off: the sliver is the mercy now)
    const calm = run(createDirector({ rand: seeded(21) }), 3000, { side: SIDES.starwars, wanted: true, calm: true });
    expect(calm.some((g) => g.e === 'hunt')).toBe(true);
  });
});

describe('the drama’s pace', () => {
  it('holds off past a peak of intensity, then gives a breather once it has fallen, and carries on', () => {
    // a hammering from 100 s to 112 s: 40 damage a frame
    const hurt = (t) => (t > 100 && t < 112 ? 40 : 0);
    const d = createDirector({ rand: seeded(2) });
    const got = run(d, 400, (t) => ({ side: SIDES.starwars, hurt: hurt(t) }));
    // (fewer things over the same 400 s than with no hammering, summed over a few seeds)
    const count = (hammer) => [2, 3, 4, 5].reduce((n, k) => n + run(createDirector({ rand: seeded(k) }), 400, (t) => ({ side: SIDES.starwars, hurt: hammer ? hurt(t) : 0 })).length, 0);
    const quiet = { length: count(false) };
    // nothing comes while it's hot, nor in the breather after
    expect(got.some((g) => g.t > 100 && g.t < 112 + INTENSITY.relax[0])).toBe(false);
    expect(got.filter((g) => g.t > 140).length).toBeGreaterThan(0);
    expect(quiet.length).toBeGreaterThan(count(true));
    expect(d.intensity).toBeLessThan(INTENSITY.low);
    // kills count too: heat going up
    const d3 = createDirector({ rand: seeded(2) });
    let before = 0;
    for (let i = 0; i < 6; i++) d3.update(0.5, { side: SIDES.starwars, heat: i, hurt: 0 });
    before = d3.intensity;
    expect(before).toBeGreaterThan(INTENSITY.kill * 3);
  });
});

describe('a fight peaks, and then the director lets you breathe (the living cast’s lane B)', () => {
  // a fight as the evidence measures one: shield lost evenly over its length, kills evenly spaced
  const peakOf = (len, kills, lost) => {
    const d = createDirector({ rand: seeded(3) });
    const dt = 1 / 60;
    const hits = Math.max(1, Math.round(lost / 13));
    let heat = 0;
    let peak = 0;
    let k = 0;
    let h = 0;
    for (let t = 0; t < len + 1; t += dt) {
      let hurt = 0;
      while (h < hits && ((h + 0.5) * len) / hits <= t) (h += 1), (hurt += lost / hits);
      while (k < kills && ((k + 1) * len) / kills <= t) (k += 1), (heat += 1);
      d.update(dt, { side: SIDES.starwars, heat, busy: true, hurt, zone: 'place' });
      peak = Math.max(peak, d.intensity);
    }
    return peak;
  };

  it('peaks in a real fight, as it never did before lane B, and not in a gentle one', () => {
    expect(peakOf(9, 3, 50)).toBeGreaterThan(INTENSITY.peak); // (Normal's pursuit pilot: about 9 s, 3 kills, half its shields)
    expect(peakOf(17, 0, 100)).toBeGreaterThan(INTENSITY.peak); // (shot down)
    expect(peakOf(8, 2, 12)).toBeLessThan(INTENSITY.peak); // (Story's)
  });

  it('gives a breather of 30 to 45 s once a fight has peaked and fallen, and one asked for with a cause comes through it', () => {
    expect(INTENSITY.relax).toEqual([30, 45]);
    const quietFor = (seed) => {
      const d = createDirector({ rand: seeded(seed) });
      const got = run(d, 400, (t) => ({ side: SIDES.starwars, hurt: t > 100 && t < 105 ? 30 : 0 }));
      const after = got.find((g) => g.t > 105);
      return after.t - 105;
    };
    for (const seed of [2, 5, 9]) expect(quietFor(seed)).toBeGreaterThan(INTENSITY.relax[0]);
    // a cause: through the breather at once
    const d = createDirector({ rand: seeded(4) });
    run(d, 105, (t) => ({ side: SIDES.starwars, hurt: t > 100 ? 30 : 0 }));
    d.soon('bounty');
    expect(d.update(0.1, { side: SIDES.starwars, zone: 'void' })).toBeNull();
    d.soon('bounty', { cause: true });
    expect(d.update(0.1, { side: SIDES.starwars, zone: 'void' })).toBe('bounty');
  });
});

describe('one saved sliver a fight (createSliver)', () => {
  it('leaves a sliver from the first hit in a fight that would down you, once', () => {
    const s = createSliver();
    expect(s.take(50, 20)).toBe(30);
    expect(s.take(30, 40)).toBe(SLIVER.at);
    expect(s.used).toBe(true);
    expect(s.take(SLIVER.at, 40)).toBe(0); // (the next one downs you)
  });

  it('has it back once a fight has been over a while, and not before', () => {
    const s = createSliver();
    s.take(10, 99);
    for (let t = 0; t < 5; t += 0.1) s.update(0.1, true);
    for (let t = 0; t < SLIVER.quiet - 1; t += 0.1) s.update(0.1, false);
    expect(s.used).toBe(true);
    for (let t = 0; t < 2; t += 0.1) s.update(0.1, false);
    expect(s.used).toBe(false);
    expect(s.take(10, 99)).toBe(SLIVER.at);
  });

  it('never raises your shields: under the sliver already, a lethal hit is lethal', () => {
    const s = createSliver();
    expect(s.take(SLIVER.at - 1, 50)).toBe(0);
    expect(s.used).toBe(false);
    expect(s.take(0, 5)).toBe(0);
  });
});

describe('flying a capital ship', () => {
  // (the owner: "make it so capital ships attack vader not small squardans too")
  const count = (capital, id) => {
    const d = createDirector({ rand: seeded(5) });
    return run(d, 24000, { side: SIDES.starwars, zone: 'place', capital }).filter((g) => g.e === id).length;
  };
  it('brings the enemy capital ship far more often, and the fighters still come', () => {
    expect(count(true, 'destroyer')).toBeGreaterThan(2 * count(false, 'destroyer'));
    expect(count(true, 'hunt')).toBeGreaterThan(0);
  });
});

describe('where you are: a place, a lane or the void', () => {
  const picks = (zone, side = SIDES.starwars, seed = 3) => {
    const d = createDirector({ rand: seeded(seed) });
    return run(d, 24000, { side, zone, travelling: zone !== 'place' }).map((g) => g.e);
  };

  it('says where every event can happen, and only ever there: a place or the void', () => {
    expect(ZONES).toEqual(['place', 'void']);
    for (const [id, e] of Object.entries(EVENTS)) {
      expect(e.zones?.length, id).toBeGreaterThan(0);
      for (const z of e.zones) expect(ZONES, id).toContain(z);
    }
    for (const id of ['hunt', 'distress', 'remover', 'eclipse', 'escort', 'meteors', 'convoy']) expect(EVENTS[id].zones, id).toContain('place');
    for (const id of ['leviathan', 'comet', 'rift', 'flare', 'supernova', 'bounty', 'convoy']) expect(EVENTS[id].zones, id).toContain('void');
    for (const id of ['destroyer', 'council', 'roadblock']) expect(EVENTS[id].zones, id).toEqual(['place', 'void']);
    // (the hyperlanes' own events went with them)
    for (const id of ['interdiction', 'lanejam', 'ambush']) expect(EVENTS[id], id).toBeUndefined();
  });

  it('in the void brings only what can happen in the void, and at a place only what can there', () => {
    for (const zone of ['void', 'place']) {
      const got = picks(zone);
      expect(got.length, zone).toBeGreaterThan(150);
      for (const e of got) expect(EVENTS[e].zones, `${zone} ${e}`).toContain(zone);
    }
  });

  it('brings what it foretold wherever you are when it comes (the scene plays it as there has it)', () => {
    for (let seed = 1; seed < 12; seed++) {
      const d = createDirector({ rand: seeded(seed) });
      const told = d.foretell(SIDES.starwars, { zone: 'place' });
      const got = run(d, 200, { side: SIDES.starwars, zone: 'void' });
      expect(got[0].e, `${seed}`).toBe(told.id);
    }
  });

  it('knows a place and the void when it sees one', () => {
    const rules = { regionAt };
    for (const p of PLACES.slice(0, 12)) expect(zoneOf({ x: p.at[0], y: p.at[1], z: p.at[2] }, rules), p.id).toBe('place');
    // (out between the regions)
    let found = 0;
    for (let a = 0; a < 64 && found < 3; a++) {
      const r = 20000 + (a % 8) * 2500;
      const x = Math.cos(a * 0.7) * r;
      const z = Math.sin(a * 0.7) * r;
      if (regionAt(x, 400, z)) continue;
      expect(zoneOf({ x, y: 400, z }, rules)).toBe('void');
      found += 1;
    }
    expect(found).toBe(3);
    expect(REGIONS.length).toBeGreaterThan(1);
  });
});

describe('a place out there', () => {
  // (today's points: the hand-made places, and three out between the regions)
  const points = () => {
    const got = PLACES.slice(0, 12).map((p) => ({ x: p.at[0], y: p.at[1], z: p.at[2] }));
    for (let a = 0, found = 0; a < 64 && found < 3; a++) {
      const r = 20000 + (a % 8) * 2500;
      const x = Math.cos(a * 0.7) * r;
      const z = Math.sin(a * 0.7) * r;
      if (regionAt(x, 400, z)) continue;
      got.push({ x, y: 400, z });
      found += 1;
    }
    return got;
  };

  it('knows today’s places and void just as before when no system holds them', () => {
    const pts = points();
    expect(pts.length).toBe(15);
    for (const s of pts) expect(zoneOf(s, { regionAt, systemAt: () => null }), `${s.x},${s.z}`).toBe(zoneOf(s, { regionAt }));
  });

  it('calls a point a generated system holds a place, though no region does', () => {
    const s = { x: 120000, y: 3000, z: 40000 };
    expect(regionAt(s.x, s.y, s.z)).toBeFalsy();
    expect(zoneOf(s, { regionAt })).toBe('void');
    const asked = [];
    const systemAt = (x, y, z) => (asked.push([x, y, z]), { id: 'E:1,0:3' });
    expect(zoneOf(s, { regionAt, systemAt })).toBe('place');
    expect(asked).toEqual([[s.x, s.y, s.z]]);
    // (a ship with no height is on the disc)
    expect(zoneOf({ x: s.x, z: s.z }, { regionAt, systemAt: (x, y) => (y === 0 ? {} : null) })).toBe('place');
  });
});

const NEW = ['waylay', 'stranded', 'battle', 'derelict', 'wormhole', 'cometpass', 'stormfront', 'bloom', 'trader', 'migration', 'tidal', 'treasure', 'smuggler', 'salvage', 'calibration'];
const OUT_THERE = ['flare', 'meteors', 'leviathan', 'minefield', 'escort', 'eclipse', 'rift', 'convoy', 'bounty'];
const everywhere = { sun: true, near: ['open', 'jump', 'station', 'derelict', 'blackhole', 'merchant', 'police', 'nebula'] };

describe('every event, everywhere', () => {
  it('registers all thirty-two kinds of encounter', () => {
    expect(Object.keys(EVENTS).length).toBe(32);
    for (const id of [...OUT_THERE, ...NEW]) expect(EVENTS[id], id).toBeTruthy();
  });

  it('says of each how big it is, whether it is gentle, whether it holds the director and how long it lasts', () => {
    for (const [id, e] of Object.entries(EVENTS)) {
      for (const k of ['big', 'gentle', 'holds']) expect(typeof e[k], `${id} ${k}`).toBe('boolean');
      expect(e.lasts[0], id).toBeGreaterThan(0);
      expect(e.lasts[1], id).toBeGreaterThanOrEqual(e.lasts[0]);
      if (e.gentle) expect(e.heat, id).toBe(0);
    }
    for (const id of ['hunt', 'destroyer', 'waylay', 'battle', 'stranded', 'derelict', 'smuggler', 'stormfront', 'tidal', 'migration']) expect(EVENTS[id].big, id).toBe(true);
    for (const id of ['convoy', 'comet', 'trader', 'bloom', 'leviathan']) expect(EVENTS[id].gentle, id).toBe(true);
  });

  it('brings none of the new ones to a side alone, so a side picks as it always has', () => {
    for (const side of Object.values(SIDES)) for (const id of NEW) expect(canHave(side, EVENTS[id]), `${side.id} ${id}`).toBe(false);
    for (const side of Object.values(SIDES)) expect(canHave(withWhere(side, { near: [] }), EVENTS.escort)).toBe(canHave(side, EVENTS.escort));
  });

  it('brings each new one where the scene says it may be', () => {
    for (const side of Object.values(SIDES)) for (const id of NEW) expect(canHave(withWhere(side, everywhere), EVENTS[id]), `${side.id} ${id}`).toBe(true);
    expect(canHave(withWhere(SIDES.starwars, { near: ['open', 'merchant'] }), EVENTS.trader)).toBe(false);
  });

  it('schedules lantern jellies only in the open gas, and leaves them there when the pilot flies away', () => {
    const d = createDirector({ rand: () => 0, events: { bloom: EVENTS.bloom, comet: EVENTS.comet } });
    const sideAt = (...near) => withWhere(SIDES.starwars, { near });
    expect(d.allows('bloom', { side: sideAt('open') })).toBe(false);
    expect(d.allows('bloom', { side: sideAt('nebula') })).toBe(false);
    expect(d.foretell(sideAt('open', 'nebula')).id).toBe('bloom');
    expect(d.update(PACE.first[1], { side: sideAt('open') })).toBe('comet');
    expect(d.update(PACE.gap[1], { side: sideAt('open', 'nebula') })).toBe('bloom');
  });

  it('never starts a big one while a big one is going', () => {
    const got = run(createDirector({ rand: seeded(13) }), 6000, { side: withWhere(SIDES.starwars, everywhere), big: true, zone: 'void' });
    expect(got.length).toBeGreaterThan(40);
    for (const { e } of got) expect(EVENTS[e].big, e).toBe(false);
  });

  it('tilts toward what a system is dangerous for, and a bloom toward a nebula', () => {
    expect(tiltOf('stormfront', { hazard: 'storm' })).toBe(3);
    expect(tiltOf('stranded', { hazard: 'pirates' })).toBe(2);
    expect(tiltOf('smuggler', { hazard: 'pirates' })).toBe(1.5);
    expect(tiltOf('bloom', { near: ['open', 'nebula'] })).toBe(2);
    for (const id of Object.keys(EVENTS)) expect(tiltOf(id), id).toBe(1);
  });

  it('picks by the tilted weights', () => {
    // three equal rows and a rand that always gives 0.55: 0.55 of 3 lands in
    // the second row; tilted, 0.55 of 1 + 1 + 2 lands in the third
    const row = { needs: null, weight: 1, heat: 0, zones: null, big: false, gentle: false, holds: false, lasts: [1, 1] };
    const events = { a: row, b: row, stranded: row };
    const first = (hazard) => run(createDirector({ rand: () => 0.55, events }), 60, { side: SIDES.starwars, hazard })[0].e;
    expect(first(null)).toBe('b');
    expect(first('pirates')).toBe('stranded');
  });

  it('tells what it would allow, as it would choose', () => {
    const d = createDirector({ rand: seeded(3) });
    const side = withWhere(SIDES.starwars, everywhere);
    expect(d.allows('hunt', { side, zone: 'place' })).toBe(true);
    expect(d.allows('hunt', { side, zone: 'place', calm: true })).toBe(true); // (low shields hold nothing off now)
    expect(d.allows('hunt', { side, zone: 'place', big: true })).toBe(false);
    expect(d.allows('wormhole', { side, zone: 'place' })).toBe(false);
    d.noted('waylay');
    expect(run(d, 200, { side, zone: 'void' })[0]?.e).not.toBe('waylay');
  });

  it('takes back a pick the scene couldn’t start, and soon brings something else', () => {
    const d = createDirector({ rand: seeded(9) });
    const side = withWhere(SIDES.starwars, everywhere);
    const [first] = run(d, 60, { side, zone: 'void' }); // (PACE.first is 30 to 50 s, the gap 45 or more: one pick)
    d.refused(first.e);
    const next = run(d, RETRY.after + 0.5, { side, zone: 'void' });
    expect(next).toHaveLength(1);
    expect(next[0].e).not.toBe(first.e);
    const later = run(d, RETRY.bar - RETRY.after - 1, { side, zone: 'void' });
    for (const { e } of later) expect(e).not.toBe(first.e);
  });
});

describe('the arrival’s first minute', () => {
  it('brings something gentle in it, from 100 seeds and every side, and nothing that comes after you', () => {
    for (let seed = 1; seed <= 100; seed++) {
      for (const side of Object.values(SIDES)) {
        for (const zone of ['void', 'place']) {
          const d = createDirector({ rand: seeded(seed) });
          d.arrive();
          const got = run(d, ARRIVAL.gentle, { side: withWhere(side, everywhere), zone });
          expect(got.length, `${seed} ${side.id} ${zone}`).toBeGreaterThan(0);
          for (const { e } of got) expect(EVENTS[e].gentle && !EVENTS[e].big, `${seed} ${e}`).toBe(true);
        }
      }
    }
  });

  it('holds a forced ambush till the minute is out, then brings it', () => {
    const d = createDirector({ rand: seeded(5) });
    d.arrive();
    d.soon('hunt');
    const got = run(d, 90, { side: withWhere(SIDES.starwars, everywhere), zone: 'place' });
    expect(got.find((g) => g.e === 'hunt')?.t).toBeGreaterThanOrEqual(ARRIVAL.gentle);
    expect(d.arriving).toBe(false);
  });
});

describe('what comes another way, and a table of its own', () => {
  it('holds a forced big one while a big one runs, and brings it once that is over', () => {
    const d = createDirector({ rand: seeded(4) });
    const side = withWhere(SIDES.starwars, everywhere);
    d.soon('hunt');
    expect(run(d, 20, { side, zone: 'place', big: true }).map((g) => g.e)).not.toContain('hunt');
    expect(d.update(0.5, { side, zone: 'place' })).toBe('hunt');
  });

  it('counts a noted event as the last, and waits a whole gap after it', () => {
    const d = createDirector({ rand: seeded(6) });
    const side = withWhere(SIDES.starwars, everywhere);
    run(d, 10, { side, zone: 'void' });
    d.noted('waylay');
    const got = run(d, 300, { side, zone: 'void' });
    expect(got[0].t).toBeGreaterThanOrEqual(PACE.gap[0] - 0.5);
    expect(got[0].e).not.toBe('waylay');
  });

  it('reads a row without the new columns (the galaxy’s own) as neither big nor gentle', () => {
    const events = { escort: { needs: null, weight: 1, heat: 0 }, comet: EVENTS.comet };
    const big = run(createDirector({ rand: seeded(8), events }), 3000, { side: SIDES.starwars, big: true }).map((g) => g.e);
    expect(big).toContain('escort');
    const d = createDirector({ rand: seeded(8), events });
    d.arrive();
    for (const { e } of run(d, ARRIVAL.gentle, { side: SIDES.starwars })) expect(e).toBe('comet');
  });
});

describe('the director in a region', () => {
  const count = (got, id) => got.filter((g) => g.e === id).length;
  it('brings what the region makes likelier: comets in the Rime, hunts and bounties in a pirate haven', () => {
    const side = SIDES.starwars;
    const ice = run(createDirector({ rand: seeded(5) }), 20000, { side, zone: 'void', region: { kind: 'ice', danger: 0.2 } });
    const haven = run(createDirector({ rand: seeded(5) }), 20000, { side, zone: 'void', region: { kind: 'haven', danger: 0.6 } });
    expect(count(ice, 'comet')).toBeGreaterThan(count(haven, 'comet') * 2);
    expect(count(haven, 'bounty')).toBeGreaterThan(count(ice, 'bounty') * 1.5);
  });
  it('is as it was with no region', () => {
    const side = SIDES.starwars;
    const a = run(createDirector({ rand: seeded(9) }), 4000, { side });
    const b = run(createDirector({ rand: seeded(9) }), 4000, { side, region: null });
    expect(b).toEqual(a);
  });
});
