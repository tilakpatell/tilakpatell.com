import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ErrorBoundary from '../../ErrorBoundary';
import { CloseButton } from '../../ui';
import { dropLanded, landedOn, noteBack, takeHomeArrival } from '../../../lib/homeLanded';
import { WRECK_KEY, cardCorner, cracks, downCard, furrow, readWreck, slideFor } from './wreck.js';

// The crash on the Doomsday page, and the wreck it leaves. Flown into the Marvel
// planet too fast, the ship comes down here (universe/playAs.js's CRASH_PAGES):
// the site's own ship, drawn by the arrival (components/arrival/), strikes the
// masthead, and this layer cracks the glass where she struck and opens the
// furrow she ploughs to where she stops (wreck.js has the shapes). The wreck is
// kept for the tab (`tp-mv-wreck`): come back and she lies where she stopped,
// the arrival drawing her once as she ended. A card says she is down, and
// patching her up sends you back to the map, the wreck gone. Mounted by
// pages/Avengers.jsx over the masthead, a sibling of it; HomeLanded.jsx leaves
// this page to it.

const PageArrival = lazy(() => import('../../arrival/PageArrival'));

const HERE = '/avengers';
const CARD_AFTER = 1800; // ms after the strike: she has stopped, and her ramp is coming down
const CARD_SOON = 650;
const CARD_LATE = 9000; // ms: a ship that never came (no context, no model) leaves the card all the same // ms after the page is up, with nothing to watch first (HomeLanded.jsx's SHOW_AFTER)

const store = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};
function loadWreck() {
  try {
    return readWreck(JSON.parse(store()?.getItem(WRECK_KEY) ?? 'null'));
  } catch {
    return null;
  }
}
function keepWreck(w) {
  try {
    store()?.setItem(WRECK_KEY, JSON.stringify(w));
  } catch {
    /* storage unavailable: the wreck lasts this view */
  }
}
function dropWreck() {
  try {
    store()?.removeItem(WRECK_KEY);
  } catch {
    /* storage unavailable */
  }
}

// a seed from the wreck itself, so the same crash cracks the same way after a reload
const seedOf = (w) => Math.round((w?.speed ?? 1) * 1000) + (w?.dress?.kind?.length ?? 0);

// `marks` are in the layer's own px (the page's), read as the arrival tells them
function Damage({ marks, seed }) {
  const glass = useMemo(() => cracks({ size: marks.size, seed }), [marks.size, seed]);
  const { hit, rest, glassBox } = marks;
  const f = useMemo(() => furrow({ hit, rest, size: marks.size, seed }), [hit, rest, marks.size, seed]);
  const pad = f.wide * 2 + 12;
  return (
    <div className="dd-wreck" aria-hidden="true" data-phase={marks.phase} data-instant={marks.first === 'down' ? '' : undefined}>
      {glassBox && marks.phase !== 'flying' && (
        <svg className="dd-glass" style={glassBox} viewBox={`0 0 ${glassBox.width} ${glassBox.height}`}>
          <g transform={`translate(${hit.x - glassBox.left} ${hit.y - glassBox.top})`}>
            <circle className="dd-glass-frost" r={glass.reach * 0.32} />
            {glass.rings.map((d, i) => (
              <path key={`r${i}`} className="dd-glass-ring" d={d} pathLength="1" />
            ))}
            {glass.lines.map((d, i) => (
              <g key={`l${i}`}>
                <path className="dd-glass-shade" d={d} pathLength="1" />
                <path className="dd-glass-crack" d={d} pathLength="1" />
              </g>
            ))}
            <circle className="dd-glass-flash" r={marks.size * 0.5} />
          </g>
        </svg>
      )}
      {marks.phase !== 'flying' && f.length > 4 && (
        <svg className="dd-furrow" style={{ left: Math.min(hit.x, rest.x) - pad - f.wide, top: Math.min(hit.y, rest.y) - pad - f.wide, width: Math.abs(rest.x - hit.x) + 2 * (pad + f.wide), height: Math.abs(rest.y - hit.y) + 2 * (pad + f.wide) }}>
          <defs>
            <clipPath id="dd-furrow-cut">
              <rect className="dd-furrow-reveal" x="-4" y={-pad} width={f.reach + 8} height={pad * 2} />
            </clipPath>
            <linearGradient id="dd-furrow-heat" x1="0" x2="1">
              <stop offset="0" stopColor="#ff8a3d" stopOpacity="0.3" />
              <stop offset="0.8" stopColor="#ff6a1f" stopOpacity="0.6" />
              <stop offset="1" stopColor="#ffb35c" stopOpacity="0.75" />
            </linearGradient>
          </defs>
          <g transform={`translate(${hit.x - (Math.min(hit.x, rest.x) - pad - f.wide)} ${hit.y - (Math.min(hit.y, rest.y) - pad - f.wide)}) rotate(${f.angle})`}>
            <g clipPath="url(#dd-furrow-cut)">
              <path className="dd-furrow-scorch" d={f.d} />
              <path className="dd-furrow-pit" d={f.d} />
              <path className="dd-furrow-heat" d={f.d} fill="url(#dd-furrow-heat)" />
              {f.lips.map((d) => (
                <path key={d} className="dd-furrow-lip" d={d} />
              ))}
              {f.embers.map((e) => (
                <circle key={e.i} className="dd-ember" cx={e.x} cy={e.y} r={e.r} style={{ animationDelay: `${-e.delay}s` }} />
              ))}
            </g>
          </g>
        </svg>
      )}
    </div>
  );
}

export default function Wreck({ reduced }) {
  const { key, state } = useLocation();
  const navigate = useNavigate();
  const layer = useRef(null);
  const took = useRef(null);
  const [landed] = useState(() => landedOn(HERE));
  const [wreck, setWreck] = useState(loadWreck);
  const [flight, setFlight] = useState(null);
  const [marks, setMarks] = useState(null);
  const [card, setCard] = useState(false);
  const [closed, setClosed] = useState(false);
  const [view, setView] = useState(null);

  // A fresh flight in from the map (its ticket, once): a new wreck, kept at once,
  // so a reload while she is still coming down finds her down.
  useEffect(() => {
    if (took.current === key) return;
    took.current = key;
    const live = takeHomeArrival(HERE, state?.homeFlight);
    if (!live) return;
    const w = readWreck({ id: landedOn(HERE)?.id ?? 'marvel', speed: live.speed, dress: live.dress, colour: landedOn(HERE)?.colour, crew: landedOn(HERE)?.crew });
    if (w) keepWreck(w);
    setWreck(w);
    setMarks(null);
    setFlight(live);
  }, [key, state?.homeFlight]);

  const down = Boolean(landed || wreck);
  // the card: once she has stopped, or soon, with no flight to watch
  useEffect(() => {
    if (!down) return undefined;
    const watching = Boolean(flight) && !reduced;
    const struck = Boolean(marks) && marks.phase !== 'flying';
    const t = setTimeout(() => setCard(true), !watching ? CARD_SOON : struck ? CARD_AFTER : CARD_LATE);
    return () => clearTimeout(t);
  }, [down, flight, reduced, marks]);

  // (told in screen px; kept in the page's, so a scroll or a later render moves nothing)
  const onMark = useCallback((m) => {
    const box = layer.current?.getBoundingClientRect();
    if (!box) return;
    const mast = layer.current.parentElement?.querySelector('.dd-mast')?.getBoundingClientRect();
    const at = (p) => ({ x: p.x - box.left, y: p.y - box.top });
    const glassBox = mast ? { left: mast.left - box.left, top: mast.top - box.top, width: mast.width, height: mast.height } : null;
    setMarks((was) => ({ phase: m.phase, size: m.size, hit: at(m.hit), rest: at(m.rest), glassBox, first: was?.first ?? m.phase }));
    setView({ w: window.innerWidth, h: window.innerHeight, rest: m.rest });
  }, []);

  const launch = useCallback(() => {
    const id = wreck?.id ?? landed?.id ?? 'marvel';
    dropWreck();
    dropLanded();
    noteBack(id, 'launch');
    navigate(`/universe/${id}`);
  }, [wreck, landed, navigate]);

  const arrival = useMemo(() => {
    if (flight) return { ...flight, slide: slideFor(flight.speed) };
    if (wreck) return { mode: 'crash', speed: wreck.speed, dress: wreck.dress, slide: slideFor(wreck.speed) };
    return null;
  }, [flight, wreck]);
  const live = Boolean(flight) && !reduced;
  const drawn = arrival && (live || (!flight && wreck));
  const offer = downCard();
  const corner = cardCorner({ rest: view?.rest, view });
  const colour = wreck?.colour ?? landed?.colour ?? '#d9a93a';

  if (!down) return null;
  return (
    <>
      <div ref={layer} className="dd-wreck-layer">
        {marks && <Damage marks={marks} seed={seedOf(wreck)} />}
      </div>
      {drawn && (
        <ErrorBoundary fallback={null}>
          <Suspense fallback={null}>
            <PageArrival key={live ? `live-${key}` : 'still'} arrival={arrival} path={HERE} onBoard={launch} onMark={onMark} still={!live} />
          </Suspense>
        </ErrorBoundary>
      )}
      {card && !closed && (
        <aside className="home-landed dd-down" data-corner={corner} aria-label="Crashed on this page" style={{ '--look': colour }}>
          <div className="home-landed-text">
            <p className="home-landed-kicker">{offer.kicker}</p>
            <p className="home-landed-name">{offer.title}</p>
          </div>
          <CloseButton label="Close" className="home-landed-close" onClick={() => setClosed(true)} />
          <div className="home-landed-acts">
            {offer.acts.map((a) => (
              <button key={a.id} type="button" className={a.id === 'launch' ? 'btn btn-sm home-landed-back' : 'btn btn-ghost btn-sm'} onClick={() => (a.to ? navigate(a.to) : launch())}>
                {a.label}
              </button>
            ))}
          </div>
        </aside>
      )}
    </>
  );
}
