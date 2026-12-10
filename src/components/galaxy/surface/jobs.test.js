import { describe, expect, it } from 'vitest';
import { FAR, FAR_KINDS, KINDS, NEAR, OUT, foesOf, jobBoard, jobsOn, whereOf } from './jobs';
import { STEP_TYPES, feed, start } from './quests';
import { LANDABLE, siteOf } from './sites/index';
import { standable } from './sites/validity';
import { seeded } from '../../../lib/seeded';
import { RIDES } from './rides';

const okOn = (site) => (p) => standable(site, p) && Math.hypot(p[0] - site.land.at[0], p[1] - site.land.at[1]) < (site.reach ?? 590) - 40;
const boardOf = (id, o = {}) => {
  const site = siteOf(id);
  return { site, board: jobBoard(site, { from: site.land.at, ok: okOn(site), rand: seeded(7), ...o }) };
};

describe('free roam’s jobs', () => {
  it('has work on every world you walk on, three jobs of three kinds, each a quest the scene can run', () => {
    for (const id of LANDABLE) {
      const site = siteOf(id);
      if (!jobsOn(site, null)) continue;
      const { board } = boardOf(id);
      expect(board.length, id).toBe(3);
      expect(new Set(board.map((j) => j.job)).size, id).toBe(3);
      for (const j of board) {
        expect(KINDS, id).toContain(j.job);
        expect(j.pay, id).toBeGreaterThanOrEqual(1);
        expect(j.name && j.about, id).toBeTruthy();
        for (const st of j.steps) {
          expect(STEP_TYPES, `${id} ${j.id}`).toContain(st.type);
          for (const sp of [].concat(st.spawn ?? [])) expect(standable(site, sp.at), `${id} ${j.id} spawn`).toBe(true);
        }
      }
    }
  });

  it('has none on a mission, or where there’s no ground', () => {
    expect(jobsOn(siteOf('tatooine'), { id: 'x' })).toBe(false);
    expect(jobsOn(siteOf('bespin'), null)).toBe(false);
  });

  it('gives every board new ids', () => {
    const a = boardOf('tatooine').board.map((j) => j.id);
    const b = boardOf('tatooine', { start: 3 }).board.map((j) => j.id);
    expect(new Set([...a, ...b]).size).toBe(6);
  });

  it('works between NEAR and FAR of you', () => {
    const { site, board } = boardOf('endor');
    for (const j of board)
      for (const st of j.steps) {
        if (st.type !== 'shoot' || !st.at) continue;
        const d = Math.hypot(st.at[0] - site.land.at[0], st.at[1] - site.land.at[1]);
        expect(d).toBeGreaterThanOrEqual(NEAR - 40);
        expect(d).toBeLessThanOrEqual(FAR + 40);
      }
  });

  it('camps a gang and leaves a wreck out on open ground, and sends a parcel or a patrol to a place', () => {
    const { site, board } = boardOf('tatooine', { n: 5 });
    const named = new Set(site.places.map((p) => p.at.map(Math.round).join()));
    const where = (j) => j.steps.find((st) => st.at)?.at.join();
    expect(named.has(where(board.find((j) => j.job === 'bounty')))).toBe(false);
    expect(named.has(where(board.find((j) => j.job === 'salvage')))).toBe(false);
    expect(board.find((j) => j.job === 'bounty').about).toContain('their camp');
    expect(named.has(board.find((j) => j.job === 'courier').steps[1].at.join())).toBe(true);
    expect(named.has(where(board.find((j) => j.job === 'patrol')))).toBe(true);
  });

  it('sends the world’s own gunmen, never its bosses, never your own side', () => {
    const tatooine = siteOf('tatooine');
    const kinds = foesOf(tatooine).map((f) => f.kind);
    expect(kinds).toContain('tusken');
    expect(kinds).toContain('stormtrooper');
    expect(kinds).not.toContain('rancor');
    expect(kinds).not.toContain('greedo');
    // (sworn to the Empire: no bounties on stormtroopers)
    expect(foesOf(tatooine, { side: 'empire', war: 'gcw', owner: 'empire' }).map((f) => f.kind)).not.toContain('stormtrooper');
    // (nobody of the world's own: hired guns)
    expect(foesOf(siteOf('hoth')).map((f) => f.kind)).toEqual(['mercenary']);
    // (the war's holder, where it's your enemy, in the world's own uniform)
    const hoth = foesOf(siteOf('hoth'), { side: 'rebel', war: 'gcw', owner: 'empire' });
    expect(hoth.map((f) => f.kind)).toContain(siteOf('hoth').uniforms?.stormtrooper ?? 'stormtrooper');
  });

  it('races on a world’s speeders only, through a loop back to the start', () => {
    expect(boardOf('hoth', { n: 5 }).board.some((j) => j.job === 'race')).toBe(false);
    const { board } = boardOf('endor', { n: 5 });
    const run = board.find((j) => j.job === 'race');
    expect(run).toBeTruthy();
    const [ride, gates] = run.steps;
    expect(ride.kind).toBe('speederbike');
    expect(gates.ride).toBe('speederbike');
    expect(gates.gates.length).toBe(7);
    expect(gates.time).toBeGreaterThan(10);
  });

  it('plays through: a salvage’s pickups, then home', () => {
    const { site, board } = boardOf('tatooine', { n: 5 });
    const job = board.find((j) => j.job === 'salvage');
    let p = start(job);
    const outs = [];
    for (let i = 0; i < job.steps[0].n; i++) {
      const r = feed(p, job, { type: 'pickup', item: 'salvage' });
      p = r.progress;
      outs.push(...r.out);
    }
    expect(outs.at(-1)).toEqual({ type: 'step', step: 1 });
    const end = feed(p, job, { type: 'at', x: site.land.at[0], z: site.land.at[1] });
    expect(end.out).toEqual([{ type: 'done' }]);
  });

  it('lays a downed ship at a salvage out on open ground, its crates clear of its length', () => {
    const { board } = boardOf('tatooine', { n: 5 });
    const job = board.find((j) => j.job === 'salvage');
    const [ship, smoke] = job.props;
    expect(ship).toMatchObject({ kind: 'downed', at: job.steps[0].at });
    expect(smoke.kind).toBe('wrecksmoke');
    for (const [x, z] of job.steps[0].spots) expect(Math.hypot(x - ship.at[0], z - ship.at[1])).toBeGreaterThan(ship.opts.metres / 2);
    // (at one of the world's places there's no wreck to lay: the place is what's there)
    const mill = { id: 'mill', land: { at: [0, 0] }, places: [{ name: 'The old mill', at: [150, 0] }], quests: [], rides: [] };
    const atMill = [];
    for (let seed = 1; seed < 40; seed++) atMill.push(...jobBoard(mill, { from: [0, 0], ok: ([x, z]) => x === 150 && z === 0, rand: seeded(seed), n: 1 }).filter((j) => j.job === 'salvage'));
    expect(atMill.length).toBeGreaterThan(0);
    for (const j of atMill) expect(j.name).toBe('Salvage at the old mill');
    for (const j of atMill) expect(j.props).toBeUndefined();
  });

  it('gives a courier longer the further it has to go', () => {
    const { board } = boardOf('naboo', { n: 5 });
    const job = board.find((j) => j.job === 'courier');
    const [pick, run] = job.steps;
    const d = Math.hypot(run.at[0] - pick.at[0], run.at[1] - pick.at[1]);
    expect(run.time).toBeGreaterThan(d / 7.4);
  });
  // ── the one more, from further out ──
  const ways = [
    { key: '1,0', kind: 'ruin', at: [1200, 300], found: true, far: 1237 },
    { key: '0,1', kind: 'camp', at: [-200, 1500], found: false, far: 1513 },
    { key: '-1,1', kind: 'wreck', at: [-900, 700], found: true, far: 1140 },
  ];
  const farOf = (seed, waysides = ways, o = {}) => jobBoard(siteOf('lothal'), { from: [0, 0], rand: seeded(seed), waysides, ...o }).filter((j) => FAR_KINDS.includes(j.job));

  it('adds one job from further out where the ground holds a place, and leaves the three as they were', () => {
    const site = siteOf('lothal');
    const three = jobBoard(site, { from: site.land.at, rand: seeded(7) });
    const four = jobBoard(site, { from: site.land.at, rand: seeded(7), waysides: ways });
    expect(four.length).toBe(4);
    expect(four.slice(0, 3)).toEqual(three);
    expect(FAR_KINDS).toContain(four[3].job);
    expect(four[3].id).toBe(`job:${site.id}:3`);
    // (nothing out there, or nothing within OUT, or only what's as near as the board's own: the three alone)
    expect(jobBoard(site, { from: site.land.at, rand: seeded(7), waysides: [] }).length).toBe(3);
    expect(farOf(7, [{ key: '9,9', kind: 'camp', at: [OUT + 500, 0], found: false }])).toEqual([]);
    expect(farOf(7, [{ key: '0,0', kind: 'camp', at: [FAR - 80, 0], found: false }])).toEqual([]);
  });

  it('makes each far job a quest the scene can run, to the place it names, and says how far and which way', () => {
    const seen = new Set();
    for (let seed = 1; seed < 40; seed++)
      for (const j of farOf(seed)) {
        seen.add(j.job);
        for (const st of j.steps) expect(STEP_TYPES, j.job).toContain(st.type);
        expect(j.pay, j.job).toBeGreaterThanOrEqual(2);
        expect(j.about, j.job).toMatch(/\d(\.\d)? km to the (north|south|east|west)/);
        const way = j.job === 'survey' ? ways[1] : j.job === 'raid' ? ways[1] : ways[2];
        expect(j.to, j.job).toEqual(way.at);
        expect(whereOf(j)).toEqual(way.at);
      }
    expect([...seen].sort()).toEqual([...FAR_KINDS].sort());
  });

  it('scouts only what you have not found, raids a camp or an outpost, strips a wreck', () => {
    const found = ways.map((w) => ({ ...w, found: true }));
    for (let seed = 1; seed < 30; seed++) expect(farOf(seed, found).some((j) => j.job === 'survey')).toBe(false);
    for (let seed = 1; seed < 30; seed++) expect(farOf(seed, [ways[0]]).length).toBe(0); // (a ruin found: nothing to do there)
    const ruin = farOf(3, [{ ...ways[0], found: false }]);
    expect(ruin.map((j) => j.job)).toEqual(['survey']);
  });

  it('plays a raid through: out there, then the gang, each kill counted', () => {
    let job = null;
    for (let seed = 1; seed < 40 && !job; seed++) job = farOf(seed).find((j) => j.job === 'raid') ?? null;
    let p = start(job);
    expect(feed(p, job, { type: 'at', x: 0, z: 0 }).out).toEqual([]);
    ({ progress: p } = feed(p, job, { type: 'at', x: ways[1].at[0] + 40, z: ways[1].at[1] }));
    expect(p.step).toBe(1);
    const shoot = job.steps[1];
    expect(shoot.spawn.n).toBe(shoot.n);
    expect(shoot.spawn.tag).toBe(job.id);
    let out = [];
    for (let i = 0; i < shoot.n; i++) ({ progress: p, out } = feed(p, job, { type: 'kill', tag: job.id }));
    expect(out).toEqual([{ type: 'done' }]);
  });

  it('says where every job first sends you, and marks the war’s own', () => {
    for (const id of ['tatooine', 'endor', 'lothal']) for (const j of boardOf(id, { n: 5 }).board) expect(j.to, `${id} ${j.job}`).toEqual(whereOf(j));
    const hoth = siteOf('hoth');
    const sworn = { side: 'rebel', war: 'gcw', owner: 'empire' };
    const jobs = [];
    for (let seed = 1; seed < 12; seed++) jobs.push(...jobBoard(hoth, { from: hoth.land.at, ok: okOn(hoth), rand: seeded(seed), effects: sworn, n: 5 }));
    expect(jobs.some((j) => j.war)).toBe(true);
    for (const j of jobs.filter((x) => x.war)) expect(['bounty', 'patrol', 'raid']).toContain(j.job);
    // (unsworn: nobody's war)
    expect(boardOf('hoth', { n: 5 }).board.some((j) => j.war)).toBe(false);
  });
});

describe('a site’s own work (site.jobs)', () => {
  const far = (site) => [{ key: 'w', kind: 'wreck', at: [site.land.at[0] + 900, site.land.at[1]], found: false }];
  const board = (site, seed = 11) => jobBoard(site, { from: site.land.at, ok: okOn(site), rand: seeded(seed), waysides: far(site) });

  it('leaves every galaxy world’s board as it was: none sets one, and one offering everything is the same board', () => {
    // (pinned from the board before site.jobs was read: Tatooine, seed 11, a wreck 900 m east)
    expect(board(siteOf('tatooine')).map((j) => j.job)).toEqual(['race', 'patrol', 'salvage', 'survey']);
    for (const id of LANDABLE) {
      const site = siteOf(id);
      if (!jobsOn(site, null)) continue;
      expect(site.jobs, id).toBeUndefined();
      expect(board({ ...site, jobs: { kinds: [...KINDS, ...FAR_KINDS] } }), id).toEqual(board(site));
      expect(board({ ...site, jobs: {} }), id).toEqual(board(site));
    }
  });

  it('offers only its kinds, near and far', () => {
    const site = siteOf('tatooine');
    for (let seed = 1; seed <= 10; seed++) {
      const jobs = board({ ...site, jobs: { kinds: ['courier', 'strip'] } }, seed);
      expect(jobs.every((j) => j.job === 'courier' || j.job === 'strip'), String(seed)).toBe(true);
    }
  });

  it('dresses each job in its own words, and leaves out one its dress turns down', () => {
    const site = siteOf('tatooine');
    const seen = [];
    const dress = (job, ctx) => (seen.push(ctx), job.job === 'patrol' ? null : { ...job, name: `Ours: ${job.job}` });
    const jobs = board({ ...site, jobs: { dress } });
    expect(jobs.length).toBe(4);
    expect(jobs.some((j) => j.job === 'patrol')).toBe(false);
    expect(jobs.every((j) => j.name === `Ours: ${j.job}` && j.to)).toBe(true);
    // (the speeder run is told its ride's name; the far job, out on open ground, neither)
    expect(seen.some((c) => c.ride === RIDES.speederbike.name || c.ride === RIDES.landspeeder.name)).toBe(true);
    expect(seen.at(-1)).toEqual({ where: null, ride: null });
  });

  it('runs a speeder run on a ride of its own', () => {
    const site = siteOf('tatooine');
    const own = { ...site, rides: [{ kind: 'sledge', at: [site.land.at[0] + 12, site.land.at[1]] }], jobs: { racers: { sledge: { name: 'the sledge', top: 20 } } } };
    const runs = [];
    for (let seed = 1; seed <= 20; seed++) runs.push(...board(own, seed).filter((j) => j.job === 'race'));
    expect(runs.length).toBeGreaterThan(0);
    for (const j of runs) {
      expect(j.steps[0]).toMatchObject({ type: 'ride', kind: 'sledge' });
      expect(j.about).toContain('the sledge');
    }
  });
});
