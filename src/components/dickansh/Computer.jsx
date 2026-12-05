import { useEffect, useMemo, useState } from 'react';
import { RiCloseLine } from 'react-icons/ri';
import Browser from './Browser';
import Homework from './Homework.jsx';
import Notes from './Notes';
import { storage } from '../../lib/hooks';
import { NONE, extrasOf } from './pcbox';
import { KEPT, unseal } from './seal';
import BOX from './sealedPc.json';
import { SEARCH, go, start } from './browse';
import { FILMS, FORUM, SHELVES, find } from './films';
import './computer.css';

// The net centre's computer, used: its programs, open over the world. One
// is a list of Telugu films by shelf and by what you type, and for the one
// picked, who made it and where its row leads (./films.js). One is a
// browser, to go anywhere else (./Browser.jsx). One is its owner's
// homework (./Homework.jsx), and, where the world's password opens them,
// its notes (./Notes.jsx, ./pcbox.js). And it can be shut down, which goes the way
// it always went. The machine itself is on its terrace (./netcentre.js);
// this is its screen.
//
// `onHall(video)`: a video picked here goes on in the picture hall.
// `onEarn(id)`: an achievement earned at the machine.

const PROGRAMS = [
  { id: 'films', name: 'Telugu Movies' },
  { id: 'web', name: 'Internet' },
  { id: 'homework', name: 'Homework' },
];

export default function Computer({ onClose, onHall = () => {}, onEarn = () => {} }) {
  const [prog, setProg] = useState('films');
  // (where the browser has been is kept here too, and a film or a piece of
  // homework looked up from another program lands in it)
  const [trail, setTrail] = useState(start);
  const [down, setDown] = useState(false);
  // the private part: sealed with the world's password, opened with the one kept for the visit
  const [extras, setExtras] = useState(NONE);
  useEffect(() => {
    let live = true;
    const kept = storage.get(KEPT);
    if (kept && BOX.data) unseal(BOX, kept).then((v) => live && setExtras(extrasOf(v)));
    return () => {
      live = false;
    };
  }, []);
  const programs = extras.notes.length ? [...PROGRAMS, { id: 'notes', name: 'Notes' }] : PROGRAMS;
  const look = (words) => {
    setTrail((t) => go(t, SEARCH + encodeURIComponent(words)));
    setProg('web');
  };
  // (what was being looked for is kept here, so it is still there after a
  // while on the other program)
  const [shelf, setShelf] = useState('all');
  const [words, setWords] = useState('');
  const films = useMemo(() => find(shelf, words), [shelf, words]);
  const name = programs.find((p) => p.id === prog)?.name ?? '';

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
      {prog === 'films' && <Films films={films} shelf={shelf} setShelf={setShelf} words={words} setWords={setWords} onLook={look} />}
      {prog === 'web' && <Browser key={trail.at === -1 ? 'first' : 'on'} trail={trail} onTrail={setTrail} onHall={onHall} recent={extras.searches} />}
      {prog === 'homework' && <Homework onLook={look} />}
      {prog === 'notes' && extras.notes.length > 0 && <Notes notes={extras.notes} />}
      <footer className="dk-pc-task">
        <div className="dk-pc-progs" role="group" aria-label="Programs">
          {programs.map((p) => (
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
        <button
          type="button"
          className="dk-pc-prog dk-pc-off"
          onClick={() => {
            setDown(true);
            onEarn('crash');
          }}
        >
          Shut down
        </button>
      </footer>
      {down && <Crash onUp={() => setDown(false)} />}
    </section>
  );
}

// Shutting it down: the blue screen it always ended on. Any key, or a
// press, starts it again.
function Crash({ onUp }) {
  useEffect(() => {
    const key = (e) => {
      e.preventDefault();
      e.stopPropagation();
      onUp();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onUp]);
  return (
    <button type="button" className="dk-pc-crash" onClick={onUp} autoFocus>
      <span className="dk-pc-crash-face">:(</span>
      <span>A problem has been detected and this computer has been shut down to stop the trackpad clicking on things by itself.</span>
      <span>TRACKPAD_CLICKED_ON_ITS_OWN</span>
      <span>If this is the first time you have seen this screen, you have not used this computer before. A mouse has been plugged in. The trackpad has not been forgiven.</span>
      <span>Collecting what was open: 100% complete. None of it was saved.</span>
      <span className="dk-pc-crash-go">Press any key to start it again</span>
    </button>
  );
}

function Films({ films, shelf, setShelf, words, setWords, onLook }) {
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
            <button type="button" className="dk-pc-shelf dk-pc-look" onClick={() => onLook(`${film.title} ${film.year} film`)}>
              Look it up on this computer
            </button>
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
