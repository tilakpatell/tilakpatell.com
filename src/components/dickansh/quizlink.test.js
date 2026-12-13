import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASK_MS, QUESTIONS } from './quiz';
import { BEAT_MS, HOST_QUIET_MS, JOIN_MS, QUIET_MS, createQuizLink } from './quizlink';
import { COUNT_MS, GRACE_MS } from './quiztable';

// a room in memory, as the site's is to a page: every word to everyone else in it, a moment later
function hub() {
  const members = new Map(); // id → { action, link }
  const log = [];
  let n = 0;
  let muted = null;
  return {
    log,
    set muted(id) {
      muted = id;
    },
    join(opts, roomId) {
      const selfId = (++n).toString(16).padStart(16, '0');
      const link = {
        selfId,
        roomId,
        onPeerLeave: null,
        makeAction() {
          const action = {
            onMessage: null,
            send(data) {
              if (muted === selfId) return; // (a stalled page: its words go nowhere)
              log.push({ from: selfId, data });
              for (const [id, m] of members) if (id !== selfId) queueMicrotask(() => m.action?.onMessage?.(data, { peerId: selfId }));
            },
          };
          members.get(selfId).action = action;
          return action;
        },
        leave() {
          members.delete(selfId);
          for (const m of members.values()) m.link.onPeerLeave?.(selfId);
        },
      };
      members.set(selfId, { link, action: null });
      return link;
    },
    // gone without a goodbye: the lid closed
    vanish(id) {
      members.delete(id);
    },
  };
}

const ANSWERS = Array.from({ length: QUESTIONS }, (_, i) => i % 4);
// (a stand-in for the room's key and its sealing: lib/voice/mesh.js's own is tested there)
const KEY = { k: 'room key' };
const seal = async (key, value) => (key === KEY ? `sealed:${btoa(JSON.stringify(value))}` : null);
const open = async (key, text) => (key === KEY && text.startsWith('sealed:') ? JSON.parse(atob(text.slice(7))) : null);
const make = (room, name, more = {}) => createQuizLink({ join: room ? (o, r) => room.join(o, r) : null, key: KEY, seal, open, room: 'r', name, answers: () => ANSWERS, ...more });
const run = async (ms) => {
  for (let t = 0; t < ms; t += BEAT_MS) {
    vi.advanceTimersByTime(BEAT_MS);
    // (a word is sealed, sent, delivered and opened in a few promise steps: all of them drained each beat)
    for (let k = 0; k < 12; k++) await Promise.resolve();
  }
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('a table between friends', () => {
  it('the first to open it holds it; the next joins it', async () => {
    const room = hub();
    const a = make(room, 'Asha');
    await run(JOIN_MS + 200);
    expect(a.view().host).toBe(true);
    const b = make(room, 'Bo');
    await run(1500);
    expect(b.view().host).toBe(false);
    expect(b.view().s.host).toBe(a.self);
    expect(Object.keys(a.view().s.players)).toEqual([a.self, b.self]);
    expect(b.view().s.players[b.self].n).toBe('Bo');
  });

  it('plays a game: the same questions, each answer counted, the same board in both', async () => {
    const room = hub();
    const a = make(room, 'Asha');
    await run(JOIN_MS + 200);
    const b = make(room, 'Bo');
    await run(1500);
    b.ready(true);
    await run(300);
    expect(a.view().s.players[b.self].r).toBe(true);
    a.start();
    await run(COUNT_MS + 300);
    expect(b.view().s.phase).toBe('ask');
    expect(b.view().s.seed).toBe(a.view().s.seed);
    b.answer(ANSWERS[0]);
    expect(b.view().mine).toBe(ANSWERS[0]); // (shown at once, before the host's word)
    a.answer((ANSWERS[0] + 1) % 4);
    await run(400);
    expect(a.view().s.phase).toBe('show'); // (both answered: no waiting)
    expect(b.view().s.players[b.self].s).toBeGreaterThanOrEqual(500);
    expect(b.view().s.players[a.self].s).toBe(0);
    // the rest unanswered, to the end
    await run(QUESTIONS * (ASK_MS + GRACE_MS + 5000));
    expect(a.view().s.phase).toBe('end');
    expect(b.view().s.phase).toBe('end');
    expect(b.view().s.players).toEqual(a.view().s.players);
  });

  it('a late joiner hears the value at once and plays from the question they arrive at', async () => {
    const room = hub();
    const a = make(room, 'Asha');
    await run(JOIN_MS + 200);
    a.start();
    await run(COUNT_MS + 2000);
    const c = make(room, 'Cy');
    await run(800);
    expect(c.view().s.phase).toBe('ask');
    expect(c.view().s.players[c.self]).toMatchObject({ s: 0 });
    c.answer(ANSWERS[c.view().s.q]);
    await run(300);
    expect(a.view().s.players[c.self].a).toBe(ANSWERS[a.view().s.q]);
  });

  it('when the host leaves, the lowest id still here takes over and the game goes on', async () => {
    const room = hub();
    const a = make(room, 'Asha');
    await run(JOIN_MS + 200);
    const b = make(room, 'Bo');
    const c = make(room, 'Cy');
    await run(1500);
    a.start();
    await run(COUNT_MS + 1000);
    const q = b.view().s.q;
    a.leave();
    await run(BEAT_MS * 3);
    expect(b.view().host).toBe(true); // (b's id is lower than c's)
    expect(c.view().host).toBe(false);
    await run(500);
    expect(c.view().s.host).toBe(b.self);
    expect(c.view().s.players[a.self].off).toBe(true);
    expect(c.view().s.q).toBe(q);
    c.answer(0);
    b.answer(0);
    await run(500);
    expect(b.view().s.phase).toBe('show');
  });

  it('a host gone quiet (no goodbye) is succeeded too, after a few seconds', async () => {
    const room = hub();
    const a = make(room, 'Asha');
    await run(JOIN_MS + 200);
    const b = make(room, 'Bo');
    await run(1500);
    a.start();
    await run(COUNT_MS + 500);
    room.vanish(a.self);
    a.leave();
    await run(HOST_QUIET_MS + 500);
    expect(b.view().host).toBe(true);
    expect(b.view().s.phase).not.toBe('lobby');
  });

  it('a host only gone quiet, back again, keeps the table: the lower id of the two', async () => {
    const room = hub();
    const a = make(room, 'Asha');
    await run(JOIN_MS + 200);
    const b = make(room, 'Bo');
    const c = make(room, 'Cy');
    await run(1500);
    a.start();
    await run(COUNT_MS + 500);
    // Asha's page stalls: her words go nowhere for a while, and Bo takes over
    room.muted = a.self;
    await run(HOST_QUIET_MS + 600);
    expect(b.view().host).toBe(true);
    // and she speaks again
    room.muted = null;
    await run(1500);
    expect(a.view().host).toBe(true);
    expect(b.view().host).toBe(false);
    expect(c.view().s.host).toBe(a.self);
    expect(b.view().s.host).toBe(a.self);
  });

  it('a friend gone quiet is dropped by the host, kept on the board greyed', async () => {
    const room = hub();
    const a = make(room, 'Asha');
    await run(JOIN_MS + 200);
    const b = make(room, 'Bo');
    await run(1500);
    a.start();
    await run(500);
    room.vanish(b.self);
    b.leave();
    await run(QUIET_MS + 500);
    expect(a.view().s.players[b.self].off).toBe(true);
  });

  it('two tables opened at once become one, nothing lost', async () => {
    const room = hub();
    const a = make(room, 'Asha');
    const b = make(room, 'Bo');
    await run(JOIN_MS + 1500);
    expect(a.view().s.id).toBe(b.view().s.id);
    expect([a.view().host, b.view().host].filter(Boolean)).toHaveLength(1);
    expect(Object.keys(a.view().s.players)).toHaveLength(2);
  });

  it('a set word goes to everyone', async () => {
    const room = hub();
    const said = [];
    const a = make(room, 'Asha', { onSay: (id, i) => said.push(['a', id, i]) });
    make(room, 'Bo', { onSay: (id, i) => said.push(['b', id, i]) });
    await run(JOIN_MS + 500);
    a.say(2);
    await run(200);
    expect(said).toContainEqual(['a', a.self, 2]);
    expect(said).toContainEqual(['b', a.self, 2]);
  });

  it('sends a few words a second, each small', async () => {
    const room = hub();
    const a = make(room, 'Asha');
    await run(JOIN_MS + 200);
    make(room, 'Bo');
    await run(1500);
    a.start();
    room.log.length = 0;
    await run(10000);
    const perSecond = room.log.length / 10;
    expect(perSecond).toBeLessThan(6);
    expect(Math.max(...room.log.map((m) => m.data.length))).toBeLessThan(1600);
  });

  it('takes junk and its own words as nothing', async () => {
    const room = hub();
    const a = make(room, 'Asha');
    await run(JOIN_MS + 200);
    const evil = room.join({}, 'r-quiz');
    const act = evil.makeAction('q');
    act.send('not json');
    act.send(JSON.stringify({ k: 'st', s: { v: 1, nope: true } }));
    act.send(JSON.stringify({ k: 'an', r: 0, q: 0, p: 99, ms: 0 }));
    await run(300);
    expect(Object.keys(a.view().s.players)).toEqual([a.self]);
    expect(a.view().host).toBe(true);
  });
});

describe('a table of your own', () => {
  it('needs no room, sends nothing and plays the same', async () => {
    const solo = make(null, 'Asha');
    await run(BEAT_MS);
    expect(solo.view().host).toBe(true);
    solo.start();
    await run(COUNT_MS + 200);
    solo.answer(ANSWERS[0]);
    await run(200);
    expect(solo.view().s.phase).toBe('show');
    expect(solo.view().s.players[solo.self].s).toBeGreaterThan(900);
    expect(solo.stats().sent).toBe(0);
  });
});

describe('sealed', () => {
  it('seals every word it sends and opens only what the key opens', async () => {
    // (the room's sealing is lib/voice/mesh.js's, tested there: here, that every word goes through it)
    const room = hub();
    const a = make(room, 'Asha');
    await run(JOIN_MS + 200);
    const b = make(room, 'Bo');
    await run(1500);
    expect(b.view().s.host).toBe(a.self);
    expect(Object.keys(a.view().s.players)).toHaveLength(2);
    expect(room.log.length).toBeGreaterThan(2);
    for (const m of room.log) expect(m.data).toMatch(/^sealed:/);
    // a word in the clear, from someone without the key, is nothing
    const evil = room.join({}, 'r-quiz');
    evil.makeAction('q').send(JSON.stringify({ k: 'hi', n: 'Eve' }));
    await run(300);
    expect(Object.keys(a.view().s.players)).toHaveLength(2);
  });

  it('given a room but no key, joins no room and sends nothing: a table of its own', async () => {
    const room = hub();
    const joined = [];
    const lone = createQuizLink({ join: (o, r) => (joined.push(r), room.join(o, r)), key: null, room: 'r', name: 'Asha', answers: () => ANSWERS });
    await run(BEAT_MS * 2);
    expect(joined).toEqual([]);
    expect(lone.view().host).toBe(true);
    lone.start();
    lone.say(0);
    await run(COUNT_MS + 200);
    expect(room.log).toEqual([]);
    expect(lone.stats().sent).toBe(0);
  });
});
