import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RiCloseLine } from 'react-icons/ri';
import { Exit, Hud, PlayersChip, Prompt, Stick, Toast } from '../../runtime/hud';
import { onLost } from '../../runtime/look';
import { useScene } from '../../lib/three/useScene';
import { use3D } from '../../lib/gpu';
import { local, useInView, useMediaQuery, useReducedMotion } from '../../lib/hooks';
import { readPad, typing } from '../games/pad';
import Tribute from './Tribute';
import Computer from './Computer';
import DickanshLoading, { PartyLoading } from './DickanshLoading';
import HallHud from './HallHud';
import HeroEntry from './HeroEntry';
import { useWalkOnline } from './useWalkOnline';
import WalkAs from './WalkAs';
import WorldMenu from './WorldMenu';
import { EARNED, count, earn, newsOf } from './achievements';
import { publishTrail } from './trailstore';
import { MENU_TABS, actsFor, backOut, wayTo } from './ways';
import { createWorldPad, padAction } from './pad';

import './picturehall.css';

// The world over the page: the 3D (./scene.js, through useScene) and what's
// over it, drawn with the worlds' HUD kit so it reads as the universe's own:
// the Esc chip in the corner and the menu behind it (./WorldMenu.jsx: the
// places, the achievements, the keys, the way out), the place you're at
// across the top, one line of prompts at the foot (./ways.js says which, the
// key first), a toast for what's just been earned, and the plaque of the
// exhibit you're at (or, on foot on the island, the one you've walked up
// to). Esc backs out of where you are a step at a time (a
// seat, the hall, a place) and opens the menu once there's nothing left to
// back out of. The site's own nav is put away while the world is on screen;
// the menu has its ways out. The hero's entry and the party at Granby Ct
// have their own overlay and their own Esc (./HeroEntry.jsx): the HUD
// stands down while they're on, and the menu's chip with it, but the menu
// still opens over the party from its rail. From the menu every place and
// every game is a press away, wherever you are: through the portal, the
// gazebo or the party's gate first (./ways.js wayTo), and on to it once
// you've arrived. Without 3D, nothing: the catalogue under it is the whole
// museum.

const load = () => import('./scene');
// the terraces under the island's rim: the tour calls at them after the exhibits
const PLACES = {
  towels: {
    name: 'The towel area',
    line: 'టవల్ సెంటర్. Every hero wears one on one shoulder, and never drops it.',
  },
  talkies: {
    name: 'The picture hall',
    line: 'నేడే విడుదల. Pushpa 2, first day, first show, and the house is full.',
  },
  net: {
    name: 'The net centre',
    line: 'ఇంటర్నెట్ సెంటర్. ₹20 an hour, and every Telugu film worth the hour.',
  },
};
// where the tour is: an exhibit's index, then the places after them, -1 elsewhere
const stopOf = (f, n, after) => (typeof f === 'number' ? f : after.includes(f) ? n + after.indexOf(f) : -1);
const label = (i) => (i === 0 ? 'Exhibit Zero' : `Exhibit ${String(i).padStart(2, '0')}`);

export default function DickanshWorld({ museum, photos = [] }) {
  const [mode, setMode] = useState('gate');
  const [arrived, setArrived] = useState(0); // (the scene's arrivals over the island, counted: 'arrived')
  const [focus, setFocus] = useState(-1);
  const [hover, setHover] = useState({
    index: -1,
    line: null,
    friend: false,
    stop: null,
  });
  // the hero's entry, as far as it's got (./herostage.js), and the party's overlay (./HeroEntry.jsx)
  const [cue, setCue] = useState(null);
  const [partyWalk, setPartyWalk] = useState(false); // on foot round the party
  const hero = useRef(null);
  // what's open over the world: the net centre's computer ('pc'), or nothing
  const [sheet, setSheet] = useState(null);
  // on foot: which floor ('talkies', 'island' or a station; null on none),
  // the exhibit walked up to and its plaque put away
  const [afoot, setAfoot] = useState(null);
  const [near, setNear] = useState(-1);
  const [shut, setShut] = useState(-1);
  const walking = afoot !== null;
  // the hall's seats: the one in reach and the one you're in, by name
  const [seat, setSeat] = useState({ offer: null, sat: null });
  const [menu, setMenu] = useState(null); // the menu's open tab, or null
  const [toast, setToast] = useState(null);
  // a video picked at the computer, for the hall's screen: put on once you're there
  const [queued, setQueued] = useState(null);
  const [earned, setEarned] = useState(() => local.get(EARNED, []) ?? []);
  useEffect(() => publishTrail(earned), [earned]); // (his trail's pins in the scenes: ./trailstore.js)
  // the scene's word on how its load is going (./scene.js 'load'), for the front door
  // (./DickanshLoading.jsx); the party's and the Tiffin House's first builds apart
  const [boot, setBoot] = useState(null);
  const [partyLoad, setPartyLoad] = useState(null);
  const partyValue = useRef(0); // (how far the party's stage has got: ./DickanshLoading.jsx PartyLoading reads it)
  const touch = useMediaQuery('(pointer: coarse)');
  const [world, seen] = useInView({ rootMargin: '0px', threshold: 0.5 });
  const exhibits = museum.exhibits;
  const mark = useCallback(
    (what) =>
      setEarned((have) => {
        const next = earn(have, what, exhibits.length);
        if (next === have) return have;
        local.set(EARNED, next);
        // (said once, as it's earned: an achievement, or a stamp on his trail)
        const said = newsOf(have, next);
        if (said) setToast({ key: `${said.id}-${Date.now()}`, text: said.text });
        return next;
      }),
    [exhibits.length],
  );
  const onEvent = useCallback(
    (e) => {
      if (e.type === 'arrived') setArrived((n) => n + 1);
      else if (e.type === 'mode') {
        setMode(e.mode);
        if (e.mode === 'universe') mark('universe');
        if (e.mode === 'party') mark('granby');
        setSheet(null);
      } else if (e.type === 'focus') {
        setFocus(e.index);
        mark(e.index);
        // (the computer stays on its own terrace)
        setSheet((open) => (open === 'pc' && e.index !== 'net' ? null : open));
      } else if (e.type === 'walk') {
        setAfoot(e.on ? e.where : null);
        setNear(-1);
      } else if (e.type === 'near') {
        setNear(e.index);
        setShut(-1);
        if (e.index >= 0) mark(e.index);
      } else if (e.type === 'seat') {
        setSeat({ offer: e.offer, sat: e.sat });
        if (e.sat) mark('seat');
      } else if (e.type === 'cue') setCue({ phase: e.phase, n: e.n, title: e.title });
      else if (e.type === 'partywalk') setPartyWalk(e.on);
      else if (e.type === 'earn') mark(e.id);
      else if (e.type === 'load') {
        // (the party's bar moves in PartyLoading's own state, read from partyValue: a word of how
        // far it's got is a commit of the card, not of the whole world, as the count goes down)
        if (e.of) {
          partyValue.current = e.value ?? 0;
          setPartyLoad((was) => (e.step === 'done' ? (was ? { ...was, done: true } : null) : was && was.of === e.of && was.step === e.step && !was.done ? was : { of: e.of, step: e.step, done: false }));
        }
        else setBoot({ step: e.step, value: e.value });
      }
      else if (e.type === 'hover')
        setHover({
          index: e.index,
          line: e.line ?? null,
          friend: Boolean(e.friend),
          stop: e.stop ?? null,
        });
    },
    [mark],
  );
  const props = useMemo(
    () => ({
      exhibits,
      doc: museum.doc,
      tribute: museum.tribute,
      photos,
      onEvent,
    }),
    [exhibits, museum.doc, museum.tribute, photos, onEvent],
  );
  // (a phone's 3D is off unless its visitor turns it on: lib/gpu. The flat card says so, and turns it on)
  const three = use3D();
  const reduced = useReducedMotion();
  const { wrap, view, meant, status, progress } = useScene(load, {
    id: 'dickansh',
    props,
    near: '0px',
  });
  // everyone else on foot on the island or a terrace, a room a place (the hall
  // has its own, with its screen and voices: ./HallHud.jsx)
  const outside = afoot && afoot !== 'talkies' ? afoot : null;
  // (who you walk as on foot there, for Walk as: ./WalkAs.jsx)
  const whoNow = useCallback(() => view.current?.who() ?? null, [view]);
  const walkers = useWalkOnline({
    exhibits: museum.exhibits,
    at: outside,
    up: Boolean(outside),
    where: () => view.current?.walker() ?? null,
    draw: (rows, at) => view.current?.others(rows, at),
    who: () => view.current?.who() ?? null,
  });
  const panel = useRef(null);
  const [under, setUnder] = useState(null); // (under the canvas: the hall's player shows through its screen)
  const loading = meant && status !== 'on';
  const live = meant && !loading;
  // the front door stays over the first frame while it fades; it's back if the scene is made again
  const [door, setDoor] = useState(true);
  useEffect(() => {
    if (status !== 'loading') return;
    setDoor(true);
    setBoot(null);
  }, [status]);
  const partying = mode === 'hero' || mode === 'party';

  // the site's nav away while the world is what's on screen (./dickansh.css): the menu has its ways out
  useEffect(() => {
    if (!live || !seen) return undefined;
    const root = document.documentElement;
    root.dataset.playing = 'dickansh';
    return () => {
      if (root.dataset.playing === 'dickansh') delete root.dataset.playing;
    };
  }, [live, seen]);

  // the tour: every exhibit in turn, then the terraces, and the friendship wall last
  const after = useMemo(() => [...Object.keys(PLACES), ...(museum.tribute ? ['friends'] : [])], [museum.tribute]);
  const stops = exhibits.length + after.length;
  const go = useCallback(
    (i) => {
      const v = view.current;
      if (!v) return;
      if (v.mode !== 'universe') return;
      const k = ((i % stops) + stops) % stops;
      v.focus(k >= exhibits.length ? after[k - exhibits.length] : k);
    },
    [after, exhibits.length, stops, view],
  );
  const at = stopOf(focus, exhibits.length, after);
  const openComputer = useCallback(() => {
    setSheet('pc');
    mark('pc');
  }, [mark]);

  const where = { mode, focus, walking, afoot, offer: seat.offer, sat: seat.sat, sheet, touch };
  const here = useRef(where);
  here.current = where;

  // what each of the foot's acts does (./ways.js names them), by key or by a press
  const act = useCallback(
    (id) => {
      const v = view.current;
      if (!v) return;
      if (id === 'enter') v.enter();
      else if (id === 'hero') hero.current?.start(false);
      else if (id === 'party') hero.current?.start(true);
      else if (id === 'prev') go((at < 0 ? 1 : at) - 1);
      else if (id === 'next') go((at < 0 ? -1 : at) + 1);
      else if (id === 'walk') v.walk(here.current.focus === -1 ? 'island' : here.current.focus);
      else if (id === 'step-out') v.walk(false);
      else if (id === 'eyes') v.first();
      else if (id === 'sit') v.sit();
      else if (id === 'stand') v.stand();
      else if (id === 'pc') openComputer();
      else if (id === 'island') v.focus(-1);
      else if (id === 'sheet') setSheet(null);
      else if (id === 'menu') setMenu(MENU_TABS[0].id);
    },
    [at, go, openComputer, view],
  );

  // The gate and island give the controller the same actions as their HUD.
  // A menu or sheet owns it instead; keep held controls out until released.
  useEffect(() => {
    if (!live || !seen) return undefined;
    const sample = createWorldPad();
    let owned = false;
    let last = performance.now();
    const release = () => {
      if (!owned) return;
      view.current?.stick(0, 0);
      view.current?.jump(false);
      owned = false;
    };
    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const where = here.current;
      const modal = [...document.querySelectorAll('[aria-modal="true"], [data-pad-menu]')].some((el) => el.getClientRects().length);
      const blocked = document.hidden || !document.hasFocus() || Boolean(menu || where.sheet || modal) || (where.mode !== 'gate' && where.mode !== 'universe');
      const { pad, pressed } = sample(readPad(), blocked);
      if (!pad || !where.walking || where.sat) release();
      else {
        if (pad.lx || pad.ly || pad.rx || pad.ry || pad.a || owned) {
          owned = true;
          view.current?.stick(pad.lx ?? 0, -(pad.ly ?? 0));
          view.current?.jump(Boolean(pad.a));
          if (pad.rx || pad.ry) view.current?.look((pad.rx ?? 0) * dt * 300, (pad.ry ?? 0) * dt * 300);
        }
      }
      if (!pad) return;
      if (pressed.start) act('menu');
      else if (pressed.b) act(backOut(where));
      else if (pressed.x) { const action = padAction(where); if (action) act(action); }
      else if (pressed.y && where.walking) act('eyes');
      else if (pressed.y && where.mode === 'gate') act('hero');
      else if (pressed.down && actsFor(where).acts.some((a) => a.id === 'party')) act('party');
      else if (pressed.left) { if (where.sat) view.current?.shift(-1, 0); else if (!where.walking) act('prev'); }
      else if (pressed.right) { if (where.sat) view.current?.shift(1, 0); else if (!where.walking) act('next'); }
      else if (pressed.up && where.sat) view.current?.shift(0, -1);
      else if (pressed.down && where.sat) view.current?.shift(0, 1);
    };
    const timer = setInterval(tick, 50);
    return () => { clearInterval(timer); release(); };
  }, [act, live, menu, seen, view]);

  useEffect(() => {
    if (!live || !seen || menu) return undefined;
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const now = here.current;
      // (the entry and the party hear their own keys: ./HeroEntry.jsx)
      if (now.mode === 'hero' || now.mode === 'party') return;
      // (Esc out of the computer's own boxes too: it's the way out of the sheet)
      if (e.key === 'Escape') {
        if (typing(e.target) && !now.sheet) return;
        act(backOut(now));
        e.preventDefault();
        return;
      }
      if (typing(e.target) || now.sheet) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const hit = actsFor(now).acts.find((a) => (a.k === '←' ? key === 'ArrowLeft' : a.k === '→' ? key === 'ArrowRight' : a.k.toLowerCase() === key.toLowerCase()));
      // (on foot the arrows and most letters are your feet's: ./hallwalk.js. The computer's is not)
      if (!hit || (now.walking && hit.id !== 'pc')) return;
      act(hit.id);
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act, live, menu, seen]);

  // (on foot, the pointer lost unasked is the browser’s Escape: back out or open the menu in that one press)
  useEffect(() => {
    if (!live || !seen || menu) return undefined;
    return onLost(document, () => {
      const now = here.current;
      if (!now.walking || now.mode === 'hero' || now.mode === 'party') return;
      if (document.querySelector('[aria-modal="true"]')) return;
      act(backOut(now));
    });
  }, [act, live, menu, seen]);

  useEffect(() => {
    if (focus !== -1) panel.current?.scrollTo?.({ top: 0 });
  }, [focus]);

  const shown = afoot === 'island' ? (near === shut ? -1 : near) : typeof focus === 'number' ? focus : -1;
  const ex = shown >= 0 ? exhibits[shown] : null;
  const place = PLACES[focus] ?? null;
  const lineHint = hover.line ? (hover.line.link ? `${hover.line.t}: opens the video` : `“${hover.line.t}” → ${label(hover.line.x)}: ${exhibits[hover.line.x]?.title}`) : null;
  const tally = count(earned);
  const foot = actsFor(where);
  // the line over the pills: what's under the pointer first, then the place's own, then the keys
  const sub =
    mode !== 'universe' || walking
      ? foot.sub
      : (lineHint ??
        (hover.friend && focus !== 'friends' ? 'Why you’re here' : null) ??
        (hover.stop && hover.stop !== focus ? PLACES[hover.stop]?.name : null) ??
        (place ? place.line : null) ??
        (hover.index >= 0 && !ex ? `${label(hover.index)}: ${exhibits[hover.index].title}` : focus === 'doc' ? 'The list, as written. Click a line to go to its exhibit.' : foot.sub));
  const inner = mode === 'universe' && focus !== -1 && !walking && !sheet;
  // somewhere from the menu: there now, or through on the way and on once arrived (`then`, below)
  const arrive = (to) => {
    const v = view.current;
    if (!v) return;
    if (to === 'gate') v.leave();
    else if (to === 'hero') hero.current?.start(false);
    else if (to === 'party') v.party.go('party');
    else if (to === 'party:walk') hero.current?.open('walk');
    else if (to === 'tiffin') hero.current?.open('tiffin');
    else if (to === 'party:games') hero.current?.open('games');
    else if (typeof to === 'string' && to.startsWith('party:')) hero.current?.open('go', to.slice(6));
    else if (to === 'island') v.focus(-1);
    else if (to === 'doc') v.readList();
    else if (to === 'friends') v.friends();
    else if (typeof to === 'number') v.focus(to);
    else v.stop(to);
  };
  const then = useRef(null);
  const toPlace = (to) => {
    setMenu(null);
    const v = view.current;
    const way = wayTo(to, mode);
    if (!v || !way) return;
    if (way.now !== undefined) return arrive(way.now);
    then.current = way.then;
    if (way.first === 'enter') v.enter();
    else if (way.first === 'through') v.party.through();
    else if (way.first === 'party') hero.current?.start(true);
  };
  // (arrived: on to where the menu was asked for; on the island once the scene says its arrival
  // is over, framed: it waited 0.7 s by the clock, which a slow device's arrival outlasts. Three
  // seconds at most, whatever the scene says)
  const arriveRef = useRef(arrive);
  arriveRef.current = arrive;
  const landed = useRef(arrived);
  useEffect(() => {
    const to = then.current;
    if (to == null) return undefined;
    const party = wayTo(to, 'party')?.now !== undefined;
    if (mode === 'party' && party) {
      then.current = null;
      const t = setTimeout(() => arriveRef.current(to), 60);
      return () => clearTimeout(t);
    }
    if (mode === 'universe' && !party) {
      const go = () => {
        then.current = null;
        arriveRef.current(to);
      };
      if (arrived !== landed.current) return go();
      const t = setTimeout(go, 3000);
      return () => clearTimeout(t);
    }
    landed.current = arrived; // (an arrival from here on is the one to wait for)
    return undefined;
  }, [mode, arrived]);
  const onQueued = useCallback(() => setQueued(null), []);
  const onParty = useCallback(() => mark('party'), [mark]);
  // a video picked at the computer: over to the hall, where its HUD puts it on
  const toHall = (video) => {
    setQueued(video);
    setSheet(null);
    view.current?.stop('talkies');
  };

  return (
    <section ref={world} className="dk-world" aria-label="The Dickansh and Deekbeggers Universe">
      <div ref={setUnder} className="dk-under" />
      <div ref={wrap} className="dk-canvas" />
      {!meant && (
        <div className="dk-flat">
          <div className="dk-kolam" aria-hidden="true" />
          <div className="dk-flat-card">
            <p className="dk-eyebrow">Dickansh &amp; Deekbeggers Universe</p>
            <h1 className="dk-title">The museum is open</h1>
            {three.can && !three.on ? (
              <>
                <p className="dk-lead">The gateway and the island are drawn in 3D, on a bigger screen or with 3D turned on. The whole collection is in the catalogue below.</p>
                <button type="button" className="btn btn-primary btn-sm dk-flat-go" onClick={() => three.set('on')}>
                  {three.held ? 'Load the 3D' : 'Turn 3D on'}
                </button>
              </>
            ) : three.can ? (
              <p className="dk-lead">The 3D couldn’t start here, so the gateway and the island stay closed. The whole collection is in the catalogue below.</p>
            ) : (
              <p className="dk-lead">This browser isn’t drawing in 3D, so the gateway and the island stay closed. The whole collection is in the catalogue below.</p>
            )}
          </div>
        </div>
      )}
      {meant && door && <DickanshLoading status={status} boot={boot} progress={progress} touch={touch} reduced={reduced} onGone={() => setDoor(false)} />}
      {live && partyLoad && <PartyLoading of={partyLoad.of} pill={partyLoad.of === 'tiffin' || mode === 'hero'} step={partyLoad.step} value={partyValue} done={partyLoad.done} reduced={reduced} onGone={() => setPartyLoad(null)} />}
      {live && <HeroEntry ref={hero} view={view} mode={mode} cue={cue} walking={partyWalk} exhibits={exhibits} onEarn={mark} onMenu={(t) => setMenu(t ?? MENU_TABS[0].id)} menu={Boolean(menu)} under={under} />}
      {/* (at the party only its toast: what's earned there is said as it's earned) */}
      {live && partying && (
        <Hud className="dk-hud dk-hud-party" touch={touch}>
          <Toast toast={toast} />
        </Hud>
      )}
      {live && !partying && (
        <Hud
          className="dk-hud"
          data-walking={walking ? '' : undefined}
          touch={touch}
          tools={
            mode === 'universe' && (
              <button type="button" className="hud-btn" onClick={() => setMenu('earned')}>
                Achievements <b>{tally.got}</b>/{tally.of}
              </button>
            )
          }
          foot={
            (foot.acts.length > 0 || sub) && (
              <div className="dk-foot">
                {sub && <p className="dk-hint">{sub}</p>}
                <div className="dk-acts">
                  {foot.acts.map((a) => (a.k === 'Esc' ? <Exit key={a.id} label={a.verb} touch={touch} className="dk-exit" onLeave={() => act(a.id)} /> : <Prompt key={a.id} k={a.k} verb={a.verb} thing={a.thing} touch={touch} onClick={() => act(a.id)} />))}
                  {inner && <Exit label="The whole island" touch={touch} className="dk-exit" onLeave={() => act('island')} />}
                </div>
              </div>
            )
          }
          thumbs={walking && !seat.sat && <Stick className="dk-stick" label="Walk" onMove={(x, y) => view.current?.stick(x, -y)} />}
        >
          <header className="dk-hud-top">
            <p className="dk-eyebrow">
              {mode === 'gate' ? (
                'The Gateway'
              ) : mode === 'warp' ? (
                'Crossing over'
              ) : place ? (
                place.name
              ) : (
                <>
                  Pushpa’s Universe ·{' '}
                  <span lang="te" className="dk-te">
                    తగ్గేదే లే
                  </span>
                </>
              )}
            </p>
            {/* (the name in full only where nothing else is to be read: the gate, and the island from afar) */}
            {!walking && focus === -1 && !sheet && (
              <h1 className="dk-hud-title">
                Dickansh <span>&amp;</span> Deekbeggers Universe
              </h1>
            )}
            {outside && (
              <PlayersChip
                className="dk-players"
                count={walkers.count}
                allies={walkers.allies}
                on={walkers.on}
                onJoin={walkers.join}
                onOpen={null}
                available={walkers.available}
                noun="friends"
                note={null}
                lore={{ off: 'Go online, and walk the island with everyone else who’s here', on: 'Everyone else on foot here' }}
              />
            )}
            {outside && <WalkAs className="dk-walkas-top" get={whoNow} swap={() => view.current?.swap()} rewear={() => view.current?.rewear()} />}
          </header>
          <Toast toast={toast} />
          {mode === 'universe' && focus === 'talkies' && <HallHud view={view} exhibits={exhibits} museum={museum} photos={photos} walking={afoot === 'talkies'} sat={Boolean(seat.sat)} under={under} queued={queued} onQueued={onQueued} onParty={onParty} />}
          {sheet === 'pc' && <Computer onClose={() => setSheet(null)} onHall={toHall} onEarn={mark} />}
          {focus === 'friends' && museum.tribute && !sheet && (
            <aside ref={panel} className="dk-panel dk-panel-friends" aria-live="polite">
              <button type="button" className="dk-icon dk-panel-close" aria-label="Close" onClick={() => view.current?.focus(-1)}>
                <RiCloseLine aria-hidden="true" />
              </button>
              <Tribute tribute={museum.tribute} photos={photos} id="dk-tribute-panel-title" />
            </aside>
          )}
          {ex && !sheet && (
            <aside ref={panel} className="dk-panel" aria-live="polite" aria-labelledby="dk-panel-title">
              <button type="button" className="dk-icon dk-panel-close" aria-label="Close the plaque" onClick={() => (afoot === 'island' ? setShut(near) : view.current?.focus(-1))}>
                <RiCloseLine aria-hidden="true" />
              </button>
              <p className="dk-card-no">
                {label(shown)} · {ex.wing}
              </p>
              <h2 id="dk-panel-title" className="dk-card-title">
                {ex.title}
              </h2>
              <p className="dk-card-blurb">{ex.blurb}</p>
              <ul className="dk-card-items">
                {ex.items.map((it) => (
                  <li key={it}>{it}</li>
                ))}
              </ul>
              {ex.link && (
                <a className="dk-card-link" href={ex.link.href} target="_blank" rel="noopener noreferrer">
                  {ex.link.label}
                </a>
              )}
            </aside>
          )}
        </Hud>
      )}
      {live && (
        <WorldMenu
          open={Boolean(menu)}
          tab={menu ?? MENU_TABS[0].id}
          onTab={setMenu}
          onOpen={(t) => setMenu(t ?? MENU_TABS[0].id)}
          onClose={() => setMenu(null)}
          enabled={seen && !sheet && (!partying || Boolean(menu))}
          chip={seen && !sheet && !partying}
          mode={mode}
          focus={focus}
          exhibits={exhibits}
          places={PLACES}
          tribute={Boolean(museum.tribute)}
          earned={earned}
          tally={tally}
          label={label}
          onPlace={toPlace}
        />
      )}
    </section>
  );
}
