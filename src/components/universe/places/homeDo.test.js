import { describe, expect, it } from 'vitest';
import { DONE_KEY, EMPTY, KINDS, PRIZE, checkRows, countOf, createHomeDo, happen, listOf, owed, paid, progressOf, readDone, rowsOf } from './homeDo';
import { EARN } from '../economy';
import { STATIONS } from './home';
import { homeInteriorOf, homeThingsOf } from './homePlan';
import { homeCards } from './homeWords';

const ROWS = rowsOf([
  { id: 'breakers', name: 'Bring the core up', where: 'The server room', blurb: 'Throw the three breakers', by: 'use', of: ['a', 'b', 'c'] },
  { id: 'logs', name: 'Read the logs', by: 'read', of: ['help', 'fetch', 'rack'], need: 2, prize: 2 },
  { id: 'shell', name: 'Type at the shell', by: 'win', of: 'shell' },
]);

const memory = (start = {}) => {
  const kept = { ...start };
  return { kept, get: (k, fallback = null) => (k in kept ? JSON.parse(kept[k]) : fallback), set: (k, v) => (kept[k] = JSON.stringify(v)) };
};

describe('a station’s rows', () => {
  it('are made good: one id a row, a list of what does it, how many it needs, its prize', () => {
    expect(ROWS.map((r) => [r.id, r.by, r.of.length, r.need, r.prize])).toEqual([
      ['breakers', 'use', 3, 3, 1],
      ['logs', 'read', 3, 2, 2],
      ['shell', 'win', 1, 1, 1],
    ]);
    expect(Object.isFrozen(ROWS) && Object.isFrozen(ROWS[0]) && Object.isFrozen(ROWS[0].of)).toBe(true);
  });
  it('are refused where they are wrong, each said', () => {
    expect(checkRows(ROWS)).toEqual([]);
    expect(checkRows([{ id: 'x', name: 'X', by: 'dance', of: 'a' }])[0]).toMatch(/by/);
    expect(checkRows([{ id: 'x', name: '', by: 'use', of: 'a' }])[0]).toMatch(/name/);
    expect(checkRows([{ id: 'x', name: 'X', by: 'use', of: [] }])[0]).toMatch(/of/);
    expect(checkRows([{ id: 'x', name: 'X', by: 'use', of: ['a'], need: 2 }])[0]).toMatch(/need/);
    expect(checkRows([{ id: 'x', name: 'X', by: 'use', of: 'a', prize: 0 }])[0]).toMatch(/prize/);
    expect(checkRows([{ id: 'x', name: 'X', by: 'use', of: 'a' }, { id: 'x', name: 'Y', by: 'use', of: 'b' }])[0]).toMatch(/twice/);
    expect(checkRows('no')[0]).toMatch(/list/);
    expect(rowsOf([{ id: 'x', name: 'X', by: 'dance', of: 'a' }, ROWS[2]]).map((r) => r.id)).toEqual(['shell']);
    expect(rowsOf(null)).toEqual([]);
  });
  it('know five ways a thing is done', () => {
    expect(KINDS).toEqual(['read', 'use', 'talk', 'find', 'win']);
  });
});

describe('what happening does', () => {
  it('counts a thing once, and says the row it finished', () => {
    let s = EMPTY;
    let r = happen(s, 'terminal', ROWS, { by: 'use', id: 'a' });
    expect(r.fresh).toBe(true);
    expect(r.done).toEqual([]);
    expect(progressOf(r.state, 'terminal', ROWS[0])).toEqual({ n: 1, need: 3, done: false });
    s = r.state;
    r = happen(s, 'terminal', ROWS, { by: 'use', id: 'a' });
    expect(r.fresh).toBe(false);
    expect(r.state).toBe(s);
    s = happen(s, 'terminal', ROWS, { by: 'use', id: 'b' }).state;
    r = happen(s, 'terminal', ROWS, { by: 'use', id: 'c' });
    expect(r.done.map((x) => x.id)).toEqual(['breakers']);
    expect(r.whole).toBe(false);
    expect(progressOf(r.state, 'terminal', ROWS[0])).toEqual({ n: 3, need: 3, done: true });
  });
  it('needs only as many as the row asks, and stays done', () => {
    let s = happen(EMPTY, 'terminal', ROWS, { by: 'read', id: 'help' }).state;
    const r = happen(s, 'terminal', ROWS, { by: 'read', id: 'rack' });
    expect(r.done.map((x) => x.id)).toEqual(['logs']);
    s = r.state;
    const again = happen(s, 'terminal', ROWS, { by: 'read', id: 'fetch' });
    expect(again.done).toEqual([]);
    expect(progressOf(again.state, 'terminal', ROWS[1])).toEqual({ n: 2, need: 2, done: true });
  });
  it('keeps a station’s apart from another’s, and a kind’s from another’s', () => {
    const s = happen(EMPTY, 'home', ROWS, { by: 'use', id: 'a' }).state;
    expect(progressOf(s, 'terminal', ROWS[0]).n).toBe(0);
    expect(happen(s, 'home', ROWS, { by: 'read', id: 'a' }).fresh).toBe(true);
  });
  it('takes nothing it does not know: a kind, an id, a thing no row asks for', () => {
    expect(happen(EMPTY, 'terminal', ROWS, { by: 'dance', id: 'a' }).fresh).toBe(false);
    expect(happen(EMPTY, 'terminal', ROWS, { by: 'use', id: '' }).fresh).toBe(false);
    expect(happen(EMPTY, 'terminal', ROWS, null).fresh).toBe(false);
    // (kept all the same: a row added later finds it done)
    expect(happen(EMPTY, 'terminal', ROWS, { by: 'use', id: 'lamp' }).fresh).toBe(true);
  });
  it('says when the whole list is done', () => {
    let s = EMPTY;
    for (const id of ['a', 'b', 'c']) s = happen(s, 'terminal', ROWS, { by: 'use', id }).state;
    for (const id of ['help', 'fetch']) s = happen(s, 'terminal', ROWS, { by: 'read', id }).state;
    const r = happen(s, 'terminal', ROWS, { by: 'win', id: 'shell' });
    expect(r.whole).toBe(true);
    expect(countOf(r.state, 'terminal', ROWS)).toEqual({ done: 3, all: 3 });
  });
});

describe('the list', () => {
  it('is the HUD kit’s rows: a name, where, how far along, done, and the next to do', () => {
    const s = happen(EMPTY, 'terminal', ROWS, { by: 'use', id: 'a' }).state;
    const l = listOf(s, 'terminal', ROWS);
    expect(l.next).toBe('breakers');
    expect(l.quests[0]).toEqual({ id: 'breakers', name: 'Bring the core up', where: 'The server room', blurb: 'Throw the three breakers · 1 of 3', done: false, open: true });
    expect(l.quests[2].blurb).toBe('');
    let d = s;
    for (const id of ['b', 'c']) d = happen(d, 'terminal', ROWS, { by: 'use', id }).state;
    expect(listOf(d, 'terminal', ROWS).quests[0].done).toBe(true);
    expect(listOf(d, 'terminal', ROWS).next).toBe('logs');
  });
});

describe('the prize', () => {
  it('is owed for a row done and not paid, and never twice', () => {
    let s = EMPTY;
    for (const id of ['help', 'fetch']) s = happen(s, 'terminal', ROWS, { by: 'read', id }).state;
    expect(owed(s, 'terminal', ROWS)).toEqual([{ id: 'logs', prize: 2 }]);
    s = paid(s, 'terminal', ['logs']);
    expect(owed(s, 'terminal', ROWS)).toEqual([]);
    expect(paid(s, 'terminal', ['logs'])).toBe(s);
  });
  it('is a deed the wallet knows', () => {
    expect(EARN[PRIZE]).toEqual({ credits: expect.any(Number), xp: expect.any(Number) });
  });
});

describe('the save', () => {
  it('is made good from anything', () => {
    expect(readDone(null)).toEqual(EMPTY);
    expect(readDone('x')).toEqual(EMPTY);
    expect(readDone({ v: 1, seen: { terminal: ['use:a', 7, 'use:a', 'nonsense'] }, paid: { terminal: 'no' } })).toEqual({ v: 1, seen: { terminal: ['use:a'] }, paid: {} });
  });
  it('is kept as things happen, read back, and tells who listens', () => {
    const store = memory();
    const rows = { terminal: ROWS };
    const doing = createHomeDo({ store, rowsFor: (id) => rows[id] ?? [] });
    const heard = [];
    const off = doing.on((e) => heard.push(e));
    const here = doing.at('terminal');
    expect(here.happen({ by: 'use', id: 'a' }).fresh).toBe(true);
    expect(here.seen('use', 'a')).toBe(true);
    expect(here.seen('use', 'b')).toBe(false);
    expect(here.done('breakers')).toBe(false);
    here.happen({ by: 'use', id: 'b' });
    here.happen({ by: 'use', id: 'c' });
    expect(here.done('breakers')).toBe(true);
    expect(heard.map((e) => [e.station, e.by, e.id, e.done.map((r) => r.id)])).toEqual([
      ['terminal', 'use', 'a', []],
      ['terminal', 'use', 'b', []],
      ['terminal', 'use', 'c', ['breakers']],
    ]);
    expect(here.count()).toEqual({ done: 1, all: 3 });
    expect(JSON.parse(store.kept[DONE_KEY]).seen.terminal).toEqual(['use:a', 'use:b', 'use:c']);
    // (paid once: settle hands the prize over and marks it; a second asks for nothing)
    expect(doing.settle('terminal')).toBe(1);
    expect(doing.settle('terminal')).toBe(0);
    off();
    here.happen({ by: 'win', id: 'shell' });
    expect(heard).toHaveLength(3);
    // (another visit: the same store, read again)
    const later = createHomeDo({ store, rowsFor: (id) => rows[id] ?? [] });
    expect(later.at('terminal').done('breakers')).toBe(true);
    expect(later.settle('terminal')).toBe(1); // (the shell’s, done after the first settle)
    expect(later.settle('terminal')).toBe(0);
  });
  it('lets a thing be taken back, for a set piece that is thrown both ways', () => {
    const doing = createHomeDo({ store: memory(), rowsFor: () => ROWS });
    const here = doing.at('terminal');
    here.happen({ by: 'use', id: 'lamp' });
    expect(here.seen('use', 'lamp')).toBe(true);
    here.undo({ by: 'use', id: 'lamp' });
    expect(here.seen('use', 'lamp')).toBe(false);
  });
  it('survives a store that will not keep', () => {
    const doing = createHomeDo({ store: { get: () => { throw new Error('no'); }, set: () => { throw new Error('no'); } }, rowsFor: () => ROWS });
    expect(doing.at('terminal').happen({ by: 'use', id: 'a' }).fresh).toBe(true);
  });
});

describe('every home station', () => {
  for (const id of Object.keys(STATIONS)) {
    const things = homeThingsOf(id);
    it(`${id}: its rows are good, and each can be done where it stands`, () => {
      expect(checkRows(things.todo)).toEqual([]);
      const uses = new Set(things.spots.filter((s) => s.kind === 'use').map((s) => s.use));
      const reads = new Set(things.spots.filter((s) => s.kind === 'read').map((s) => s.slot));
      const cards = homeCards(id);
      for (const row of things.todo) {
        // (a thing used is a spot’s or a sheet’s to report: `via` names the spot whose sheet reports it)
        if (row.by === 'use') for (const of of row.of) expect(uses.has(of) || uses.has(row.via), `${row.id}: ${of}`).toBe(true);
        if (row.by === 'win') expect(things.spots.some((s) => s.kind === 'use' && s.sheet), row.id).toBe(true);
        if (row.by === 'read') for (const of of row.of) expect(reads.has(of) && Boolean(cards[of]?.card), `${row.id}: ${of}`).toBe(true);
      }
    });
    it(`${id}: a use spot is in a room, says what E does there, and a board hangs in the lobby where there is a list`, () => {
      const plan = homeInteriorOf(id);
      const rooms = new Map(plan.rooms.map((r) => [r.id, r]));
      const ids = new Set();
      for (const s of things.spots.filter((x) => x.kind === 'use')) {
        const r = rooms.get(s.room);
        expect(r, s.id).toBeTruthy();
        expect(Math.abs(s.x - r.x) < r.w / 2 && Math.abs(s.z - r.z) < r.d / 2, s.id).toBe(true);
        expect(s.verb && s.sign && s.use, s.id).toBeTruthy();
        expect(ids.has(s.id), s.id).toBe(false);
        ids.add(s.id);
      }
      expect(Boolean(things.board)).toBe(things.todo.length > 0);
      if (things.board) expect(things.spots.some((s) => s.kind === 'use' && s.use === 'board' && s.room === 'lobby')).toBe(true);
    });
  }
  it('the Terminal shows it working: three breakers, the shell, the logs', () => {
    const t = homeThingsOf('terminal');
    expect(t.todo.map((r) => r.id)).toEqual(['breakers', 'shell', 'logs']);
    expect(t.spots.filter((s) => s.kind === 'use' && s.use.startsWith('breaker-'))).toHaveLength(3);
    expect(t.spots.find((s) => s.use === 'shell').sheet).toBe('shell');
  });
});
