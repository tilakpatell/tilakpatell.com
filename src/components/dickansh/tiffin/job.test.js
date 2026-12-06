import { describe, expect, it } from 'vitest';
import { createJob } from './job';
import { autoplay } from './stations';
import { load } from './day';

// the house round the job, without the house: people who arrive at once,
// a server whose plates land straight away, a save kept in a variable
function house() {
  let save = load(null);
  const said = [];
  const earned = [];
  let opened = null;
  const taken = new Set();
  const ctx = {
    staff: { go: () => Promise.resolve(true), place() {}, hide() {} },
    sfx: { play() {} },
    save: { get: () => save, set: (s) => (save = s) },
    slots: { take: (() => {
      let n = 0;
      return () => `guest${n++ % 12}`;
    })(), free() {} },
    seats: {
      take() {
        for (let i = 0; i < 32; i++) if (!taken.has(i)) return taken.add(i), i;
        return null;
      },
      free: (n) => taken.delete(n),
    },
    seatAt: () => ({ x: 0, z: 0, face: 0 }),
    bring: () => Promise.resolve({ plate: true }),
    clear: () => Promise.resolve(),
    cooks() {},
    decor() {},
    open: (kind) => (opened = kind),
    close: () => (opened = null),
    toast: (t) => said.push(t),
    earn: (id) => earned.push(id),
  };
  return { ctx, said, earned, get save() {
    return save;
  }, get opened() {
    return opened;
  } };
}
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};
const kinds = (job) => [...new Set(job.peek().tickets.flatMap((t) => t.items.filter((i) => i.cook == null).map((i) => i.station)))];

describe('a day in the Tiffin House kitchen', () => {
  it('runs a whole day well: orders taken, every dish cooked and plated, the guests fed, the day saved', async () => {
    const h = house();
    const job = createJob(h.ctx);
    job.start();
    expect(job.on).toBe(true);
    const dt = 0.1;
    for (let step = 0; step < 20000 && job.on; step++) {
      job.update(dt);
      await flush();
      // a perfect cook: every order taken as it comes, every station worked through
      if (!job.station) {
        if (!job.on) break;
        if (job.peek().line.length) job.act('window');
        const todo = job.on ? kinds(job) : [];
        if (todo.length) job.act(`station:${todo[0]}`);
        else if (job.on && job.peek().tickets.some((t) => t.items.some((i) => i.cook != null && i.plate == null && !i.drink))) job.act('station:plating');
        if (job.station) job.cook = autoplay(job.station.st, { skill: 1 });
      } else if (!job.station.result) job.cook.tick(dt);
    }
    expect(job.on).toBe(false);
    const s = job.summary;
    expect(s.walked).toBe(0);
    expect(s.served).toBe(s.guests);
    expect(['S', 'A']).toContain(s.grade);
    expect(h.save.day).toBe(2);
    expect(h.save.points).toBeGreaterThan(0);
    expect(h.earned).toContain('cook');
    expect(h.earned).toContain('dosa');
  });

  it('lets a guest kept waiting walk out, and counts them against the day', async () => {
    const h = house();
    const job = createJob(h.ctx);
    job.start();
    for (let step = 0; step < 40000 && job.on; step++) {
      job.update(0.1);
      await flush();
    }
    expect(job.on).toBe(false);
    expect(job.summary.walked).toBe(job.summary.guests);
    expect(job.summary.grade).toBe('D');
    expect(h.said.some((t) => /walked out/.test(t))).toBe(true);
    expect(h.earned).toEqual(['cook']);
  });

  it('says so when a station has nothing to make, and takes no order from an empty window', () => {
    const h = house();
    const job = createJob(h.ctx);
    job.start();
    expect(job.act('station:tawa')).toBe(false);
    expect(job.act('window')).toBe(false);
    expect(h.opened).toBe(null);
    job.quit();
    expect(job.on).toBe(false);
    expect(h.save.day).toBe(1);
  });
});
