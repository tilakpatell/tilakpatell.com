import { useEffect, useRef, useState } from 'react';
import { RiSkipForwardLine } from 'react-icons/ri';
import { CLIP, embedFor } from './hero';
import { PLAYER } from './watch';

// The real entry: the birthday video's 2:30 to 3:55, the night he came in,
// played out loud over the party's slow motion between the boom and the
// walk down the carpet (./hero.js holds the entry's clock there). It ends
// when YouTube's player says the clip is over (it's asked to say how it's
// getting on), or when it's skipped; and if the player never says a word
// (blocked, offline), after the clip's own length and a little.
//
// <HeroReel origin onDone onSkip /> — onDone: on with the entry; onSkip:
// straight to the party.

const LONG = CLIP.end - CLIP.start;

export default function HeroReel({ origin, onDone, onSkip }) {
  const frame = useRef(null);
  const [at, setAt] = useState(0); // seconds into the clip
  const done = useRef(false);
  const finish = useRef(onDone);
  useEffect(() => {
    finish.current = onDone;
  });
  const on = () => {
    if (done.current) return;
    done.current = true;
    finish.current();
  };

  useEffect(() => {
    const end = () => {
      if (done.current) return;
      done.current = true;
      finish.current();
    };
    let timer = setTimeout(end, (LONG + 20) * 1000);
    const onMessage = (e) => {
      if (e.origin !== PLAYER || e.source !== frame.current?.contentWindow) return;
      let data;
      try {
        data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      const info = data?.info;
      const state = data?.event === 'onStateChange' ? info : info?.playerState;
      if (state === 0) end();
      if (Number.isFinite(info?.currentTime)) {
        const t = Math.max(0, info.currentTime - CLIP.start);
        setAt(t);
        // (it ends with the clip, give or take; not while it's paused)
        clearTimeout(timer);
        if (state !== 2) timer = setTimeout(end, (LONG - t + 6) * 1000);
        if (t >= LONG) end();
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
    };
  }, []);

  // (the player only says how it's getting on once it's asked to)
  const listen = () => {
    const w = frame.current?.contentWindow;
    w?.postMessage(JSON.stringify({ event: 'listening', id: 'hx-reel', channel: 'widget' }), PLAYER);
    w?.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'], id: 'hx-reel', channel: 'widget' }), PLAYER);
  };
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  return (
    <section className="hx-reel" aria-labelledby="hx-reel-title">
      <div className="hx-reel-card">
        <header className="hx-reel-top">
          <p className="px-kicker">The real entry · from the 16th, 2:30 to 3:55</p>
          <h2 id="hx-reel-title" className="hx-reel-title">
            The night he walked in
          </h2>
        </header>
        <div className="hx-reel-screen">
          <iframe
            ref={frame}
            src={embedFor(CLIP.id, { origin, start: CLIP.start, end: CLIP.end })}
            title="The hero’s entry at Eepsitha and Eekansh’s 16th, 2:30 to 3:55"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={listen}
          />
        </div>
        <div className="hx-reel-foot">
          <div className="hx-reel-time" role="progressbar" aria-label="The clip" aria-valuemin={0} aria-valuemax={LONG} aria-valuenow={Math.round(at)} aria-valuetext={`${clock(CLIP.start + at)} of 3:55`}>
            <span style={{ transform: `scaleX(${Math.min(1, at / LONG)})` }} />
          </div>
          <span className="hx-reel-clock">
            {clock(CLIP.start + at)} / {clock(CLIP.end)}
          </span>
          <button type="button" className="px-cta" onClick={on}>
            <RiSkipForwardLine aria-hidden="true" /> On to the carpet
          </button>
          <button type="button" className="px-cta px-cta-ghost" onClick={onSkip}>
            Skip to the party
          </button>
        </div>
      </div>
    </section>
  );
}
