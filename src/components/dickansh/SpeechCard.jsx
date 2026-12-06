import { useEffect, useRef } from 'react';
import { RiCloseLine } from 'react-icons/ri';
import { embedFor } from './hero';
import { nameOf } from './names';
import { SPEECH } from './partymusic';
import { newsOf } from './watch';

// His speech at graduation, over the music (the page ducks the music under
// it, ./HeroEntry.jsx): YouTube's own player, small, in sight beside the
// music, with its name over it. It says when he's done (the player's ended
// state) so the music comes back up.
//
// <SpeechCard origin onEnd onClose />

export default function SpeechCard({ origin, onEnd, onClose }) {
  const frame = useRef(null);
  const src = embedFor(SPEECH.id, { origin });
  const from = new URL(src).origin;
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  });
  useEffect(() => {
    const onMessage = (e) => {
      if (e.origin !== from || e.source !== frame.current?.contentWindow) return;
      const news = newsOf(e.data);
      if (news?.state === 0 || news?.error != null) end.current?.();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [from]);
  const listen = () => {
    const ask = () => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'px-speech', channel: 'widget' }), from);
    ask();
    setTimeout(ask, 1500);
  };
  return (
    <aside className="px-speech" aria-label="His speech">
      <header className="px-music-top">
        <div className="px-music-say">
          <p className="px-kicker">On the mic</p>
          <p className="px-music-name">
            His speech <span>· {nameOf('speechNote')}</span>
          </p>
        </div>
        <button type="button" className="px-icon" aria-label="Stop his speech" onClick={onClose}>
          <RiCloseLine aria-hidden="true" />
        </button>
      </header>
      <iframe ref={frame} className="px-player" src={src} title={SPEECH.title} allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" onLoad={listen} />
    </aside>
  );
}
