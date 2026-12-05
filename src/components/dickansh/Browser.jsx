import { useEffect, useState } from 'react';
import { RiArrowLeftLine, RiArrowRightLine, RiExternalLinkLine, RiHome4Line, RiRefreshLine } from 'react-icons/ri';
import { PLACES, WIDER, address, found, go, here, home, lookUp, meant, page, shown, step } from './browse';
import { PLAYER } from './watch';

// The net centre's browser: an address bar and the page it leads to, shown
// inside the computer's window (./Computer.jsx). What was typed is read by
// ./browse.js: an address is gone to, anything else is searched for, and
// what the search found is drawn here, since no search page lets itself
// be framed. A video plays in the player that does, and can be sent to the
// picture hall's screen; a site known to refuse a frame is said to, with
// the way out to a tab of its own. That way out is always on the bar too.
//
// `trail` and `onTrail`: where the window has been, kept by the computer
// so it is still there after a while on another program.
// `onHall(video)`: put a video on in the hall.

// The page may run, keep its own sign-in and open tabs of its own. It may
// not take this tab somewhere else: the world stays under the window.
const MAY = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation';

export default function Browser({ trail, onTrail, onHall }) {
  const href = here(trail);
  const [typed, setTyped] = useState(() => shown(href));
  // (a fresh frame for each visit and each reload, so none of it is left
  // in the tab's own way back)
  const [turn, setTurn] = useState(0);
  const at = page(href);

  const show = (next) => {
    onTrail(next);
    setTyped(shown(here(next)));
    setTurn((n) => n + 1);
  };
  // (the page already shown is only loaded again)
  const visit = (to) => to && show(go(trail, to));
  const back = step(trail, -1);
  const on = step(trail, 1);
  const out = at.kind === 'found' ? WIDER[0].href(at.words) : href;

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
            <input type="text" inputMode="url" enterKeyHint="go" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="A site, a YouTube link, or words to search for" />
          </label>
          <button type="submit" className="dk-pc-shelf">
            Go
          </button>
        </form>
        {out && (
          <a className="dk-web-out" href={out} target="_blank" rel="noopener noreferrer">
            Open in a tab <RiExternalLinkLine aria-hidden="true" />
          </a>
        )}
      </div>
      {at.kind === 'frame' && (
        <>
          <iframe key={turn} className="dk-web-page" src={href} title="The page in the net centre’s browser" sandbox={MAY} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="no-referrer" />
          <p className="dk-web-note">Blank, or says it refused? Some sites won’t show inside another page. Use Open in a tab for those.</p>
        </>
      )}
      {at.kind === 'found' && <Found key={`${at.words}:${turn}`} words={at.words} visit={visit} />}
      {at.kind === 'video' && (
        <div className="dk-web-video">
          <iframe key={turn} className="dk-web-page" src={`${PLAYER}/embed/${at.video}?rel=0&playsinline=1`} title="The video in the net centre’s browser" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" />
          <div className="dk-web-note dk-web-send">
            <span>Better on the big screen: everyone in the hall sees it at the same second.</span>
            <button type="button" className="dk-pc-shelf" onClick={() => onHall(at.video)}>
              Play it in the picture hall
            </button>
          </div>
        </div>
      )}
      {at.kind === 'refused' && (
        <div className="dk-web-first">
          <h3 className="dk-pc-title">{at.host} won’t show in here</h3>
          <p>It refuses to be shown inside another page, and this window is one. It opens in a tab of its own; the museum stays here.</p>
          <a className="dk-web-out" href={href} target="_blank" rel="noopener noreferrer">
            Open {at.host} in a tab <RiExternalLinkLine aria-hidden="true" />
          </a>
          <p className="dk-web-small">A YouTube link to one video does play in here, and on the picture hall’s screen: paste it in the address bar.</p>
        </div>
      )}
      {at.kind === 'first' && <First visit={visit} />}
    </>
  );
}

// What a search found: Wikipedia's answer, drawn as a results page, with
// the same words on the wider web a tab away.
function Found({ words, visit }) {
  const [rows, setRows] = useState(null);
  const say = meant(words);
  useEffect(() => {
    const stop = new AbortController();
    fetch(lookUp(words), { signal: stop.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setRows(found(j)))
      .catch((e) => e.name !== 'AbortError' && setRows([]));
    return () => stop.abort();
  }, [words]);

  return (
    <div className="dk-web-first dk-web-found" aria-live="polite" aria-busy={rows === null}>
      <h3 className="dk-pc-title">
        Results for “{words}” <span>from Wikipedia</span>
      </h3>
      {say && (
        <p className="dk-web-meant">
          Did you mean: <strong>{say}</strong>
        </p>
      )}
      {rows === null && <p>Looking it up…</p>}
      {rows?.length === 0 && <p>Nothing came back for that. The whole web may know: try it in a tab, below.</p>}
      {rows?.length > 0 && (
        <ol className="dk-web-rows">
          {rows.map((r) => (
            <li key={r.href}>
              <button type="button" className="dk-web-row" onClick={() => visit(r.href)}>
                <strong>{r.title}</strong>
                <span>{r.about}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="dk-web-wider">
        The same words, in a tab:{' '}
        {WIDER.map((w) => (
          <a key={w.name} className="dk-web-out" href={w.href(words)} target="_blank" rel="noopener noreferrer">
            {w.name} <RiExternalLinkLine aria-hidden="true" />
          </a>
        ))}
      </p>
    </div>
  );
}

// The first page: its owner's web project, in the three colours he chose.
function First({ visit }) {
  const [words, setWords] = useState('');
  const [side, setSide] = useState(null);
  return (
    <div className="dk-web-first dk-web-own">
      <h3 className="dk-web-own-name">Welcome to my homepage</h3>
      <p className="dk-web-own-sub">A web dev project · red, black and blue, as a colour scheme · best viewed with a mouse, the trackpad clicks on its own</p>
      <form
        className="dk-web-own-find"
        onSubmit={(e) => {
          e.preventDefault();
          visit(address(words));
        }}
      >
        <label className="dk-pc-find">
          <span>Search</span>
          <input type="search" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Anything at all" />
        </label>
        <button type="submit" className="dk-web-own-btn">
          Look it up
        </button>
      </form>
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
      <div className="dk-web-poll" role="group" aria-label="This week’s poll">
        <span>This week’s poll, and last week’s:</span>
        <button type="button" className="dk-web-own-btn" aria-pressed={side === 'rog'} onClick={() => setSide('rog')}>
          ROG
        </button>
        <button type="button" className="dk-web-own-btn" aria-pressed={side === 'ps5'} onClick={() => setSide('ps5')}>
          PS5
        </button>
        <span aria-live="polite">{side ? 'Noted. Still deciding.' : ''}</span>
      </div>
      <p className="dk-web-small">A YouTube link plays in here and can go on the picture hall’s screen. Sites that refuse to show inside another page open in a tab of their own.</p>
    </div>
  );
}
