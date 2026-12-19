// The legend for a hand (the game UI's design, §4.4; A12, A16): one line at a sheet's foot saying what the hand in use
// can do now. At most four acts, each a cap and a word, Back first; an act the hand has no cap for is left out. By touch
// nothing is drawn: one Back stands at the sheet's head instead. Its last word, “Live”, only while the world goes on.
// Pure; the acts come in with their caps already read for the hand (the hands' table is the menu's piece to read).
//
//   legendFor({ acts: [{ verb, words, cap }], hand, live }) → { acts, live, back: 'legend' | 'head' }

export const LEGEND_MAX = 4;

export function legendFor({ acts = [], hand = 'keys', live = false } = {}) {
  if (hand === 'touch') return { acts: [], live: false, back: 'head' };
  const held = acts.filter((a) => a.cap != null);
  const ordered = [...held.filter((a) => a.verb === 'back'), ...held.filter((a) => a.verb !== 'back')];
  return { acts: ordered.slice(0, LEGEND_MAX), live: Boolean(live), back: 'legend' };
}
