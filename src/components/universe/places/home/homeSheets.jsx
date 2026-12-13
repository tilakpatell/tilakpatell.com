import { useMemo, useState } from 'react';
import { worldsTime } from '../../worldsNow';
import { courseWords, coursesOf } from './homeCourse';
import './homeSheets.css';

// Home’s sheets (places/HomeUse.jsx opens them, by name): `course`, the
// console by the orrery, where a station or a world of the home system is
// picked and its course said (homeCourse.js: its bearing from the sun this
// moment, as the orrery hangs it); and `bar`, the cantina’s, a drink a world
// ordered. Each reports what it did to the station’s things to do
// (homeDo.js): `course-set` and `bar-order`. A course is said and counted;
// nothing marks it on the nav map yet (the hand-off’s Left).

// what each sheet reports to the station’s things to do (homeDo.js), as homeDo’s `at(id)` takes it
export const SET_COURSE = Object.freeze({ by: 'use', id: 'course-set' });
export const ORDER = Object.freeze({ by: 'use', id: 'bar-order' });

export const DRINKS = Object.freeze([
  Object.freeze({ id: 'milk', name: 'Blue milk', from: 'Star Wars', says: 'One blue milk, cold. Mind the moustache.' }),
  Object.freeze({ id: 'butter', name: 'Butterbeer', from: 'Hogwarts', says: 'Butterbeer, foam on top. It warms you right through.' }),
  Object.freeze({ id: 'cordial', name: 'A cordial of Imladris', from: 'Middle-earth', says: 'A cordial of Imladris. A sip is enough for a long road.' }),
  Object.freeze({ id: 'coffee', name: 'Coffee, black', from: 'The Office', says: 'Coffee, black, from the break room’s pot. It is what it is.' }),
  Object.freeze({ id: 'tonic', name: 'The house tonic', from: 'The concourse', says: 'The house tonic. It glows a little. That is normal here.' }),
]);

export function Course({ doing }) {
  const courses = useMemo(() => coursesOf(worldsTime()), []);
  const [set, setSet] = useState(null);
  const pick = (c) => {
    setSet(c);
    doing?.happen(SET_COURSE);
  };
  return (
    <div className="home-course">
      <p role="status" aria-live="polite">
        {set ? `Course set. ${courseWords(set)}.` : 'Pick a station or a world: the console gives its bearing from the sun, as the orrery hangs it now.'}
      </p>
      <ul>
        {courses.map((c, i) => (
          <li key={c.id}>
            <button type="button" className="home-card-link" data-sheet-first={i === 0 ? '' : undefined} aria-pressed={set?.id === c.id} onClick={() => pick(c)}>
              {c.label}
              <span>{c.kind === 'station' ? ' · a station' : ' · a world'}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
Course.title = 'Set a course';
Course.sub = 'The console by the orrery';

export function Bar({ doing }) {
  const [had, setHad] = useState(null);
  const order = (d) => {
    setHad(d);
    doing?.happen(ORDER);
  };
  return (
    <div className="home-bar">
      <p role="status" aria-live="polite">
        {had ? had.says : 'What will it be? Something from every world, and the house’s own.'}
      </p>
      <ul>
        {DRINKS.map((d, i) => (
          <li key={d.id}>
            <button type="button" className="home-card-link" data-sheet-first={i === 0 ? '' : undefined} onClick={() => order(d)}>
              {d.name}
              <span>{` · ${d.from}`}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
Bar.title = 'The bar';
Bar.sub = 'The cantina';
