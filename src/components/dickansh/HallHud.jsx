import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PlayersChip } from '../../runtime/hud';
import { useTravellers } from '../middleearth/shared/travellers';
import { useOnline } from '../universe/shared/online';
import { roomOf } from './hall';
import { joinParty } from './party';
import { DRIFT, FAULTS, PLAYERS, embedOf, faultOf, jumped, onYouTube, quadCss, showOf, videoOf, whereAt } from './watch';

import WalkAs from './WalkAs';
import QuizCard from './QuizCard';
import './picturehall.css';

// The picture hall's own controls, while you're at it: who else is in (the
// site's link, once you've gone online), your voice among theirs
// (./party.js), and what's on the screen. A video put on plays for everyone
// in the hall at the same second (./watch.js): each browser plays its own
// copy, laid where the scene says the hall's screen is, or over the whole
// page in full picture. The player is YouTube's, in a frame; it's spoken to
// and listened to by messages, with no script of theirs here.
//
// On the hall's screen the player is under the canvas, not over it (`under`,
// the page's layer there): the scene cuts the screen out of its picture
// while a video's on (./talkies.js), so the video shows through and whoever
// stands or sits in front of the screen is in front of the film, as in a
// hall. Laid over the canvas it hid them: a head in front of the screen went
// behind the picture.
//
// `queued`: a video picked somewhere else (the net centre's computer) to be
// put on here; `sat`: you're in a seat; onParty(): a video's on while you're
// sat, which is the watch party. `museum` and `photos` (the sealed value and
// the wall's photos, opened) are the quiz's (./QuizCard.jsx).

const W = 1280; // the frame, before it's laid on the screen
const H = 720;
const SETTLE = 2500; // ms a player is left alone after it's told something
const say = (frame, body, to) => frame?.contentWindow?.postMessage(JSON.stringify(body), to);

export default function HallHud({ view, exhibits, museum = null, photos = [], walking, sat = false, under = null, queued = null, onQueued = () => {}, onParty = () => {} }) {
  const online = useOnline();
  const name = online?.name ?? null;
  const [room, setRoom] = useState(null);
  const [show, setShow] = useState(null);
  const [full, setFull] = useState(false);
  const [adding, setAdding] = useState(false);
  const [link, setLink] = useState('');
  const [bad, setBad] = useState(false);
  const [voice, setVoice] = useState('off'); // 'off' | 'asking' | 'on' | 'refused'
  const [muted, setMuted] = useState(false);
  const [lines, setLines] = useState(0);
  const [talking, setTalking] = useState(false);
  const [stuck, setStuck] = useState(false);
  // which player the video's asked of (./watch.js's PLAYERS), and what it said it can't do
  const [turn, setTurn] = useState({ vid: null, n: 0 });
  const [fault, setFault] = useState(null);
  const [title, setTitle] = useState('');
  // (folded away on a small screen, where it would lie over the hall's own)
  const [open, setOpen] = useState(() => window.innerWidth >= 900);
  const [quiz, setQuiz] = useState(false);
  const party = useRef(null);
  const frame = useRef(null);
  const reel = useRef(null);
  const stage = useRef(null);
  const player = useRef(null);
  // (who you walk as, for Walk as: ./WalkAs.jsx)
  const whoNow = useCallback(() => view.current?.who() ?? null, [view]);
  const whoRef = useRef(null);
  const [eyes, setEyes] = useState(false);
  const showRef = useRef(null);
  showRef.current = show;
  const vid = show?.v ?? null;

  // the hall's room and key, from the museum as opened: the same for everyone it opens for
  useEffect(() => {
    let gone = false;
    roomOf(JSON.stringify(exhibits))
      .then((r) => !gone && setRoom(r))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [exhibits]);

  const trav = useTravellers(room?.room ?? 'hall', walking && Boolean(room), {
    bound: 30,
  });
  const link0 = trav.ref;
  useEffect(() => {
    if (!walking) return undefined;
    const beat = setInterval(() => {
      const v = view.current;
      if (!v) return;
      link0.current?.pose(v.walker());
      // (each as who they've said they walk as: the party's word, by name)
      const figs = party.current?.people();
      v.others((link0.current?.list() ?? []).map((row) => ({ ...row, ...(figs?.get(row.name) ?? null) })));
      const mine = v.who();
      if (mine && mine !== whoRef.current) {
        whoRef.current = mine;
        party.current?.hail();
      }
    }, 100);
    const v = view.current;
    return () => {
      clearInterval(beat);
      v?.others([]);
    };
  }, [walking, link0, view]);

  useEffect(() => {
    if (!trav.on || !room) return undefined;
    let gone = false;
    let mine = null;
    (async () => {
      // (the QA scripts can hand in a room of their own, in development only)
      const join = import.meta.env.DEV && window.__TOWN_RELAY__ ? await window.__TOWN_RELAY__() : (await import('../universe/shared/room')).joinAsVisitor;
      if (gone) return;
      mine = joinParty({
        join,
        room: room.room,
        key: room.key,
        name: name ?? 'Friend',
        // (who you walk as, said with your name: the others draw you as them)
        me: () => view.current?.who() ?? null,
        onShow: setShow,
      });
      party.current = mine;
      // (what you'd put on before going online is the room's to hear of too)
      if (showRef.current?.v) mine.put(showRef.current);
    })().catch(() => {});
    return () => {
      gone = true;
      mine?.leave();
      party.current = null;
      setVoice('off');
      setLines(0);
      setTalking(false);
    };
  }, [trav.on, room, name, view]);

  const put = useCallback((next) => {
    setShow(next);
    party.current?.put(next);
  }, []);
  const by = name ?? 'me';
  // a video sent over from the computer: on, from its start
  useEffect(() => {
    if (!queued) return;
    put(showOf(queued, 0, true, Date.now(), by));
    onQueued();
  }, [queued, put, by, onQueued]);
  // (sat with a video on: that's a watch party)
  useEffect(() => {
    if (sat && vid) onParty();
  }, [sat, vid, onParty]);
  // what the museum itself has to show: its exhibits' own videos
  const picks = useMemo(() => exhibits.map((ex) => ({ v: videoOf(ex.link?.href), title: ex.title })).filter((p) => p.v), [exhibits]);
  const tell = useCallback((func, args = []) => {
    if (player.current) player.current.settle = Date.now() + SETTLE;
    say(frame.current, { event: 'command', func, args }, PLAYERS[tried.current]);
  }, []);

  // the player's address: made once a video, at the second the show's at then
  const n = turn.vid === vid ? turn.n : 0;
  const tried = useRef(0);
  tried.current = n;
  const src = useMemo(() => (vid ? embedOf(showRef.current, Date.now(), window.location.origin, PLAYERS[n]) : null), [vid, n]);

  // listening to the player: where it is, and whether a hand's been on it
  useEffect(() => {
    if (!vid) return undefined;
    const st = {
      vid,
      fresh: true,
      t: null,
      state: -1,
      last: null,
      settle: Date.now() + SETTLE + 1500,
      fixed: 0,
      since: Date.now(),
      heard: false,
      own: null,
    };
    player.current = st;
    setStuck(false);
    setFault(null);
    if (n === 0) setTitle('');
    const from = PLAYERS[n];
    let asked = false;
    const judge = () => {
      const s = showRef.current;
      const now = Date.now();
      if (!s?.v || s.v !== vid || st.t === null) return;
      const read = { t: st.t, at: now };
      const prev = st.last;
      st.last = read;
      setStuck(s.on && (st.state === -1 || st.state === 5) && now - st.since > 4000);
      if (now < st.settle) return;
      const mine = (on) => {
        st.own = showOf(vid, st.t, on, now, by);
        st.settle = now + 1200;
        put(st.own);
      };
      // a hand on the player itself (full picture): its word is the room's
      if (st.state === 2 && s.on) mine(false);
      else if (st.state === 1 && !s.on) mine(true);
      else if (prev && (st.state === 1 || st.state === 3) && jumped(prev, read)) mine(s.on);
      else if (st.state === 1 && s.on && Math.abs(st.t - whereAt(s, now)) > DRIFT && now - st.fixed > 5000) {
        // (fallen behind, or run ahead: put right here, and no one else's concern)
        st.fixed = now;
        tell('seekTo', [whereAt(s, now), true]);
      }
    };
    const onMessage = (e) => {
      if (e.origin !== from || e.source !== frame.current?.contentWindow) return;
      let d = e.data;
      try {
        if (typeof d === 'string') d = JSON.parse(d);
      } catch {
        return;
      }
      // (told of what it can't play, as well as of what it's playing)
      if (!asked) {
        asked = true;
        say(frame.current, { event: 'command', func: 'addEventListener', args: ['onError'], id: 'hall', channel: 'widget' }, from);
      }
      if (d?.event === 'onError') {
        const what = faultOf(Number(d.info), n);
        // (the other player first: now and then it plays what this one won't)
        if (what === 'again') setTurn({ vid, n: n + 1 });
        else setFault(what);
        return;
      }
      const info = d?.info;
      if (!info || typeof info !== 'object') return;
      st.heard = true;
      if (typeof info.playerState === 'number') st.state = info.playerState;
      if (typeof info.currentTime === 'number') st.t = info.currentTime;
      if (typeof info.videoData?.title === 'string') setTitle(info.videoData.title.slice(0, 90));
      judge();
    };
    window.addEventListener('message', onMessage);
    // (the player says nothing until it's asked to, and isn't there to ask at first)
    const ask = setInterval(
      () =>
        !st.heard &&
        say(
          frame.current,
          {
            event: 'listening',
            id: 'hall',
            channel: 'widget',
          },
          from,
        ),
      400,
    );
    return () => {
      window.removeEventListener('message', onMessage);
      clearInterval(ask);
      player.current = null;
    };
  }, [vid, n, by, put, tell]);

  // the room's word, told to the player
  useEffect(() => {
    const st = player.current;
    if (!show?.v || !st || st.vid !== show.v) return;
    if (st.fresh) {
      st.fresh = false; // (a new video opens at its second by its address)
      return;
    }
    if (st.own === show) return; // (the player's own word, back from the room)
    st.since = Date.now();
    tell('seekTo', [whereAt(show, Date.now()), true]);
    tell(show.on ? 'playVideo' : 'pauseVideo');
  }, [show, tell]);

  // on the hall's screen, wherever the scene says that is on the page
  useEffect(() => {
    const v = view.current;
    const el = reel.current;
    if (!vid || full || !v || !el) return undefined;
    el.style.visibility = 'hidden';
    v.onScreen((q) => {
      const css = q && quadCss(W, H, q);
      el.style.visibility = css ? 'visible' : 'hidden';
      if (css) el.style.transform = css;
    });
    return () => {
      v.onScreen(null);
      el.style.transform = '';
      el.style.visibility = '';
    };
  }, [vid, full, view]);

  // full picture: the whole screen where the browser will give it, the whole page where it won't
  useEffect(() => {
    if (!full) return undefined;
    const el = stage.current;
    el?.requestFullscreen?.().catch(() => {});
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      e.preventDefault();
      setFull(false);
    };
    const onChange = () => !document.fullscreenElement && setFull(false);
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('fullscreenchange', onChange);
      if (document.fullscreenElement === el) document.exitFullscreen?.().catch(() => {});
    };
  }, [full]);
  useEffect(() => {
    if (!vid) setFull(false);
  }, [vid]);

  // who's talking: a light by their name in the hall, a mark by your own button
  useEffect(() => {
    if (voice !== 'on') return undefined;
    const v = view.current;
    const beat = setInterval(() => {
      const mine = party.current;
      const line = mine?.voice();
      if (!line) return;
      const loud = line.loud();
      const names = mine.names();
      v?.talking(loud.map((id) => names.get(id)).filter(Boolean));
      setTalking(loud.includes('me'));
      setLines(line.peers().filter((p) => p.state === 'on').length);
    }, 200);
    return () => {
      clearInterval(beat);
      v?.talking([]);
    };
  }, [voice, view]);

  const talk = async () => {
    const mine = party.current;
    if (!mine || voice === 'asking') return;
    setVoice('asking');
    try {
      await mine.talk();
      setMuted(false);
      setVoice(party.current === mine ? 'on' : 'off');
    } catch {
      setVoice('refused');
    }
  };
  const hush = () => {
    party.current?.hush();
    setVoice('off');
    setLines(0);
    setTalking(false);
  };
  const mute = () => {
    const line = party.current?.voice();
    if (!line) return;
    line.mute(!muted);
    setMuted(!muted);
  };
  const start = (e) => {
    e.preventDefault();
    const v = videoOf(link);
    setBad(!v);
    if (!v) return;
    put(showOf(v, 0, true, Date.now(), by));
    setAdding(false);
    setLink('');
  };
  const now = () => (show ? whereAt(show, Date.now()) : 0);
  const hold = () => put(showOf(vid, now(), !show.on, Date.now(), by));
  const skip = (by0) => put(showOf(vid, Math.max(0, now() + by0), show.on, Date.now(), by));
  const off = () => put(showOf(null, 0, false, Date.now(), by));
  const others = trav.count;

  const playing = vid && (
    <>
      <button type="button" className="dk-chip" onClick={hold}>
        {show.on ? 'Pause' : 'Play'}
      </button>
      <button type="button" className="dk-chip" aria-label="Back ten seconds" onClick={() => skip(-10)}>
        −10 s
      </button>
      <button type="button" className="dk-chip" aria-label="On ten seconds" onClick={() => skip(10)}>
        +10 s
      </button>
    </>
  );
  const voiceOn = voice === 'on' && (
    <button type="button" className="dk-chip" data-live={talking && !muted ? '' : undefined} aria-pressed={muted} onClick={mute}>
      {muted ? 'Unmute' : 'Mute'}
    </button>
  );

  const screen = (
      <div ref={stage} className="dk-stage" data-full={full ? '' : undefined}>
        {vid && (
          <div ref={reel} className="dk-reel">
            <iframe key={`${vid}:${n}`} ref={frame} src={src} title="What’s on in the picture hall" width={W} height={H} allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" />
          </div>
        )}
        {full && (
          <div className="dk-stage-bar">
            <button type="button" className="dk-chip" onClick={() => setFull(false)}>
              Back to the hall
            </button>
            {playing}
            {voiceOn}
          </div>
        )}
      </div>
  );

  return (
    <>
      {under ? createPortal(screen, under) : screen}
      {/* (folded away while the quiz is open: its card has the room, and its own way out) */}
      <aside className="dk-hall hud" aria-label="The picture hall" hidden={quiz}>
        <div className="dk-hall-row">
          <PlayersChip count={others} allies={trav.allies} on={trav.on} onJoin={trav.join} onOpen={null} available={trav.available} noun="friends" note={null} lore={{ off: 'Go online, and see who else is in the hall, hear them and watch with them', on: 'Everyone else in the hall' }} />
          <button type="button" className="dk-chip dk-hall-fold" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Hide' : vid ? 'Voice and video · on' : 'Voice and video'}
          </button>
        </div>
        <div className="dk-hall-row">
          <button type="button" className="dk-chip" aria-haspopup="dialog" onClick={() => setQuiz(true)}>
            Quiz: who knows him best?
          </button>
        </div>
        {walking && (
          <div className="dk-hall-row">
            <WalkAs get={whoNow} swap={() => view.current?.swap()} rewear={() => view.current?.rewear()} />
            <button type="button" className="dk-chip" aria-pressed={eyes} onClick={() => setEyes(Boolean(view.current?.first()))}>
              {eyes ? 'Over the shoulder' : 'Your own eyes'}
            </button>
          </div>
        )}
        {open && trav.on && (
          <div className="dk-hall-row">
            {voice === 'on' ? (
              <>
                {voiceOn}
                <button type="button" className="dk-chip" onClick={hush}>
                  Leave voice
                </button>
                <span className="dk-hall-note" role="status">
                  {lines > 0 ? `Talking with ${lines}` : others > 0 ? 'Reaching the others…' : 'No one else yet'}
                </span>
              </>
            ) : (
              <>
                <button type="button" className="dk-chip" disabled={voice === 'asking' || !room} onClick={talk}>
                  {voice === 'asking' ? 'Asking for the microphone…' : voice === 'refused' ? 'Try the microphone again' : 'Join voice'}
                </button>
                <span className="dk-hall-note">{voice === 'refused' ? 'The browser wouldn’t give the microphone.' : 'Straight between you and whoever’s in the hall. Nothing is recorded.'}</span>
              </>
            )}
          </div>
        )}
        {open && (
          <div className="dk-hall-row">
            {vid ? (
              <>
                {title && <span className="dk-hall-note dk-hall-title">On now: {title}</span>}
                {playing}
                <button type="button" className="dk-chip" onClick={() => setFull(true)}>
                  Full picture
                </button>
                <button type="button" className="dk-chip" onClick={off}>
                  Take it off
                </button>
                {fault ? (
                  <span className="dk-hall-note" role="status">
                    {FAULTS[fault]}{' '}
                    <a href={onYouTube(vid)} target="_blank" rel="noopener noreferrer">
                      Open it on YouTube
                    </a>
                  </span>
                ) : (
                  stuck && (
                    <span className="dk-hall-note">
                      It hasn’t started here: open Full picture and tap it once. If it says unavailable, its owner may not let it play off YouTube:{' '}
                      <a href={onYouTube(vid)} target="_blank" rel="noopener noreferrer">
                        open it there
                      </a>
                      .
                    </span>
                  )
                )}
              </>
            ) : adding ? (
              <form className="dk-hall-form" onSubmit={start}>
                <input className="dk-hall-input" type="url" inputMode="url" autoFocus value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste a YouTube link" aria-label="A YouTube link" aria-invalid={bad} />
                <button type="submit" className="dk-chip">
                  Play for everyone
                </button>
                <button type="button" className="dk-chip" onClick={() => setAdding(false)}>
                  Never mind
                </button>
                {bad && <span className="dk-hall-note">That isn’t a YouTube link.</span>}
              </form>
            ) : (
              <>
                <button type="button" className="dk-chip" onClick={() => setAdding(true)}>
                  Put a video on
                </button>
                {picks.map((p) => (
                  <button key={p.v} type="button" className="dk-chip" onClick={() => put(showOf(p.v, 0, true, Date.now(), by))}>
                    Show · {p.title}
                  </button>
                ))}
                <span className="dk-hall-note">{sat ? 'It plays on the hall’s screen, at the same second for everyone in it.' : 'It plays on the hall’s screen, at the same second for everyone in it. Walk in and take a seat for the best of it.'}</span>
              </>
            )}
          </div>
        )}
      </aside>
      {quiz && <QuizCard museum={museum ?? { exhibits }} photos={photos} room={room} online={online} onClose={() => setQuiz(false)} />}
    </>
  );
}
