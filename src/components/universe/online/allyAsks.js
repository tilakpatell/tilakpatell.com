// The alliances you've asked for and not yet heard back on, kept apart from
// the pilots' rows (client.js's peers): a row goes when its pilot is swept
// for going quiet (QUIET_MS) and comes back new, and an ask kept on the row
// went with it. Alpha swept a Bravo frozen 50 s, five runs in five: once the
// ask, made then, was never sent (no row to send it from); four times it
// reached Bravo but Alpha's own 'sent' went with the row, so Bravo's yes, a
// yes Alpha never asked for, was turned away (protocol.js's allyStep).
//
// An ask is kept here till it's answered, taken back, or INVITE_MS is up
// (partyTimes.js's: as long as an invite waits); a row made again for its
// pilot reads 'sent' from it, and at each heartbeat it's said again to its
// pilot if they're here, so one who forgot you hears it. Nothing new goes on
// the wire: it's the same ask, and Bravo holding one already ('got') keeps it.
//
// createAllyAsks({ now, ttl, peers, say(id), unanswered(name) }) → { ask(id,
//   name), has(id), clear(id), beat() (the heartbeat's: each ask said again
//   to its pilot here, `say`; one whose time is up let go of, its row's
//   'sent' undone and `unanswered` told), size() }. `peers` is client.js's
//   rows (a pilot's here once named and not blocked).

import { INVITE_MS } from './partyTimes';

export function createAllyAsks({ now, ttl = INVITE_MS, peers = new Map(), say = () => {}, unanswered = () => {} }) {
  const asks = new Map(); // id → { at, name }
  return {
    // (asked again while it waits: the first ask's time stands)
    ask(id, name = null) {
      if (!asks.has(id)) asks.set(id, { at: now(), name });
      else if (name) asks.get(id).name = name;
    },
    has: (id) => asks.has(id),
    clear: (id) => asks.delete(id),
    beat() {
      const t = now();
      for (const [id, a] of [...asks]) {
        const p = peers.get(id);
        if (t - a.at <= ttl) {
          if (p?.name && !p.blocked) say(id);
          continue;
        }
        asks.delete(id);
        if (p?.ally === 'sent') p.ally = 'none';
        unanswered(p?.name ?? a.name);
      }
    },
    size: () => asks.size,
  };
}
