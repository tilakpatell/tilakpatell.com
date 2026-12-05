import { useState } from 'react';
import { RiCloseLine, RiEqualizerLine, RiSearchLine } from 'react-icons/ri';
import { PLAYLIST } from './hero';

// Dickansh’s playlist, playing: what it’s playing from over the player (or
// the hype beat’s meter), and, folded behind one button, the choices: what
// to play from, the songs, and the finder. Small through the entry (no
// choices then); at the foot of the party, at the top everywhere else in
// the world. The player itself is always in sight: YouTube’s player isn’t
// to be hidden while it plays.
//
// <MusicCard music setMusic src player picked onFind compact at /> — `music`:
// 'album', 'full', 'score', 'hype' or 'pick' (a song from a pasted link,
// `picked` once there is one); `src` the player’s address (none for the
// beat); `onFind` opens the finder (./MusicFind.jsx).

const SOURCES = [
  ['album', 'Dhurandhar'],
  ['full', 'First album'],
  ['score', 'The score'],
  ['hype', 'Hype beat'],
];

export default function MusicCard({ music, setMusic, src, player, picked, onFind, compact, at }) {
  const [more, setMore] = useState(false);
  const [songs, setSongs] = useState(false);
  const sources = picked ? [...SOURCES, ['pick', 'Your pick']] : SOURCES;
  const name = sources.find(([id]) => id === music)?.[1] ?? '';
  return (
    <aside className="px-music" aria-label={PLAYLIST.name} data-compact={compact || undefined} data-at={at}>
      <header className="px-music-top">
        <div className="px-music-say">
          <p className="px-kicker">Now playing</p>
          <p className="px-music-name">
            {name} <span>· {PLAYLIST.name}</span>
          </p>
        </div>
        {!compact && (
          <button type="button" className="px-icon" aria-label="What to play" aria-expanded={more} aria-controls="px-music-more" onClick={() => setMore((m) => !m)}>
            <RiEqualizerLine aria-hidden="true" />
          </button>
        )}
        <button type="button" className="px-icon" aria-label="Stop the music" onClick={() => setMusic(null)}>
          <RiCloseLine aria-hidden="true" />
        </button>
      </header>
      {src ? (
        <iframe key={src} ref={player} className="px-player" src={src} title="Dickansh’s playlist: Dhurandhar" allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" />
      ) : (
        <div className="px-hype" role="img" aria-label="The hype beat, 128 to the minute">
          {Array.from({ length: 14 }, (_, i) => (
            <span key={i} style={{ animationDelay: `${(i % 4) * -0.117}s` }} />
          ))}
        </div>
      )}
      {more && !compact && (
        <div id="px-music-more" className="px-music-more">
          <div className="px-seg" role="group" aria-label="What’s playing" data-n={sources.length}>
            {sources.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={music === id} onClick={() => setMusic(id)}>
                {label}
              </button>
            ))}
          </div>
          <div className="px-music-foot">
            <button type="button" className="px-back px-songs-toggle" aria-expanded={songs} onClick={() => setSongs((s) => !s)}>
              {songs ? 'Hide the songs' : `The songs (${PLAYLIST.tracks.length})`}
            </button>
            <button type="button" className="px-find-open" onClick={onFind}>
              <RiSearchLine aria-hidden="true" /> Find more
            </button>
          </div>
          {songs && (
            <ol className="px-songs">
              {PLAYLIST.tracks.map((t) => (
                <li key={t.title}>
                  <span>
                    <strong>{t.title}</strong>
                    <small>{t.who}</small>
                  </span>
                  <time>{t.length}</time>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </aside>
  );
}
