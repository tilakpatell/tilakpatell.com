import { useEffect, useRef, useState } from 'react';
import { RiArrowLeftLine, RiArrowRightLine, RiExternalLinkLine, RiHome4Line, RiRefreshLine } from 'react-icons/ri';
import { PLACES, RECENT, WIDER, address, VIA, archiveOf, found, go, here, home, lookUp, meant, page, readOf, readerOf, reading, shown, step, viaOf } from './browse';
import { PLAYER, onYouTube } from './watch';

// The net centre's browser: an address bar and the page it leads to, shown
// inside the computer's window (./Computer.jsx). What was typed is read by
// ./browse.js: an address is gone to, anything else is searched for, and
// what the search found is drawn here, since no search page lets itself
// be framed. A video plays in the player that does, and can be sent to the
// picture hall's screen. A site that refuses a frame can still be seen in
// the window: read (its words and links as they are now, fetched as text)
// or as the Wayback Machine last saved it; the way out to a tab of its own
// is always on the bar too.
//
// `trail` and `onTrail`: where the window has been, kept by the computer
// so it is still there after a while on another program.
// `onHall(video)`: put a video on in the hall.
// `recent`: more of what the machine was asked, from its sealed part.

// Whether the site's own fetcher is there (cloudflare/browse.js): asked once
// a visit. It is on the deployed site, and not on a dev server.
let there = null;
const fetcher = () =>
  (there ??= fetch(`${VIA}?ping=1`)
    .then((r) => r.headers.get('x-dk-browse') === '1')
    .catch(() => false));
// a fetched page runs, with no origin of its own: nothing of this site's is its to read
const SHUT = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox';

// The page may run, keep its own sign-in and open tabs of its own. It may
// not take this tab somewhere else: the world stays under the window.
const MAY = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation';

export default function Browser({ trail, onTrail, onHall, recent = [] }) {
  const href = here(trail);
  const [typed, setTyped] = useState(() => shown(href));
  // (a fresh frame for each visit and each reload, so none of it is left
  // in the tab's own way back)
  const [turn, setTurn] = useState(0);
  const [via, setVia] = useState(false);
  useEffect(() => {
    let live = true;
    fetcher().then((yes) => live && setVia(yes));
    return () => {
      live = false;
    };
  }, []);
  const at = page(href, { via });
  const fetched = useRef(null);

  const show = (next) => {
    onTrail(next);
    setTyped(shown(here(next)));
    setTurn((n) => n + 1);
  };
  // (the page already shown is only loaded again)
  const visit = (to) => to && show(go(trail, to));
  const back = step(trail, -1);
  const on = step(trail, 1);
  // a link pressed in a fetched page: the page says so, and the window goes there
  const latest = useRef(visit);
  latest.current = visit;
  useEffect(() => {
    const onSay = (e) => {
      if (!fetched.current || e.source !== fetched.current.contentWindow || e.data?.dk !== 'go') return;
      const to = address(e.data.href);
      if (to?.startsWith('https://')) latest.current(to);
    };
    window.addEventListener('message', onSay);
    return () => window.removeEventListener('message', onSay);
  }, []);
  const out = at.kind === 'found' ? WIDER[0].href(at.words) : at.kind === 'read' ? at.of : href;
  const ways = (to) => (
    <>
      <button type="button" className="dk-pc-shelf" onClick={() => visit(readOf(to))}>
        Read it here
      </button>
      <button type="button" className="dk-pc-shelf" onClick={() => visit(archiveOf(to))}>
        The archive’s copy
      </button>
    </>
  );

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
          <div className="dk-web-note dk-web-send">
            <span>Blank, or says it refused? Some sites won’t show inside another page.</span>
            {!href.startsWith('https://web.archive.org/') && <span className="dk-web-ways">{ways(href)}</span>}
          </div>
        </>
      )}
      {at.kind === 'via' && (
        <>
          <iframe key={turn} ref={fetched} className="dk-web-page" src={viaOf(href)} title="The page in the net centre’s browser" sandbox={SHUT} referrerPolicy="same-origin" />
          <div className="dk-web-note dk-web-send">
            <span>Fetched for this window: nobody is signed in, and a page that needs to be may not work.</span>
            <span className="dk-web-ways">{ways(href)}</span>
          </div>
        </>
      )}
      {at.kind === 'found' && <Found key={`${at.words}:${turn}`} words={at.words} visit={visit} />}
      {at.kind === 'video' && (
        <div className="dk-web-video">
          <iframe key={turn} className="dk-web-page" src={`${PLAYER}/embed/${at.video}?rel=0&playsinline=1`} title="The video in the net centre’s browser" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" />
          <div className="dk-web-note dk-web-send">
            <span>
              Better on the big screen: everyone in the hall sees it at the same second. Says unavailable? Its owner only lets it play on{' '}
              <a href={onYouTube(at.video)} target="_blank" rel="noopener noreferrer">
                YouTube itself
              </a>
              .
            </span>
            <button type="button" className="dk-pc-shelf" onClick={() => onHall(at.video)}>
              Play it in the picture hall
            </button>
          </div>
        </div>
      )}
      {at.kind === 'refused' && (
        <div className="dk-web-first">
          <h3 className="dk-pc-title">{at.host} won’t show itself in here</h3>
          <p>It refuses to be drawn inside another page, and this window is one. It can still be seen without leaving: read as it is now, or as the Wayback Machine last saved it. Signing in and playing its videos need a tab of its own.</p>
          <p className="dk-web-wider">
            {ways(href)}
            <a className="dk-web-out" href={href} target="_blank" rel="noopener noreferrer">
              Open {at.host} in a tab <RiExternalLinkLine aria-hidden="true" />
            </a>
          </p>
          <p className="dk-web-small">A YouTube link to one video does play in here, and on the picture hall’s screen: paste it in the address bar.</p>
        </div>
      )}
      {at.kind === 'read' && <Read key={`${at.of}:${turn}`} of={at.of} visit={visit} />}
      {at.kind === 'first' && <First visit={visit} recent={recent} />}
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

// A page read: its words and its links, fetched as text and drawn here. A
// link goes on in the window.
function Read({ of, visit }) {
  const [got, setGot] = useState(null);
  useEffect(() => {
    const stop = new AbortController();
    fetch(readerOf(of), { signal: stop.signal, headers: { Accept: 'text/plain' } })
      .then((r) => (r.ok ? r.text() : ''))
      .then((t) => setGot(reading(t)))
      .catch((e) => e.name !== 'AbortError' && setGot(reading('')));
    return () => stop.abort();
  }, [of]);

  return (
    <div className="dk-web-first dk-web-read" aria-live="polite" aria-busy={got === null}>
      {got === null && <p>Fetching the page’s words…</p>}
      {got && !got.blocks.length && (
        <>
          <p>Nothing readable came back from that page.</p>
          <p className="dk-web-wider">
            <button type="button" className="dk-pc-shelf" onClick={() => visit(archiveOf(of))}>
              Try the archive’s copy
            </button>
            <a className="dk-web-out" href={of} target="_blank" rel="noopener noreferrer">
              Open in a tab <RiExternalLinkLine aria-hidden="true" />
            </a>
          </p>
        </>
      )}
      {got?.blocks.length > 0 && (
        <article>
          {got.title && <h3 className="dk-pc-title">{got.title}</h3>}
          <p className="dk-web-small">Read from {of}: the words and the links, without the page’s own look.</p>
          {got.blocks.map((b, i) => {
            const inner = b.parts.map((p, j) =>
              p.href ? (
                <span key={j}>
                  <button type="button" className="dk-web-link" onClick={() => visit(p.href)}>
                    {p.t}
                  </button>{' '}
                </span>
              ) : (
                <span key={j}>{p.t}</span>
              ),
            );
            return b.kind === 'h' ? <h4 key={i}>{inner}</h4> : b.kind === 'li' ? <p key={i} className="dk-web-li">{inner}</p> : <p key={i}>{inner}</p>;
          })}
        </article>
      )}
    </div>
  );
}

// The first page: its owner's web project, in the three colours he chose.
function First({ visit, recent }) {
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
      <div className="dk-web-recent">
        <h4>Recently searched on this computer</h4>
        <ul>
          {[...recent, ...RECENT].map((w) => (
            <li key={w}>
              <button type="button" className="dk-web-link" onClick={() => visit(address(w))}>
                {w}
              </button>
            </li>
          ))}
        </ul>
      </div>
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
      <p className="dk-web-small">A YouTube link plays in here and can go on the picture hall’s screen. A site that refuses to show inside another page can be read here, or seen as the archive saved it.</p>
    </div>
  );
}
