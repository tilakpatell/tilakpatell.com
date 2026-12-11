import { useId, useMemo, useRef } from 'react';
import { CloseButton } from '../../ui';
import { byId } from '../universes';
import { COUNTER } from '../words';
import { homeCards } from './homeWords';
import { useSheet } from './useSheet';
import './stall.css';
import './home.css';

// An exhibit's card, walking a home station (places/homePlan.js places
// them, homeWords.js says them): E, a controller's X or a tap at a plaque,
// a case, a panel or the console opens it, the walk held while it's up
// (UniverseMap.jsx: the scene frozen). Drawn as a trader's counter is (the
// same sheet down the right, stall.css), in the station's own colour: its
// title over the station's name, the photo where it has one, its lines, and
// its links. A link to the station's own page walks you to its screen and
// through it (the scene's homePage); another page of the site goes there; a
// file or another site opens beside the map. A modal (useSheet.js).
//
//   <HomeCard card={{ id, slot }} hands onClose onScreen onPage />
//     id: the station's; slot: the exhibit's (homeWords.js's homeCards); hands: 'keys' | 'pad' | 'touch';
//     onScreen(): through the screen into the station's page; onPage(href): to another page of the site

const outside = (href) => /^(https?:|mailto:)/.test(href) || /\.[a-z0-9]{2,4}$/i.test(href);

export default function HomeCard({ card: at, hands = 'keys', onClose, onScreen, onPage }) {
  const sheet = useRef(null);
  const id = useId();
  const u = byId(at.id);
  const card = useMemo(() => homeCards(at.id)[at.slot]?.card ?? null, [at.id, at.slot]);
  const hold = useSheet(sheet, onClose, '.home-card-links a, .home-card-links button');
  if (!card || !u) return null;
  return (
    <div className="stall-scrim" onKeyDown={hold} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={sheet} className="stall-dialog home-card" role="dialog" aria-modal="true" aria-labelledby={id} data-look="home" style={{ '--look': u.accent }}>
        <div className="stall-head">
          <span className="home-card-mark" aria-hidden="true">
            {u.sign?.[0]?.slice(0, 1) ?? '·'}
          </span>
          <h2 id={id} className="stall-title">
            {card.title}
            <span>{card.sub ?? u.place}</span>
          </h2>
          <CloseButton onClick={onClose} />
        </div>
        <div className="stall-body home-card-body">
          {card.image && <img className="home-card-photo" src={card.image} alt={card.alt ?? ''} width="320" height="400" decoding="async" />}
          {card.lines?.length > 0 && (
            <ul className="home-card-lines">
              {card.lines.map((line, i) => (
                <li key={i}>{line.replace(/^•\s*/, '')}</li>
              ))}
            </ul>
          )}
          {card.links?.length > 0 && (
            <p className="home-card-links">
              {card.links.map((l) =>
                l.page && l.href === u.to ? (
                  <button key={l.href} type="button" className="home-card-go" onClick={onScreen}>
                    {l.label}
                    <span aria-hidden="true">→</span>
                  </button>
                ) : l.page || !outside(l.href) ? (
                  <button key={l.href} type="button" className="home-card-link" onClick={() => onPage(l.href)}>
                    {l.label}
                  </button>
                ) : (
                  <a key={l.href} className="home-card-link" href={l.href} target={l.href.startsWith('mailto:') ? undefined : '_blank'} rel="noopener noreferrer">
                    {l.label}
                    <span aria-hidden="true">↗</span>
                  </a>
                ),
              )}
            </p>
          )}
        </div>
        {COUNTER.keys[hands] && (
          <p className="stall-keys" aria-hidden="true">
            {COUNTER.keys[hands].map(([cap, does]) => (
              <span key={cap}>
                <kbd className="kbd">{cap}</kbd>
                {does}
              </span>
            ))}
          </p>
        )}
      </div>
    </div>
  );
}
