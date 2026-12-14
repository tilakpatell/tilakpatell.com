import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { canonicalPlace } from '../places/ids';
import { chartQuery, generatedMarks, mergeMarks, nextAsk } from './generated';
import { moreOf } from './navList';

// The nav map's asks of the scene for the generated places (the handle's
// chart(q): charted/sceneChart.js's rows), and what it keeps of the answers.
// It asks for the view the chart has now (chart/generated.js's chartQuery):
// at once on a real move or when a search begins or ends, and on a quarter
// second's interval, which asks again for the same view only once
// CHARTED.every has gone by (nextAsk). Never on a frame: the scene is asked
// at most once a second while nothing moves.
//
// An answer that isn't one (null while the scene is torn down or lost, or
// one without its rows and known arrays) is let go, the last kept. A new
// answer is kept only when the scene hands back another array or another
// count of places it's still looking for, so the marks, the list and the
// lookup by id are made again only then.
//
// useCharted({ chart, view, ship, search, preview, clock }) → { rows, known,
//   rim, left, torn, marks, more, rowOf, tornOf, previewing }
//   chart: the handle's chart(q), or null with no scene (nothing asked,
//   nothing had); view: useChartView's; ship: where() ship's, the list's
//   nearest first from where it was when the answer came; search: whether
//   the box holds a query (the scene then finds the places you know outside
//   the view too); preview: a sector explicitly opened for browsing;
//   clock() → seconds
//   rows, the places in view; known, every place you know the scene has
//   found; rim, the nearest you know past the range; left, those it's still
//   looking for; torn, the places the Maw has torn up the scene had in view or
//   knows, each with `torn: { back }` (drawn nowhere); marks, the rows' marks
//   and the rim's pinned; more, the list's generated rows, the torn last
//   (navList.js's moreOf); rowOf(id) → a light row, by any spelling of its id,
//   or null; tornOf(id) → a torn place's { back }, or null

const NONE = Object.freeze([]);
const EMPTY = Object.freeze({ rows: NONE, known: NONE, rim: NONE, torn: NONE, left: 0, ship: null, preview: null, previewing: false });
const TICK = 250; // (ms: as NavMap reads where())

export function useCharted({ chart, view, ship = null, search = false, preview = null, clock = () => performance.now() / 1000 }) {
  const [answer, setAnswer] = useState(EMPTY);
  // (read through refs, so the interval asks for the view as it is now, never one it had)
  const chartRef = useRef(chart);
  chartRef.current = chart;
  const viewRef = useRef(view);
  viewRef.current = view;
  const searchRef = useRef(search);
  searchRef.current = search === true;
  const previewRef = useRef(preview);
  previewRef.current = preview;
  const shipRef = useRef(ship);
  shipRef.current = ship;
  const clockRef = useRef(clock);
  clockRef.current = clock;
  const last = useRef(null); // { key, at }: the last ask

  const ask = useCallback(() => {
    const c = chartRef.current;
    if (typeof c !== 'function') return;
    const now = clockRef.current();
    const q = nextAsk(last.current, viewRef.current, now, { search: searchRef.current, preview: previewRef.current });
    if (!q) return;
    last.current = { key: q.key, at: now };
    const a = c(q);
    if (!a || !Array.isArray(a.rows) || !Array.isArray(a.known)) return;
    const rim = Array.isArray(a.rim) ? a.rim : NONE;
    const torn = Array.isArray(a.torn) ? a.torn : NONE;
    const left = Number.isFinite(a.left) ? a.left : 0;
    const preview = q.preview ?? null;
    const previewing = a.previewing === true;
    setAnswer((was) => (was.rows === a.rows && was.known === a.known && was.rim === rim && was.torn === torn && was.left === left && was.preview === preview && was.previewing === previewing ? was : { rows: a.rows, known: a.known, rim, torn, left, ship: shipRef.current, preview, previewing }));
  }, []);

  const query = chartQuery(view, { search: search === true, preview });
  const key = query?.key ?? null;
  useEffect(() => {
    ask();
  }, [chart, key, ask]);
  useEffect(() => {
    if (!chart) return undefined;
    const t = setInterval(ask, TICK);
    return () => clearInterval(t);
  }, [chart, ask]);

  const had = chart ? answer : EMPTY;
  const { rows, known, rim, left } = had;
  const torn = had.torn ?? NONE;
  const marks = useMemo(() => mergeMarks(generatedMarks(rows), generatedMarks(rim, { pinned: true })), [rows, rim]);
  const more = useMemo(() => moreOf(rows, known, had.ship, torn), [rows, known, had.ship, torn]);
  const byId = useMemo(() => {
    const m = new Map();
    for (const list of [rows, known, rim, torn]) for (const r of list) if (r?.id && !m.has(r.id)) m.set(r.id, r);
    return m;
  }, [rows, known, rim, torn]);
  const rowOf = useCallback((id) => {
    const canon = canonicalPlace(id);
    return canon === null ? null : (byId.get(canon) ?? null);
  }, [byId]);
  const tornIds = useMemo(() => new Map(torn.map((r) => [r.id, r.torn])), [torn]);
  const tornOf = useCallback((id) => {
    const canon = canonicalPlace(id);
    return canon === null ? null : (tornIds.get(canon) ?? null);
  }, [tornIds]);
  const previewing = Boolean(chart && query?.preview && (had.preview !== query.preview || had.previewing));
  return { rows, known, rim, left, torn, marks, more, rowOf, tornOf, previewing };
}
