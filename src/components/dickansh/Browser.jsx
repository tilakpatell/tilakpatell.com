import { useState } from 'react';
import { RiArrowLeftLine, RiArrowRightLine, RiExternalLinkLine, RiHome4Line, RiRefreshLine } from 'react-icons/ri';
import { PLACES, address, go, here, home, start, step } from './browse';

// The net centre's browser: an address bar and the page it leads to, shown
// inside the computer's window (./Computer.jsx). What was typed is read by
// ./browse.js: an address is gone to, anything else is searched for.
//
// A page is shown in a frame, and a site may refuse that: many of the big
// ones do, and the browser tells this page nothing when one has. So the
// way out to a tab of its own is always on the bar, and said under it.

// The page may run, keep its own sign-in and open tabs of its own. It may
// not take this tab somewhere else: the world stays under the window.
const MAY = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation';

export default function Browser() {
  const [trail, setTrail] = useState(start);
  const [typed, setTyped] = useState('');
  // (a fresh frame for each visit and each reload, so none of it is left
  // in the tab's own way back)
  const [turn, setTurn] = useState(0);
  const href = here(trail);

  const show = (next) => {
    setTrail(next);
    setTyped(here(next) ?? '');
    setTurn((n) => n + 1);
  };
  // (the page already shown is only loaded again)
  const visit = (to) => to && show(go(trail, to));
  const back = step(trail, -1);
  const on = step(trail, 1);

  return (
    <>
      <div className="dk-pc-tools dk-web-bar">
        <div className="dk-web-nav" role="group" aria-label="Ways about">
          <button type="button" className="dk-web-btn" aria-label="Back" disabled={back === trail} onClick={() => show(back)}>
            <RiArrowLeftLine aria-hidden="true" />
          </button>
          <button type="button" className="dk-web-btn" aria-label="Forward" disabled={on === trail} onClick={() => show(on)}>
            <RiArrowRightLine aria-hidden="true" />
          </button>
          <button type="button" className="dk-web-btn" aria-label="Load the page again" disabled={!href} onClick={() => setTurn((n) => n + 1)}>
            <RiRefreshLine aria-hidden="true" />
          </button>
          <button type="button" className="dk-web-btn" aria-label="The first page" disabled={!href} onClick={() => show(home(trail))}>
            <RiHome4Line aria-hidden="true" />
          </button>
        </div>
        <form
          className="dk-web-go"
          onSubmit={(e) => {
            e.preventDefault();
            visit(address(typed));
          }}
        >
          <label className="dk-pc-find">
            <span>Address</span>
            <input type="text" inputMode="url" enterKeyHint="go" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="A site, or words to search for" />
          </label>
          <button type="submit" className="dk-pc-shelf">
            Go
          </button>
        </form>
        {href && (
          <a className="dk-web-out" href={href} target="_blank" rel="noopener noreferrer">
            Open in a tab <RiExternalLinkLine aria-hidden="true" />
          </a>
        )}
      </div>
      {href ? (
        <>
          <iframe key={turn} className="dk-web-page" src={href} title="The page in the net centre’s browser" sandbox={MAY} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="no-referrer" />
          <p className="dk-web-note">Blank, or says it refused? Some sites won’t show inside another page. Use Open in a tab for those.</p>
        </>
      ) : (
        <div className="dk-web-first">
          <h3 className="dk-pc-title">Where to?</h3>
          <p>Type a site or what you’re looking for in the address bar, or start from one of these.</p>
          <ul className="dk-web-places">
            {PLACES.map((p) => (
              <li key={p.href}>
                <button type="button" className="dk-web-place" onClick={() => visit(p.href)}>
                  <strong lang={p.lang}>{p.name}</strong>
                  <span>{p.about}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="dk-web-small">Some sites won’t show inside another page: YouTube, Reddit and most places to watch among them. Those open in a tab of their own, from the bar.</p>
        </div>
      )}
    </>
  );
}
