import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { openPalette, shortcutLabel } from '../../../lib/palette';
import { restartSite } from '../../../lib/restart';
import { WORDS } from '../../../lib/words';
import ModelCredits from '../../ModelCredits';
import { byId } from '../universes';

// The flight menu's Site tab: the site's pages, which the nav bar has
// everywhere else (it's put away while a ship flies), the résumé, the
// search, the credits, and starting over (asked twice: it forgets the
// visit). The classic site is the menu's foot's, on every tab. `where` names the
// map for its models' credits (ModelCredits), or the world and the models
// on it (`only`: a galaxy world's own, GroundMenu.jsx).

// (each station's own second line where it has one: universes.js's signs)
const sign = (id) => byId(id)?.sign?.[1] ?? null;
const PAGES = [
  ['/home', 'Home', sign('home')],
  ['/experience', 'Experience', sign('experience')],
  ['/projects', 'Projects', sign('projects')],
  ['/travel', 'Travel', 'Places and photographs'],
  ['/contact', 'Contact', sign('contact')],
  ['/music', 'Music', byId('music')?.label ?? null],
  ['/terminal', 'Terminal', sign('terminal')],
];

export default function SiteTab({ where = 'universe', only = null, onLeave }) {
  const leave = (fn) => () => {
    onLeave?.();
    fn();
  };
  // (starting over forgets the ship, the place and the visit, and reloads: a second press, with a way to keep it)
  const [asking, setAsking] = useState(false);
  const keep = useRef(null);
  const start = useRef(null);
  const asked = useRef(false);
  useEffect(() => {
    if (asking) keep.current?.focus();
    else if (asked.current) start.current?.focus();
    asked.current = asking;
  }, [asking]);
  return (
    <div className="fm-site">
      <nav className="fm-pages" aria-label="The site’s pages">
        <a href="/astra/explorer/index.html" className="fm-page">
          <b className="fm-title">Astra</b>
          <span className="fm-muted">Explore the night sky and photograph planets</span>
        </a>
        {PAGES.map(([to, label, line]) => (
          <Link key={to} to={to} className="fm-page" onClick={() => onLeave?.()}>
            <b className="fm-title">{label}</b>
            {line && <span className="fm-muted">{line}</span>}
          </Link>
        ))}
      </nav>
      <div className="fm-site-row">
        <Link to="/resume" className="fm-btn fm-primary" onClick={() => onLeave?.()}>
          Résumé{sign('resume') ? <span className="fm-muted"> · {sign('resume')}</span> : null}
        </Link>
        <button type="button" className="fm-btn" onClick={leave(openPalette)}>
          <kbd className="hud-cap">{shortcutLabel()}</kbd> Search
        </button>
        {asking ? (
          <div className="fm-confirm" role="group" aria-label={WORDS.startOver}>
            <p className="fm-confirm-text" role="status">
              Forget this visit? Your ship and place go.
            </p>
            <button type="button" className="fm-btn fm-danger" onClick={leave(restartSite)}>
              {WORDS.startOver}
            </button>
            <button type="button" ref={keep} className="fm-btn" onClick={() => setAsking(false)}>
              Keep it
            </button>
          </div>
        ) : (
          <button type="button" ref={start} className="fm-btn" onClick={() => setAsking(true)} title="The welcome, the crawl and the cockpit again">
            {WORDS.startOver}
          </button>
        )}
      </div>
      <details className="fm-credits">
        <summary>Credits</summary>
        <ModelCredits where={where} only={only} className="fm-text" />
      </details>
    </div>
  );
}
