import { describe, expect, it } from 'vitest';
import { CORE, CRIMES, LOSE_SIGHT, RECOGNISED, REACH, REPORT, RESPONSE, SEARCH, SEARCH_ZONE, STARS, TIERS, bountyTier, createWanted, heardIn } from './wanted';

const memory = (init = {}) => {
  const m = { ...init };
  return { m, get: (k, f = null) => (k in m ? JSON.parse(JSON.stringify(m[k])) : f), set: (k, v) => (m[k] = JSON.parse(JSON.stringify(v))) };
};
const at = (x = 0, y = 0, z = 0) => ({ x, y, z });
const types = (events) => events.map((e) => e.type);
// ticks for `seconds`, seen or not, at a place
const wait = (w, seconds, opts = {}, dt = 0.1) => {
  const out = [];
  for (let t = 0; t < seconds; t += dt) out.push(...w.tick(dt, { at: at(), ...opts }));
  return out;
};

// sectors of the chart: the Core, the one next to it, and one a long way off
const core = { key: 'E:0,0', cube: [0, 0, 0] };
const next = { key: 'E:1,0', cube: [1, 0, 0] };
const far = { key: 'E:9,-4', cube: [9, 0, -4] };
const pocket = { key: 'curve', cube: null };
// a bounty of at least `n`, seen, where the pilot is
const owe = (w, n) => {
  while (w.own < n) w.crime('killCivil', { seen: true, at: at() });
};

describe('wanted', () => {
  it('starts clean, and counts nothing without a side', () => {
    const w = createWanted();
    expect(w.crime('killCivil', { seen: true, at: at() })).toEqual([]);
    w.side('starwars');
    expect(w.stars).toBe(0);
    expect(w.bounty).toBe(0);
    expect(w.phase).toBe('clear');
    expect(w.response()).toBeNull();
  });

  it('puts stars and a bounty on a crime the law sees, at once', () => {
    const w = createWanted();
    w.side('starwars');
    const ev = w.crime('killCivil', { seen: true, at: at(5, 0, 0) });
    expect(types(ev)).toEqual(expect.arrayContaining(['wanted', 'bounty']));
    expect(w.stars).toBe(CRIMES.killCivil.stars);
    expect(w.bounty).toBe(CRIMES.killCivil.bounty);
    expect(w.phase).toBe('pursuit');
    expect(w.lastSeen).toEqual(at(5, 0, 0));
    expect(w.response()).toBe(RESPONSE[w.stars]);
  });

  it('climbs with every crime, more stars for worse ones, never past five', () => {
    const w = createWanted();
    w.side('rickmorty');
    w.crime('shotLaw', { seen: true, at: at() });
    expect(w.stars).toBe(1);
    for (let i = 0; i < 3; i++) w.crime('killCop', { seen: true, at: at() });
    expect(w.stars).toBe(2); // (a third of a star a cop)
    w.crime('capitalKill', { seen: true, at: at() });
    expect(w.stars).toBe(STARS);
    for (let i = 0; i < 10; i++) w.crime('killCop', { seen: true, at: at() });
    expect(w.stars).toBe(STARS);
  });

  it('counts nothing nobody saw', () => {
    const w = createWanted();
    w.side('starwars');
    expect(w.crime('killCivil', { at: at() })).toEqual([]);
    expect(w.stars).toBe(0);
    expect(w.bounty).toBe(0);
  });

  it('lets a witness report you, unless you silence them or leave them behind first', () => {
    const reported = createWanted();
    reported.side('starwars');
    const a = {};
    const b = {};
    const ev = reported.crime('killCivil', { witnesses: [a, b], at: at() });
    expect(ev).toEqual([expect.objectContaining({ type: 'witness', n: 2 })]);
    expect(reported.stars).toBe(0);
    expect(reported.report.left).toBeCloseTo(REPORT, 6);
    const got = wait(reported, REPORT + 0.2, { witnesses: [a, b] });
    expect(types(got)).toContain('reported');
    expect(reported.stars).toBe(CRIMES.killCivil.stars);
    expect(reported.report).toBeNull();

    const silenced = createWanted();
    silenced.side('starwars');
    silenced.crime('killCivil', { witnesses: [a, b], at: at() });
    wait(silenced, 2, { witnesses: [a, b] });
    const out = wait(silenced, 1, { witnesses: [] }); // (both shot down, or left far behind)
    expect(types(out)).toContain('silenced');
    wait(silenced, REPORT, { witnesses: [] });
    expect(silenced.stars).toBe(0);
    expect(silenced.bounty).toBe(0);
  });

  it('heaps a second crime onto a report already on its way', () => {
    const w = createWanted();
    w.side('starwars');
    const a = {};
    w.crime('killCivil', { witnesses: [a], at: at() });
    w.crime('killCivil', { witnesses: [a], at: at() });
    wait(w, REPORT + 0.2, { witnesses: [a] });
    expect(w.bounty).toBe(CRIMES.killCivil.bounty * 2);
    expect(w.stars).toBe(Math.floor(CRIMES.killCivil.stars + 2 * CRIMES.killCivil.add));
  });

  it('searches where it last saw you once it loses sight of you, and finds you again if it sees you', () => {
    const w = createWanted();
    w.side('starwars');
    w.crime('killCivil', { seen: true, at: at() });
    wait(w, LOSE_SIGHT - 0.3, { seen: false });
    expect(w.phase).toBe('pursuit');
    const out = wait(w, 0.5, { seen: false });
    expect(types(out)).toContain('search');
    expect(w.phase).toBe('search');
    expect(w.searchLeft).toBeGreaterThan(0);
    const back = wait(w, 0.2, { seen: true, at: at(3, 0, 0) });
    expect(types(back)).toContain('resighted');
    expect(w.phase).toBe('pursuit');
    expect(w.lastSeen).toEqual(at(3, 0, 0));
  });

  it('lets the stars go once you have stayed hidden long enough, sooner out of the zone they search, and keeps the bounty', () => {
    const lose = (where) => {
      const w = createWanted();
      w.side('starwars');
      w.crime('killCivil', { seen: true, at: at() });
      let t = 0;
      while (w.stars > 0 && t < 200) {
        w.tick(0.1, { seen: false, at: where });
        t += 0.1;
      }
      return { t, w };
    };
    const near = lose(at(5, 0, 0));
    const far = lose(at(SEARCH_ZONE + 20, 0, 0));
    expect(near.w.stars).toBe(0);
    expect(near.w.phase).toBe('clear');
    expect(near.t).toBeGreaterThan(SEARCH[2] + LOSE_SIGHT - 0.5);
    expect(far.t).toBeLessThan(near.t * 0.75);
    expect(near.w.bounty).toBe(CRIMES.killCivil.bounty); // (the bounty stays)
  });

  it('searches longer on a harder setting', () => {
    const time = (search) => {
      const w = createWanted();
      w.side('starwars');
      w.crime('killCivil', { seen: true, at: at() });
      let t = 0;
      while (w.stars > 0 && t < 300) {
        w.tick(0.1, { seen: false, at: at(), search });
        t += 0.1;
      }
      return t;
    };
    expect(time(1.8)).toBeGreaterThan(time(1) * 1.4);
  });

  it('responds harder with every star', () => {
    expect(RESPONSE[0]).toBeNull();
    for (let s = 2; s <= STARS; s++) {
      const a = RESPONSE[s - 1];
      const b = RESPONSE[s];
      expect(b.every).toBeLessThanOrEqual(a.every);
      expect(b.max).toBeGreaterThanOrEqual(a.max);
      expect(b.skill).toBeGreaterThanOrEqual(a.skill);
      expect(b.units.length).toBeGreaterThanOrEqual(a.units.length);
    }
    expect(RESPONSE[STARS].boss).toBe(true);
    expect(RESPONSE[1].interdict).toBeFalsy();
    expect(RESPONSE[3].interdict).toBe(true);
  });

  it('keeps the bounty per side, across visits, and takes it paid off out of the wallet', () => {
    const storage = memory();
    const w = createWanted({ storage });
    w.side('breakingbad');
    w.crime('killPatrol', { seen: true, at: at() });
    const again = createWanted({ storage });
    again.side('breakingbad');
    expect(again.bounty).toBe(CRIMES.killPatrol.bounty);
    expect(again.stars).toBe(0); // (the chase was that visit's)
    again.side('starwars');
    expect(again.bounty).toBe(0);
    again.side('breakingbad');
    // not enough to cover it
    expect(again.payOff(100)).toEqual([expect.objectContaining({ type: 'short', need: CRIMES.killPatrol.bounty - 100 })]);
    expect(again.payOff()).toEqual([expect.objectContaining({ type: 'short', need: CRIMES.killPatrol.bounty })]);
    expect(again.bounty).toBe(CRIMES.killPatrol.bounty);
    expect(again.payOff(1000)).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'paid', amount: CRIMES.killPatrol.bounty }), expect.objectContaining({ type: 'bounty', bounty: 0 })]));
    expect(again.bounty).toBe(0);
    expect(createWanted({ storage }).bounty).toBe(0); // (no side yet)
    const third = createWanted({ storage });
    third.side('breakingbad');
    expect(third.bounty).toBe(0);
  });

  it('will not take payment while the law is after you', () => {
    const w = createWanted();
    w.side('starwars');
    w.crime('killPatrol', { seen: true, at: at() });
    expect(w.payOff(5000)).toEqual([expect.objectContaining({ type: 'chased' })]);
    expect(w.bounty).toBeGreaterThan(0);
  });

  it('clears the stars when you go down, and the bounty stays', () => {
    const w = createWanted();
    w.side('starwars');
    w.crime('capitalKill', { seen: true, at: at() });
    expect(types(w.clear())).toContain('wanted');
    expect(w.stars).toBe(0);
    expect(w.phase).toBe('clear');
    expect(w.bounty).toBe(CRIMES.capitalKill.bounty);
  });

  it('reads anything broken in storage as nothing', () => {
    const w = createWanted({ storage: memory({ 'tp:universe-wanted': { starwars: { bounty: 'lots' }, rickmorty: { sectors: { 'E:1,0': { bounty: -4, cube: 'x' }, 'E:2,0': null } }, breakingbad: 7 } }) });
    for (const side of ['starwars', 'rickmorty', 'breakingbad']) {
      w.side(side);
      expect(w.bounty).toBe(0);
      expect(w.notices()).toEqual([]);
    }
  });

  it('takes a bounty kept before bounties were a sector’s as the Core’s', () => {
    const w = createWanted({ storage: memory({ 'tp:universe-wanted': { starwars: { bounty: 450 } } }) });
    w.side('starwars');
    expect(w.sectorKey).toBe(CORE.key);
    expect(w.bounty).toBe(450);
    expect(w.notices()).toEqual([expect.objectContaining({ key: CORE.key, bounty: 450, here: true, known: true })]);
    w.sector(far);
    expect(w.bounty).toBe(0);
    expect(w.total).toBe(450);
  });

  it('sorts a bounty into tiers, the top one the Most Wanted', () => {
    expect(bountyTier(0)).toBe(0);
    expect(bountyTier(299)).toBe(0);
    expect(bountyTier(300)).toBe(1);
    expect(bountyTier(1200)).toBe(2);
    expect(bountyTier(3000)).toBe(3);
  });
});

describe('wanted, sector by sector', () => {
  it('puts nothing on you for a fight you did not start: only its crimes count', () => {
    const w = createWanted();
    w.side('starwars');
    for (const what of ['killHunter', 'killPirate', 'capitalHurt', 'helped']) expect(w.crime(what, { seen: true, at: at() })).toEqual([]);
    expect(w.stars).toBe(0);
    expect(w.bounty).toBe(0);
    expect(Object.keys(CRIMES).sort()).toEqual(['busted', 'capitalKill', 'killCivil', 'killCop', 'killPatrol', 'ran', 'shotLaw']);
  });

  it('is the Core’s until the scene says where, and keeps each sector’s bounty its own', () => {
    const storage = memory();
    const w = createWanted({ storage });
    w.side('starwars');
    expect(w.sectorKey).toBe(CORE.key);
    w.crime('shotLaw', { seen: true, at: at() });
    w.clear();
    expect(w.own).toBe(CRIMES.shotLaw.bounty);
    w.sector(far);
    expect(w.sectorKey).toBe(far.key);
    expect(w.bounty).toBe(0); // (nobody out here has heard)
    w.crime('ran', { seen: true, at: at() });
    w.clear();
    expect(w.bounty).toBe(CRIMES.ran.bounty);
    expect(w.total).toBe(CRIMES.shotLaw.bounty + CRIMES.ran.bounty);
    // and both are there next visit
    const again = createWanted({ storage });
    again.side('starwars');
    expect(again.bounty).toBe(CRIMES.shotLaw.bounty);
    again.sector(far);
    expect(again.bounty).toBe(CRIMES.ran.bounty);
    expect(again.notices().map((n) => n.key).sort()).toEqual([core.key, far.key].sort());
  });

  it('leaves the chase behind at the sector’s line, and the bounty posted there', () => {
    const w = createWanted();
    w.side('starwars');
    w.sector(core);
    w.crime('killCivil', { seen: true, at: at() });
    expect(w.stars).toBe(2);
    const out = w.sector(next);
    expect(out).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'escaped', from: core.key, stars: 2, bounty: CRIMES.killCivil.bounty }), expect.objectContaining({ type: 'wanted', stars: 0, was: 2 })]));
    expect(w.stars).toBe(0);
    expect(w.phase).toBe('clear');
    expect(w.bounty).toBe(0);
    expect(w.response()).toBeNull();
    // back in: no stars, but the bounty is waiting
    const back = w.sector(core);
    expect(back).toEqual([expect.objectContaining({ type: 'entered', key: core.key, bounty: CRIMES.killCivil.bounty })]);
    expect(w.stars).toBe(0);
    expect(w.bounty).toBe(CRIMES.killCivil.bounty);
    expect(w.sector(core)).toEqual([]); // (the same sector: nothing to say)
  });

  it('drops a witness’s report at the line: they stayed behind', () => {
    const w = createWanted();
    w.side('starwars');
    w.crime('killCivil', { witnesses: [{}], at: at() });
    expect(types(w.sector(next))).toEqual(['silenced']);
    expect(w.report).toBeNull();
    wait(w, REPORT + 1, { witnesses: [] });
    expect(w.total).toBe(0);
  });

  it('carries a bigger bounty further: next door at the second tier, everywhere at the third', () => {
    expect(REACH).toEqual([0, 0, 1, Infinity]);
    const w = createWanted();
    w.side('starwars');
    owe(w, TIERS[0]);
    w.clear();
    expect(bountyTier(w.own)).toBe(1);
    w.sector(next);
    expect(w.bounty).toBe(0); // (a small bounty is the sector’s own business)
    w.sector(core);
    const said = [];
    while (w.own < TIERS[1]) said.push(...w.crime('killCivil', { seen: true, at: at() }));
    expect(said).toContainEqual({ type: 'notice', reach: 1, tier: 2 });
    w.clear();
    const owed = w.own;
    expect(types(w.sector(next))).toEqual(['entered']);
    expect(w.bounty).toBe(owed); // (heard next door)
    expect(w.own).toBe(0);
    w.sector(far);
    expect(w.bounty).toBe(0); // (not out there)
    w.sector(pocket);
    expect(w.bounty).toBe(0); // (a pocket is next to nothing)
    w.sector(core);
    const more = [];
    while (w.own < TIERS[2]) more.push(...w.crime('killCivil', { seen: true, at: at() }));
    expect(more).toContainEqual({ type: 'notice', reach: Infinity, tier: 3 });
    w.clear();
    for (const where of [far, pocket, next]) {
      w.sector(where);
      expect(w.bounty).toBe(w.total);
    }
    expect(heardIn({ key: 'E:0,0', cube: [0, 0, 0], bounty: TIERS[1] }, { key: 'E:1,1,1', cube: [1, 1, 1] })).toBe(true); // (a corner counts as next door)
    expect(heardIn({ key: 'E:0,0', cube: [0, 0, 0], bounty: TIERS[1] }, { key: 'E:2,0', cube: [2, 0, 0] })).toBe(false);
  });

  it('brings the chase with you where its bounty is heard', () => {
    const w = createWanted();
    w.side('starwars');
    owe(w, TIERS[1]);
    const stars = w.stars;
    expect(stars).toBeGreaterThan(0);
    expect(w.sector(next)).toEqual([expect.objectContaining({ type: 'followed', key: next.key, stars })]);
    expect(w.stars).toBe(stars);
    expect(w.phase).toBe('pursuit');
    // two sectors out is past it
    expect(types(w.sector({ key: 'E:2,0', cube: [2, 0, 0] }))).toContain('escaped');
    expect(w.stars).toBe(0);
  });

  it('knows you by a bounty that is heard here, the stars by how big, and not at all with none', () => {
    const clean = createWanted();
    clean.side('starwars');
    expect(clean.crime('busted', { seen: true, at: at() })).toEqual([]);
    expect(clean.stars).toBe(0);
    for (const [tier, least] of [0, ...TIERS].entries()) {
      const w = createWanted();
      w.side('starwars');
      owe(w, Math.max(least, 1));
      w.clear();
      expect(bountyTier(w.bounty)).toBe(tier);
      const before = w.bounty;
      w.crime('busted', { seen: true, at: at() });
      expect(w.stars).toBe(RECOGNISED[tier]);
      expect(w.bounty).toBe(before); // (being known adds nothing to it)
    }
    // somewhere that hasn't heard, you're nobody
    const away = createWanted();
    away.side('starwars');
    owe(away, 100);
    away.clear();
    away.sector(far);
    expect(away.crime('busted', { seen: true, at: at() })).toEqual([]);
    expect(away.stars).toBe(0);
  });

  it('pays off what is known here, and leaves what is not', () => {
    const w = createWanted();
    w.side('starwars');
    owe(w, TIERS[1]); // (heard next door)
    w.clear();
    const big = w.own;
    w.sector(far);
    w.crime('shotLaw', { seen: true, at: at() });
    w.clear();
    w.sector(next);
    w.crime('ran', { seen: true, at: at() });
    w.clear();
    expect(w.bounty).toBe(big + CRIMES.ran.bounty);
    expect(w.payOff(big + CRIMES.ran.bounty)).toContainEqual({ type: 'paid', amount: big + CRIMES.ran.bounty });
    expect(w.bounty).toBe(0);
    expect(w.total).toBe(CRIMES.shotLaw.bounty); // (the far sector's still stands)
    expect(w.notices()).toEqual([expect.objectContaining({ key: far.key, bounty: CRIMES.shotLaw.bounty, here: false, known: false })]);
  });

  it('takes what it can of the bounty when you are brought down, this sector’s first', () => {
    const storage = memory();
    const w = createWanted({ storage });
    w.side('starwars');
    owe(w, TIERS[1] + 200); // (still heard next door with a hundred off it)
    w.clear();
    const big = w.own;
    w.sector(next);
    w.crime('ran', { seen: true, at: at() });
    w.clear();
    expect(w.settle(0)).toEqual([]);
    expect(w.settle(CRIMES.ran.bounty + 100)).toEqual([{ type: 'fined', amount: CRIMES.ran.bounty + 100, left: big - 100 }]);
    expect(w.own).toBe(0);
    expect(w.total).toBe(big - 100);
    // never more than is owed
    expect(w.settle(1e6)).toEqual([{ type: 'fined', amount: big - 100, left: 0 }]);
    expect(w.total).toBe(0);
    const again = createWanted({ storage });
    again.side('starwars');
    expect(again.total).toBe(0);
  });

  it('lists every bounty on you, the biggest first', () => {
    const w = createWanted();
    w.side('starwars');
    w.crime('shotLaw', { seen: true, at: at() });
    w.clear();
    w.sector(far);
    w.crime('killCivil', { seen: true, at: at() });
    w.clear();
    expect(w.notices()).toEqual([
      { key: far.key, cube: far.cube, bounty: CRIMES.killCivil.bounty, tier: 0, reach: 0, here: true, known: true },
      { key: core.key, cube: core.cube, bounty: CRIMES.shotLaw.bounty, tier: 0, reach: 0, here: false, known: false },
    ]);
    expect(w.state()).toMatchObject({ sector: far.key, own: CRIMES.killCivil.bounty, total: CRIMES.killCivil.bounty + CRIMES.shotLaw.bounty });
  });
});
