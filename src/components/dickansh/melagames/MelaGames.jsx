import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { RiArrowLeftLine, RiCloseLine } from 'react-icons/ri';
import { Prompt } from '../../../runtime/hud';
import { letGo } from '../../../runtime/look';
import { local, useMediaQuery } from '../../../lib/hooks';
import { typing } from '../../games/pad';
import { BEST, GAMES, better, nearest, played, say } from './games';
import './melagames.css';

// The mela's games over the party (./games.js lists them; a file each for
// their rules and their drawing). On foot at the fair, a stand walked up to
// offers its game ("G Play · Metre coffee", the button itself on touch);
// from the party's More and the world's menu, the list of all five. One
// card over the party at a time: the list, or a game with a way back to
// it. Esc closes it; while it's open the walk under it hears no keys. The
// best at each is kept on this device, and three achievements are earned
// here: every game played ('games'), a metre of coffee kept ('metre') and
// the auto gone by the meter ('meter').
//
// <MelaGames view walking open onOpen onEarn /> — `open`: null, 'list' or a
// game's id; `onOpen(next)` asks for another; `view`: the scene's, for
// where your feet are (party.where()).

const PLAYS = {
  coffee: lazy(() => import('./Coffee.jsx')),
  utti: lazy(() => import('./Utti.jsx')),
  guntalu: lazy(() => import('./Guntalu.jsx')),
  auto: lazy(() => import('./Auto.jsx')),
  josyam: lazy(() => import('./Josyam.jsx')),
};
// keys the walk under the card would take for its own
const WALKS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyV', 'KeyF', 'KeyG', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space']);

export default function MelaGames({ view, walking = false, open = null, onOpen, onEarn }) {
  const touch = useMediaQuery('(pointer: coarse)');
  const [bests, setBests] = useState(() => local.get(BEST, {}) ?? {});
  const [at, setAt] = useState(null); // the game whose stand you're at
  const card = useRef(null);
  const game = GAMES.find((g) => g.id === open) ?? null;
  const offer = walking && !open ? at : null;

  // where your feet are, a few times a second: the stand you're at, if any
  useEffect(() => {
    if (!walking || open) return undefined;
    const id = setInterval(() => {
      const p = view.current?.party.where();
      const g = p ? nearest(p.x, p.z) : null;
      setAt((was) => (was?.id === g?.id ? was : g));
    }, 250);
    return () => clearInterval(id);
  }, [walking, open, view]);

  // G at a stand
  useEffect(() => {
    if (!offer) return undefined;
    const onKey = (e) => {
      if (e.code !== 'KeyG' || e.repeat || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      onOpen?.(offer.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [offer, onOpen]);

  // open: the mouse let go of the view, the card in focus, Esc back to the list or away, the walk's keys kept from it
  useEffect(() => {
    if (!open) return undefined;
    letGo(document);
    card.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onOpen?.(null);
      } else if (WALKS.has(e.code) && !typing(e.target)) e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onOpen]);

  const done = (id, value, extra) => {
    const next = better(bests, id, value);
    if (next !== bests) {
      setBests(next);
      local.set(BEST, next);
    }
    if (played(next) === GAMES.length) onEarn?.('games');
    if (id === 'coffee' && extra?.metre) onEarn?.('metre');
    if (id === 'auto' && value === 3) onEarn?.('meter');
  };

  const Play = game ? PLAYS[game.id] : null;
  return (
    <>
      {offer && (
        <div className="mg-offer">
          <Prompt k="G" verb="Play" thing={offer.name} touch={touch} onClick={() => onOpen?.(offer.id)} />
        </div>
      )}
      {open && (
        <div className="mg" role="dialog" aria-modal="true" aria-labelledby="mg-title">
          <section ref={card} className="mg-sheet" tabIndex={-1} data-game={game?.id}>
            <header className="mg-top">
              {game && (
                <button type="button" className="px-icon" aria-label="All the games" onClick={() => onOpen?.('list')}>
                  <RiArrowLeftLine aria-hidden="true" />
                </button>
              )}
              <div className="mg-titles">
                <p className="px-kicker" lang="te">
                  {game ? game.te : 'జాతర ఆటలు'}
                </p>
                <h2 id="mg-title" className="mg-title">
                  {game ? game.name : 'The mela’s games'}
                </h2>
              </div>
              <button type="button" className="px-icon" aria-label="Back to the party" onClick={() => onOpen?.(null)}>
                <RiCloseLine aria-hidden="true" />
              </button>
            </header>
            {Play ? (
              <Suspense fallback={<p className="mg-say">Setting the stall up…</p>}>
                <Play key={game.id} onDone={(value, extra) => done(game.id, value, extra)} />
              </Suspense>
            ) : (
              <ul className="mg-list">
                {GAMES.map((g) => (
                  <li key={g.id}>
                    <button type="button" className="mg-entry" onClick={() => onOpen?.(g.id)}>
                      <span className="mg-entry-te" lang="te">
                        {g.te}
                      </span>
                      <strong>{g.name}</strong>
                      <small>{g.line}</small>
                      <span className="mg-entry-best">{say(g, bests[g.id]) ?? 'Not played'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {!game && <p className="mg-note">Each has its stand at the mela down the street: walk up to one and it’s offered there too.</p>}
          </section>
        </div>
      )}
    </>
  );
}
