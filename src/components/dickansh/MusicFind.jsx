import { useState } from 'react';
import { RiCloseLine, RiDeleteBinLine, RiExternalLinkLine, RiGoogleFill, RiPlayFill, RiPlayList2Line, RiSearchLine, RiTvLine, RiVideoLine, RiYoutubeFill } from 'react-icons/ri';
import { GOOGLE_HOME, IDEAS, addPick, dropPick, googleFor, readPicks, resultsOf, searchUrl, thumbOf, writePicks, youtubeFor } from './picks';

// Finding more to play: Google inside the window (its videos too), YouTube's
// own search inside it where the site has a key for it, YouTube's pages in
// a tab of their own (they won't be shown inside another page), and any
// YouTube link pasted back, a video, a playlist or an album, played here
// through YouTube's player, as the music or on the stage's wall. What's
// picked is kept in the browser for next time (./picks.js).
//
// <MusicFind onPlay={(pick) => …} onWall={(pick) => …} onClose />
// a pick: { kind: 'video' | 'list', id }

// The page may run, keep its own sign-in and open tabs of its own; it may
// not take this tab anywhere (./Browser.jsx's rule).
const MAY = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox';
const local = () => (typeof window === 'undefined' ? null : window.localStorage);
const YT_KEY = import.meta.env.VITE_YOUTUBE_KEY ?? '';

export default function MusicFind({ onPlay, onWall, onClose }) {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(GOOGLE_HOME);
  const [turn, setTurn] = useState(0);
  const [link, setLink] = useState('');
  const [bad, setBad] = useState(false);
  const [picks, setPicks] = useState(() => readPicks(local()));
  const [videos, setVideos] = useState(false);
  const [found, setFound] = useState(null); // YouTube's own results, where there's a key: null, 'busy', 'failed' or a list

  const search = (text, { vids = videos } = {}) => {
    setQ(text);
    setPage(googleFor(text, { videos: vids }));
    setTurn((n) => n + 1);
    if (YT_KEY && text.trim()) {
      setFound('busy');
      fetch(searchUrl(text, YT_KEY))
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((json) => setFound(resultsOf(json)))
        .catch(() => setFound('failed'));
    }
  };
  const keep = (next) => {
    setPicks(next);
    writePicks(local(), next);
  };
  const take = (then) => {
    const { picks: next, pick } = addPick(picks, link);
    setBad(!pick);
    if (!pick) return;
    keep(next);
    setLink('');
    then(pick);
  };
  // a result of YouTube's search: kept with the picks, and played
  const use = (p, then) => {
    keep(addPick(picks, p.kind === 'list' ? `https://www.youtube.com/playlist?list=${p.id}` : p.id).picks);
    then({ kind: p.kind, id: p.id });
  };

  return (
    <div className="px-find" role="dialog" aria-modal="true" aria-labelledby="px-find-title">
      <div className="px-find-card">
        <header className="px-find-top">
          <div>
            <p className="px-kicker">Dickansh’s playlist</p>
            <h2 id="px-find-title" className="px-find-title">
              Find more to play
            </h2>
          </div>
          <button type="button" className="px-icon" aria-label="Close" autoFocus onClick={onClose}>
            <RiCloseLine aria-hidden="true" />
          </button>
        </header>

        <form
          className="px-find-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            search(q);
          }}
        >
          <label className="px-field">
            <RiSearchLine aria-hidden="true" />
            <span className="sr-only">Search for</span>
            <input type="search" value={q} placeholder="A song, a film, anything" onChange={(e) => setQ(e.target.value)} />
          </label>
          <button type="submit" className="px-find-btn">
            <RiGoogleFill aria-hidden="true" /> Search
          </button>
          <button
            type="button"
            className="px-find-btn"
            aria-pressed={videos}
            onClick={() => {
              setVideos(!videos);
              search(q, { vids: !videos });
            }}
          >
            <RiVideoLine aria-hidden="true" /> Videos
          </button>
          <a className="px-find-btn px-find-yt" href={youtubeFor(q)} target="_blank" rel="noopener noreferrer">
            <RiYoutubeFill aria-hidden="true" /> YouTube <RiExternalLinkLine aria-hidden="true" />
          </a>
        </form>
        <div className="px-ideas" role="group" aria-label="Ideas">
          {IDEAS.map((idea) => (
            <button key={idea} type="button" onClick={() => search(idea)}>
              {idea}
            </button>
          ))}
        </div>

        <div className="px-find-body">
          <div className="px-find-web">
            {Array.isArray(found) && (
              <ul className="px-found" aria-label="On YouTube">
                {found.map((p) => (
                  <li key={p.id}>
                    {p.thumb ? (
                      <img src={p.thumb} alt="" width="160" height="90" loading="lazy" referrerPolicy="no-referrer" />
                    ) : (
                      <span className="px-found-list" aria-hidden="true">
                        <RiPlayList2Line />
                      </span>
                    )}
                    <p>
                      <strong>{p.title}</strong>
                      <small>{p.by}</small>
                    </p>
                    <div className="px-pick-acts">
                      <button type="button" onClick={() => use(p, onPlay)}>
                        <RiPlayFill aria-hidden="true" /> Play
                      </button>
                      <button type="button" onClick={() => use(p, onWall)}>
                        <RiTvLine aria-hidden="true" /> Wall
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {found === 'busy' && (
              <p className="px-find-none" role="status">
                Looking on YouTube…
              </p>
            )}
            {found === 'failed' && (
              <p className="px-find-none" role="status">
                YouTube’s search didn’t answer. Google’s is below.
              </p>
            )}
            <iframe key={turn} className="px-find-page" src={page} title="Google, inside the music finder" sandbox={MAY} referrerPolicy="no-referrer" />
            <a className="px-find-out" href={page.replace('igu=1&', '').replace('?igu=1', '')} target="_blank" rel="noopener noreferrer">
              Open this in a tab <RiExternalLinkLine aria-hidden="true" />
            </a>
          </div>

          <aside className="px-find-side" aria-label="Play a YouTube link">
            <p className="px-find-how">
              Any YouTube video, playlist or album plays here, through YouTube’s own player. YouTube’s pages won’t open inside another page, so they open in a tab: copy a link from there, or from Google’s videos, and paste it here.
            </p>
            <form className="px-paste" onSubmit={(e) => (e.preventDefault(), take(onPlay))}>
              <label className="px-field">
                <span className="sr-only">A YouTube link</span>
                <input
                  value={link}
                  placeholder="Paste a YouTube link"
                  aria-invalid={bad || undefined}
                  aria-describedby={bad ? 'px-paste-bad' : undefined}
                  onChange={(e) => {
                    setLink(e.target.value);
                    setBad(false);
                  }}
                />
              </label>
              {bad && (
                <p id="px-paste-bad" className="px-paste-bad" role="alert">
                  That isn’t a YouTube link.
                </p>
              )}
              <div className="px-paste-acts">
                <button type="submit" className="px-cta">
                  <RiPlayFill aria-hidden="true" /> Play it
                </button>
                <button type="button" className="px-cta px-cta-ghost" onClick={() => take(onWall)}>
                  <RiTvLine aria-hidden="true" /> On the wall
                </button>
              </div>
            </form>

            <h3 className="px-find-h">Your picks</h3>
            {picks.length ? (
              <ul className="px-picks">
                {picks.map((p) => (
                  <li key={p.id}>
                    {thumbOf(p) ? (
                      <img src={thumbOf(p)} alt="" width="96" height="54" loading="lazy" referrerPolicy="no-referrer" />
                    ) : (
                      <span className="px-found-list" aria-hidden="true">
                        <RiPlayList2Line />
                      </span>
                    )}
                    <div className="px-pick-acts">
                      <button type="button" onClick={() => onPlay({ kind: p.kind, id: p.id })}>
                        <RiPlayFill aria-hidden="true" /> {p.kind === 'list' ? 'Play the list' : 'Play'}
                      </button>
                      <button type="button" onClick={() => onWall({ kind: p.kind, id: p.id })}>
                        <RiTvLine aria-hidden="true" /> Wall
                      </button>
                      <button type="button" aria-label="Take it off your picks" onClick={() => keep(dropPick(picks, p.id))}>
                        <RiDeleteBinLine aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-find-none">Nothing yet. What you play from a link is kept here for next time.</p>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
