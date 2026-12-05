import { useEffect, useRef, useState } from 'react';
import { newsOf, stillOf, wallAfter } from './watch';

// The party’s video wall: YouTube’s player, laid on the stage’s screen where
// the scene says it is (./HeroEntry.jsx moves this box each frame), and over
// it a still of what’s on, with what it is, until the player says it’s
// playing. So the wall is never a black slab while YouTube starts, or when
// it won’t play here. Once it plays the still is gone for good: YouTube’s
// player is never covered while it plays.
//
// <PartyWall ref src pick title by w h /> — `ref` the box that’s laid on the
// wall; `src` the player’s address (./hero.js embedPick, the wall’s muted
// loop); `pick` { kind, id } what’s on; `title` and `by` what it’s called
// and whose it is; `w` × `h` the box.

const SAYS = {
  still: 'On in a moment',
  slow: 'Waiting on YouTube',
  refused: 'YouTube won’t play it here',
};
const SLOW = 15000; // (ms with no word from the player before it’s said to be slow)

export default function PartyWall({ ref, src, pick, title, by, w, h }) {
  const frame = useRef(null);
  const [shows, setShows] = useState('still');
  const [slow, setSlow] = useState(false);
  const [still, setStill] = useState(() => stillOf(pick));
  const from = src ? new URL(src).origin : null;

  useEffect(() => {
    if (!from) return undefined;
    const onMessage = (e) => {
      if (e.origin !== from || e.source !== frame.current?.contentWindow) return;
      setShows((s) => wallAfter(s, newsOf(e.data)));
    };
    window.addEventListener('message', onMessage);
    const t = setTimeout(() => setSlow(true), SLOW);
    return () => {
      window.removeEventListener('message', onMessage);
      clearTimeout(t);
    };
  }, [from]);
  // (the player tells only once it's asked to)
  const listen = () => {
    const ask = () => {
      const win = frame.current?.contentWindow;
      win?.postMessage(JSON.stringify({ event: 'listening', id: 'hx-wall', channel: 'widget' }), from);
      for (const what of ['onStateChange', 'onError']) win?.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: [what], id: 'hx-wall', channel: 'widget' }), from);
    };
    ask();
    setTimeout(ask, 1500);
  };
  const says = shows === 'refused' ? 'refused' : slow ? 'slow' : 'still';

  return (
    <div ref={ref} className="hx-wall" style={{ visibility: 'hidden' }}>
      {src && <iframe ref={frame} src={src} title={`${title}, on the party’s wall`} width={w} height={h} allow="autoplay; encrypted-media" referrerPolicy="strict-origin-when-cross-origin" tabIndex={-1} onLoad={listen} />}
      {shows !== 'playing' && (
        <div className="hx-wall-still" data-says={says} aria-hidden="true">
          {still && <img src={still} alt="" onError={() => setStill(null)} />}
          <div className="hx-wall-words">
            {by && <p className="hx-wall-by">{by}</p>}
            <p className="hx-wall-title">{title}</p>
            <p className="hx-wall-say">{SAYS[says]}</p>
          </div>
        </div>
      )}
    </div>
  );
}
