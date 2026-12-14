// The Nostr relays, faked, for the browser checks (online-check.mjs,
// flyto-check.mjs, and the squad check after them): Playwright's
// routeWebSocket answers every wss:// a page opens from here, in Node, so
// two or three browser contexts meet with no network at all, and CI can run
// the checks. RELAY=fake in the environment has a check attach it to each
// context it makes, in place of the public relays (or BRIDGE's way to them).
//
// One relay for each host, as the real ones are (the page's pool opens one
// socket to each of nostr.js's four). Each keeps every socket's listening
// (a REQ, by its id; a CLOSE ends one) and passes every EVENT to each
// listening whose kinds, #x and #g (when it asks by cell) match, on every socket of every context
// attached, the sender's own included, as the real relays do; the sender
// gets an OK. Nothing is kept for later (the site's events are ephemeral),
// and no signature is checked: the pages check what matters themselves.
//
// fakeRelays() → { attach(context) (a promise: awaited before the
// context's first page opens a socket), publish(event) (one from the check
// itself, to every relay: the flight check's extra pilots), contents() (what
// the events sent so far carried, the last 5,000: the party check reads it
// for a line of chat in the clear), firstPass({ from, to, after }) (when the
// relays first passed on an event one context sent to another's sockets, at
// or after `after`, ms, or null: the flight check splits a crossing's room
// leg at the relay, the last 5,000 events kept) }
//
// RELAY_TRACE=<file>: every socket's opening, listening and closing, and each
// event as it came in and which sockets it went on to, one JSON line apiece
// (CI's Multiplayer job keeps the file when a check fails). Kinds and ids
// only, never the words: an event is its id, the sender's key and the
// socket, cut short, and each message in it its kind, whom it's for and, for
// a party's or an alliance's word, which (`t`) and the epoch; a hello, the
// party it names and the epoch. So a word that never reached a page shows
// where it stopped: never sent, sent but not passed on, or passed on.

import { appendFileSync } from 'node:fs';

const short = (v) => (typeof v === 'string' ? v.slice(0, 8) : undefined);
// a message's kind, whom it's for, and which word (never what it says)
const wordOf = ([ns, data, to]) => {
  const out = [ns];
  if (to !== undefined) out.push(short(to));
  if ((ns === 'party' || ns === 'ally') && data && typeof data === 'object') out.push({ t: data.t, e: data.e });
  if (ns === 'hi' && data && typeof data === 'object' && data.pt) out.push({ pt: short(data.pt), pe: data.pe });
  return out;
};
const wordsOf = (content) => {
  try {
    const msgs = JSON.parse(content);
    return Array.isArray(msgs) ? msgs.filter(Array.isArray).map(wordOf) : 'not a list';
  } catch {
    return 'unread';
  }
};

export function fakeRelays({ trace = process.env.RELAY_TRACE } = {}) {
  let made = 0;
  const note = (o) => {
    if (trace) appendFileSync(trace, JSON.stringify({ t: Date.now(), ...o }) + '\n');
  };
  const relays = new Map(); // host → Set of sockets: { subs: Map(id → filter), send(msg) }
  const carried = [];
  const relayOf = (url) => {
    let host = url;
    try {
      host = new URL(url).host;
    } catch {
      /* (not an address: one relay of its own) */
    }
    if (!relays.has(host)) relays.set(host, new Set());
    return relays.get(host);
  };
  const matches = (f, ev) =>
    Boolean(f) &&
    Array.isArray(f.kinds) &&
    f.kinds.includes(ev.kind) &&
    Array.isArray(f['#x']) &&
    Array.isArray(ev.tags) &&
    ev.tags.some((t) => Array.isArray(t) && t[0] === 'x' && f['#x'].includes(t[1])) &&
    // (a single-letter tag is indexed by a real relay, NIP-01: asked by cell, only those cells)
    (!Array.isArray(f['#g']) || ev.tags.some((t) => Array.isArray(t) && t[0] === 'g' && f['#g'].includes(t[1])));
  // (each socket it went on to)
  const pass = (relay, ev) => {
    const to = [];
    for (const s of [...relay])
      for (const [id, f] of s.subs)
        if (matches(f, ev)) {
          s.send(['EVENT', id, ev]);
          to.push(s);
        }
    return to;
  };
  const passes = []; // { t, from: context, to: Set of contexts }: each event a page sent, and whose sockets had it

  return {
    attach(context) {
      return context.routeWebSocket(/^wss:\/\//, (ws) => {
        const relay = relayOf(ws.url());
        const socket = {
          n: ++made,
          context,
          subs: new Map(),
          send(msg) {
            try {
              ws.send(JSON.stringify(msg));
            } catch {
              relay.delete(socket); // (its page is gone)
            }
          },
        };
        relay.add(socket);
        note({ s: socket.n, relay: ws.url(), d: 'open' });
        ws.onMessage((m) => {
          let msg;
          try {
            msg = JSON.parse(typeof m === 'string' ? m : String(m));
          } catch {
            return;
          }
          if (!Array.isArray(msg)) return;
          if (msg[0] === 'REQ' && typeof msg[1] === 'string') {
            socket.subs.set(msg[1], msg[2]);
            note({ s: socket.n, d: 'listen', id: msg[1], g: msg[2]?.['#g'] });
          } else if (msg[0] === 'CLOSE') {
            socket.subs.delete(msg[1]);
            note({ s: socket.n, d: 'stop', id: msg[1] });
          }
          else if (msg[0] === 'EVENT' && msg[1] && typeof msg[1] === 'object') {
            const ev = msg[1];
            if (typeof ev.content === 'string') carried.push(ev.content);
            if (carried.length > 5000) carried.shift();
            socket.send(['OK', typeof ev.id === 'string' ? ev.id : '', true, '']);
            const to = pass(relay, ev);
            passes.push({ t: Date.now(), from: context, to: new Set(to.map((s) => s.context)) });
            if (passes.length > 5000) passes.shift();
            if (trace) note({ s: socket.n, d: 'event', e: short(ev.id), pk: short(ev.pubkey), w: wordsOf(ev.content), to: to.map((s) => s.n) });
          }
        });
        ws.onClose(() => {
          relay.delete(socket);
          note({ s: socket.n, d: 'close' });
        });
      });
    },
    contents: () => [...carried],
    firstPass: ({ from, to, after = 0 }) => passes.find((p) => p.t >= after && p.from === from && p.to.has(to))?.t ?? null,
    publish(ev) {
      for (const relay of relays.values()) pass(relay, ev);
    },
  };
}
