import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import PageArrival from './arrival/PageArrival';
import { useReducedMotion } from '../lib/hooks';
import { CloseButton } from './ui';
import { dropLanded, landedOn, noteBack, takeHomeArrival } from '../lib/homeLanded';
import './homeLanded.css';

// Your crew, landed on a page from its home station on the universe map
// (universe/places/homeBays.js; lib/homeLanded.js keeps who): a card in the
// page's corner, your lead's picture standing on its top edge as they came
// down onto it, who they are, and the way back to the ship, which takes the
// map up again with the ship launching out of the bay it went in by. It
// comes up once the page has (after the cover's colour has gone), the
// picture dropping onto it; closed, it's gone for the visit. Only on the
// page landed on (and the pages under it).

const SHOW_AFTER = 650; // ms after the page is up: the cover's fade gone (WayCover.jsx's GONE_MS)

export default function HomeLanded() {
  const { pathname, key, state } = useLocation();
  const reduced = useReducedMotion();
  const consumed = useRef(null);
  const navigate = useNavigate();
  const [landed, setLanded] = useState(null);

  useEffect(() => {
    const got = landedOn(pathname);
    if (consumed.current?.key !== key) {
      consumed.current = { key, flight: takeHomeArrival(pathname, state?.homeFlight) };
    }
    if (!got) {
      setLanded(null);
      return undefined;
    }
    const t = setTimeout(() => setLanded({ ...got, key, flight: consumed.current.flight }), SHOW_AFTER);
    return () => clearTimeout(t);
  }, [pathname, key, state?.homeFlight]);

  const back = useCallback(() => {
    if (!landed) return;
    noteBack(landed.id);
    dropLanded();
    setLanded(null);
    navigate(`/universe/${landed.id}`);
  }, [landed, navigate]);
  if (!landed || landed.key !== key) return null;
  const close = () => {
    dropLanded();
    setLanded(null);
  };
  const who = landed.crew[0] ?? 'Your crew';
  return (
    <>
      {landed.flight && !reduced && <PageArrival key={key} arrival={landed.flight} path={pathname} onBoard={back} />}
      <aside
        className="home-landed"
        aria-label="Landed from the universe"
        style={{ '--look': landed.colour }}
        data-picture={landed.picture ? '' : undefined}
      >
        {landed.picture && <img className="home-landed-who" src={landed.picture} alt="" width="128" height="160" />}
        <div className="home-landed-text">
          <p className="home-landed-kicker">Landed · {landed.place}</p>
          <p className="home-landed-name">{who}</p>
        </div>
        <div className="home-landed-acts">
          <button type="button" className="home-landed-back" onClick={back}>
            Back to the ship
          </button>
          <CloseButton label="Close" onClick={close} />
        </div>
      </aside>
    </>
  );
}
