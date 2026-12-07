import { describe, expect, it } from 'vitest';
import { createJob } from './job';
import { STATION_KINDS, autoplay } from './stations';
import { asOwner, load } from './day';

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

// a cook at work in the kitchen, Papa's way: the order taken as it comes,
// a ticket dragged down to be the main one, each of its dishes started at
// its station and left to its final cook while the next is started, taken
// off when it's done, and each ticket plated in the slot once it's all at
// the pass
function kitchen(job) {
  let cook = null;
  let on = null;
  return (dt) => {
    const p = job.peek();
    if (!p || p.summary) return;
    if (p.line.length) job.act('window');
    const w = job.station;
    if (w) {
      if (w.result) return;
      if (w.st !== on) {
        on = w.st;
        cook = autoplay(w.st, { skill: 1 });
      }
      const c = w.st.controls();
      // (its hands-on part done: off to the next while it cooks, or off the heat when it's done)
      if (w.kind !== 'plating' && c.finish) {
        if (c.value >= w.st.ideal().at) job.act('next');
        else job.act('leave');
        return;
      }
      cook.tick(dt);
      return;
    }
    if (p.station?.empty) {
      job.act('leave');
      return;
    }
    // a final cook done: go and take it off
    for (const kind of STATION_KINDS) {
      const x = job.work(kind);
      if (x && !x.result && x.st.controls().finish && x.st.controls().value >= x.st.ideal().at) {
        job.act(`station:${kind}`);
        job.act('next');
        return;
      }
    }
    // a ticket all at the pass: plate it
    const whole = p.tickets.find((t) => !t.ready && t.items.every((i) => i.cook != null) && t.items.some((i) => !i.drink && i.plate == null));
    if (whole && !job.work('plating')) {
      job.act('station:plating');
      job.act('plate', whole.n);
      return;
    }
    // the main ticket's next dish, at its station; or the next ticket down
    const wanted = Object.entries(p.stations).find(([, s]) => s.phase === 'wanted' && s.ticket === p.main);
    if (wanted && !job.work(wanted[0])) {
      job.act(`station:${wanted[0]}`);
      return;
    }
    const next = p.tickets.find((t) => !t.ready && t.n !== p.main && t.items.some((i) => i.cook == null && i.at !== 'cooking'));
    if (next && !(p.main && Object.values(p.stations).some((s) => s.phase === 'wanted' && s.ticket === p.main))) job.act('main', next.n);
  };
}

describe('a day in the Tiffin House kitchen', () => {
  it('runs a whole day well: orders taken, dishes cooking at once, each plated by its ticket, the guests fed, the day saved', async () => {
    const h = house();
    const job = createJob(h.ctx);
    job.start();
    expect(job.on).toBe(true);
    const dt = 0.1;
    const play = kitchen(job);
    for (let step = 0; step < 40000 && job.on; step++) {
      job.update(dt);
      await flush();
      if (!job.on) break;
      play(dt);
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

  it('keeps more than one dish cooking at once, with the whole menu open', async () => {
    const h = house();
    h.ctx.save.set(asOwner(h.save));
    const job = createJob(h.ctx);
    job.start();
    const play = kitchen(job);
    let most = 0; // (the most dishes cooking at once)
    for (let step = 0; step < 40000 && job.on; step++) {
      job.update(0.1);
      await flush();
      if (!job.on) break;
      play(0.1);
      most = Math.max(most, STATION_KINDS.filter((k) => job.work(k) && k !== 'plating').length);
    }
    expect(job.on).toBe(false);
    expect(job.summary.served).toBe(job.summary.guests);
    expect(most).toBeGreaterThan(1);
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

  it('cooks from the main ticket, keeps each station’s dish while you’re away, and plates it by its ticket', async () => {
    const h = house();
    const job = createJob(h.ctx);
    job.start();
    // (the first guests in, and their orders taken)
    for (let i = 0; i < 2000 && job.peek().tickets.length < 2; i++) {
      job.update(0.1);
      await flush();
      if (job.peek().line.length) job.act('window');
    }
    const [a, b] = job.peek().tickets;
    expect(job.peek().main).toBe(null);
    // nothing's cooked till a ticket's the main one
    const first = a.items.find((i) => !i.drink) ?? a.items[0];
    expect(job.act(`station:${first.station}`)).toBe(false);
    expect(h.said.at(-1)).toMatch(/Drag a ticket down/);
    expect(job.act('main', a.n)).toBe(true);
    expect(job.peek().tickets[0].main).toBe(true);
    expect(job.peek().stations[first.station]).toMatchObject({ phase: 'wanted', id: first.id, ticket: a.n });
    expect(job.act(`station:${first.station}`)).toBe(true);
    expect(h.opened).toBe(first.station);
    // its hands-on part, then walk away: it cooks on, on its own
    const w = job.station;
    const cook = autoplay(w.st, { skill: 1 });
    for (let i = 0; i < 3000 && !w.st.controls().finish; i++) cook.tick(0.05);
    if (first.station !== 'coffee') {
      expect(w.st.controls().finish).toBe(true);
      job.act('leave');
      expect(job.station).toBe(null);
      expect(job.work(first.station)).toBe(w);
      const v = w.st.controls().value;
      for (let i = 0; i < 50; i++) job.update(0.1);
      expect(w.st.controls().value).toBeGreaterThan(v);
      expect(job.peek().stations[first.station].phase).toMatch(/cooking|ready/);
      // back to it when it's done, and off to the tray: it's at the pass
      for (let i = 0; i < 2000 && w.st.controls().value < w.st.ideal().at; i++) job.update(0.05);
      expect(job.peek().stations[first.station].phase).toBe('ready');
      expect(job.act(`station:${first.station}`)).toBe(true);
      expect(job.station).toBe(w);
      job.act('next');
      // (its result held up a moment, then it's gone to the pass and you step away)
      for (let i = 0; i < 20; i++) job.update(0.1);
      expect(job.work(first.station)).toBe(null);
      expect(job.station).toBe(null);
      expect(job.peek().tickets[0].items.find((i) => i.id === first.id).at).toBe('pass');
      // plated at the table once its ticket's in the slot: a dish not yet cooked holds the rest
      expect(job.act('plate', a.n)).toBe(false);
      job.act('station:plating');
      expect(job.peek().station).toMatchObject({ kind: 'plating', empty: true, slot: null });
      expect(job.act('plate', a.n)).toBe(true);
      expect(job.peek().slot).toBe(a.n);
      expect(job.peek().station).toMatchObject({ kind: 'plating', ticket: a.n });
      expect(job.peek().station.steps).toContain('dish');
    }
    expect(b.n).toBeGreaterThan(a.n);
  });

  it('serves a ticket once all of it is plated, with a slip of what was on it', async () => {
    const h = house();
    const job = createJob(h.ctx);
    job.start();
    const play = kitchen(job);
    let slip = null;
    for (let step = 0; step < 20000 && job.on && !slip; step++) {
      job.update(0.1);
      await flush();
      play(0.1);
      slip = job.peek()?.slip ?? null;
    }
    expect(slip).toMatchObject({ n: 1 });
    expect(slip.items.length).toBeGreaterThan(0);
    for (const i of slip.items) {
      expect(typeof i.dish).toBe('string');
      expect(i.score).toBeGreaterThanOrEqual(80);
    }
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
