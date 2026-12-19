// Teaching and its rule (the game UI's design, §9.3 with A21 and A25). A control is taught the first time it can be
// used, one at a time, in the prompt's shape at the prompt's place: no card, no line of keys. A lesson goes when its
// control has been used three times (it is learnt, kept, never taught again) or after 12 s (it goes to the back and
// comes again); the next comes only when it is calm and nothing else is offered. While a lesson stands, the way
// out's taught cap gives way (A25). A control taught by two keys wears two caps (A21). A setting turns teaching off.
// Pure: frozen values, stepped by the time given.
//
//   USES = 3;  LESSON_MS = 12000;  CAPS_MAX = 2
//   lesson: { id, caps: [legend, legend?], verb, thing? }
//   teaching(lessons, learnt = []) → { lessons, learnt, seen, up: { id, from, uses } | null }   seen: uses before a lesson
//   stepTeach(t, now, { calm, offered, off }) → t   calm: nothing is after you; offered: a prompt stands
//   used(t, id) → t   (a use of that control, taught or not)
//   lessonOf(t) → the lesson up, or null;  wayOutTaught(t) → false while a lesson stands

export const USES = 3;
export const LESSON_MS = 12000;
export const CAPS_MAX = 2;

const freeze = (t) => Object.freeze({ lessons: Object.freeze(t.lessons), learnt: Object.freeze(t.learnt), seen: Object.freeze({ ...t.seen }), up: t.up && Object.freeze(t.up) });

export function teaching(lessons, learnt = []) {
  for (const l of lessons) {
    if (!l.id || !l.verb) throw new Error('a lesson has an id and a verb');
    if (!Array.isArray(l.caps) || l.caps.length < 1 || l.caps.length > CAPS_MAX) throw new Error(`a lesson wears one or two caps: ${l.id}`);
  }
  return freeze({ lessons: lessons.map((l) => Object.freeze({ ...l, caps: Object.freeze([...l.caps]) })), learnt: [...learnt], seen: {}, up: null });
}

const learn = (t, id) => ({ ...t, learnt: t.learnt.includes(id) ? t.learnt : [...t.learnt, id] });

export function used(t, id) {
  if (t.up?.id !== id) {
    // a control used before its lesson came is counted towards it: three and it is never taught
    const seen = t.seen[id] ?? 0;
    const next = { ...t, seen: { ...t.seen, [id]: seen + 1 } };
    return freeze(seen + 1 >= USES ? learn(next, id) : next);
  }
  const uses = t.up.uses + 1;
  return freeze(uses >= USES ? { ...learn(t, id), up: null } : { ...t, up: { ...t.up, uses } });
}

export function stepTeach(t, now, { calm = true, offered = false, off = false } = {}) {
  if (off) return t.up ? freeze({ ...t, up: null }) : t;
  let { lessons, up } = t;
  // after 12 s it goes, to the back of the line, and comes again later
  if (up && now - up.from >= LESSON_MS) {
    lessons = [...lessons.filter((l) => l.id !== up.id), lessons.find((l) => l.id === up.id)];
    up = null;
  }
  if (!up && calm && !offered) {
    const next = lessons.find((l) => !t.learnt.includes(l.id));
    if (next) up = { id: next.id, from: now, uses: 0 };
  }
  if (up === t.up && lessons === t.lessons) return t;
  return freeze({ ...t, lessons, up });
}

export const lessonOf = (t) => (t.up ? t.lessons.find((l) => l.id === t.up.id) : null);
export const wayOutTaught = (t) => !t.up;
