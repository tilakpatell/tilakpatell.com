// The saga: every Marvel Studios film, series and special from Iron Man to
// Avengers: Doomsday, in the order they came out, as data, and the rules the
// page's saga section (Saga.jsx) draws it by. Titles and first release dates
// only: the date is the first day it could be seen in the United States, a
// series by its first episode, and a series' later seasons are rows of their
// own. Phases are Wikipedia's (its Phase Four, Five and Six pages); a release
// made beside the phases rather than in one (X-Men '97, the clip shows) is left
// out. The line stops at Doomsday because that is where today stands: Phase
// Six and the saga run on to Avengers: Secret Wars (17 December 2027). The
// sources are in the record of lane M2 (docs/superpowers/landed/worlds.md).
// Pure, held by saga.test.js.
//
//   ROWS: { title, date: 'YYYY-MM-DD', kind: 'film' | 'series' | 'special', phase: 1 … 6, branch? }
//   SAGAS, PHASES: the two sagas and the six phases, in order
//   sagaOf(phase) → the saga's id
//   grouped(rows) → [{ saga, phases: [{ phase, from, to, years: [{ year, rows }] }] }]
//   tally(rows) → { film, series, special, all }
//   dayMonth(date) → '2 May'; yearOf(date) → 2008
//   along(date, rows) → 0 … 1, where a date falls between the first row and the last
//   branchRow(rows) → the row where the one line becomes many (the multiverse opens)
//   quietYears(rows) → the years between the first and the last in which nothing came out

export const SAGAS = Object.freeze([
  { id: 'infinity', name: 'The Infinity Saga', phases: [1, 2, 3] },
  { id: 'multiverse', name: 'The Multiverse Saga', phases: [4, 5, 6] },
]);

export const PHASES = Object.freeze([
  { n: 1, name: 'Phase One' },
  { n: 2, name: 'Phase Two' },
  { n: 3, name: 'Phase Three' },
  { n: 4, name: 'Phase Four' },
  { n: 5, name: 'Phase Five' },
  { n: 6, name: 'Phase Six' },
]);

const f = (title, date, phase, more) => ({ title, date, kind: 'film', phase, ...more });
const s = (title, date, phase, more) => ({ title, date, kind: 'series', phase, ...more });
const x = (title, date, phase) => ({ title, date, kind: 'special', phase });

export const ROWS = Object.freeze(
  [
    f('Iron Man', '2008-05-02', 1),
    f('The Incredible Hulk', '2008-06-13', 1),
    f('Iron Man 2', '2010-05-07', 1),
    f('Thor', '2011-05-06', 1),
    f('Captain America: The First Avenger', '2011-07-22', 1),
    f('The Avengers', '2012-05-04', 1),
    f('Iron Man 3', '2013-05-03', 2),
    f('Thor: The Dark World', '2013-11-08', 2),
    f('Captain America: The Winter Soldier', '2014-04-04', 2),
    f('Guardians of the Galaxy', '2014-08-01', 2),
    f('Avengers: Age of Ultron', '2015-05-01', 2),
    f('Ant-Man', '2015-07-17', 2),
    f('Captain America: Civil War', '2016-05-06', 3),
    f('Doctor Strange', '2016-11-04', 3),
    f('Guardians of the Galaxy Vol. 2', '2017-05-05', 3),
    f('Spider-Man: Homecoming', '2017-07-07', 3),
    f('Thor: Ragnarok', '2017-11-03', 3),
    f('Black Panther', '2018-02-16', 3),
    f('Avengers: Infinity War', '2018-04-27', 3),
    f('Ant-Man and the Wasp', '2018-07-06', 3),
    f('Captain Marvel', '2019-03-08', 3),
    f('Avengers: Endgame', '2019-04-26', 3),
    f('Spider-Man: Far From Home', '2019-07-02', 3),
    s('WandaVision', '2021-01-15', 4),
    s('The Falcon and the Winter Soldier', '2021-03-19', 4),
    s('Loki', '2021-06-09', 4, { branch: true }),
    f('Black Widow', '2021-07-09', 4),
    s('What If…?', '2021-08-11', 4),
    f('Shang-Chi and the Legend of the Ten Rings', '2021-09-03', 4),
    f('Eternals', '2021-11-05', 4),
    s('Hawkeye', '2021-11-24', 4),
    f('Spider-Man: No Way Home', '2021-12-17', 4),
    s('Moon Knight', '2022-03-30', 4),
    f('Doctor Strange in the Multiverse of Madness', '2022-05-06', 4),
    s('Ms. Marvel', '2022-06-08', 4),
    f('Thor: Love and Thunder', '2022-07-08', 4),
    s('I Am Groot', '2022-08-10', 4),
    s('She-Hulk: Attorney at Law', '2022-08-18', 4),
    x('Werewolf by Night', '2022-10-07', 4),
    f('Black Panther: Wakanda Forever', '2022-11-11', 4),
    x('The Guardians of the Galaxy Holiday Special', '2022-11-25', 4),
    f('Ant-Man and the Wasp: Quantumania', '2023-02-17', 5),
    f('Guardians of the Galaxy Vol. 3', '2023-05-05', 5),
    s('Secret Invasion', '2023-06-21', 5),
    s('I Am Groot, season two', '2023-09-06', 5),
    s('Loki, season two', '2023-10-05', 5),
    f('The Marvels', '2023-11-10', 5),
    s('What If…?, season two', '2023-12-22', 5),
    s('Echo', '2024-01-09', 5),
    f('Deadpool & Wolverine', '2024-07-26', 5),
    s('Agatha All Along', '2024-09-18', 5),
    s('What If…?, season three', '2024-12-22', 5),
    s('Your Friendly Neighborhood Spider-Man', '2025-01-29', 5),
    f('Captain America: Brave New World', '2025-02-14', 5),
    s('Daredevil: Born Again', '2025-03-04', 5),
    f('Thunderbolts*', '2025-05-02', 5),
    s('Ironheart', '2025-06-24', 5),
    f('The Fantastic Four: First Steps', '2025-07-25', 6),
    s('Eyes of Wakanda', '2025-08-01', 6),
    s('Marvel Zombies', '2025-09-24', 6),
    s('Wonder Man', '2026-01-27', 6),
    s('Daredevil: Born Again, season two', '2026-03-24', 6),
    x('The Punisher: One Last Kill', '2026-05-12', 6),
    f('Spider-Man: Brand New Day', '2026-07-31', 6),
    s('VisionQuest', '2026-10-14', 6),
    f('Avengers: Doomsday', '2026-12-18', 6),
  ].map(Object.freeze),
);

export const sagaOf = (phase) => SAGAS.find((g) => g.phases.includes(phase))?.id ?? null;

export const yearOf = (date) => Number(date.slice(0, 4));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dayMonth = (date) => `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;

const day = (date) => Date.UTC(yearOf(date), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));

export function along(date, rows = ROWS) {
  const a = day(rows[0].date),
    b = day(rows[rows.length - 1].date);
  return b > a ? Math.max(0, Math.min(1, (day(date) - a) / (b - a))) : 0;
}

export const branchRow = (rows = ROWS) => rows.find((r) => r.branch) ?? null;

export function tally(rows = ROWS) {
  const t = { film: 0, series: 0, special: 0, all: rows.length };
  for (const r of rows) t[r.kind] += 1;
  return t;
}

// The rows by saga, then phase, then year, each kept in release order.
export function grouped(rows = ROWS) {
  return SAGAS.map((saga) => ({
    saga,
    phases: saga.phases
      .map((n) => {
        const mine = rows.filter((r) => r.phase === n);
        const years = [];
        for (const r of mine) {
          const y = yearOf(r.date);
          if (years.at(-1)?.year !== y) years.push({ year: y, rows: [] });
          years.at(-1).rows.push(r);
        }
        return { phase: PHASES[n - 1], from: years[0]?.year ?? null, to: years.at(-1)?.year ?? null, years };
      })
      .filter((p) => p.years.length > 0),
  }));
}

export function quietYears(rows = ROWS) {
  const had = new Set(rows.map((r) => yearOf(r.date)));
  const out = [];
  for (let y = yearOf(rows[0].date); y <= yearOf(rows[rows.length - 1].date); y++) if (!had.has(y)) out.push(y);
  return out;
}
