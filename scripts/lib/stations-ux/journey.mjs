// A journey through a station, as numbers (scripts/stations-ux-shots.mjs): what a visitor pressed, read and had to
// dismiss, which screens they passed, how long the screen gave them nothing to do, the dead ends and the keys shown
// that do not work. Pure, tested in journey.test.mjs. Every mark takes `at` = { t (the wall's ms), frame (the
// scene's frames drawn) }: in software GL every frame is late, so seconds are the wall's and marked so, and the
// frames are the scene's own count; the inputs and screens are exact either way.
//
//   journey(name, at) → { state(id, at), input(key, at), read(what, at), dismiss(what, at), idle(on, at),
//                         deadEnd(state, why), lie(state, { shown, works }), end(at) → the record }
//   summarise(record) → { name, inputs, keys, reads, dismissals, states, secs, frames, idleSecs, idleFrames,
//                         deadEnds, lies }
//   GLOSSARY: the words that name where a ship is taken in, a family a word; namesOf(texts) → { [id]: texts using it }
//   promptKey(runs) → { key, first }: the key a prompt shows (its first key cap), and whether it comes first
//     (docs/health/RULES.md, UI rule 7: the key first in a prompt); runs: [{ kbd, text }] in the prompt's order

export function journey(name, at) {
  const r = { name, start: at, end: null, marks: [], deadEnds: [], lies: [] };
  const mark = (kind, what, when) => r.marks.push({ kind, what, ...when });
  return {
    state: (id, when) => mark('state', id, when),
    input: (key, when) => mark('input', key, when),
    read: (what, when) => mark('read', what, when),
    dismiss: (what, when) => mark('dismiss', what, when),
    idle: (on, when) => mark(on ? 'idle-on' : 'idle-off', null, when),
    deadEnd: (state, why) => r.deadEnds.push({ state, why }),
    lie: (state, { shown, works }) => r.lies.push({ state, shown, works }),
    end(when) {
      r.end = when;
      return r;
    },
  };
}

export function summarise(r) {
  const of = (kind) => r.marks.filter((m) => m.kind === kind);
  let idleMs = 0;
  let idleFrames = 0;
  let from = null;
  for (const m of r.marks) {
    if (m.kind === 'idle-on' && !from) from = m;
    else if (m.kind === 'idle-off' && from) {
      idleMs += m.t - from.t;
      idleFrames += m.frame - from.frame;
      from = null;
    }
  }
  if (from) {
    idleMs += r.end.t - from.t;
    idleFrames += r.end.frame - from.frame;
  }
  return {
    name: r.name,
    inputs: of('input').length,
    keys: of('input').map((m) => m.what),
    reads: of('read').length,
    dismissals: of('dismiss').length,
    states: of('state').map((m) => m.what),
    secs: (r.end.t - r.start.t) / 1000,
    frames: r.end.frame - r.start.frame,
    idleSecs: idleMs / 1000,
    idleFrames,
    deadEnds: r.deadEnds,
    lies: r.lies,
  };
}

// (src/components/universe/words.js is the map's glossary; these are the words a visitor meets for the one idea of
// where a ship is taken in, which the audit lists wherever two of them name one place)
export const GLOSSARY = Object.freeze([
  { id: 'station', re: /\bstations?\b/i },
  { id: 'dock', re: /\bdock(s|ed|ing)?\b/i },
  { id: 'bay', re: /\bbays?\b/i },
  { id: 'hangar', re: /\bhangars?\b/i },
  { id: 'port', re: /\bports?\b/i },
]);

export function namesOf(texts) {
  const out = {};
  for (const t of texts) for (const g of GLOSSARY) if (g.re.test(t)) out[g.id] = (out[g.id] ?? 0) + 1;
  return out;
}

export function promptKey(runs) {
  const i = runs.findIndex((r) => r.kbd && r.text.trim());
  if (i < 0) return { key: null, first: false };
  const before = runs.slice(0, i).some((r) => r.text.trim());
  return { key: runs[i].text.trim(), first: !before };
}
