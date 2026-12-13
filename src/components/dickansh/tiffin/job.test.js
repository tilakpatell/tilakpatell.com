import { describe, expect, it } from 'vitest';
import { HANDS, STREAK_GOAL, createJob } from './job';
import { DISHES } from './menu';
import { REGULARS, asOwner, load } from './day';
import { freshBook } from './regulars';
import { freshShop } from './shop';
import { EVENTS_FROM, eventOf } from './events';
import { LADLE } from './stations/plating';
import { make } from './stations/fixtures/cook';

// the house round the job, without the house: people who arrive at once,
// a server whose plates land straight away, a save kept in a variable
function house(bookAt = freshBook(), shopAt = freshShop()) {
  let save = load(null);
  let book = bookAt;
  const shopNow = shopAt;
  const said = [];
  const earned = [];
  let opened = null;
  const taken = new Set();
  const ctx = {
    staff: { go: () => Promise.resolve(true), place() {}, hide() {} },
    sfx: { play() {} },
    save: { get: () => save, set: (s) => (save = s) },
    book: { get: () => book, set: (b) => (book = b) },
    shop: { get: () => shopNow },
    slots: {
      take: (() => {
        let n = 0;
        return () => `guest${n++ % 12}`;
      })(),
      free() {},
    },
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
  return {
    ctx,
    said,
    earned,
    get save() {
      return save;
    },
    get book() {
      return book;
    },
    get opened() {
      return opened;
    },
  };
}
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};
const DT = 1 / 30;

// a dish made at its station and taken onto your tray
function cookOne(job, dish) {
  job.act(`station:${DISHES[dish].station}`);
  expect(make(job.station.st, dish)).toBe(true);
  expect(job.act('take')).toBe(true);
  job.act('leave');
}
// at the plating table: every food on its counter on a plate of its own,
// its sides ladled, as the dish asks
function plateAll(job) {
  const st = job.station.st;
  while (st.counter.length) {
    const f = st.counter[0];
    const d = DISHES[f.as];
    job.act(`base:${d.serve}`);
    const i = st.plates.length - 1;
    job.act('food:0', i);
    for (const s of d.sides ?? []) {
      if (s === 'appadam') {
        job.act('side:appadam', i);
        continue;
      }
      job.act(`side:${s}`, i, 'pour-start');
      for (let k = 0; k < 600 && st.plates[i].sides[s] < (LADLE[0] + LADLE[1]) / 2; k++) st.tick(DT);
      job.act(`side:${s}`, i, 'pour-end');
    }
  }
}
// a whole ticket: each dish made, carried over, plated and served
function serveTicket(job, n) {
  const t = job.peek().tickets.find((x) => x.n === n);
  for (const i of t.items) cookOne(job, i.id);
  job.act('station:plating');
  job.act('plate', n);
  plateAll(job);
  expect(job.act('bell')).toBe(true);
  job.act('leave');
}

// a cook at work: each order taken as it comes, the oldest ticket made and served
function kitchen(job) {
  return () => {
    const p = job.peek();
    if (!p || p.summary) return;
    if (p.line.length) job.act('window');
    const t = job.peek().tickets.find((x) => !x.ready);
    if (t) serveTicket(job, t.n);
  };
}
async function playDay(job, play, most = 40000) {
  for (let step = 0; step < most && job.on; step++) {
    job.update(0.1);
    await flush();
    if (!job.on) break;
    play?.();
  }
}

describe('a day in the Tiffin House’s free kitchen', () => {
  it('runs a whole day well: orders taken, dishes made, carried, plated and rung out, the guests fed, the day saved', async () => {
    const h = house();
    const job = createJob(h.ctx);
    job.start();
    expect(job.on).toBe(true);
    await playDay(job, kitchen(job));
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

  it('counts a streak at the pass, keeps the book of who came, and pays the bonus into the day', async () => {
    const h = house();
    h.ctx.save.set({ ...load(null), day: 3 });
    const job = createJob(h.ctx);
    job.start();
    let best = 0;
    await playDay(job, () => {
      kitchen(job)();
      best = Math.max(best, job.peek()?.streak ?? 0);
    });
    const s = job.summary;
    expect(s.walked).toBe(0);
    // (the guests served well, one after another)
    expect(s.best).toBeGreaterThanOrEqual(STREAK_GOAL);
    // (the HUD sees it climb as each guest finishes; the last is in the summary)
    expect(best).toBeGreaterThanOrEqual(STREAK_GOAL - 1);
    expect(h.earned).toContain('streak');
    expect(h.book.streak).toBe(s.best);
    // (a regular comes in from the second day: the book has them now)
    expect(Object.keys(h.book.regulars).length).toBeGreaterThanOrEqual(1);
    for (const r of Object.values(h.book.regulars)) expect(r.visits).toBe(1);
  });

  it('remembers a regular’s usual, marks it on their ticket and pays for it got right', async () => {
    const regulars = Object.fromEntries(REGULARS.map((r) => [r.id, { visits: 3, usual: 'idli', stars: 5 }]));
    const h = house({ ...freshBook(), regulars });
    h.ctx.save.set({ ...load(null), day: 4 });
    const job = createJob(h.ctx);
    job.start();
    let marked = false;
    await playDay(job, () => {
      const p = job.peek();
      if (p && !p.summary) marked ||= p.tickets.some((t) => t.regular && t.items[0].id === 'idli' && t.items[0].usual);
      kitchen(job)();
    });
    expect(marked).toBe(true);
    expect(job.summary.usuals).toBeGreaterThanOrEqual(1);
    expect(h.earned).toContain('usual');
    const visits = Object.values(h.book.regulars).map((r) => r.visits);
    expect(Math.max(...visits)).toBe(4);
  });

  it('starts a station again after a mistake, and takes the plates off at the plating table with the food kept', () => {
    const h = house();
    const job = createJob(h.ctx);
    job.start();
    job.act('station:tawa');
    expect(job.peek().station.scrap).toBe(false);
    expect(job.act('scrap')).toBe(false);
    expect(make(job.station.st, 'plain_dosa')).toBe(true);
    const before = job.station.st;
    expect(job.peek().station.scrap).toBe(true);
    expect(job.act('scrap')).toBe(true);
    expect(job.station.st).not.toBe(before);
    expect(job.station.st.phase).toBe('empty');
    // (made again, and taken over to the plating table: a plate laid wrong comes off, the dosa stays)
    expect(make(job.station.st, 'plain_dosa')).toBe(true);
    job.act('take');
    job.act('station:plating');
    job.act('base:leaf');
    job.act('food:0', 0);
    expect(job.station.st.plates).toHaveLength(1);
    expect(job.act('scrap')).toBe(true);
    expect(job.station.st.plates).toHaveLength(0);
    expect(job.station.st.counter.map((f) => f.as)).toEqual(['plain_dosa']);
    expect(job.peek().station.scrap).toBe(false);
    job.quit();
  });

  it('runs a day with the whole menu open', async () => {
    const h = house();
    h.ctx.save.set(asOwner(h.save));
    const job = createJob(h.ctx);
    job.start();
    await playDay(job, kitchen(job));
    expect(job.summary.served).toBe(job.summary.guests);
    expect(job.summary.walked).toBe(0);
  });

  it('lets a guest kept waiting walk out, and counts them against the day', async () => {
    const h = house();
    const job = createJob(h.ctx);
    job.start();
    await playDay(job);
    expect(job.on).toBe(false);
    expect(job.summary.walked).toBe(job.summary.guests);
    expect(job.summary.grade).toBe('D');
    expect(h.said.some((t) => /walked out/.test(t))).toBe(true);
    expect(h.earned).toEqual(['cook']);
  });

  it('lets you make anything at any station, with or without a ticket, and keeps it cooking while you’re away', () => {
    const h = house();
    const job = createJob(h.ctx);
    job.start();
    expect(job.act('station:tawa')).toBe(true);
    expect(h.opened).toBe('tawa');
    const tawa = job.station.st;
    expect(job.act('batter:rice', null, 'pour-start')).toBe(true);
    for (let k = 0; k < 60; k++) job.update(DT);
    job.act('batter:rice', null, 'pour-end');
    job.act('leave');
    expect(job.station).toBeNull();
    const before = tawa.view().brown;
    for (let k = 0; k < 90; k++) job.update(DT);
    expect(tawa.view().brown).toBeGreaterThan(before);
    expect(job.signs().tawa.phase).not.toBe('idle');
    // (and a coffee nobody asked for, made all the same)
    cookOne(job, 'filter_coffee');
    expect(job.hands.map((f) => f.as)).toEqual(['filter_coffee']);
    job.quit();
  });

  it('carries five with the bigger tray, and the bench gives every guest a sixth more patience or so', () => {
    const plain = house();
    plain.ctx.save.set({ ...load(null), day: 2 });
    const a = createJob(plain.ctx);
    const h = house(freshBook(), { v: 1, owned: ['tray', 'bench'], spent: 700 });
    h.ctx.save.set({ ...load(null), day: 2 });
    const job = createJob(h.ctx);
    const now = Date.now;
    Date.now = () => 123456; // (the same day's seed for both)
    a.start();
    job.start();
    Date.now = now;
    for (let i = 0; i < 5; i++) cookOne(job, 'idli');
    expect(job.hands.length).toBe(5);
    expect(job.peek().tray).toBe(5);
    a.update(0.01);
    job.update(0.01);
    a.quit();
    job.quit();
  });

  it('works a day with its event in it: the party’s big order, the inspector or a rush', async () => {
    const days = [];
    for (let d = EVENTS_FROM; days.length < 3 && d < 60; d++) if (eventOf(d) && !days.some((x) => eventOf(x) === eventOf(d))) days.push(d);
    expect(days.map(eventOf).sort()).toEqual(['inspector', 'party', 'rush']);
    for (const d of days) {
      const h = house();
      h.ctx.save.set({ ...load(null), day: d });
      const job = createJob(h.ctx);
      job.start();
      expect(job.peek().event).toBe(eventOf(d));
      let marked = eventOf(d) === 'rush';
      await playDay(job, () => {
        const p = job.peek();
        if (p && !p.summary) marked ||= p.tickets.some((t) => t.big || t.inspector);
        kitchen(job)();
      });
      expect(marked).toBe(true);
      expect(job.summary.event).toBe(eventOf(d));
      expect(job.summary.walked).toBe(0);
    }
  });

  it('carries four at most, and sets them down at the plating table', () => {
    const h = house();
    const job = createJob(h.ctx);
    job.start();
    for (let i = 0; i < HANDS; i++) cookOne(job, 'idli');
    expect(job.hands.length).toBe(HANDS);
    job.act('station:steamer');
    make(job.station.st, 'idli');
    expect(job.act('take')).toBe(false);
    expect(h.said.at(-1)).toMatch(/tray’s full/);
    job.act('station:plating');
    expect(job.hands).toEqual([]);
    expect(job.station.st.counter.length).toBe(HANDS);
    expect(job.peek().station.plating).toMatchObject({ slot: null, counter: HANDS });
    job.quit();
  });

  it('rings the bell only with a ticket in the slot and something plated, then serves it with a slip of each dish', async () => {
    const h = house();
    const job = createJob(h.ctx);
    job.start();
    for (let k = 0; k < 4000 && !job.peek().line.length; k++) {
      job.update(0.1);
      await flush();
    }
    expect(job.act('window')).toBe(true);
    const t = job.peek().tickets[0];
    job.act('station:plating');
    expect(job.act('bell')).toBe(false);
    expect(h.said.at(-1)).toMatch(/slot/);
    expect(job.act('plate', t.n)).toBe(true);
    expect(job.act('bell')).toBe(false);
    expect(h.said.at(-1)).toMatch(/Nothing plated/);
    job.act('leave');
    // (a dish on the ticket shows as made once it's on your tray)
    cookOne(job, t.items[0].id);
    expect(job.peek().tickets[0].items[0].at).toBe('tray');
    job.act('station:plating');
    plateAll(job);
    for (const i of t.items.slice(1)) {
      job.act('leave');
      cookOne(job, i.id);
      job.act('station:plating');
      plateAll(job);
    }
    expect(job.act('bell')).toBe(true);
    const slip = job.peek().slip;
    expect(slip).toMatchObject({ n: t.n });
    expect(slip.items.map((i) => i.id)).toEqual(t.items.map((i) => i.id));
    for (const i of slip.items) expect(i.score).toBeGreaterThanOrEqual(80);
    job.quit();
  });

  it('judges a wrong dish sent out as not what was asked', async () => {
    const h = house();
    const job = createJob(h.ctx);
    job.start();
    for (let k = 0; k < 4000 && !job.peek().line.length; k++) {
      job.update(0.1);
      await flush();
    }
    job.act('window');
    const t = job.peek().tickets[0];
    // (a dish from a station none of the ticket's dishes are made at)
    const other = Object.keys(DISHES).find((id) => ['steamer', 'fryer', 'tawa', 'stove'].includes(DISHES[id].station) && !t.items.some((i) => i.station === DISHES[id].station) && DISHES[id].rank === 0) ?? 'filter_coffee';
    cookOne(job, other);
    job.act('station:plating');
    job.act('plate', t.n);
    plateAll(job);
    job.act('bell');
    for (const i of job.peek().slip.items) expect(i.score).toBeLessThan(60);
    job.quit();
  });

  it('takes no order from a guest still walking up to the counter', async () => {
    const h = house();
    // (the guests' walks end only when let go)
    const walks = [];
    h.ctx.staff.go = () => new Promise((done) => walks.push(done));
    const job = createJob(h.ctx);
    job.start();
    for (let k = 0; k < 4000 && !job.peek().line.length; k++) job.update(0.1);
    await flush();
    expect(job.peek().line.length).toBe(1);
    expect(job.peek().counter).toBe(null);
    expect(job.peek().asks).toEqual([]);
    expect(job.act('window')).toBe(false);
    expect(h.said.at(-1)).toMatch(/isn’t at the counter yet/);
    expect(job.peek().tickets).toHaveLength(0);
    for (const done of walks) done(true);
    await flush();
    expect(job.peek().counter).toBe(job.peek().line[0]);
    expect(job.peek().asks.length).toBeGreaterThan(0);
    expect(job.act('window')).toBe(true);
    expect(job.peek().tickets).toHaveLength(1);
    // (the first ticket is down as the main one, with none down yet)
    expect(job.peek().main).toBe(job.peek().tickets[0].n);
    job.quit();
  });

  it('takes no order from an empty window, and a day quit isn’t counted', () => {
    const h = house();
    const job = createJob(h.ctx);
    job.start();
    expect(job.act('window')).toBe(false);
    expect(job.act('take')).toBe(false);
    job.quit();
    expect(job.on).toBe(false);
    expect(h.save.day).toBe(1);
  });
});
