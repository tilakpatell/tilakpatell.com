// The list of things to do is a sheet on its key (the stations' journey, J15: comment 7800143205 on #3001): its chip
// says the count ("Things to do 2 of 5", the key) for SAY_MS as you enter a station and when a row is done, then
// rests at the edge as its key alone, so on foot it is not words over the picture. Focused by the keys it says the
// count again (what a Tab lands on is read); with the list open the list says it. Pure: HomeDo.jsx reads it.
//
// chipSays({ now, since, doneAt, open, focused }) → 'count' | 'rest'; times in ms: since (entered), doneAt (the last
//   row done, or none)
// chipSays.until(same) → ms till the chip rests, or null when it already does (for one timer, not a frame loop)

export const SAY_MS = 4000;

const lastSaid = ({ since = 0, doneAt = null }) => Math.max(since, doneAt ?? -Infinity);

export function chipSays({ now, since = 0, doneAt = null, open = false, focused = false }) {
  if (open) return 'rest';
  if (focused) return 'count';
  return now - lastSaid({ since, doneAt }) < SAY_MS ? 'count' : 'rest';
}

chipSays.until = ({ now, since = 0, doneAt = null }) => {
  const left = lastSaid({ since, doneAt }) + SAY_MS - now;
  return left > 0 ? left : null;
};
