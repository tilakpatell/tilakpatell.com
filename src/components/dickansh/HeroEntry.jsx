import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RiCloseLine } from 'react-icons/ri';
import { soundOn } from '../../lib/audio';
import { local } from '../../lib/hooks';
import { createBeat } from './herobeat';
import { VIDEOS, embedFor, embedPick, musicAfter } from './hero';
import { PLAYER, PLAYERS, faultOf, onYouTube, wallAt } from './watch';
import MusicCard from './MusicCard';
import HeroClip from './HeroClip';
import { CLIP_SAVE, modeOf, nextMode, viewOf } from './clipplay';
import MusicFind from './MusicFind';
import SpeechCard from './SpeechCard';
import TiffinHud from './tiffin/TiffinHud';
import MelaGames from './melagames/MelaGames';
import { OURS, SPEECH, embedOurs, songOf } from './partymusic';
import { nameOf } from './names';
import PartyHud from './PartyHud';
import { useWalkOnline } from './useWalkOnline';
import PartyWall from './PartyWall';
import { FINALE, massAfter, massFire } from './mass';
import { MELA } from './melaplan';
import { PARTY_PLACES, placeIdOf } from './ways';
import { readPad, typing } from '../games/pad';
import { clipPadAction, createWorldPad, partyPadAction } from './pad';
import { LAST_RANK } from './tiffin/menu';

import './hero.css';
import './party.css';

// What goes over the 3D for the hero’s entry and the party at Granby Ct
// (./herostage.js runs the 3D). The entry: the count, a drum on each second
// (./herobeat.js), the boom, the black bars of the slow motion and its title
// cards, and the real entry (the birthday video’s 2:30 to 3:55,
// ./HeroClip.jsx) in a corner from the boom, its sound the entry’s, on into
// the party till it ends or is closed. The party: where to go, what to set off, the birthday video on the
// stage’s wall (laid under the canvas where the scene says it is, the wall a
// hole it shows through, so whoever stands in front of it is in front of the
// video, as the picture hall’s is), Dickansh’s playlist (a friend’s for him, ./partymusic.js, first),
// his speech coming in over it a while after it starts (the music ducked
// under him, ./SpeechCard.jsx), the interval, and going round it all on
// foot. The playlist carries on wherever you go in the world, the island too.
// Where the music is goes to the scene as the player says (party.music), so
// the party keeps its beat (./beatclock.js).
//
// The Tiffin House on the court (./tiffin/run.js) has its own HUD over the
// party, ./tiffin/TiffinHud.jsx, and comes first in the Esc chain.
// The mass meter (./mass.js) fills with everything set off and, full, sets
// off the finale under FULL MASS. Where you are at the party is kept here,
// so the menu and the rail agree on it, and the party's achievements are
// earned here: the entry watched through, on foot, every place been to, the
// meter filled, the mela found. The mela's games (./melagames/MelaGames.jsx:
// offered at their stands on foot, all five listed from More and the menu)
// are a card of their own over the party, first in the Esc chain after the
// finder; what's earned at them is told here too.
//
// <HeroEntry ref view mode cue walking exhibits onEarn onMenu menu /> — ref.current.start(skip) starts
// the entry from a click (the browser lets sound start only in one);
// ref.current.open(what, arg) opens something of the party's from the
// world's menu: 'tiffin' (on foot at its door), 'walk' (on foot), 'games' (the mela's games, listed) or 'go' (arg: one of ./ways.js's
// PARTY_PLACES); `walking`: on foot round the party (the scene's
// 'partywalk'); `exhibits`: the museum as opened, which names the party's
// room (./useWalkOnline.js); `onMenu()` opens the world's menu, `menu`: it's open;
// `under`: the layer under the canvas, where the wall's player goes.

const W = 1280;
const H = 720;
const CALM = 'tp-dickansh-calm'; // the party's No flashing switch, kept
const TIFFIN_DOOR = { x: 19.5, z: 78, yaw: -Math.PI / 2 }; // (./tiffin/plan.js: the street before its door)
// (to whichever of the players it's on)
const say = (frame, func) => frame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args: [] }), frame.src ? new URL(frame.src).origin : PLAYER);

// what the music is called when it won't play, and what's said of why (./watch.js faultOf)
const NAMES = {
  get ours() {
    return nameOf('playlist');
  },
  album: 'Dhurandhar',
  full: 'Dhurandhar’s first album',
  score: 'Dhurandhar’s score',
  pick: 'your pick',
  hype: 'the hype beat',
};
const WHY = {
  gone: (name) => `${name} is gone from YouTube`,
  owner: (name) => `${name} only plays on YouTube itself`,
  fault: (name) => `YouTube won’t play ${name} here`,
};
const sentence = (s) => s[0].toUpperCase() + s.slice(1);
// what's on the wall, said on its still (./PartyWall.jsx)
const wallWords = (p) =>
  p.id === VIDEOS.birthday ? { title: nameOf('birthday'), by: 'Ossum Events and Entertainments' } : { title: p.title || (p.kind === 'list' ? 'A playlist from YouTube' : 'A video from YouTube'), by: 'Your pick' };

const TITLES = {
  presents: { small: 'The Deekbeggers', big: 'present' },
  introducing: { small: 'A Tollywood action romance', big: 'Introducing' },
  get name() {
    return { small: 'Dickansh · హీరో', big: nameOf('king') };
  },
  mass: { small: 'Mass entry', big: 'Blockbuster hit' },
};

// the glitter that goes up over everything: where each speck goes, the same every time
const SPECKS = Array.from({ length: 70 }, (_, i) => {
  const a = (i * 137.5 * Math.PI) / 180;
  const r = 20 + ((i * 37) % 60);
  return { x: Math.cos(a) * r, y: Math.sin(a) * r - 10, d: (i % 7) * 0.04, hue: (i * 47) % 360, s: 4 + (i % 4) * 2 };
});

export default function HeroEntry({ ref, view, mode, cue, walking = false, exhibits = null, onEarn, onMenu, menu = false, under = null }) {
  // (everyone else on foot at the party, while you are and you're online)
  const players = useWalkOnline({
    exhibits,
    at: 'granby',
    up: mode === 'party' && walking,
    where: () => view.current?.party.where() ?? null,
    draw: (rows) => view.current?.party.others(rows),
    who: () => view.current?.party.who() ?? null,
  });
  const beat = useRef(null);
  const reel = useRef(false); // the real entry is still to play, or playing (./HeroClip.jsx): the music waits for it
  const [clip, setClip] = useState(false); // the real entry's corner player is up (made at the press, behind the count)
  const [boomed, setBoomed] = useState(false); // the boom has come: the clip plays
  const clipView = useRef(null);
  const [entries, setEntries] = useState(0); // (each entry its own clip, from 2:30)
  // how the visitor has the clip (./clipplay.js: first, at the side, just the sound, or none), kept;
  // how it's shown now (large, side or the bar), changed while it plays; and whether the entry is
  // waiting for it (the clip first: the stage held at its start till it's over, skipped or moved aside)
  const [clipMode, setClipMode] = useState(() => modeOf(local.get(CLIP_SAVE, null)));
  const [clipLook, setClipLook] = useState('side');
  const [early, setEarly] = useState(false); // (told to play at the press: the clip first)
  const [waiting, setWaiting] = useState(false);
  const chooseClip = (m) => {
    setClipMode(m);
    local.set(CLIP_SAVE, m);
  };
  const [music, setMusic] = useState(null);
  const [interval, setIntervalOn] = useState(false);
  const [glitter, setGlitter] = useState(0);
  const [watching, setWatching] = useState(false);
  const [padDock, setPadDock] = useState(false);
  const [cooking, setCooking] = useState(false); // the Tiffin House has the player (true on foot, or 'station', 'seat' or 'card' where it holds you still): the party's own things step aside (./PartyHud.jsx quiet)
  const [calm, setCalm] = useState(() => local.get(CALM, false) === true); // No flashing, kept
  const [finding, setFinding] = useState(false);
  const [gaming, setGaming] = useState(null); // the mela's games: null, 'list' or a game's id (./melagames/MelaGames.jsx)
  const [pick, setPick] = useState(null); // what's played from a link: { kind: 'video' | 'list', id }
  const [tries, setTries] = useState({}); // which of PLAYERS each source is asked of (the next, once one says it can't)
  const failed = useRef(new Set()); // what wouldn't play, either player
  const second = useRef(true); // YouTube's own player is worth asking (until it's failed to play what the first wouldn't)
  const [note, setNote] = useState(null); // why the music isn't what was asked for: { text, href }
  const [onWall, setOnWall] = useState({ kind: 'video', id: VIDEOS.birthday });
  const wall = useRef(null);
  const player = useRef(null);
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const phase = mode === 'hero' ? (cue?.phase ?? 'count') : null;
  const n = cue?.n ?? 5;

  const hype = () => {
    beat.current ??= createBeat();
    beat.current.horn();
  };
  const start = (skip) => {
    // (in the click: the drums may sound from now)
    beat.current?.stop();
    beat.current = createBeat();
    // (the clip's player made now, in the press, so its page is up by the boom and its sound may start;
    // the clip first is told to play now, and the entry waits for it)
    const look = skip ? null : viewOf(clipMode);
    reel.current = Boolean(look);
    setClip(Boolean(look));
    setClipLook(look ?? 'side');
    setEarly(look === 'large');
    setWaiting(look === 'large');
    setBoomed(false);
    setEntries((n) => n + 1);
    view.current?.hero(skip);
    if (look === 'large') view.current?.party.hold?.(true);
    if (skip && soundOn()) setMusic((m) => m ?? 'ours');
  };
  // where the party's camera is (one of PARTY_PLACES, or 'party'), and every place been to, for 'rounds'
  const [here, setHere] = useState('party');
  const been = useRef(new Set());
  const earned = useRef(onEarn);
  earned.current = onEarn;
  const visit = (id) => {
    if (!id) return;
    if (id === 'mela') earned.current?.('mela');
    earned.current?.(`at:${id}`); // (his trail's stop there, if it is one: ./trail.js)
    been.current.add(id);
    if (PARTY_PLACES.every(([p]) => been.current.has(p))) earned.current?.('rounds');
  };
  const go = (id) => {
    setHere(id);
    visit(id);
    view.current?.party.go(id);
  };
  // on foot: from under the mela's arch if that's where the camera was, else inside the gate
  const walkTo = (on, from = here) => view.current?.party.walk(on, on && from === 'mela' ? MELA.start : undefined);
  const open = (what, arg) => {
    if (what === 'tiffin') view.current?.party.walk(true, TIFFIN_DOOR);
    else if (what === 'walk') walkTo(true);
    else if (what === 'games') {
      if (!walking) go('mela');
      setGaming('list');
    } else if (what === 'go') go(arg);
  };
  useImperativeHandle(ref, () => ({ start, open }));
  useEffect(() => {
    if (mode !== 'party') { setHere('party'); setPadDock(false); setGaming(null); }
  }, [mode]);
  useEffect(() => {
    if (walking) onEarn?.('afoot');
  }, [walking, onEarn]);
  useEffect(() => {
    if (phase === 'reveal') earned.current?.('entry');
  }, [phase]);

  // the mass meter: filled by what's set off (more on a drop), drained a little at a time, drawn through its ref
  const meter = useRef(null);
  const mass = useRef(0);
  const [full, setFull] = useState(0);
  useEffect(() => {
    if (mode !== 'party') return undefined;
    const t = setInterval(() => {
      mass.current = massAfter(mass.current, 0.2);
      meter.current?.style.setProperty('--mass', mass.current.toFixed(3));
    }, 200);
    return () => clearInterval(t);
  }, [mode]);
  const finale = useRef([]);
  useEffect(() => () => finale.current.forEach(clearTimeout), []);
  const fired = (what) => {
    if (full) return; // (the finale's own set-offs don't fill it again)
    const r = massFire(mass.current, what, { drop: view.current?.party.beat()?.section === 'drop' });
    mass.current = r.level;
    meter.current?.style.setProperty('--mass', r.level.toFixed(3));
    if (!r.full) return;
    setFull((n) => n + 1);
    earned.current?.('mass');
    hype();
    finale.current = FINALE.map(([w, after]) =>
      setTimeout(() => {
        view.current?.party.fire(w);
        if (w === 'glitter') setGlitter((g) => g + 1);
      }, after * 1000),
    );
  };
  useEffect(() => {
    if (!full) return undefined;
    const t = setTimeout(() => setFull(0), 2800);
    return () => clearTimeout(t);
  }, [full]);

  // a drum for each second of the count; at the boom, the drop and the music
  useEffect(() => {
    if (phase === 'count' && !waiting) beat.current?.count(n);
    if (phase === 'boom' || phase === 'slowmo' || phase === 'reveal') setBoomed(true);
    if (!phase && mode === 'party') setBoomed(true); // (at the party with no boom seen: never left cued, holding the music)
    if (phase === 'boom') {
      beat.current?.boom();
      if (soundOn() && !reel.current) setMusic((m) => (m === 'hype' ? m : 'ours'));
    }
  }, [phase, n, mode, waiting]);
  // the real entry over (played, skipped, or the party come by another way): the music
  const reelOver = () => {
    if (!reel.current) return;
    reel.current = false;
    if (soundOn()) setMusic((m) => m ?? 'ours');
  };
  // (at the party with no clip up: it's over, or the party came by another way)
  useEffect(() => {
    if (mode === 'party' && !clip) reelOver();
  });
  // the entry let go, if it was waiting for the clip: the count from five
  const letGo = () => {
    if (!waiting) return;
    setWaiting(false);
    view.current?.party.hold?.(false);
  };
  // shown another way while it plays; the clip first moved aside lets the entry go, under it
  const lookAt = (look) => {
    setClipLook(look);
    if (look !== 'large') letGo();
    // (made large in the count, before the boom: it's the clip first after all, played now, the entry waiting)
    else if (mode === 'hero' && !boomed && !early) {
      setEarly(true);
      setWaiting(true);
      view.current?.party.hold?.(true);
    }
  };
  // the party menu's switch: the next way to have it, kept, and shown so now if it's up
  const turnClip = () => {
    const m = nextMode(clipMode);
    chooseClip(m);
    if (!clip) return;
    if (m === 'off') clipView.current?.close();
    else lookAt(viewOf(m));
  };
  // the clip over, closed or not playing: gone from its corner, and the music may start (or, gone
  // before the boom, at the boom as without it, the entry let go)
  const clipGone = () => {
    setClip(false);
    if (mode === 'hero' && !boomed) {
      reel.current = false;
      letGo();
    } else reelOver();
  };
  // (straight to the party: the real entry with it)
  const skipEntry = () => {
    clipView.current?.close();
    view.current?.party.skip();
  };
  // (gone from the party with it up: put away, and the music, which goes wherever you go, may start)
  useEffect(() => {
    if (mode !== 'hero' && mode !== 'party' && clip) clipGone();
  });

  // The active overlay owns the controller. Keep held controls latched until
  // released when returning to the party, and release only movement we set.
  const padState = useRef(null);
  padState.current = { mode, walking, menu, padDock, finding, interval, watching, walkTo, onMenu, clip, skipEntry };
  useEffect(() => {
    const sample = createWorldPad();
    let owned = false;
    let last = performance.now();
    const release = () => {
      if (!owned) return;
      view.current?.party.stick(0, 0);
      view.current?.party.jump(false);
      owned = false;
    };
    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const state = padState.current;
      const party = view.current?.party;
      const house = party?.tiffin?.peek();
      const modal = [...document.querySelectorAll('[aria-modal="true"], [data-pad-menu]')].some((el) => el.getClientRects().length);
      const houseOwns = house && (house.mode !== 'walk' || house.job?.summary);
      const blocked = document.hidden || !document.hasFocus() || typing(document.activeElement) || state.menu || state.padDock || state.finding || state.interval || state.watching || modal || houseOwns || (state.mode !== 'party' && state.mode !== 'hero');
      const { pad, pressed } = sample(readPad(), blocked);
      if (!pad || state.mode !== 'party' || !state.walking) release();
      else if (pad.lx || pad.ly || pad.a || owned) {
        owned = true;
        party?.stick(pad.lx ?? 0, -(pad.ly ?? 0));
        party?.jump(Boolean(pad.a));
      }
      if (!pad) return;
      if (state.mode === 'party' && (pad.rx || pad.ry)) party?.look((pad.rx ?? 0) * dt * 300, (pad.ry ?? 0) * dt * 300);
      const action = clipPadAction(pressed, { clip: state.clip }) ?? partyPadAction(pressed, { mode: state.mode, walking: state.walking, house, lastRank: LAST_RANK });
      if (action === 'clip-sound') clipView.current?.sound();
      else if (action === 'clip-big') clipView.current?.turn();
      else if (action === 'clip-close') clipView.current?.close();
      else if (action === 'skip') state.skipEntry();
      else if (action === 'menu') state.onMenu?.();
      else if (action === 'dock') setPadDock(true);
      else if (action === 'back') {
        if (!party?.tiffin?.back()) {
          if (state.walking) state.walkTo(false);
          else view.current?.leave();
        }
      } else if (action === 'near' || action === 'owner' || action === 'quit' || action === 'shelf') party?.tiffin.act(action);
      else if (action === 'walk') state.walkTo(true);
      else if (action === 'view') party?.first();
    };
    const timer = setInterval(tick, 50);
    return () => { clearInterval(timer); release(); };
  }, [view]);

  // the hype beat, while it’s the music
  useEffect(() => {
    if (music !== 'hype') {
      beat.current?.loop(false);
      return undefined;
    }
    beat.current ??= createBeat();
    beat.current.loop(true);
    return () => beat.current?.loop(false);
  }, [music]);
  useEffect(() => () => beat.current?.stop(), []);
  // (the scene told whether to flash, as the party comes up and whenever it's switched)
  useEffect(() => {
    view.current?.party?.calm?.(calm);
  }, [calm, mode, view]);

  // where the music is, for the party's beat (./beatclock.js): the player's
  // word as it comes for YouTube's, the synth's own clock for the hype beat
  const song = useRef({ id: null, playing: false });
  const skips = useRef(0);
  const onNews = (news) => {
    const s = song.current;
    if (news.state != null) s.playing = news.state === 1;
    if (news.state === 1) skips.current = 0;
    s.id = music === 'ours' ? songOf(news, s.id) : music === 'pick' ? (pick?.kind === 'video' ? pick.id : (news.video ?? s.id)) : VIDEOS[music];
    if (news.time != null && s.playing) view.current?.party?.music({ id: s.id, time: news.time, playing: true });
    else if (news.state != null && !s.playing) view.current?.party?.music({ id: s.id, playing: false });
    if (speaking.current) duck(true);
  };
  useEffect(() => {
    song.current = { id: null, playing: false };
    if (music !== 'hype') {
      if (!music) view.current?.party?.music({ playing: false });
      return undefined;
    }
    const id = setInterval(() => {
      const time = beat.current?.time();
      view.current?.party?.music({ synth: true, time, playing: time != null });
    }, 200);
    return () => clearInterval(id);
  }, [music, view]);

  // his speech: in over the music a while after it starts, the music ducked
  // under him, back up when he's done, and again a good while later
  const [speech, setSpeech] = useState(false);
  const speaking = useRef(false);
  const ducked = useRef(0);
  const duck = (on) => {
    const now = Date.now();
    if (on && now - ducked.current < 3000) return;
    ducked.current = on ? now : 0;
    const frame = player.current;
    frame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'setVolume', args: [on ? SPEECH.duck : 100] }), frame.src ? new URL(frame.src).origin : PLAYER);
  };
  const speak = (on) => {
    speaking.current = on;
    setSpeech(on);
    duck(on);
  };
  const [spoken, setSpoken] = useState(0); // how many times he's spoken
  const live = mode === 'party' && Boolean(music);
  const begin = useRef(null);
  useEffect(() => {
    begin.current = () => speak(true);
  });
  useEffect(() => {
    if (!live || speech) return undefined;
    const id = setTimeout(() => begin.current?.(), (spoken ? SPEECH.again : SPEECH.after) * 1000);
    return () => clearTimeout(id);
  }, [live, speech, spoken]);
  const speechDone = () => {
    speak(false);
    setSpoken((n) => n + 1);
  };

  // the wall: the scene says where it is each frame, and the frame is laid
  // on it; it belongs to the party, so it's hidden the moment you're not
  // there, whichever way you went (./watch.js wallAt)
  const partying = mode === 'party' || mode === 'hero';
  const modeNow = useRef(mode);
  useEffect(() => {
    modeNow.current = mode;
  });
  useEffect(() => {
    const v = view.current;
    if (!v || !partying) return undefined;
    const lay = (q) => {
      const el = wall.current;
      if (!el) return;
      const css = wallAt(modeNow.current, W, H, q);
      el.style.visibility = css ? 'visible' : 'hidden';
      if (css) el.style.transform = css;
    };
    v.partyScreen(lay);
    return () => {
      v.partyScreen(null);
      lay(null);
    };
  }, [partying, view]);

  // Esc: out of the finder, the interval or the video first, then the entry
  // skipped, then off your feet, then out of the party
  useEffect(() => {
    const onKey = (e) => {
      // (the clip in its corner: M its sound, B its size; Esc makes it small before anything else)
      if (clip && !typing(document.activeElement) && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'm' || e.key === 'M' || e.key === 'b' || e.key === 'B')) {
        if (e.key === 'm' || e.key === 'M') clipView.current?.sound();
        else clipView.current?.turn();
        e.preventDefault();
        return;
      }
      if (e.key !== 'Escape') return;
      if (clip && clipView.current?.small()) {
        e.preventDefault();
        return;
      }
      if (finding) {
        setFinding(false);
        e.preventDefault();
        return;
      }
      if (!partying || menu) return; // (the world's menu, open over the party, has its own Esc)
      if (interval) setIntervalOn(false);
      else if (watching) closeVideo();
      else if (view.current?.party.tiffin?.back()) {
        /* (up from the table, out of the station) */
      }
      else if (mode === 'hero') skipEntry();
      else if (walking) walkTo(false);
      else view.current?.leave();
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // the interval card goes after a while on its own
  useEffect(() => {
    if (!interval) return undefined;
    const t = setTimeout(() => setIntervalOn(false), 9000);
    return () => clearTimeout(t);
  }, [interval]);
  useEffect(() => {
    if (!glitter) return undefined;
    const t = setTimeout(() => setGlitter(0), 2600);
    return () => clearTimeout(t);
  }, [glitter]);

  const openVideo = () => {
    say(player.current, 'pauseVideo');
    setWatching(true);
  };
  const closeVideo = () => {
    setWatching(false);
    say(player.current, 'playVideo');
  };
  const wallSrc = useMemo(() => embedPick(onWall, { origin, wall: true }), [onWall, origin]);
  const asked = PLAYERS[tries[music] ?? 0];
  const musicSrc = useMemo(() => (music === 'ours' ? embedOurs({ origin, player: asked }) : music === 'pick' ? embedPick(pick, { origin, player: asked }) : music && music !== 'hype' ? embedFor(VIDEOS[music], { origin, player: asked }) : null), [music, pick, origin, asked]);
  // the player can't play it: YouTube's own player next, then the next source, then the beat
  const musicFailed = (code) => {
    if (!music || music === 'hype') return;
    // (a song of the playlist's that won't play here: on to the next, unless they all won't)
    if (music === 'ours' && skips.current < 6) {
      skips.current += 1;
      say(player.current, 'nextVideo');
      return;
    }
    const n = tries[music] ?? 0;
    const what = faultOf(code, second.current ? n : PLAYERS.length - 1);
    if (what === 'again') {
      setTries((t) => ({ ...t, [music]: n + 1 }));
      return;
    }
    if (n > 0) second.current = false;
    failed.current.add(music);
    const next = music === 'pick' ? 'hype' : musicAfter(failed.current);
    const href = music === 'pick' ? (pick?.kind === 'list' ? `https://www.youtube.com/playlist?list=${pick.id}` : onYouTube(pick?.id)) : onYouTube(music === 'ours' ? OURS.tracks[0].id : VIDEOS[next === 'hype' ? 'album' : music]);
    // (none of Dhurandhar's would play: said of them all)
    const name = music !== 'pick' && next === 'hype' ? 'Dhurandhar' : NAMES[music];
    setNote({ text: sentence(`${WHY[what](name)}, so it’s ${NAMES[next]} for now.`), href });
    setMusic(next);
  };
  // (asked for by hand: tried afresh, and no more said of what went before)
  const chooseMusic = (m) => {
    setNote(null);
    if (m) {
      failed.current.delete(m);
      setTries((t) => ({ ...t, [m]: 0 }));
    }
    setMusic(m);
  };
  const title = phase ? TITLES[cue?.title] : null;
  // (the wall's player, under the canvas where there's a layer for it)
  const stage = partying ? (
    <div className="hx-stage" aria-hidden={mode === 'hero' ? 'true' : undefined}>
      <PartyWall key={wallSrc} ref={wall} src={wallSrc} pick={onWall} {...wallWords(onWall)} w={W} h={H} />
    </div>
  ) : null;

  return (
    <>
      {stage && (under ? createPortal(stage, under) : stage)}

      {phase && (
        <div className="hx-entry" data-phase={phase}>
          {phase === 'count' && !waiting && (
            <div key={n} className="hx-count" role="timer" aria-live="assertive">
              <small>Mass entry in</small>
              <span>{n}</span>
            </div>
          )}
          {phase === 'boom' && <div className="hx-boom" aria-hidden="true" />}
          {(phase === 'slowmo' || phase === 'reveal') && (
            <>
              <div className="hx-bar hx-bar-top" aria-hidden="true" />
              <div className="hx-bar hx-bar-bottom" aria-hidden="true" />
              <p className="hx-slowmo" aria-hidden="true">
                Slow motion
              </p>
            </>
          )}
          {title && (
            <div key={cue.title} className="hx-title" data-card={cue.title} aria-live="polite">
              <small>{title.small}</small>
              <strong>{title.big}</strong>
            </div>
          )}
          {phase !== 'count' && phase !== 'boom' && (
            <button type="button" className="px-cta px-cta-ghost hx-skip" onClick={skipEntry}>
              Skip to the party
            </button>
          )}
        </div>
      )}

      {clip && (mode === 'hero' || mode === 'party') && <HeroClip key={entries} ref={clipView} origin={origin} sound={soundOn()} playing={boomed || early} view={clipLook} onView={lookAt} held={waiting} at={mode === 'party' ? 'party' : 'entry'} walking={walking} onGone={clipGone} />}

      {mode === 'party' && (
        <PartyHud
          view={view}
          padDock={padDock}
          onPadDock={setPadDock}
          music={music}
          start={start}
          walk
          walking={walking}
          calm={calm}
          clipMode={clipMode}
          quiet={cooking}
          players={players}
          here={here}
          onGo={go}
          onAt={(name) => visit(placeIdOf(name))}
          meter={meter}
          onAct={(what, arg) => {
            if (what === 'walk') walkTo(!walking, arg);
            else if (what === 'fired') fired(arg);
            else if (what === 'menu') onMenu?.();
            else if (what === 'glitter') setGlitter((g) => g + 1);
            else if (what === 'hype') hype();
            else if (what === 'interval') setIntervalOn(true);
            // (on foot at its door on the court, facing in)
            else if (what === 'tiffin') view.current?.party.walk(true, TIFFIN_DOOR);
            else if (what === 'games') open('games');
            else if (what === 'watch') openVideo();
            else if (what === 'play') chooseMusic('ours');
            else if (what === 'find') setFinding(true);
            else if (what === 'calm') setCalm((c) => (local.set(CALM, !c), !c));
            else if (what === 'clip') turnClip();
          }}
        />
      )}

      {music && <MusicCard music={music} setMusic={chooseMusic} src={musicSrc} player={player} picked={Boolean(pick)} onFind={() => setFinding(true)} onFail={musicFailed} onNews={onNews} onSpeech={mode === 'party' && !speech ? () => speak(true) : null} note={note} compact={mode === 'hero'} at={mode === 'party' ? 'foot' : 'top'} />}

      {speech && mode === 'party' && <SpeechCard origin={origin} onEnd={speechDone} onClose={speechDone} />}

      {finding && (
        <MusicFind
          onClose={() => setFinding(false)}
          onPlay={(p) => {
            setPick(p);
            chooseMusic('pick');
            setFinding(false);
          }}
          onWall={(p) => {
            setOnWall(p);
            setFinding(false);
            if (mode === 'party') view.current?.party.go('stage');
          }}
        />
      )}

      {interval && (
        <div className="hx-interval" role="dialog" aria-modal="true" aria-labelledby="hx-interval-title">
          <div className="hx-interval-card">
            <p className="dk-eyebrow">ఇంటర్వెల్</p>
            <h2 id="hx-interval-title" className="hx-interval-word">
              Interval
            </h2>
            <p className="hx-interval-line">Samosa, cool drink, popcorn. The second half is bigger.</p>
            <div className="hx-leader" aria-hidden="true">
              <span />
            </div>
            <button type="button" className="px-cta" autoFocus onClick={() => setIntervalOn(false)}>
              Back to the party
            </button>
          </div>
        </div>
      )}

      {mode === 'party' && <TiffinHud party={view.current?.party} onBusy={setCooking} />}

      {mode === 'party' && <MelaGames view={view} walking={walking && !cooking} open={gaming} onOpen={setGaming} onEarn={(id) => earned.current?.(id)} />}

      {watching && (
        <div className="px-watch" role="dialog" aria-modal="true" aria-labelledby="px-watch-title">
          <div className="px-watch-card">
            <header className="px-watch-top">
              <div>
                <p className="px-kicker">Ossum Events and Entertainments</p>
                <h2 id="px-watch-title" className="px-watch-title">
                  {nameOf('birthday')}
                </h2>
              </div>
              <button type="button" className="px-icon" aria-label="Close the video" autoFocus onClick={closeVideo}>
                <RiCloseLine aria-hidden="true" />
              </button>
            </header>
            <iframe className="px-watch-frame" src={embedFor(VIDEOS.birthday, { origin })} title={`${nameOf('birthday')}, by Ossum Events and Entertainments`} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          </div>
        </div>
      )}

      {full > 0 && mode === 'party' && (
        <div key={`full-${full}`} className="px-full" role="status">
          <strong>Full mass</strong>
          <small lang="te">ఫుల్ మాస్</small>
        </div>
      )}

      {glitter > 0 && (
        <div key={glitter} className="hx-glitter" aria-hidden="true">
          {SPECKS.map((s, i) => (
            <i key={i} style={{ '--x': `${s.x}vw`, '--y': `${s.y}vh`, '--d': `${s.d}s`, '--h': s.hue, '--s': `${s.s}px` }} />
          ))}
        </div>
      )}
    </>
  );
}
