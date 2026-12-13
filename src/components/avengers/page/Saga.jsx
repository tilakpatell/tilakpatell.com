import { jumpTo } from '../../../lib/anchors';
import { ROWS, along, branchRow, dayMonth, grouped, quietYears, tally, yearOf } from './saga.js';

// The saga: every film, series and special from Iron Man to Doomsday. On top,
// the whole run as one strip, its six phases the way down to each; under it
// the line itself, year by year. It is one gold line until the multiverse
// opens (saga.js's branchRow), and many after, and every strand comes back
// together at the last row, the night the masthead's clock counts to. Drawn in
// SVG and CSS; the titles and dates are text, in an ordered list.

const ALL = grouped();
const COUNT = tally();
const BRANCH = branchRow();
const QUIET = quietYears();
const LAST = ROWS[ROWS.length - 1];
const NAMES = { film: 'Film', series: 'Series', special: 'Special' };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const counted = (rows) => {
  const t = tally(rows);
  return [t.film && plural(t.film, 'film', 'films'), t.series && plural(t.series, 'series', 'series'), t.special && plural(t.special, 'special', 'specials')].filter(Boolean).join(', ');
};

// The strip's drawing, on a 1000 × 100 box stretched to its width: the line,
// a tick for each row (films the tallest) and, from the branch, five strands
// that meet again at the end.
const W = 1000;
const MID = 50;
const STRANDS = [-26, -13, 0, 13, 26];
const bx = along(BRANCH.date) * W;
const strand = (dy) => `M ${bx} ${MID} C ${bx + 30} ${MID}, ${bx + 30} ${MID + dy}, ${bx + 70} ${MID + dy} L ${W - 90} ${MID + dy} C ${W - 30} ${MID + dy}, ${W - 30} ${MID}, ${W} ${MID}`;

function Strip() {
  const phases = ALL.flatMap((g) => g.phases);
  return (
    <div className="dd-strip dd-night">
      <svg className="dd-strip-draw" viewBox={`0 0 ${W} 100`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path className="dd-strip-one" d={`M 0 ${MID} L ${bx} ${MID}`} />
        {STRANDS.map((dy, i) => (
          <path key={dy} className="dd-strip-many" data-n={i} d={strand(dy)} />
        ))}
        {ROWS.map((r) => {
          const x = along(r.date) * W;
          const tall = r.kind === 'film' ? 16 : r.kind === 'series' ? 10 : 6;
          return <line key={r.title} className="dd-strip-tick" data-kind={r.kind} x1={x} x2={x} y1={MID - tall} y2={MID + tall} />;
        })}
      </svg>
      <span className="dd-strip-end" aria-hidden="true" />
      <ol className="dd-strip-phases" aria-label="The six phases">
        {phases.map((p, i) => {
          const from = along(p.years[0].rows[0].date);
          const next = phases[i + 1];
          const to = next ? along(next.years[0].rows[0].date) : 1;
          const id = `dd-phase-${p.phase.n}`;
          return (
            <li key={p.phase.n} style={{ '--from': from, '--to': to }}>
              <a href={`#${id}`} onClick={(e) => jumpTo(e, id, { focus: true })}>
                <span className="dd-strip-n">{p.phase.n}</span>
                <span className="dd-strip-years">
                  {p.from === p.to ? p.from : `${p.from}–${String(p.to).slice(2)}`}
                </span>
                <span className="sr-only">
                  {p.phase.name}, {counted(p.years.flatMap((y) => y.rows))}
                </span>
              </a>
            </li>
          );
        })}
      </ol>
      <p className="dd-strip-ends" aria-hidden="true" style={{ '--branch': along(BRANCH.date) }}>
        <span>{yearOf(ROWS[0].date)}</span>
        <span>The multiverse opens</span>
        <span>{dayMonth(LAST.date)}</span>
      </p>
    </div>
  );
}

// How the line runs past a row: one strand, five, the one becoming five
// (the branch's year), or five meeting (the last year).
function lineOf(rows, many) {
  if (rows.includes(BRANCH)) return 'branch';
  if (rows.includes(LAST)) return 'end';
  return many ? 'many' : 'one';
}

function Gutter({ line }) {
  if (line === 'branch' || line === 'end') {
    const top = line === 'branch' ? 'one' : 'many';
    return (
      <svg className="dd-gutter-draw" viewBox="0 0 48 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        {line === 'branch' ? (
          <>
            <path className="dd-line-one" d="M 24 0 L 24 22" />
            {[6, 15, 24, 33, 42].map((x, i) => (
              <path key={x} className="dd-line-many" data-n={i} d={`M 24 22 C 24 34, ${x} 34, ${x} 46 L ${x} 100`} />
            ))}
          </>
        ) : (
          [6, 15, 24, 33, 42].map((x, i) => <path key={x} className="dd-line-many" data-n={i} data-top={top} d={`M ${x} 0 L ${x} 66 C ${x} 80, 24 80, 24 92`} />)
        )}
      </svg>
    );
  }
  return null;
}

function Year({ year, rows, many }) {
  const line = lineOf(rows, many);
  return (
    <li className="dd-year" data-line={line}>
      <Gutter line={line} />
      <p className="dd-year-n">
        <span className="sr-only">In </span>
        {year}
      </p>
      <ul className="dd-works">
        {rows.map((r) => (
          <li key={r.title} className="dd-work" data-kind={r.kind} data-branch={r === BRANCH ? '' : undefined} data-end={r === LAST ? '' : undefined}>
            <time dateTime={r.date}>{dayMonth(r.date)}</time>
            <cite>{r.title}</cite>
            {r.kind !== 'film' && <span className="dd-work-kind">{NAMES[r.kind]}</span>}
            {r === BRANCH && <span className="dd-work-note">The Sacred Timeline breaks here, and the multiverse opens.</span>}
            {r === LAST && <span className="dd-work-note">In cinemas, and the night the clock above counts to. The line ends here only because today does: the saga runs on to Avengers: Secret Wars, dated 17 December 2027.</span>}
          </li>
        ))}
      </ul>
    </li>
  );
}

function Quiet({ year, many, as: Tag = 'li' }) {
  return (
    <Tag className="dd-year dd-year-quiet" data-line={many ? 'many' : 'one'}>
      <p className="dd-year-n">{year}</p>
      <p className="dd-quiet">Nothing came out.</p>
    </Tag>
  );
}

export default function Saga() {
  let many = false;
  return (
    <section id="dd-saga" className="dd-saga-strands shell scroll-mt-24 py-14 md:py-20" aria-labelledby="dd-saga-title">
      <p className="eyebrow">The saga</p>
      <h2 id="dd-saga-title" className="title dd-h2">
        Every step to Doomsday
      </h2>
      <p className="lead mt-4 max-w-[60ch]">
        {plural(COUNT.film, 'film', 'films')}, {plural(COUNT.series, 'series', 'series')} and {plural(COUNT.special, 'special', 'specials')}, in the order they came out. One line from {ROWS[0].title} on, until the multiverse opens; many after, as far as the night the clock above counts to.
      </p>
      <Strip />
      <ul className="dd-saga-key" aria-label="Key">
        <li data-kind="film">Film</li>
        <li data-kind="series">Series</li>
        <li data-kind="special">Special</li>
      </ul>
      <ol className="dd-line">
        {ALL.map(({ saga, phases }) => {
          const rows = phases.flatMap((p) => p.years.flatMap((y) => y.rows));
          return (
            <li key={saga.id} className="dd-saga-part" data-saga={saga.id}>
              <div className="dd-saga-head" data-line={many ? 'many' : 'one'}>
                <h3 className="dd-h3">{saga.name}</h3>
                <p>
                  {yearOf(rows[0].date)} to {yearOf(rows[rows.length - 1].date)} · {counted(rows)}
                </p>
              </div>
              <ol className="dd-phases">
                {phases.map((p) => (
                  <li key={p.phase.n} id={`dd-phase-${p.phase.n}`} className="dd-phase scroll-mt-24">
                    <div className="dd-phase-head" data-line={many ? 'many' : 'one'}>
                      <h4>{p.phase.name}</h4>
                      <p>{counted(p.years.flatMap((y) => y.rows))}</p>
                    </div>
                    <ol className="dd-years">
                      {p.years.flatMap(({ year, rows: yr }, i) => {
                        const out = [];
                        const before = i > 0 ? p.years[i - 1].year : null;
                        for (const q of QUIET) if (before !== null && q > before && q < year) out.push(<Quiet key={q} year={q} many={many} />);
                        out.push(<Year key={year} year={year} rows={yr} many={many} />);
                        if (yr.includes(BRANCH)) many = true;
                        return out;
                      })}
                    </ol>
                  </li>
                ))}
              </ol>
              {saga.id === 'infinity' && QUIET.filter((q) => q > yearOf(rows[rows.length - 1].date) && q < yearOf(ROWS.find((r) => r.phase === 4).date)).map((q) => <Quiet key={q} year={q} many={false} as="div" />)}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
