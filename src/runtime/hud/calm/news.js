// The line of news and its queue (the game UI's design, §7.3 with A26; §3.1). One line at a time, top centre. Four
// kinds from a closed list, each with a weight; a line of nine words at most and a second line under it where it
// helps; four seconds, and a second more for each six words past six; three waiting, more told as a count; the same
// news told again merges with the one up or waiting; in a fight news waits, and what is stale when it ends is dropped.
// A line goes in 150 ms when another waits, else in 400 ms. News that can be acted on carries one cap and one verb.
// Pure: a queue is a frozen value, stepped by the time it is given; every place's toast is this queue.
//
//   KINDS: { arrived, gained, changed, site } → weight (the heavier first)
//   LINE_MAX = 9 words;  WAIT_MAX = 3;  BASE_MS = 4000;  STALE_MS: older than this when a fight ends is dropped
//   item: { kind, words, second?, key?, act?: { cap, verb } }   (key: what merges: the same key is the same news)
//   lifeOf(item) → ms it stands;  outOf(queue) → 150 or 400, the ms its line takes to go
//   queue() → empty;  tell(q, item, now) → q;  step(q, now, { fight }) → q
//   q: { up: { item, from, until } | null, waiting: [{ item, at }], more }   more: how many beyond the three

export const KINDS = Object.freeze({ arrived: 3, changed: 2, gained: 1, site: 0 });
export const LINE_MAX = 9;
export const WAIT_MAX = 3;
export const BASE_MS = 4000;
export const STALE_MS = 15000;
export const OUT_MS = Object.freeze({ next: 150, last: 400 });

const words = (s) => (s ? String(s).trim().split(/\s+/).filter(Boolean).length : 0);

const checked = (item) => {
  if (!(item?.kind in KINDS)) throw new Error(`no news kind ${item?.kind}`);
  if (words(item.words) === 0) throw new Error('news has no words');
  if (words(item.words) > LINE_MAX) throw new Error(`news over ${LINE_MAX} words: ${item.words}`);
  if (item.act && !(item.act.verb && 'cap' in item.act)) throw new Error('news acted on carries one cap and one verb');
  return Object.freeze({ ...item });
};

// four seconds, and a second more for each six words past six (both lines read)
export const lifeOf = (item) => BASE_MS + 1000 * Math.ceil(Math.max(0, words(item.words) + words(item.second) - 6) / 6);

const freeze = (q) => Object.freeze({ up: q.up, waiting: Object.freeze(q.waiting), more: q.more });
export const queue = () => freeze({ up: null, waiting: [], more: 0 });

// the heavier first; of one weight, the older first
const order = (a, b) => KINDS[b.item.kind] - KINDS[a.item.kind] || a.at - b.at;

export function tell(q, raw, now) {
  const item = checked(raw);
  // the same news again merges: the one up takes the newer words and stands its time again; one waiting takes them
  // where it waits
  if (item.key != null && q.up?.item.key === item.key) return freeze({ ...q, up: { item, from: now, until: now + lifeOf(item) } });
  const i = item.key == null ? -1 : q.waiting.findIndex((w) => w.item.key === item.key);
  if (i >= 0) return freeze({ ...q, waiting: q.waiting.map((w, j) => (j === i ? { item, at: w.at } : w)) });
  const waiting = [...q.waiting, { item, at: now }].sort(order);
  // three wait; the lightest beyond them is told as a count
  return freeze({ ...q, waiting: waiting.slice(0, WAIT_MAX), more: q.more + Math.max(0, waiting.length - WAIT_MAX) });
}

export function step(q, now, { fight = false } = {}) {
  // in a fight nothing stands and news waits; what is stale by its end is dropped (dropped as the next calm step comes)
  if (fight) return q.up ? freeze({ ...q, up: null, waiting: [{ item: q.up.item, at: q.up.from }, ...q.waiting].sort(order).slice(0, WAIT_MAX) }) : q;
  let { up, waiting, more } = q;
  waiting = waiting.filter((w) => now - w.at <= STALE_MS);
  if (up && now >= up.until) up = null;
  if (!up && waiting.length) {
    const [next, ...rest] = waiting;
    up = { item: next.item, from: now, until: now + lifeOf(next.item) };
    waiting = rest;
  }
  if (!up && !waiting.length) more = 0;
  if (up === q.up && waiting.length === q.waiting.length && more === q.more) return q;
  return freeze({ up, waiting, more });
}

// a line goes in 150 ms when another waits, else in 400 ms (A26)
export const outOf = (q) => (q.waiting.length ? OUT_MS.next : OUT_MS.last);
