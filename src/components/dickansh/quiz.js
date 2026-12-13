// “Who knows him best?”: the picture hall's quiz, its questions and its
// points. The rules only: ./quiztable.js holds a game's truth, ./quizlink.js
// carries it between friends, ./QuizCard.jsx shows it.
//
// The questions are made in each browser from the museum it opened (the
// sealed value: ./seal.js) and one seed, so everyone at the table gets the
// same ones and nothing about him crosses the link: only the seed, which
// question it is, and which choice each friend picked.
//
// questionsOf(museum, seed, n) → [{ kind, ask, choices, answer, photo? }]:
//   n questions (fewer if the museum hasn't enough), the same for the same
//   museum and seed. kind: 'line' (a line of the list: which exhibit is it
//   on?), 'plaque' (an exhibit's plaque: which is it?), 'item' (which of
//   these is in the exhibit named by `ask`?), 'wing' (which wing does the
//   exhibit named by `ask` hang in?), 'photo' (which caption is this photo's?
//   `photo` is its index in museum.photos, `ask` its file). `choices` are two
//   to four strings, `answer` the right one's index.
// askOf(question) → the question as a line to read.
// points(right, ms, limit) → what an answer is worth: nought if wrong;
//   right, 1,000 at once falling to 500 at the limit (ms clamped to it), so a
//   slower right answer never scores more than a faster one and every right
//   one scores at least half (proofs/Proofs/Quiz.lean).

export const ASK_MS = 15000; // a question's time
export const QUESTIONS = 8; // a game's
export const TOP = 1000; // a right answer at once
export const FLOOR = 500; // a right answer on the bell
const LONG = 220; // characters of a line or a plaque shown, at most
const CHOICES = 4;

export function points(right, ms, limit = ASK_MS) {
  if (!right) return 0;
  const t = Math.min(limit, Math.max(0, Number.isFinite(ms) ? ms : limit));
  return Math.round(FLOOR + (TOP - FLOOR) * (1 - t / limit));
}

// a seeded generator (mulberry32): the same draws for the same seed in every browser
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const shuffled = (list, r) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const text = (s) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '');
const short = (s) => (s.length > LONG ? `${s.slice(0, LONG - 1).trimEnd()}…` : s);

// the right one and up to three others, all different, shuffled → { choices, answer }
function choose(right, others, r) {
  const seen = new Set([right]);
  const wrong = [];
  for (const o of shuffled(others, r)) {
    if (wrong.length >= CHOICES - 1) break;
    if (!o || seen.has(o)) continue;
    seen.add(o);
    wrong.push(o);
  }
  if (!wrong.length) return null;
  const choices = shuffled([right, ...wrong], r);
  return { choices, answer: choices.indexOf(right) };
}

// every question the museum could ask, by kind: [{ kind, key, make(r) }]
function pools(museum) {
  const exhibits = (Array.isArray(museum?.exhibits) ? museum.exhibits : []).map((ex) => ({
    title: text(ex?.title),
    wing: text(ex?.wing),
    blurb: text(ex?.blurb),
    items: (Array.isArray(ex?.items) ? ex.items : []).map(text).filter(Boolean),
  }));
  const titled = exhibits.filter((ex) => ex.title);
  const titles = titled.map((ex) => ex.title);
  const out = { line: [], plaque: [], item: [], wing: [], photo: [] };
  if (titles.length >= 2) {
    const lines = Array.isArray(museum?.doc?.lines) ? museum.doc.lines : [];
    lines.forEach((line, i) => {
      const t = text(line?.t);
      const ex = exhibits[line?.x];
      // (a line that names its own exhibit gives it away; a link is a video, not a fact)
      if (!ex?.title || line?.link || t.length < 6 || t.toLowerCase().includes(ex.title.toLowerCase())) return;
      out.line.push({ key: `l${i}`, make: (r) => ({ ask: short(t), ...choose(ex.title, titles, r) }) });
    });
    titled.forEach((ex, i) => {
      if (ex.blurb) out.plaque.push({ key: `p${i}`, make: (r) => ({ ask: short(ex.blurb), ...choose(ex.title, titles, r) }) });
      const mine = new Set(ex.items);
      const elsewhere = titled.flatMap((o) => (o === ex ? [] : o.items.filter((it) => !mine.has(it))));
      if (ex.items.length && elsewhere.length) out.item.push({ key: `i${i}`, make: (r) => ({ ask: ex.title, ...choose(ex.items[Math.floor(r() * ex.items.length)], elsewhere, r) }) });
    });
    const wings = [...new Set(titled.map((ex) => ex.wing).filter(Boolean))];
    if (wings.length >= 2) titled.forEach((ex, i) => ex.wing && out.wing.push({ key: `w${i}`, make: (r) => ({ ask: ex.title, ...choose(ex.wing, wings, r) }) }));
  }
  const photos = (Array.isArray(museum?.photos) ? museum.photos : []).map((p) => ({ src: text(p?.src), caption: text(p?.caption) }));
  const captions = [...new Set(photos.map((p) => p.caption).filter(Boolean))];
  if (captions.length >= 2) photos.forEach((p, i) => p.caption && out.photo.push({ key: `f${i}`, make: (r) => ({ ask: p.src, photo: i, ...choose(p.caption, captions, r) }) }));
  return out;
}

export function questionsOf(museum, seed, n = QUESTIONS) {
  const r = rng(seed);
  const all = pools(museum);
  // each kind's questions in a seeded order; then a kind at a time, round and round, so a game is a mix
  const queues = Object.entries(all)
    .map(([kind, list]) => ({ kind, list: shuffled(list, r) }))
    .filter((k) => k.list.length);
  const order = shuffled(queues, r);
  const out = [];
  while (out.length < n && order.some((k) => k.list.length)) {
    for (const k of order) {
      if (out.length >= n) break;
      const next = k.list.shift();
      if (!next) continue;
      const q = next.make(r);
      if (q.choices) out.push({ kind: k.kind, ...q });
    }
  }
  return out;
}

export function askOf(q) {
  if (!q) return '';
  if (q.kind === 'line') return `“${q.ask}”: which exhibit is it on?`;
  if (q.kind === 'plaque') return `Whose plaque is this? “${q.ask}”`;
  if (q.kind === 'item') return `Which of these is in “${q.ask}”?`;
  if (q.kind === 'wing') return `Which wing is “${q.ask}” in?`;
  if (q.kind === 'photo') return 'Which caption is this photo’s?';
  return q.ask;
}
