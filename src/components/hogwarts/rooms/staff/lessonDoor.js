// A classroom’s lesson door, read from the timetable (the staff’s design,
// part three): where you take your place for a lesson, saying whether the
// lesson is on now and, when it isn’t, when it next is (“Professor
// McGonagall teaches here next at 11:06 on Tuesday”). Out of hours the
// place can still be taken, to practise: the lesson runs the same, the room
// is yours. Where the world has no lesson hook (a check, a test) it only
// says when. Its words are worked out by `when` alone, which is pure.
//
//   when(subject, time) → { now: bool, words } (words null for a subject never taught)
//   classDoor({ id, subject, name, at, spot, yaw, teacher, lesson, toast, props }) → a door for the room’s list
//     id: the lesson’s (play/lessons.js); subject: the timetable’s (rules/timetable.js); props.clock(): the world’s hours

import { SUBJECTS, clockOf, nowOrNext } from '../../rules/timetable';
import { dayName } from '../../rules/people';

export function when(subject, time) {
  const n = Number.isFinite(time) ? nowOrNext(subject, time) : null;
  if (!n) return { now: false, words: null };
  const who = SUBJECTS[subject].teacher;
  if (n.now) return { now: true, words: `${SUBJECTS[subject].name} is on now, until ${clockOf(n.to)}.`, who };
  const today = Math.floor(time / 24);
  const day = n.day === today ? 'today' : n.day === today + 1 ? 'tomorrow' : `on ${dayName(n.day)}`;
  return { now: false, words: `${SUBJECTS[subject].name} is next here at ${clockOf(n.from)} ${day}.`, who };
}

export function classDoor({ id, subject, name, at, spot, yaw = 0, teacher, lesson = null, toast = () => {}, props = {} }) {
  const now = () => (typeof props.clock === 'function' ? props.clock() : null);
  const status = () => when(subject, now());
  return {
    id: `lesson:${id}`,
    at,
    r: 1.3,
    get verb() {
      return status().now || !Number.isFinite(now()) ? 'Take your place for' : 'Practise';
    },
    name,
    act: () => {
      const s = status();
      if (!lesson) {
        toast(s.words ? `${teacher} isn’t teaching just now. ${s.words}` : `${teacher} isn’t teaching just now.`);
        return;
      }
      if (s.words && !s.now) toast(`${s.words} The room is yours to practise in until then.`);
      lesson(id, spot, yaw);
    },
  };
}
