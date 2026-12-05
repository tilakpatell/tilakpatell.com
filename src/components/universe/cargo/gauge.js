// The hold on the flight HUD: how full it is, the last thing taken aboard
// and a word when it's nearly or quite full. Pure: the scene writes what this
// says into the gauge (UniverseMap.jsx's `.universe-cargo`) only when it
// changes.
//
// GAUGE: { near: the share of the room past which it warns, fresh: seconds
//   the last thing taken is named for }
// gaugeOf({ used, room, last, lastAt, now, loose }) → { show, fill (0…1), level: 'ok' | 'near' |
//   'full', count ('7/12'), line (full, said over all; else the last taken, while fresh; else the
//   tractor's pieces or the near warning; else ''), key (a
//   string that changes when anything shown does) }
//   last: { name, n } (the good's name and how many of it came aboard together); loose: pieces
//   drifting near enough to be drawn in (said while there are some and room for them)

import { CARGO } from '../words';

export const GAUGE = Object.freeze({ near: 0.8, fresh: 2.5 });

export function gaugeOf({ used = 0, room = 0, last = null, lastAt = -Infinity, now = 0, loose = 0 } = {}) {
  const cap = Number.isFinite(room) && room > 0 ? Math.floor(room) : 0;
  if (!cap) return { show: false, fill: 0, level: 'ok', count: '', line: '', key: 'none' };
  const n = Math.max(0, Math.min(cap, Math.floor(used) || 0));
  const fill = n / cap;
  const level = n >= cap ? 'full' : fill >= GAUGE.near ? 'near' : 'ok';
  const fresh = last && now - lastAt < GAUGE.fresh;
  let line = '';
  // (full says so over anything else: what came aboard last is in the count)
  if (level === 'full') line = loose > 0 ? CARGO.fullLeft : CARGO.full;
  else if (fresh) line = CARGO.took(last.name, last.n);
  else if (loose > 0) line = CARGO.drawing(loose);
  else if (level === 'near') line = CARGO.near(cap - n);
  const count = `${n}/${cap}`;
  return { show: true, fill, level, count, line, key: `${count}|${level}|${line}` };
}
