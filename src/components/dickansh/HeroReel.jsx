import { useEffect, useRef, useState } from 'react';
import { RiSkipForwardLine } from 'react-icons/ri';
import { CLIP, embedFor } from './hero';
import { PLAYERS, faultOf, newsOf, onYouTube } from './watch';
import { nameOf } from './names';

// The real entry: the birthday video's 2:30 to 3:55, the night he came in,
// played out loud over the party's slow motion between the boom and the
// walk down the carpet (./hero.js holds the entry's clock there). It ends
// when YouTube's player says the clip is over (it's asked to say how it's
// getting on), or when it's skipped; and if the player never says a word
// (blocked, offline), after the clip's own length and a little. If the
// player says it can't play it, YouTube's own player is asked next (./watch.js
// PLAYERS); if that can't either, the reel says so, offers the clip on
// YouTube itself, and goes on in a moment. If it hasn't started after a while
// (a browser that wouldn't let it start on its own), it says how to.
//
// <HeroReel origin onDone onSkip /> — onDone: on with the entry; onSkip:
// straight to the party.

const LONG = CLIP.end - CLIP.start;
const STALL = 14; // seconds without the clip moving before it's said how to start it
const AFTER = 9; // seconds the reel waits on, once it's said the clip can't play
const ON_YOUTUBE = `${onYouTube(CLIP.id)}&t=${CLIP.start}s`;
const SAYS = {
  gone: 'The birthday video is gone from YouTube.',
  owner: 'Its owner only lets the birthday video play on YouTube itself.',
  fault: 'YouTube won’t play the clip here.',
};

export default function HeroReel({ origin, onDone, onSkip }) {
  const frame = useRef(null);
  const [at, setAt] = useState(0); // seconds into the clip
  const [turn, setTurn] = useState(0); // which of PLAYERS it's asked of
  const [fault, setFault] = useState(null); // what it can't play, said (./watch.js FAULTS' keys)
  const [stuck, setStuck] = useState(false);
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
    let moved = false;
    const stall = setTimeout(() => !moved && setStuck(true), STALL * 1000);
    const onMessage = (e) => {
      if (e.origin !== PLAYERS[turn] || e.source !== frame.current?.contentWindow) return;
      const news = newsOf(e.data);
      if (!news) return;
      if (news.error != null) {
        const what = faultOf(news.error, turn);
        if (what === 'again') setTurn(turn + 1);
        else {
          setFault(what);
          clearTimeout(timer);
          timer = setTimeout(end, AFTER * 1000);
        }
        return;
      }
      if (news.state === 0) end();
      if (news.state === 1 || (news.time ?? 0) > CLIP.start + 0.5) {
        moved = true;
        setStuck(false);
      }
      if (news.time != null) {
        const t = Math.max(0, news.time - CLIP.start);
        setAt(t);
        // (it ends with the clip, give or take; not while it's paused)
        clearTimeout(timer);
        if (news.state !== 2) timer = setTimeout(end, (LONG - t + 6) * 1000);
        if (t >= LONG) end();
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      clearTimeout(timer);
      clearTimeout(stall);
      window.removeEventListener('message', onMessage);
    };
  }, [turn]);

  // (the player only says how it's getting on, or that it can't, once it's asked to)
  const listen = () => {
    const w = frame.current?.contentWindow;
    w?.postMessage(JSON.stringify({ event: 'listening', id: 'hx-reel', channel: 'widget' }), PLAYERS[turn]);
    for (const ev of ['onStateChange', 'onError']) w?.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: [ev], id: 'hx-reel', channel: 'widget' }), PLAYERS[turn]);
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
            key={turn}
            ref={frame}
            src={embedFor(CLIP.id, { origin, start: CLIP.start, end: CLIP.end, player: PLAYERS[turn] })}
            title={`The hero’s entry at ${nameOf('birthdayShort')}, 2:30 to 3:55`}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={listen}
          />
        </div>
        {(fault || stuck) && (
          <p className="hx-reel-say" role="status">
            {fault ? `${SAYS[fault]} On to the carpet in a moment.` : 'Not playing? Press play on the player, or'}{' '}
            <a href={ON_YOUTUBE} target="_blank" rel="noreferrer">
              {fault ? 'Watch it on YouTube' : 'watch it on YouTube'}
            </a>
          </p>
        )}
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
