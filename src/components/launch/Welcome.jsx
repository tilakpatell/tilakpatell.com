import { useEffect, useRef } from 'react';
import { RiPlayFill } from 'react-icons/ri';
import { IconClassic, IconGo } from '../icons';
import { audioContext } from '../../lib/audio';
import { introNote, wayLabel } from './rules';
import { ReadyLine } from './parts';

// The front door's first screen, for a visit that is asked something (a
// first one, a return with no pick kept, the intro again): a title card over the stars
// and the ways in (rules.js's waysIn), and as little else as will do. Whose
// site it is, the title, a line saying what I do, two buttons, and one quiet
// line under them: what the intro asks (a minute, sound) and the two ways in
// for reading, the classic site and the résumé, one click from the door for
// whoever came to hire, and said to them (“Here to hire?”). A first visit's main button is the intro, with Skip
// to the universe beside it; a return with no pick kept is offered the
// universe, with the intro beside it (a return who picked a view never
// meets the welcome: lib/visit's doorFor); and the intro asked for again
// ('replay') is offered it with the way back beside it. While it's up the universe gets ready
// behind it, and the line under the buttons says how it's getting on.
// Whichever is picked at the front door is its choice too (lib/view's
// saveStart, in Launch.jsx). It's drawn in the launch's frame (Opening.jsx), which
// holds the sky, the modal and Esc.
//
// It fits the window whatever its size or zoom: the title and the gaps
// follow the height as well as the width, the sentence under the title goes
// on the shortest window, and anything still too tall scrolls from its top
// (launch.css's safe centring). The small print is one line at the foot,
// which opens on the rest.

const ICONS = { intro: RiPlayFill, universe: IconGo, classic: IconClassic };

export default function Welcome({ visit, ways, reduced = false, map, onPick }) {
  const main = useRef(null);
  const pick = (way) => {
    if (way === 'intro') audioContext(); // inside the click, so the crawl's music may play
    onPick(way);
  };
  useEffect(() => {
    main.current?.focus({ preventScroll: true });
  }, []);

  const Main = ICONS[ways.main];
  const Second = ICONS[ways.second];
  return (
    <>
      <div className="welcome-main">
        <p className="welcome-name">{visit === 'back' ? 'Welcome back' : 'Tilak Patel'}</p>
        <h1 id="welcome-title" className="welcome-title">
          A portfolio you can fly through
        </h1>
        <p id="welcome-text" className="welcome-text">
          Technical program manager and software engineer.
        </p>

        <div className="welcome-buttons">
          <button ref={main} type="button" className="btn btn-primary btn-lg" onClick={() => pick(ways.main)}>
            {ways.main === 'intro' && <Main className="h-4 w-4" aria-hidden="true" />}
            {wayLabel(visit, ways.main)}
            {ways.main !== 'intro' && <Main className="h-4 w-4" aria-hidden="true" />}
          </button>
          <button type="button" className="btn btn-ghost btn-lg" onClick={() => pick(ways.second)}>
            {ways.second === 'intro' && <Second className="h-4 w-4" aria-hidden="true" />}
            {wayLabel(visit, ways.second)}
            {ways.second !== 'intro' && Second && <Second className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
        {ways.alt === 'classic' ? (
          <p className="welcome-alt">
            {ways.main === 'intro' && `${introNote({ reduced })}. `}
            {/* (said to whoever it's for: a hirer skimming the page finds their way in by its
                first words; one piece, so a narrow window breaks before it and not inside it) */}
            <span className="welcome-read">
              Here to hire? Read the{' '}
              <button type="button" className="link" onClick={() => pick('classic')}>
                classic site
              </button>{' '}
              or my{' '}
              <button type="button" className="link" onClick={() => pick('resume')}>
                résumé
              </button>
              .
            </span>
          </p>
        ) : !ways.alt ? (
          <p className="welcome-alt">{introNote({ reduced })}.</p>
        ) : (
          <p className="welcome-alt">
            <button type="button" className="link" onClick={() => pick(ways.alt)}>
              {wayLabel(visit, ways.alt)}
            </button>
          </p>
        )}
        <ReadyLine map={map} />
      </div>

      <details className="welcome-fine">
        <summary>A fan-made tribute</summary>
        <p>
          Star Wars, Rick and Morty, Breaking Bad, Marvel, The Lord of the Rings, Transformers and The Office belong to their creators and studios. This is a personal, non-commercial portfolio, not affiliated with or endorsed by any of
          them. The characters are 3D models made for this site with Meshy AI; the audio clips are short excerpts.
        </p>
      </details>
    </>
  );
}
