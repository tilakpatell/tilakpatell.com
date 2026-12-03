// The school’s timetable: who teaches what, where, and at which hours of
// the two kinds of weekday (rules/people.js’s Monday and Tuesday; a
// Saturday has no lessons). The staff’s days are built from it (a
// teacher goes to the classroom a little before the period and back to
// the office after it), and a classroom’s door reads it to say when the
// next lesson there is. Pure; time is the world’s, in hours since the
// arrival day’s midnight (rules/clock.js’s `t`).
//
//   PERIODS: [{ from, to }] the three periods of a weekday (the students’ own
//     hours in rules/people.js), and NIGHT, Astronomy’s, on the tower’s top
//   SUBJECTS: { id: { name, teacher, room, a: [period…], b: [period…], night? } }
//     teacher: a ROSTER id; room: a spot of rules/paths.js (the classroom)
//   slotOf(day) → 'a' | 'b' | null (a Saturday)
//   periodsOf(subject, slot) → [{ from, to }] that subject’s hours on that kind of day
//   taughtBy(teacher) → [subject ids]
//   teachingAt(teacher, slot) → [{ from, to, room, subject }] in order of the day
//   nowOrNext(subject, time) → { now: bool, day, from, to, slot } the lesson under way, or
//     the next to start (within the coming week of days), or null for a subject never taught
//   clockOf(hour) → '14:30'

export const PERIODS = [
  { from: 8.3, to: 10.8 },
  { from: 11.1, to: 13.1 },
  { from: 14.5, to: 17.0 },
];
// (Astronomy is taught at night on the tower’s top, after curfew: the one class that is)
export const NIGHT = { from: 22.0, to: 23.6 };

export const SUBJECTS = {
  transfiguration: { name: 'Transfiguration', teacher: 'mcgonagall', room: 'transfiguration', a: [1], b: [0, 2] },
  charms: { name: 'Charms', teacher: 'flitwick', room: 'charms', a: [0, 1, 2], b: [0, 1, 2] },
  potions: { name: 'Potions', teacher: 'snape', room: 'potions', a: [0, 1], b: [1] },
  defence: { name: 'Defence Against the Dark Arts', teacher: 'lupin', room: 'defence', a: [1], b: [0, 1] },
  herbology: { name: 'Herbology', teacher: 'sprout', room: 'greenhouses', a: [0, 2], b: [2] },
  astronomy: { name: 'Astronomy', teacher: 'sinistra', room: 'astronomy', a: [], b: [], night: true },
  divination: { name: 'Divination', teacher: 'trelawney', room: 'divination', a: [1], b: [2] },
  history: { name: 'History of Magic', teacher: 'binns', room: 'history', a: [2], b: [0] },
  creatures: { name: 'Care of Magical Creatures', teacher: 'hagrid', room: 'paddock', a: [0], b: [] },
  flying: { name: 'Flying', teacher: 'hooch', room: 'lawn', a: [2], b: [0, 2] },
  runes: { name: 'Ancient Runes', teacher: 'babbling', room: 'runes', a: [0], b: [1] },
  arithmancy: { name: 'Arithmancy', teacher: 'vector', room: 'arithmancy', a: [2], b: [0] },
  muggles: { name: 'Muggle Studies', teacher: 'burbage', room: 'muggles', a: [0], b: [2] },
};

export const slotOf = (day) => ['a', 'b', null][((Math.floor(day) % 3) + 3) % 3];

export function periodsOf(subject, slot) {
  const s = SUBJECTS[subject];
  if (!s || !slot) return [];
  if (s.night) return [NIGHT];
  return (s[slot] ?? []).map((i) => PERIODS[i]);
}

export const taughtBy = (teacher) => Object.keys(SUBJECTS).filter((id) => SUBJECTS[id].teacher === teacher);

export function teachingAt(teacher, slot) {
  return taughtBy(teacher)
    .flatMap((subject) => periodsOf(subject, slot).map((p) => ({ ...p, room: SUBJECTS[subject].room, subject })))
    .sort((a, b) => a.from - b.from);
}

export function nowOrNext(subject, time) {
  if (!SUBJECTS[subject]) return null;
  const today = Math.floor(time / 24);
  for (let d = today; d < today + 7; d++) {
    const slot = slotOf(d);
    for (const p of periodsOf(subject, slot)) {
      const from = d * 24 + p.from;
      const to = d * 24 + p.to;
      if (time < to) return { now: time >= from, day: d, from: p.from, to: p.to, slot };
    }
  }
  return null;
}

export const clockOf = (hour) => {
  const h = ((hour % 24) + 24) % 24;
  const m = Math.round((h % 1) * 60);
  return `${String(Math.floor(h) + (m === 60 ? 1 : 0)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
