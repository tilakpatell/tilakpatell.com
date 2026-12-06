import { useEffect, useRef, useState } from 'react';
import { RiCloseLine, RiEqualizerLine, RiSearchLine } from 'react-icons/ri';
import { PLAYLIST } from './hero';
import { OURS } from './partymusic';
import { newsOf } from './watch';

// Dickansh’s playlist, playing: what it’s playing from over the player (or
// the hype beat’s meter), and, folded behind one button, the choices: what
// to play from, the songs, and the finder. Small through the entry (no
// choices then); at the foot of the party, at the top everywhere else in
// the world. The player itself is always in sight: YouTube’s player isn’t
// to be hidden while it plays.
//
// <MusicCard music setMusic src player picked onFind onFail note compact at />
// — `music`: 'ours' (a friend's playlist for him, ./partymusic.js), 'album',
// 'full', 'score', 'hype' or 'pick' (a song from a
// pasted link, `picked` once there is one); `src` the player’s address (none
// for the beat); `onFind` opens the finder (./MusicFind.jsx); `onNews(news)`
// every word from the player (./watch.js newsOf: where it is, for the
// party's beat clock); `onSpeech` puts his speech on now; `onFail(code)`:
// the player says it can’t play this (YouTube’s error code), and the page
// puts something else on; `note` { text, href }: why it isn’t what was asked
// for, and where to hear that on YouTube itself.

const SOURCES = [
  ['ours', null], // (./names.js's `playlist`, read as it's drawn)
  ['album', 'Dhurandhar'],
  ['full', 'First album'],
  ['score', 'The score'],
  ['hype', 'Hype beat'],
];

export default function MusicCard({ music, setMusic, src, player, picked, onFind, onFail, onNews, onSpeech, note, compact, at }) {
  const [more, setMore] = useState(false);
  const [listed, setListed] = useState(false);
  const fail = useRef(onFail);
  const news = useRef(onNews);
  useEffect(() => {
    fail.current = onFail;
    news.current = onNews;
  });
  // (the player says it can't play something only once it's asked to tell)
  const from = src ? new URL(src).origin : null;
  useEffect(() => {
    if (!from) return undefined;
    const onMessage = (e) => {
      if (e.origin !== from || e.source !== player.current?.contentWindow) return;
      const said = newsOf(e.data);
      if (said?.error != null) fail.current?.(said.error);
      else if (said) news.current?.(said);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [from, src, player]);
  const listen = () => {
    const ask = () => {
      const w = player.current?.contentWindow;
      w?.postMessage(JSON.stringify({ event: 'listening', id: 'px-music', channel: 'widget' }), from);
      w?.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onError'], id: 'px-music', channel: 'widget' }), from);
    };
    ask();
    setTimeout(ask, 1500); // (once more, for a player slow to be ready)
  };
  const sources = picked ? [...SOURCES, ['pick', 'Your pick']] : SOURCES;
  const name = music === 'ours' ? OURS.name : (sources.find(([id]) => id === music)?.[1] ?? '');
  const songs = music === 'ours' ? OURS.tracks.map((t) => ({ title: t.title, who: t.who, length: `${Math.floor(t.secs / 60)}:${String(t.secs % 60).padStart(2, '0')}` })) : PLAYLIST.tracks;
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
        <iframe key={src} ref={player} className="px-player" src={src} title={`Dickansh’s playlist: ${name}`} allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" onLoad={listen} />
      ) : (
        <div className="px-hype" role="img" aria-label="The hype beat, 128 to the minute">
          {Array.from({ length: 14 }, (_, i) => (
            <span key={i} style={{ animationDelay: `${(i % 4) * -0.117}s` }} />
          ))}
        </div>
      )}
      {note && (
        <p className="px-music-note" role="status">
          {note.text}{' '}
          <a href={note.href} target="_blank" rel="noreferrer">
            Play it on YouTube
          </a>
        </p>
      )}
      {more && !compact && (
        <div id="px-music-more" className="px-music-more">
          <div className="px-seg" role="group" aria-label="What’s playing" data-n={sources.length}>
            {sources.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={music === id} onClick={() => setMusic(id)}>
                {label ?? OURS.name}
              </button>
            ))}
          </div>
          <div className="px-music-foot">
            <button type="button" className="px-back px-songs-toggle" aria-expanded={listed} onClick={() => setListed((s) => !s)}>
              {listed ? 'Hide the songs' : `The songs (${songs.length})`}
            </button>
            {onSpeech && (
              <button type="button" className="px-back" onClick={onSpeech}>
                His speech
              </button>
            )}
            <button type="button" className="px-find-open" onClick={onFind}>
              <RiSearchLine aria-hidden="true" /> Find more
            </button>
          </div>
          {listed && (
            <ol className="px-songs">
              {songs.map((t, i) => (
                <li key={`${i}-${t.title}`}>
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
