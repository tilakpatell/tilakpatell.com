// The tracker's line (the game UI's design, §10.4). One tracker: the thing in hand is told as a line of news when it
// changes and when you arrive, and again for 6 s once you have stood still for 20 s (once each time you stand). Its
// list is the kit's sheet at a side: nothing new is built for it. Pure.
//
//   STILL_MS = 20000;  AGAIN_MS = 6000
//   trackerNews(thing, { done }) → a news item of news.js (kind `changed`, key `tracker`), or null with nothing in hand
//   again({ stillSince, now }) → { show, until }   stood still 20 s: shown for 6 s from then, then not till you move

export const STILL_MS = 20000;
export const AGAIN_MS = 6000;

export function trackerNews(thing, { done = false } = {}) {
  if (!thing) return null;
  return Object.freeze({ kind: 'changed', key: 'tracker', words: done ? `Done · ${thing}` : thing });
}

export function again({ stillSince = null, now }) {
  if (stillSince == null) return { show: false, until: null };
  const from = stillSince + STILL_MS;
  const until = from + AGAIN_MS;
  return { show: now >= from && now < until, until };
}
