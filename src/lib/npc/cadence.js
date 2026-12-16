// How often the cast speaks: whether a line asked for now is said, and which
// of a pool. The comms ask here before a line goes on the queue
// (universe/Comms.jsx), so the barks of a flight and a fight come spaced,
// varied and in their moment, after Valve's rules for barks (Ruskin, GDC
// 2012: a line's own rest, a speaker's rest, one voice at a time, and the
// important line winning).
//
// A line is an exchange as crews.js writes it, [[speaker, text, clip?]…].
// Each ask names its kind (what happened: 'hit', 'boost', 'kill'…) and its
// priority:
//   alert    what the pilot must hear (shields going, shot down, the sun):
//            no spacing, and it cuts in on anything
//   news     something new (a pack's arrival, a world reached, a set piece):
//            a short gap after the last line, and it cuts chatter
//   chatter  a remark on what keeps happening (a hit, a kill, a boost): said
//            only into a quiet that has lasted, never cutting anything, and
//            gone if its moment passes before its turn
// Then, in order, a line is refused when: its kind spoke within the kind's
// own gap; any line began within its priority's spacing; or each exchange of
// its pool holds a line said within its rest (four minutes for chatter,
// doubling every time the same words come back; a line is its speaker and its
// words, whatever exchange or kind it comes in), or begins with a speaker who spoke within SPEAKER_REST
// (chatter only). Of the exchanges left, the one said longest ago wins (one
// never said first), and never the kind's last one when there's another.
//
// Context: a line that names a thing (a planet) is said only when the event
// is about that thing (`about`), else it's left out of its exchange, which
// is said without it, or not at all when nothing's left (`fits`).
//
// createCadence({ now?, spacing?, rest?, speakerRest? }) →
//   { ask({ kind, priority?, pool, gap?, about?, follow? }) → exchange | null,
//     (`follow`: it goes on from the exchange before, an offer after its hello: no spacing)
//     stamp(exchange, priority) → the exchange with its `until`,
//     fresh(stamped) → still in its moment }
// outranks(a, b) → whether an exchange of priority a may replace one of b.

export const PRIORITIES = ['chatter', 'news', 'alert'];
const RANK = { chatter: 0, news: 1, alert: 2 };

export const SPACING = { chatter: 20_000, news: 3_000, alert: 0 }; // ms since any exchange began
export const LINE_REST = 240_000; // ms before the same chatter again, doubling each time
export const REST = { chatter: LINE_REST, news: 60_000, alert: 30_000 };
export const MOST_REST = 30 * 60_000;
export const SPEAKER_REST = 12_000; // ms before chatter from whoever began the last exchange
export const TTL = { chatter: 5_000, news: 15_000, alert: 15_000 }; // ms an exchange may wait for its turn

// Words that name what was met, and the `about`s they fit.
const NAMED = [{ word: /\bplanets?\b/i, about: ['planet'] }];

export function fits(exchange, { about } = {}) {
  if (!exchange?.length) return null;
  if (!about) return exchange;
  const kept = exchange.filter(([, text]) => NAMED.every((n) => !n.word.test(text ?? '') || n.about.includes(about)));
  return kept.length ? kept : null;
}

export function outranks(a, b) {
  if (!b) return true;
  const ra = RANK[a] ?? 0;
  const rb = RANK[b] ?? 0;
  return ra > rb || (ra === rb && ra > 0);
}

const lineKey = (l) => `${l[0]}|${l[1]}`;
const keyOf = (exchange) => exchange.map(lineKey).join('\n');

export function createCadence({ now = () => performance.now(), spacing = {}, rest = {}, speakerRest = SPEAKER_REST } = {}) {
  const space = { ...SPACING, ...spacing };
  const rests = { ...REST, ...rest };
  let lastBegan = -Infinity;
  const kindAt = new Map(); // kind → when it last spoke
  const kindLast = new Map(); // kind → the key of its last exchange
  const lines = new Map(); // a line's key → { at, times }
  const speakers = new Map(); // speaker → when they last began an exchange

  // every line of the exchange past its own rest (a line is its speaker and words)
  function restOf(exchange, priority, t) {
    const base = rests[priority] ?? 0;
    return exchange.every((l) => {
      const said = lines.get(lineKey(l));
      return !said || t - said.at >= Math.min(MOST_REST, base * 2 ** (said.times - 1));
    });
  }
  const lastAt = (exchange) => Math.max(...exchange.map((l) => lines.get(lineKey(l))?.at ?? -Infinity));

  function ask({ kind, priority = 'chatter', pool, gap = 0, about, follow = false } = {}) {
    const t = now();
    if (t - (kindAt.get(kind) ?? -Infinity) < gap) return null;
    if (!follow && t - lastBegan < (space[priority] ?? 0)) return null;
    const options = (pool ?? [])
      .map((e) => fits(e, { about }))
      .filter(Boolean)
      .map((e) => ({ e, key: keyOf(e) }))
      .filter((o) => restOf(o.e, priority, t))
      .filter((o) => priority !== 'chatter' || t - (speakers.get(o.e[0][0]) ?? -Infinity) >= speakerRest);
    if (!options.length) return null;
    const last = kindLast.get(kind);
    const fresh = options.length > 1 ? options.filter((o) => o.key !== last) : options;
    fresh.sort((a, b) => lastAt(a.e) - lastAt(b.e));
    const { e, key } = fresh[0];
    lastBegan = t;
    kindAt.set(kind, t);
    kindLast.set(kind, key);
    for (const l of e) lines.set(lineKey(l), { at: t, times: (lines.get(lineKey(l))?.times ?? 0) + 1 });
    speakers.set(e[0][0], t);
    return e;
  }

  const stamp = (exchange, priority = 'chatter') => ({ exchange, priority, until: now() + (TTL[priority] ?? TTL.chatter) });
  const fresh = (stamped) => now() <= stamped.until;

  return { ask, stamp, fresh };
}
