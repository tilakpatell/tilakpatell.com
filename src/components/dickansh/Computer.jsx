import { useMemo, useState } from 'react';
import { RiCloseLine } from 'react-icons/ri';
import Browser from './Browser';
import { FILMS, FORUM, SHELVES, find } from './films';
import './computer.css';

// The net centre's computer, used: its two programs, open over the world.
// One is a list of Telugu films by shelf and by what you type, and for the
// one picked, who made it and the three places its row leads (./films.js).
// The other is a browser, to go anywhere else (./Browser.jsx). The machine
// itself is on its terrace (./netcentre.js); this is its screen.

const PROGRAMS = [
  { id: 'films', name: 'Telugu Movies' },
  { id: 'web', name: 'Internet' },
];

export default function Computer({ onClose }) {
  const [prog, setProg] = useState('films');
  // (what was being looked for is kept here, so it is still there after a
  // while on the other program)
  const [shelf, setShelf] = useState('all');
  const [words, setWords] = useState('');
  const films = useMemo(() => find(shelf, words), [shelf, words]);
  const name = PROGRAMS.find((p) => p.id === prog).name;

  return (
    <section className="dk-pc" data-prog={prog} aria-labelledby="dk-pc-title">
      <header className="dk-pc-bar">
        <h2 id="dk-pc-title" className="dk-pc-name">
          {name} <span>Net Centre · PC 04</span>
        </h2>
        <button type="button" className="dk-pc-x" aria-label="Leave the computer" onClick={onClose}>
          <RiCloseLine aria-hidden="true" />
        </button>
      </header>
      {prog === 'films' ? <Films films={films} shelf={shelf} setShelf={setShelf} words={words} setWords={setWords} /> : <Browser />}
      <footer className="dk-pc-task">
        <div className="dk-pc-progs" role="group" aria-label="Programs">
          {PROGRAMS.map((p) => (
            <button key={p.id} type="button" className="dk-pc-prog" aria-pressed={prog === p.id} onClick={() => setProg(p.id)}>
              {p.name}
            </button>
          ))}
        </div>
        <a href={FORUM.href} target="_blank" rel="noopener noreferrer">
          {FORUM.name}
        </a>
        {prog === 'films' && (
          <span>
            {films.length} of {FILMS.length} films
          </span>
        )}
        <span>₹20 an hour</span>
      </footer>
    </section>
  );
}

function Films({ films, shelf, setShelf, words, setWords }) {
  const [picked, setPicked] = useState(FILMS[0].title);
  const film = films.find((f) => f.title === picked) ?? films[0] ?? null;

  return (
    <>
      <div className="dk-pc-tools">
        <label className="dk-pc-find">
          <span>Find</span>
          <input type="search" value={words} onChange={(e) => setWords(e.target.value)} placeholder="A film, a hero, a director" />
        </label>
        <div className="dk-pc-shelves" role="group" aria-label="Shelves">
          {SHELVES.map((s) => (
            <button key={s.id} type="button" className="dk-pc-shelf" aria-pressed={shelf === s.id} onClick={() => setShelf(s.id)}>
              {s.name}
            </button>
          ))}
        </div>
      </div>
      <div className="dk-pc-body">
        <ul className="dk-pc-list" aria-label="Films">
          {films.map((f) => (
            <li key={f.title}>
              <button type="button" className="dk-pc-row" aria-pressed={film?.title === f.title} onClick={() => setPicked(f.title)}>
                <span lang="te">{f.te}</span>
                <span>{f.title}</span>
                <span>{f.year}</span>
              </button>
            </li>
          ))}
          {!films.length && <li className="dk-pc-none">No film by that name on this machine.</li>}
        </ul>
        {film && (
          <article className="dk-pc-film" aria-live="polite">
            <p className="dk-pc-te" lang="te">
              {film.te}
            </p>
            <h3 className="dk-pc-title">
              {film.title} <span>{film.year}</span>
            </h3>
            <dl className="dk-pc-facts">
              <dt>Directed by</dt>
              <dd>{film.director}</dd>
              <dt>With</dt>
              <dd>{film.cast}</dd>
            </dl>
            <ul className="dk-pc-links">
              {film.links.map((l) => (
                <li key={l.label}>
                  <a href={l.href} target="_blank" rel="noopener noreferrer">
                    {l.label} <span>{l.where}</span>
                  </a>
                </li>
              ))}
            </ul>
          </article>
        )}
      </div>
    </>
  );
}
