import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { RiCloseLine, RiImageLine, RiMusic2Line, RiPictureInPicture2Line, RiSkipForwardLine, RiVolumeMuteLine, RiVolumeUpLine, RiZoomInLine } from 'react-icons/ri';
import { CLIP, embedFor } from './hero';
import { PLAYERS, newsOf, onYouTube } from './watch';
import { LONG, clipAfter, clipStart, cornerOf, nextView } from './clipplay';
import { nameOf } from './names';
import { useMediaQuery } from '../../lib/hooks';

// The real entry: the birthday video's 2:30 to 3:55, in YouTube's own player,
// in sight, one player shown three ways (`view`, the entry's to say, changed
// while it plays without a second player): 'large' in the middle (the clip
// first, before the 3D entry, which waits for it), 'side' small in a corner
// while the 3D entry goes on at full size under it, its sound the entry's, or
// 'bar', folded to a small picture and its strip that stays on the screen,
// heard rather than watched (./clipplay.js: how the visitor has it, kept). It's
// made at the press that starts the entry, cued at 2:30 and paused, and told
// to play (`playing`) at the press for the clip first, else at the boom; a browser that won't
// start it with sound has it muted with "Tap for sound" over it, one that
// won't start it at all the words and the link to YouTube. Its rules are
// ./clipplay.js's (tested with a stand-in for the player). In the entry it
// stands top right under the slow motion's bar, at the party bottom right
// (over the jump on a touch screen while walking), and it stays into the
// party till the clip ends or it's closed; the party's music waits for it
// (./HeroEntry.jsx's `reel`). Its place is a transform on its own layer,
// set on a resize, a move or a size, never a frame; its time is drawn through
// refs, never React's state. M is its sound, B turns its view round (side,
// large, the bar), the controller's cross its sound, view and close (./pad.js
// clipPadAction).
//
// <HeroClip ref origin sound playing view onView held at walking onGone /> —
// ref.current: { sound(), turn() (the next view), close(), small() → whether
// it was large (Esc's first step: to the side) }; `sound` false (the site's
// sound off) starts it muted; `held`: the entry waits for it (its close is a
// skip on to the entry); `at` 'entry' or 'party'; onView(view): a view
// asked for from its strip; onGone(): over, closed or won't play.

const SAYS = {
  gone: 'The birthday video is gone from YouTube.',
  owner: 'Its owner only lets it play on YouTube itself.',
  fault: 'YouTube won’t play the clip here.',
};
const ON_YOUTUBE = `${onYouTube(CLIP.id)}&t=${CLIP.start}s`;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const now = () => performance.now() / 1000;

export default function HeroClip({ ref, origin, sound: loud = true, playing = false, view = 'side', onView, held = false, at = 'entry', walking = false, onGone }) {
  const touch = useMediaQuery('(pointer: coarse)');
  const frame = useRef(null);
  const box = useRef(null);
  const bar = useRef(null);
  const time = useRef(null);
  const st = useRef(clipStart({ muted: !loud }));
  const gone = useRef(onGone);
  gone.current = onGone;
  const ended = useRef(false);
  // (what's drawn of the state: changed only when it does, a handful of times in all)
  const [shown, setShown] = useState({ turn: 0, muted: !loud, quiet: false, fault: null, stuck: false });

  const post = (func) => {
    const w = frame.current?.contentWindow;
    w?.postMessage(JSON.stringify({ event: 'command', func, args: [], id: 'hx-clip', channel: 'widget' }), PLAYERS[st.current.turn]);
  };
  const step = (ev) => {
    if (ended.current) return;
    const r = clipAfter(st.current, ev);
    const was = st.current;
    st.current = r.state;
    for (const f of r.send) post(f);
    const s = r.state;
    if (s.turn !== was.turn || s.muted !== was.muted || s.quiet !== was.quiet || s.fault !== was.fault || s.stuck !== was.stuck) setShown({ turn: s.turn, muted: s.muted, quiet: s.quiet, fault: s.fault, stuck: s.stuck });
    if (s.at !== was.at) {
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, s.at / LONG)})`;
      if (time.current) time.current.textContent = clock(CLIP.start + s.at);
    }
    if (r.gone) {
      ended.current = true;
      gone.current?.();
    }
  };
  const stepRef = useRef(step);
  stepRef.current = step;

  // what the player says (only the one asked, from its own window)
  useEffect(() => {
    const onMessage = (e) => {
      if (e.origin !== PLAYERS[st.current.turn] || e.source !== frame.current?.contentWindow) return;
      const news = newsOf(e.data);
      if (news) stepRef.current({ type: 'news', news, t: now() });
    };
    window.addEventListener('message', onMessage);
    const tick = setInterval(() => stepRef.current({ type: 'tick', t: now() }), 500);
    return () => {
      window.removeEventListener('message', onMessage);
      clearInterval(tick);
    };
  }, []);
  // the boom: play
  useEffect(() => {
    if (playing) stepRef.current({ type: 'play', t: now() });
  }, [playing]);

  // (the player says how it's getting on only once it's asked to)
  const listen = () => {
    const w = frame.current?.contentWindow;
    const to = PLAYERS[st.current.turn];
    w?.postMessage(JSON.stringify({ event: 'listening', id: 'hx-clip', channel: 'widget' }), to);
    for (const ev of ['onStateChange', 'onError']) w?.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: [ev], id: 'hx-clip', channel: 'widget' }), to);
    step({ type: 'loaded' });
  };

  // its corner: a transform and a width, set when the screen, the place or the size changes
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const lay = () => {
      const nav = parseFloat(getComputedStyle(el).getPropertyValue('--nav-h')) || 68;
      const host = el.offsetParent ?? document.documentElement;
      const w = host.clientWidth;
      const h = host.clientHeight;
      const c = cornerOf({ w, h, at, view, touch, walking, nav });
      el.style.width = `${c.width}px`;
      el.style.transform = `translate3d(${w - c.right - c.width}px, ${c.top}px, 0)`;
    };
    lay();
    window.addEventListener('resize', lay);
    return () => window.removeEventListener('resize', lay);
  }, [at, view, touch, walking]);

  const sound = () => step({ type: 'sound' });
  const close = () => step({ type: 'close' });
  useImperativeHandle(ref, () => ({
    sound,
    close,
    turn: () => onView?.(nextView(view)),
    small: () => {
      if (view !== 'large') return false;
      onView?.('side');
      return true;
    },
  }));

  const { turn, muted, quiet, fault, stuck } = shown;
  return (
    <aside ref={box} className="hx-clip" data-at={at} data-view={view} aria-label="The real entry: the birthday video, 2:30 to 3:55">
      <div className="hx-clip-screen">
        <iframe
          key={turn}
          ref={frame}
          src={embedFor(CLIP.id, { origin, start: CLIP.start, end: CLIP.end, player: PLAYERS[turn], autoplay: false })}
          title={`The hero’s entry at ${nameOf('birthdayShort')}, 2:30 to 3:55`}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={listen}
        />
        {quiet && !fault && !stuck && (
          <button type="button" className="hx-clip-tap" onClick={sound}>
            <RiVolumeUpLine aria-hidden="true" /> Tap for sound
          </button>
        )}
        {(fault || stuck) && (
          <p className="hx-clip-say" role="status">
            {fault ? `${SAYS[fault]} ` : 'Not playing? Press play on it, or '}
            <a href={ON_YOUTUBE} target="_blank" rel="noreferrer">
              {fault ? 'Watch it on YouTube' : 'watch it on YouTube'}
            </a>
          </p>
        )}
      </div>
      <div className="hx-clip-strip">
        <span className="hx-clip-line" aria-hidden="true">
          <span ref={bar} />
        </span>
        {view === 'bar' && (fault || stuck) ? (
          <a className="hx-clip-name hx-clip-yt" href={ON_YOUTUBE} target="_blank" rel="noreferrer">
            {fault ? 'Won’t play here: on YouTube' : 'Not playing? On YouTube'}
          </a>
        ) : (
          <span className="hx-clip-name">{view === 'large' && held ? 'The real entry · then the 3D entry' : 'The real entry'}</span>
        )}
        <span ref={time} className="hx-clip-time" aria-hidden="true">
          {clock(CLIP.start)}
        </span>
        <button type="button" className="hx-clip-btn" aria-pressed={!muted} aria-label={muted ? 'Sound on (M)' : 'Sound off (M)'} title={muted ? 'Sound on (M)' : 'Sound off (M)'} onClick={sound}>
          {muted ? <RiVolumeMuteLine aria-hidden="true" /> : <RiVolumeUpLine aria-hidden="true" />}
        </button>
        {view === 'bar' ? (
          <button type="button" className="hx-clip-btn" aria-label="Bring the picture back (B)" title="Bring the picture back (B)" onClick={() => onView?.('side')}>
            <RiImageLine aria-hidden="true" />
          </button>
        ) : (
          <>
            <button type="button" className="hx-clip-btn" aria-pressed={view === 'large'} aria-label={view === 'large' ? 'To the side, the entry under it' : 'Large'} title={view === 'large' ? 'To the side, the entry under it' : 'Large'} onClick={() => onView?.(view === 'large' ? 'side' : 'large')}>
              {view === 'large' ? <RiPictureInPicture2Line aria-hidden="true" /> : <RiZoomInLine aria-hidden="true" />}
            </button>
            <button type="button" className="hx-clip-btn" aria-label="Just the sound" title="Just the sound" onClick={() => onView?.('bar')}>
              <RiMusic2Line aria-hidden="true" />
            </button>
          </>
        )}
        <button type="button" className="hx-clip-btn" aria-label={held ? 'Skip it: on to the entry' : 'Close the clip'} title={held ? 'Skip it: on to the entry' : 'Close the clip'} onClick={close}>
          {held ? <RiSkipForwardLine aria-hidden="true" /> : <RiCloseLine aria-hidden="true" />}
        </button>
      </div>
    </aside>
  );
}
