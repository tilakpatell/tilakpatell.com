import { describe, expect, it } from 'vitest';
import { KINDS as BOARD_KINDS, jobBoard, jobsOn } from '../../galaxy/surface/jobs';
import { STEP_TYPES } from '../../galaxy/surface/quests';
import { standable } from '../../galaxy/surface/sites/validity';
import { seeded } from '../../../lib/seeded';
import { KINDS, PARCELS, RACERS, RM_JOBS, SCRAP, dress } from './jobs';
import { PLANET_SITES, planetSite } from '.';
import { RM_RIDES } from './rides';

// (the galaxy's words a planet's job must never carry)
const GALAXY = /credit|starfighter|speeder|stormtrooper|tusken|bounty|comm\b|the ship\b|droid|imperial|rebel|mercenar/i;
const wordsOf = (j) => [j.name, j.about, j.reward, ...[...(j.intro ?? []), ...(j.done ?? [])].map((l) => l[1]), ...j.steps.map((s) => s.text)].join(' | ');

const okOn = (site) => (p) => standable(site, p) && Math.hypot(p[0] - site.land.at[0], p[1] - site.land.at[1]) < (site.reach ?? 590) - 40;
const boardOn = (id, seed = 7, o = {}) => {
  const site = planetSite(id);
  return jobBoard(site, {
    from: site.land.at,
    ok: okOn(site),
    rand: seeded(seed),
    ...o,
  });
};

describe('the planets’ odd jobs', () => {
  it('offer only the board’s kinds that don’t fight: a delivery, scrap and a timed lap', () => {
    expect(KINDS.every((k) => BOARD_KINDS.includes(k))).toBe(true);
    expect(KINDS).not.toContain('bounty');
    expect(KINDS).not.toContain('patrol');
  });

  it('run laps on the planets’ ground rides, never the glider', () => {
    expect(Object.keys(RACERS)).toContain('rocksled');
    expect(RACERS.birdglider).toBeUndefined();
    for (const [kind, r] of Object.entries(RACERS))
      expect(r, kind).toEqual({
        name: RM_RIDES[kind].name,
        top: RM_RIDES[kind].top,
      });
  });

  it('dress a job in the planets’ words, with its guards and its wreck taken out', () => {
    const job = {
      id: 'job:gazorpazorp:4',
      job: 'salvage',
      name: 'Salvage at a wreck',
      pay: 2,
      props: [{ kind: 'wreck' }],
      steps: [
        {
          type: 'collect',
          item: 'salvage',
          n: 4,
          spots: [[1, 2]],
          at: [1, 2],
          text: 'Pick up',
          spawn: { kind: 'mercenary', n: 2 },
        },
        { type: 'reach', at: [0, 0], r: 14, text: 'Back' },
      ],
    };
    const d = dress(job, { where: null });
    expect(d.props).toBeUndefined();
    expect(d.steps[0].spawn).toBeUndefined();
    expect(d.steps[0].spots).toEqual([[1, 2]]);
    expect(d.pay).toBe(1); // (nobody guards it, so it pays as unguarded)
    expect(d.id).toBe(job.id);
    expect(d.name).toBe('Scrap in the open');
    expect(d.about).toContain('lying out in the open.');
    expect(wordsOf(d)).toContain(SCRAP[4 % SCRAP.length]);
    expect(wordsOf(d)).not.toMatch(GALAXY);
  });

  it('drop a kind the planets don’t offer', () => {
    expect(dress({ id: 'job:x:0', job: 'bounty', steps: [] })).toBeNull();
    expect(dress({ id: 'job:x:0', job: 'patrol', steps: [] })).toBeNull();
  });

  it('pick a parcel by the job’s number', () => {
    const run = (n) =>
      dress(
        {
          id: `job:g:${n}`,
          job: 'courier',
          steps: [
            { type: 'collect', text: '' },
            { type: 'reach', time: 40, text: '' },
          ],
        },
        { where: 'the women’s gate' },
      );
    expect(run(0).about).toContain('A jar of humming jelly');
    expect(run(PARCELS.length).about).toBe(run(0).about);
    expect(run(1).steps[1].text).toBe('Get it to the women’s gate');
    expect(run(1).steps[1].time).toBe(40);
  });
});

describe('the board on a planet', () => {
  it('is on for every planet on the engine, with the planets’ jobs', () => {
    for (const id of Object.keys(PLANET_SITES)) {
      const site = planetSite(id);
      expect(site.jobs, id).toBe(RM_JOBS);
      expect(jobsOn(site, null), id).toBe(true);
    }
  });

  it('makes jobs of the planets’ kinds only, every one a quest the scene can run, in the planets’ words', () => {
    for (const id of Object.keys(PLANET_SITES))
      for (let seed = 1; seed <= 12; seed++) {
        const board = boardOn(id, seed);
        expect(board.length, `${id} ${seed}`).toBeGreaterThan(0);
        for (const j of board) {
          expect(KINDS, j.id).toContain(j.job);
          expect(j.props, j.id).toBeUndefined();
          expect(j.pay, j.id).toBeGreaterThanOrEqual(1);
          expect(j.to, j.id).toBeTruthy();
          expect(wordsOf(j), j.id).not.toMatch(GALAXY);
          for (const st of j.steps) {
            expect(STEP_TYPES, j.id).toContain(st.type);
            expect(st.spawn, j.id).toBeUndefined();
            expect(st.text, j.id).toBeTruthy();
          }
        }
      }
  });

  it('runs a lap on Gazorpazorp’s rock sled', () => {
    const laps = [];
    for (let seed = 1; seed <= 20; seed++) laps.push(...boardOn('gazorpazorp', seed).filter((j) => j.job === 'race'));
    expect(laps.length).toBeGreaterThan(0);
    for (const j of laps) {
      expect(j.steps[0]).toMatchObject({
        type: 'ride',
        kind: 'rocksled',
        text: 'Get on the rock sled',
      });
      expect(j.steps[1].ride).toBe('rocksled');
      expect(j.steps[1].time).toBeGreaterThan(0);
    }
  });

  it('never reaches out to the far ground’s galaxy finds', () => {
    const far = [{ key: 'w1', kind: 'wreck', at: [900, 0], found: false, far: 900 }];
    for (let seed = 1; seed <= 6; seed++) expect(boardOn('gazorpazorp', seed, { waysides: far }).every((j) => KINDS.includes(j.job))).toBe(true);
  });
});
