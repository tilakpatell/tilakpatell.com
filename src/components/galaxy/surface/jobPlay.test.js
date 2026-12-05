import { describe, expect, it } from 'vitest';
import { createJobs } from './jobPlay';
import { siteOf } from './sites/index';
import { seeded } from '../../../lib/seeded';

const make = (o = {}) => {
  const site = siteOf('tatooine');
  const heard = [];
  const jobs = createJobs({ site, on: true, home: site.land.at, ok: () => true, emit: (e) => heard.push(e), rand: seeded(5), ...o });
  return { site, jobs, heard };
};

describe('the job board the scene keeps', () => {
  it('makes its first board once, on your feet, and tells the page', () => {
    const { site, jobs, heard } = make();
    jobs.ready(site.land.at);
    jobs.ready(site.land.at);
    expect(heard.length).toBe(1);
    expect(heard[0].type).toBe('jobs');
    expect(heard[0].list.length).toBe(3);
    const first = jobs.list[0];
    expect(heard[0].list[0]).toEqual({ id: first.id, job: first.job, name: first.name, about: first.about, pay: first.pay, far: Math.round(Math.hypot(first.to[0] - site.land.at[0], first.to[1] - site.land.at[1])), toward: expect.stringMatching(/^(north|south|east|west)/) });
    expect(jobs.of(jobs.list[1].id)).toBe(jobs.list[1]);
    expect(jobs.of('nope')).toBeNull();
  });

  it('puts up a new board, of new jobs, once one’s done; nothing for a quest of the world’s own', () => {
    const { site, jobs, heard } = make();
    jobs.ready(site.land.at);
    const was = jobs.list.map((j) => j.id);
    jobs.done({ id: 'kraytcall' }, site.land.at);
    expect(heard.length).toBe(1);
    jobs.done(jobs.list[0], site.land.at);
    expect(heard.length).toBe(2);
    expect(jobs.list.some((j) => was.includes(j.id))).toBe(false);
  });

  it('has nothing where there’s no work', () => {
    const { site, jobs, heard } = make({ on: false });
    jobs.ready(site.land.at);
    expect(heard).toEqual([]);
    expect(jobs.list).toEqual([]);
  });

  it('asks the far ground what it holds round you, and puts one more job up from it', () => {
    const asked = [];
    const { site, jobs, heard } = make({ waysides: (from, reach) => (asked.push([from, reach]), [{ key: '1,1', kind: 'camp', at: [site.land.at[0] + 900, site.land.at[1] + 900], found: false }]) });
    jobs.ready(site.land.at);
    expect(asked).toEqual([[site.land.at, 2400]]);
    expect(heard[0].list.length).toBe(4);
    const far = heard[0].list[3];
    expect(['survey', 'raid']).toContain(far.job);
    expect(far.far).toBeGreaterThan(1200);
    expect(far.toward).toBe('north-west');
  });
});
