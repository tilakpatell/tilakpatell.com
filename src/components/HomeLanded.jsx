import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ErrorBoundary from './ErrorBoundary';
import { useReducedMotion } from '../lib/hooks';
import { CloseButton } from './ui';
import { dropLanded, landedOn, noteBack, takeHomeArrival } from '../lib/homeLanded';
import { CRASH_PAGES } from './universe/playAs';
import { byId } from './universe/universes';
import { worldAt } from './worlds/worlds';
import './homeLanded.css';

// Your crew, landed on a page from its home station on the universe map
// (universe/places/homeBays.js; lib/homeLanded.js keeps who), or crashed onto
// a world's page (Invincible's, the Avengers'): a card in the
// page's corner, your lead's picture standing on its top edge as they came
// down onto it, who they are, and two ways back to the map, whichever way
// you came in: to the ship, launching out of the bay it went in by, or to
// walk the station, the ship running in again and you on foot inside (a
// station only: a planet has no decks to walk). It
// comes up once the page has (after the cover's colour has gone), the
// picture dropping onto it; closed, it's gone for the visit. Only on the
// page landed on (and the pages under it).

// (the crew coming down onto the page: fetched as a landing is known, in the 650 ms before the card)
const loadArrival = () => import('./arrival/PageArrival');
const PageArrival = lazy(loadArrival);

// (a crash onto a world's own page that keeps its wreck, the Avengers' at /avengers, is that page's to
// show, ship, card and all: avengers/page/Wreck.jsx)
const ownCrash = (on) => CRASH_PAGES.includes(on.id) && byId(on.id)?.crashTo === on.to;

const SHOW_AFTER = 650; // ms after the page is up: the cover's fade gone (WayCover.jsx's GONE_MS)

export default function HomeLanded() {
  const { pathname, key, state } = useLocation();
  const reduced = useReducedMotion();
  const consumed = useRef(null);
  const navigate = useNavigate();
  const [landed, setLanded] = useState(null);

  useEffect(() => {
    // (only in the place landed on: a crash onto the Avengers' page does not follow into the compound, a world of its own inside that address)
    const on = landedOn(pathname);
    const own = Boolean(on && ownCrash(on));
    const got = on && !own && worldAt(pathname)?.to === worldAt(on.to)?.to ? on : null;
    if (consumed.current?.key !== key) {
      consumed.current = { key, flight: own ? null : takeHomeArrival(pathname, state?.homeFlight) };
    }
    if (!got) {
      setLanded(null);
      return undefined;
    }
    if (consumed.current.flight) loadArrival().catch(() => {});
    const t = setTimeout(() => setLanded({ ...got, key, flight: consumed.current.flight }), SHOW_AFTER);
    return () => clearTimeout(t);
  }, [pathname, key, state?.homeFlight]);

  // (way: 'launch', out of the bay the ship went in by, the hull boarded or the button; 'walk', the station on foot)
  const back = useCallback(
    (way = 'launch') => {
      if (!landed) return;
      noteBack(landed.id, way);
      dropLanded();
      setLanded(null);
      navigate(`/universe/${landed.id}`);
    },
    [landed, navigate],
  );
  if (!landed || landed.key !== key) return null;
  const close = () => {
    dropLanded();
    setLanded(null);
  };
  const who = landed.crew[0] ?? 'Your crew';
  const station = byId(landed.id)?.kind === 'core';
  return (
    <>
      {landed.flight && !reduced && (
        <ErrorBoundary fallback={null}>
          <Suspense fallback={null}>
            <PageArrival key={key} arrival={landed.flight} path={pathname} onBoard={back} />
          </Suspense>
        </ErrorBoundary>
      )}
      <aside className="home-landed" aria-label="Landed from the universe" style={{ '--look': landed.colour }} data-picture={landed.picture ? '' : undefined}>
        {landed.picture && <img className="home-landed-who" src={landed.picture} alt="" width="128" height="160" />}
        <div className="home-landed-text">
          <p className="home-landed-kicker">Landed · {landed.place}</p>
          <p className="home-landed-name">{who}</p>
        </div>
        <CloseButton label="Close" className="home-landed-close" onClick={close} />
        <div className="home-landed-acts">
          <button type="button" className="btn btn-sm home-landed-back" onClick={() => back('launch')}>
            Back to the ship
          </button>
          {station && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => back('walk')}>
              Walk the station
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
