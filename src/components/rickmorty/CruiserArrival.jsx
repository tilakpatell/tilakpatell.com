import { useEffect, useState } from 'react';
import { usePageVisible, useReducedMotion } from '../../lib/hooks';
import { byId } from '../universe/shared/places';
import { arrivalArt } from './shared/arrivalArt';
import './cruiserArrival.css';

const DURATION = { land: 3400, crash: 3000, portal: 2100 };
const TITLES = { c137: 'Dimension C-137', citadel: 'The Citadel of Ricks' };

// The camera move and the ship both end on the ground. A slow world holds
// that frame until it has drawn. The route owns input and the handover.
export default function CruiserArrival({ place, ship = 'cruiser', crash = false, portal = false, ready = false, onDone }) {
  const mode = portal ? 'portal' : crash ? 'crash' : 'land';
  const title = TITLES[place] ?? byId(place)?.label ?? 'Dimension C-137';
  const id = TITLES[place] || byId(place)?.kind === 'moon' ? place : 'c137';
  const art = arrivalArt(id, ship);
  const reduced = useReducedMotion();
  const visible = usePageVisible();
  const [backdrop, setBackdrop] = useState(false);
  const [silhouette, setSilhouette] = useState(false);
  const [artDeadline, releaseArt] = useState(false);
  const [landed, setLanded] = useState(false);
  const settled = reduced || landed;
  const reveal = settled && ready;
  const running = visible && (artDeadline || (backdrop && (portal || silhouette)));

  useEffect(() => {
    const timer = setTimeout(() => releaseArt(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!reveal || !visible) return undefined;
    const timer = setTimeout(onDone, reduced ? 0 : 320);
    return () => clearTimeout(timer);
  }, [reveal, visible, reduced, onDone]);

  const leg = settled
    ? (portal ? 'Portal crossing complete' : crash ? 'Crash site' : 'Touchdown')
    : (portal ? 'Through the portal' : crash ? 'Emergency landing' : 'Final approach');
  return (
    <section
      className="rm-cruiser-arrival"
      aria-label={leg}
      data-place={id}
      data-arrival={mode}
      data-state={reveal ? 'reveal' : settled ? 'ground' : 'approach'}
      style={{ '--arrival-time': `${DURATION[mode]}ms`, '--arrival-play': running ? 'running' : 'paused' }}
    >
      <div className="rm-arrival-view" aria-hidden="true" onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) setLanded(true);
      }}>
        <picture>
          {art.small && <source media="(max-width: 900px)" srcSet={art.small} />}
          <img className="rm-arrival-horizon" src={art.landscape} fetchPriority="high" alt="" onLoad={() => setBackdrop(true)} onError={() => setBackdrop(true)} />
        </picture>
        {id === 'citadel' && <div className="rm-arrival-deck" />}
        <div className="rm-arrival-contact" />
        {portal ? <div className="rm-arrival-mouth" /> : (
          <>
            <div className="rm-arrival-cruiser" data-ship={ship}>
              <i className="rm-arrival-exhaust" />
              <img src={art.ship} fetchPriority="high" alt="" onLoad={() => setSilhouette(true)} onError={() => setSilhouette(true)} />
            </div>
            <div className="rm-arrival-dust" />
          </>
        )}
      </div>
      <div className="rm-arrival-caption" role="status">
        <span>{leg}</span>
        <strong>{title}</strong>
      </div>
      {ready && !settled && <button className="rm-arrival-skip" onClick={() => setLanded(true)}>Skip arrival</button>}
    </section>
  );
}
