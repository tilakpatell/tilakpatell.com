// What the Tiffin House's HUD (./TiffinHud.jsx) shows in place of words, as
// Papa's games guide a cook: a score as a tier and its stars, a guest's wait
// as a face, and where a ticket's dish is. Pure, and tested. (A station's
// gauge is its own, ./stations/free.js, stood on the station by
// ./stationmeter.js.)
//
// tier(score 0–100) → { word, tone: 'top' | 'good' | 'fair' | 'bad', stars 0–5 }
// mood(wait 0–1) → 'happy' | 'fine' | 'cross' | 'leaving'
// work(ticketItem) → { at: the station it's made at, or 'plating' once it's
//   made (on your tray or anywhere in the kitchen), done: whether it's made }

const TIERS = [
  { at: 95, word: 'Perfect', tone: 'top' },
  { at: 85, word: 'Great', tone: 'good' },
  { at: 70, word: 'Good', tone: 'good' },
  { at: 50, word: 'Okay', tone: 'fair' },
  { at: 0, word: 'Poor', tone: 'bad' },
];
export function tier(score = 0) {
  const s = Math.max(0, Math.min(100, score));
  const t = TIERS.find((x) => s >= x.at);
  return { word: t.word, tone: t.tone, stars: s >= 95 ? 5 : Math.floor(s / 20) };
}

export const mood = (wait = 0) => (wait < 0.35 ? 'happy' : wait < 0.65 ? 'fine' : wait < 0.88 ? 'cross' : 'leaving');

export function work(i) {
  if (i.at === 'tray' || i.at === 'made') return { at: 'plating', done: true };
  return { at: i.station, done: false };
}
