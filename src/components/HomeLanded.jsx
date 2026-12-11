import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CloseButton } from './ui';
import { dropLanded, landedOn, noteBack } from '../lib/homeLanded';
import './homeLanded.css';

// Your crew, landed on a page from its home station on the universe map
// (universe/places/homeBays.js; lib/homeLanded.js keeps who): a card in the
// page's corner, your lead's picture standing on its top edge as they came
// down onto it, who they are, and two ways back to the map, whichever way
// you came in: to the ship, launching out of the bay it went in by, or to
// walk the station, the ship running in again and you on foot inside. It
// comes up once the page has (after the cover's colour has gone), the
// picture dropping onto it; closed, it's gone for the visit. Only on the
// page landed on (and the pages under it).

const SHOW_AFTER = 650; // ms after the page is up: the cover's fade gone (WayCover.jsx's GONE_MS)

export default function HomeLanded() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [landed, setLanded] = useState(null);

  useEffect(() => {
    const got = landedOn(pathname);
    if (!got) {
      setLanded(null);
      return undefined;
    }
    const t = setTimeout(() => setLanded(got), SHOW_AFTER);
    return () => clearTimeout(t);
  }, [pathname]);

  if (!landed) return null;
  const back = (way) => {
    noteBack(landed.id, way);
    dropLanded();
    setLanded(null);
    navigate(`/universe/${landed.id}`);
  };
  const close = () => {
    dropLanded();
    setLanded(null);
  };
  const who = landed.crew[0] ?? 'Your crew';
  return (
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
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => back('walk')}>
          Walk the station
        </button>
      </div>
    </aside>
  );
}
