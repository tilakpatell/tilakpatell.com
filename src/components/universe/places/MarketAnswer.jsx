import { useLayoutEffect, useState } from 'react';

// What a press in a dock's Market tab did, said where it was pressed
// (MarketTab.jsx): laid over a line of text already there at that place (a
// row's last line under its name, a recipe's, a job's, the cover's or the
// repair's own words, the head; at a stall, its vendor's line), for its few seconds, so nothing moves as it
// comes and goes, nothing scrolls under it, and it lies on no button. Where
// its place has gone (a row sold empty, a chip's family gone), it's said at
// the nearest place still there: the row now where the pressed one was, then
// the station's wants, then the head. One at a time: a newer answer is a new
// `said`. The words are said to a screen reader by the Market tab's own
// hidden status line; this one is for the eye (aria-hidden), and it never
// takes focus.
//
//   <MarketAnswer said root />
//   said: { text, at: [place, …] } | null, the places most wanted first:
//     'vendor', 'row:<good>', 'recipe:<id>', 'job:<id>', 'insure', 'repair', 'wants', 'head'
//   root: a ref to the Market tab's section (position: relative), the answer's frame

const PLACES = {
  vendor: () => '.universe-market-vendor',
  row: (id) => `.universe-market-rows li[data-good="${id}"]`,
  recipe: (id) => `.universe-market-works li[data-recipe="${id}"]`,
  job: (id) => `.universe-market-jobs li[data-job="${id}"], .universe-market-jobs li[data-offer="${id}"]`,
  insure: () => '.universe-market-repair[data-insure]',
  repair: () => '.universe-market-repair[data-repair]',
  wants: () => '.universe-market-wants',
  head: () => '.universe-market-head',
};
// (a place's lines of text, never its buttons: the last of them is the one the answer lies over)
const LINES =
  '.universe-market-story, .universe-market-yours, .universe-market-wanted, .universe-market-makes, .universe-market-recipe-gain, .universe-market-recipe-short, .universe-market-name > span:last-child, .universe-market-recipe-words, :scope > span:first-child';

const meets = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

// the line an answer lies over at a place, or null: the lowest of its lines of text that no button of it meets
function lineAt(place) {
  if (!place) return null;
  const buttons = [...place.querySelectorAll('button')].map((b) => b.getBoundingClientRect());
  const lines = place.matches('.universe-market-head, .universe-market-wants, .universe-market-vendor') ? [place] : [...place.querySelectorAll(LINES)];
  let best = null;
  for (const el of lines) {
    const r = el.getBoundingClientRect();
    if (!r.height || !r.width || buttons.some((b) => meets(b, r))) continue;
    if (!best || r.bottom > best.r.bottom) best = { el, r };
  }
  return best?.r ?? null;
}

export default function MarketAnswer({ said = null, root }) {
  const [box, setBox] = useState(null);
  useLayoutEffect(() => {
    const frame = root?.current;
    if (!said?.text || !frame) return setBox(null);
    const place = () => {
      const f = frame.getBoundingClientRect();
      for (const at of said.at ?? []) {
        const [kind, id] = at.split(/:(.*)/s);
        const sel = PLACES[kind]?.(id);
        const r = sel ? lineAt(frame.querySelector(sel)) : null;
        if (r) return setBox({ left: r.left - f.left, top: r.top - f.top, width: r.width, height: r.height });
      }
      setBox(null);
    };
    place();
    // (placed again as the market's lines move: a row gone, the panel resized)
    const seen = new ResizeObserver(place);
    seen.observe(frame);
    return () => seen.disconnect();
  }, [said, root]);
  if (!said?.text || !box) return null;
  return (
    <p className="universe-market-answer" aria-hidden="true" style={{ left: box.left, top: box.top, width: box.width, height: box.height }}>
      {said.text}
    </p>
  );
}
