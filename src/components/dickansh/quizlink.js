// The quiz's table between friends: who holds the truth (./quiztable.js),
// what goes round the room and when, and who takes over when the host goes.
// No React and no drawing: ./QuizCard.jsx shows what this holds.
//
// Online, the table is a room of the world's own, `${room}-quiz` on the
// walkable worlds' app (the same as ./party.js's), named from the museum as
// opened (./hall.js roomOf), so only someone with the password finds it; and
// every word in it is sealed with the room's key (lib/voice/mesh.js sealFor),
// so the public relays carry ciphertext. Offline, or alone by choice, there is
// no room at all (`join` null): the same table, held here, nothing sent.
//
// Opening: a hello, then JOIN_MS to hear a table's value; nobody's, and you
// hold a new one (a lobby, you its host). The host steps the value each beat
// and sends it whole on every change and every STATE_MS; the rest send their
// hello every HELLO_MS and their named actions as they're pressed. A host not
// heard from for HOST_QUIET_MS (or gone, by its goodbye) is succeeded by the
// lowest id of those still heard (./quiztable.js successor), the same in every
// browser, who carries on from the last value; if the old host was only
// quiet (a stalled page) and speaks again, the lower id of the two keeps the
// table. A player not heard from for QUIET_MS is dropped by the host. Two tables met: the better (quiztable's
// `better`) is kept, and the other host says hello to it as a player.
//
// createQuizLink({ join, key, room, name, answers, onChange, onSay, ... }) →
//   { self, view() → { s (the value, or null while listening), left (ms of the
//   phase left, here), host (bool), mine (your pick this question, or −1),
//   ready (yours) }, ready(on), answer(pick), start(), again(), say(i),
//   leave(), stats() → { sent, bytes, heard, took } }
// `join(opts, roomId)` the site's way into a room (universe/shared/room.js),
// or null for a table of your own; `key` the room's AES-GCM key (without one,
// no room is joined: a table of your own, nothing sent); `answers()`
// each question's right choice (./quiz.js questionsOf, for the host's
// scoring); onChange() whenever view() would say something new; onSay(id, i)
// a friend's set word (./quiztable.js SAYS). `seal`, `open`, `now`, `every`,
// `stop`, `id` and `seed` are the tests' to replace.

import { openWith, sealFor } from '../../lib/voice/mesh';
import { GRACE_MS, again as againOf, answer as answerOf, better, drop, join as joinOf, readMsg, ready as readyOf, start as startOf, successor, table, takeOver, tick } from './quiztable';

const APP = 'tilakpatel-portfolio-towns';
export const BEAT_MS = 100;
export const JOIN_MS = 2500; // listened for a table before holding one of your own
export const STATE_MS = 1000; // the value sent whole at least this often
export const HELLO_MS = 3000;
export const HOST_QUIET_MS = 8000; // (a page drawing heavily, or a tab put behind another, can be still for seconds)
export const QUIET_MS = 15000;

const hex = (n) => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
const seed32 = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0];

export function createQuizLink({
  join = null,
  key = null,
  room = 'quiz',
  name = 'Friend',
  answers = () => [],
  onChange = () => {},
  onSay = () => {},
  seal = sealFor,
  open = openWith,
  now = Date.now,
  every = setInterval,
  stop = clearInterval,
  id = () => hex(8),
  seed = seed32,
}) {
  // (no key, no room: every word at a table is sealed, and with nothing to seal them with it's a table of one's own)
  const link = join && key ? join({ appId: APP }, `${room}-quiz`) : null;
  const action = link?.makeAction('q');
  const self = link?.selfId ?? 'f'.repeat(16);
  const heard = new Map(); // id → ms, the last word from each
  const seen = new Map(); // `${round}:${q}` → ms, when a question reached this screen
  const stats = { sent: 0, bytes: 0, heard: 0, took: [] };
  let s = null;
  let at = now(); // when the value held was stepped or heard
  let hostHeard = now();
  let sentSeq = -1;
  let sentAt = -Infinity;
  let helloAt = -Infinity;
  let last = now();
  let mine = null; // { round, q, p }: your pick, shown before the host's word comes back
  let myReady = null;
  let left = false;
  let chain = Promise.resolve();
  const listening = now() + (link ? JOIN_MS : 0);

  const isHost = () => Boolean(s && s.host === self);
  const send = (msg) => {
    if (!action || left) return;
    chain = chain
      .then(() => seal(key, msg))
      .then((text) => {
        if (left || typeof text !== 'string') return;
        stats.sent += 1;
        stats.bytes += text.length;
        action.send(text);
      })
      .catch(() => {});
  };
  const hello = () => {
    helloAt = now();
    send({ k: 'hi', n: name });
  };
  // the value held is now `next` (heard or stepped): mark when each question first showed here
  const hold = (next) => {
    s = next;
    at = now();
    if (s.phase === 'ask') {
      const k = `${s.round}:${s.q}`;
      if (!seen.has(k)) seen.set(k, now());
    }
    if (mine && (mine.round !== s.round || mine.q !== s.q)) mine = null;
    if (myReady != null && s.players[self]?.r === myReady) myReady = null;
  };

  const take = (msg, from) => {
    heard.set(from, now());
    stats.heard += 1;
    if (msg.k === 'st') {
      // (the host's beat with nothing changed but the time left: heard, and the clock set by it)
      if (s && from === s.host && msg.s.host === from && msg.s.id === s.id && msg.s.seq === s.seq) {
        hostHeard = now();
        hold({ ...s, left: msg.s.left });
        return;
      }
      // (two hosts of one table: one was thought gone and wasn't, a lid closed and opened. The
      // lower id keeps it, as the hand-over would have chosen: the higher yields at once, and the
      // lower counts on past the other's value, so every friend follows it back)
      if (isHost() && msg.s.id === s.id && msg.s.host === from && from !== self) {
        if (from < self) {
          hostHeard = now();
          hold(msg.s);
          hello();
          onChange();
        } else {
          hold({ ...s, seq: Math.max(s.seq, msg.s.seq) + 1 });
          sentAt = -Infinity;
        }
        return;
      }
      // (a friend of a table with two hosts follows the lower; another host's value is taken
      // only once its own has gone quiet, the hand-over's own rule)
      if (s && msg.s.id === s.id && msg.s.host === from && from !== s.host && !isHost()) {
        if (from > s.host && now() - hostHeard <= HOST_QUIET_MS) return;
        hostHeard = now();
        hold(msg.s);
        if (!s.players[self] || s.players[self].off) hello();
        onChange();
        return;
      }
      if (!better(msg.s, s)) return;
      const was = isHost();
      if (msg.s.host === from) hostHeard = now();
      hold(msg.s);
      // (your table lost to a better one, or you're not on it yet: say hello to its host)
      if ((was && !isHost()) || !s.players[self] || s.players[self].off) hello();
      onChange();
      return;
    }
    if (msg.k === 'sy') {
      onSay(from, msg.i);
      return;
    }
    if (!isHost()) return;
    const before = s;
    if (msg.k === 'hi') {
      s = joinOf(s, from, msg.n);
      sentAt = -Infinity; // (a newcomer hears the value at once, changed or not)
    } else if (msg.k === 'rd') s = readyOf(s, from, msg.on);
    else if (msg.k === 'an') s = answerOf(s, from, msg);
    if (s !== before) onChange();
  };

  if (action) {
    action.onMessage = (data, { peerId }) => {
      if (left || typeof data !== 'string' || peerId === self) return;
      new Promise((done) => done(open(key, data)))
        .then((plain) => {
          const msg = readMsg(plain);
          if (msg && !left) take(msg, peerId);
        })
        .catch(() => {});
    };
    link.onPeerLeave = (peer) => {
      heard.delete(peer);
      if (!s || left) return;
      if (isHost()) {
        const before = s;
        s = drop(s, peer);
        if (s !== before) onChange();
      } else if (peer === s.host) hostHeard = -Infinity; // (succeeded at the next beat)
    };
    hello();
  }

  const beat = () => {
    if (left) return;
    const t = now();
    const dt = t - last;
    last = t;
    if (!s) {
      if (t < listening) return;
      hold(table(self, name, id(), seed()));
      hostHeard = t;
      onChange();
    }
    if (isHost()) {
      // (the quiet are dropped: a closed lid sends no goodbye)
      for (const [pid, p] of Object.entries(s.players)) if (pid !== self && !p.off && t - (heard.get(pid) ?? -Infinity) > QUIET_MS) s = drop(s, pid);
      const before = s;
      s = tick(s, dt, answers());
      if (s !== before) hold(s);
      if (link && (s.seq !== sentSeq || t - sentAt >= STATE_MS)) {
        sentSeq = s.seq;
        sentAt = t;
        send({ k: 'st', s });
      }
      if (s.seq !== before.seq) onChange();
      return;
    }
    if (t - hostHeard > HOST_QUIET_MS) {
      const present = new Set([self, ...[...heard].filter(([, h]) => t - h <= QUIET_MS).map(([pid]) => pid)]);
      if (successor(s, present) === self) {
        hold(takeOver(s, self));
        sentAt = -Infinity;
        hostHeard = t;
        onChange();
        return;
      }
    }
    if (t - helloAt >= HELLO_MS) hello();
  };
  const timer = every(beat, BEAT_MS);

  const asHost = (fn) => {
    if (!isHost()) return false;
    const before = s;
    hold(fn(s));
    if (s !== before) onChange();
    return s !== before;
  };

  return {
    self,
    view() {
      if (!s) return { s: null, left: 0, host: false, mine: -1, ready: false };
      const passed = isHost() ? 0 : now() - at;
      const p = s.players[self];
      return {
        s,
        // (a question's grace is the host's, for answers on their way: the clock shown is the question's)
        left: Math.max(0, s.left - passed - (s.phase === 'ask' ? GRACE_MS : 0)),
        host: isHost(),
        mine: p && p.a >= 0 ? p.a : mine && mine.round === s.round && mine.q === s.q ? mine.p : -1,
        ready: myReady ?? p?.r ?? false,
      };
    },
    ready(on) {
      if (!s || s.phase !== 'lobby') return;
      if (isHost()) asHost((x) => readyOf(x, self, on));
      else {
        myReady = Boolean(on);
        send({ k: 'rd', on: Boolean(on) });
        onChange();
      }
    },
    answer(p) {
      if (!s || s.phase !== 'ask' || this.view().mine >= 0) return;
      const shown = seen.get(`${s.round}:${s.q}`) ?? now();
      const ms = now() - shown;
      stats.took.push(ms);
      mine = { round: s.round, q: s.q, p };
      if (isHost()) asHost((x) => answerOf(x, self, { r: x.round, q: x.q, p, ms }));
      else {
        send({ k: 'an', r: s.round, q: s.q, p, ms });
        onChange();
      }
    },
    start: () => asHost((x) => startOf(x, seed())),
    again: () => asHost((x) => againOf(x)),
    say(i) {
      send({ k: 'sy', i });
      onSay(self, i);
    },
    leave() {
      if (left) return;
      left = true;
      stop(timer);
      link?.leave?.();
    },
    stats: () => ({ ...stats, took: [...stats.took] }),
  };
}
