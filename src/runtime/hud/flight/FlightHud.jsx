// The flight HUD's markup, one for both maps (the universe map's
// UniverseMap.jsx and the galaxy's GalaxyView.jsx), every part on both: the
// altitude strip; the cluster along the bottom (the HUD kit's Cluster, with
// the radar, the shields and under them the speed and the kills, the line
// picked, the target's card, and the world's powers and row); the wanted
// strip; and the overlay over the 3D (the gun line, the lock's brackets, its
// name, range and what it has left, the threats' and the mates' arrows, the
// lead pip and the way to go). The scene's frame loop writes it all
// (flightHud.js, from frame.js's record) through `hudRef`, finding the parts
// beside the overlay; React draws it once. A world tints it by its own
// classes and custom properties.
//
//   <FlightHud hudRef crosshair flying foot className vitalsIcon speedIcon
//     armsKeys powers row over overlay after stickRef jump home controls thumbs onThumbsFit />
//   crosshair: on foot, the kit's Reticle, right after the gun line so it sits under the brackets
//   flying: false draws only `overlay` (no ship: nothing of the HUD's own)
//   foot: the cluster says Health, with no radar, speed or target card
//   className: the cluster's own (the map's), beside the kit's `fc`
//   vitalsIcon, speedIcon: the world's glyphs for the shields and the speed line
//   armsKeys: the line picked shows its keys (Arms's `keys`)
//   powers, row: the world's blocks at the cluster's end (its powers' tiles; on foot, abilities)
//   over: what sits over the cluster's row (the galaxy's pickups' chips)
//   overlay, after: the world's own parts after the overlay (a battle's HUD, the Citadel's state)
//   stickRef: the touch stick's ring, first (the scene moves it)
//   jump: { className, name?, label?, onPress, accent?, course? } | null: the one jump button, its key first
//     (name: a destination, or label: an action on the current route; accent: the star's colour; course: the plotted course's, for a touch screen with no J)
//   home: { name, label, onPress, accent?, wide? } | null: the way home from somewhere that isn't the universe's own
//     space (the galaxy's gate, the Curve's portal): a mark beside the jump's, U its key; a button on a touch screen.
//     The world listens for U itself; the mark only says it. name: a word or two; label: the whole of it, for a reader;
//     wide: the touch button's words while it's new, saying where it goes
//   controls: { fire | null, boost, climb, strafe?, target?, view, viewName?, weapon | null, autoFire? (the Auto button, beside Fire) } | null: the touch buttons, in one grid
//     (target(down): the Target button, true as it's pressed and false let go: a tap the next target, held what's on you)
//     (strafe: the slide rocker's, −1 / 1 held, 0 let go, given while the flight settings' A and D is Strafe: none, no rocker)
//     (a null fire or weapon draws no button for it; viewName the view button's word, else Switch on foot and View flying)
//     (.universe-thumbs, after the world's own `thumbs`): each the scene's, a held one called with
//     its value pressed and let go (HeldButton); null draws none
//   onThumbsFit(): the grid's size has changed (the scene measures the open map again)
// It writes the cluster's height (--hud-cluster-h: thumbs.js's clusterHeight) on the map and its page, and the
// thumbs' size (--thumbs-h, --thumbs-w) on the page, for what sits over them.

import { useEffect, useRef, useSyncExternalStore } from 'react';
import Arms from '../Arms.jsx';
import Cluster from '../Cluster.jsx';
import Vitals from '../Vitals.jsx';
import HeldButton from './HeldButton.jsx';
import { clusterHeight } from './thumbs.js';
import { pokeHud } from './flightHud.js';
import { resizeFightSurface, disposeFightSurface } from './fightDeck.js';
import { LAMPS } from './frame.js';
import { PAD_CAPS, onPadInUse, padInUse } from '../../../lib/padInUse';
import { INCOMING } from '../../../lib/combat/flight/incoming';
import './flight.css'; // (its looks, under :where(.universe-hud): the map tints them)
import './quiet.css'; // (the quiet HUD's: `quiet`)
import './giveway.css'; // (in a fight, what is not the fight gives way: the map's data-away)
import '../fight/fight.css'; // (the fight kit's tokens, shadow words, caps and cased marks)
import './fightDeck.css'; // (live wiring for the single-canvas fight instrument kit)

// the keys that start a fight's worth of HUD (presence.js): fire, the guns, the powers, countermeasures, subtargets, wingmen, the targets
const FIGHT_KEYS = new Set(['f', 'r', '1', '2', '3', '6', 'g', 'x', 'b', 't', 'q', 'y', ']']); // (B: the universe map's planet power, universe/cataclysm/)
// (a touch screen's quiet: on foot the Switch button stays visible this long after a touch)
const AWAKE_MS = 4000;
const typingIn = (el) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

// the jump's mark at the strip's end (the quiet HUD's, a keyboard's): J and a
// lightspeed glyph, dim with nowhere to go, lit and named with a star on the
// nose or a course plotted, and a press jumps as J does
// (a controller flying the ship: its buttons named, not the keys; lib/padInUse.js)
const usePad = () => useSyncExternalStore(onPadInUse, padInUse, padInUse);

function JumpMark({ jump }) {
  const pad = usePad();
  return (
    <button
      type="button"
      className="fc-jump"
      data-on={jump ? '' : undefined}
      data-course={jump?.course ? '' : undefined}
      disabled={!jump}
      style={jump?.accent ? { '--star': jump.accent } : undefined}
      onClick={jump?.onPress}
      aria-label={jump ? (jump.label ?? `Jump to ${jump.name}`) : 'Jump: put the nose on a star'}
      aria-keyshortcuts="J"
    >
      <kbd className="hud-cap" aria-hidden="true">
        {pad ? PAD_CAPS.jump : 'J'}
      </kbd>
      <svg className="fc-jump-glyph" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M3 12h7M5 7.5l6 2.5M5 16.5l6-2.5M13 12h8M17.5 8l3.5 4-3.5 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="fc-jump-name">{jump ? (jump.label ?? jump.name) : 'Jump'}</span>
    </button>
  );
}

// the way home's mark, after the jump's (the quiet HUD's, a keyboard's): U, a ring with the way into it, and its name.
// Always lit: wherever it's drawn there is a way home
function HomeMark({ home }) {
  const pad = usePad();
  return (
    <button type="button" className="fc-jump fc-home" data-on="" style={home.accent ? { '--star': home.accent } : undefined} onClick={home.onPress} aria-label={home.label} title={home.label} aria-keyshortcuts="U">
      <kbd className="hud-cap" aria-hidden="true">
        {pad ? PAD_CAPS.home : 'U'}
      </kbd>
      {HOME_GLYPH}
      <span className="fc-jump-name">{home.name}</span>
    </button>
  );
}
const HOME_GLYPH = (
  <svg className="fc-jump-glyph" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <circle cx="14.5" cy="12" r="7" fill="none" stroke="currentColor" strokeWidth="1.8" />
    <path d="M2.5 12h11M10 8.5l3.5 3.5-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export function FlightOverlay({ hudRef = null, crosshair = null, quiet = false }) {
  return (
    <div ref={hudRef} className="universe-hud" data-quiet={quiet ? '' : undefined} aria-hidden="true">
      {/* the sight (flight.css, "The sight"): a ring open at the four quarters and a dot; when a shot will land the ring
          closes and draws in and the dot gives way to four ticks; a hit's, a weak spot's and a kill's ticks outside it.
          One unit of the viewBox is one --sight-u */}
      <span className="universe-reticle">
        <svg className="sight" viewBox="-28 -28 56 56" focusable="false">
          <circle className="sight-ring" r="13" pathLength="360" />
          <circle className="sight-dot" r="1" />
          <path className="sight-now" d="M0-9v3M0 9v-3M-9 0h3M9 0h-3" />
          <path className="sight-hit" d="M10.6 10.6l3.5 3.5M-10.6 10.6l-3.5 3.5M10.6-10.6l3.5-3.5M-10.6-10.6l-3.5-3.5" />
          <path className="sight-crit" d="M11.6 9.6l3.5 3.5M9.6 11.6l3.5 3.5M-11.6 9.6l-3.5 3.5M-9.6 11.6l-3.5 3.5M11.6-9.6l3.5-3.5M9.6-11.6l3.5-3.5M-11.6-9.6l-3.5-3.5M-9.6-11.6l-3.5-3.5" />
          <path className="sight-kill" d="M10.6 10.6l6.4 6.4M-10.6 10.6l-6.4 6.4M10.6-10.6l6.4-6.4M-10.6-10.6l-6.4-6.4M0-15v-9M0 15v9M-15 0h-9M15 0h9" />
        </svg>
      </span>
      {/* on foot, the kit's crosshair in the middle: the shot goes down the camera's ray (footAim.js) */}
      {crosshair}
      <span className="universe-lock">
        <i />
        <i />
        <i />
        <i />
        {/* its name and range, one line on glass off the mark's corner, only while it is the pick (flight.css) */}
        <span className="universe-lock-tag">
          <b className="universe-lock-name" />
          <b className="universe-lock-dist" />
        </span>
      </span>
      <span className="universe-mate">
        <b className="universe-mate-name" />
      </span>
      <span className="universe-mate">
        <b className="universe-mate-name" />
      </span>
      <span className="universe-mate">
        <b className="universe-mate-name" />
      </span>
      <span className="universe-mate">
        <b className="universe-mate-name" />
      </span>
      {/* your cargo pod, where you went down: its tag, or an arrow at the edge (the universe's, frame.js's pod) */}
      <span className="universe-pod">
        <b className="universe-pod-name" />
      </span>
      {/* the lead pip: two half rings that close as the rules trust the lead (--q, flightHud.js; flight.css) */}
      <span className="universe-lead">
        <i />
        <i />
      </span>
      {/* where a hit came from (lane 2, slice 7): an arc round the reticle on that side, a moment (flightHud.js) */}
      <span className="universe-hitarc" />
      {/* a missile on you (lane 2, slice 6): its mark where it is, or an arrow at the edge, and the warning with what to
          do about it now (flightHud.js shows both while one is after you: lib/combat/flight/incoming.js) */}
      <span className="universe-incoming">
        <b className="universe-incoming-dist" />
      </span>
      <span className="universe-warn">
        <span className="universe-warn-on">
          <b>{INCOMING.warn}</b> {INCOMING.act}
        </span>
        <span className="universe-warn-off">{INCOMING.shaken}</span>
      </span>
      <span className="universe-nav">
        <i />
        <b className="universe-nav-name" />
        <b className="universe-nav-dist" />
      </span>
    </div>
  );
}

const slideIcon = (way) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path d={way < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const climbIcon = (way) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path d={way > 0 ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
// (a button pressed once, on the finger's own event: no long-press menu)
const pressed = (fn) => (e) => (e.preventDefault(), fn());
const noMenu = (e) => e.preventDefault();

export default function FlightHud({ hudRef = null, crosshair = null, flying = true, foot = false, quiet = false, className = '', vitalsIcon = null, speedIcon = null, radarTools = null, armsKeys = false, powers = null, row = null, over = null, overlay = null, after = null, stickRef = null, jump = null, home = null, controls = null, thumbs = null, onThumbsFit = null }) {
  const pad = usePad();
  const clusterEl = useRef(null);
  const thumbsEl = useRef(null);
  const homeEl = useRef(null);
  const fightCanvasRef = useRef(null);
  const fightCapsRef = useRef(null);
  const fightMetaRef = useRef(null);
  const fightArcMetaRef = useRef(null);
  const fitted = useRef(onThumbsFit);
  fitted.current = onThumbsFit;
  const touchy = Boolean(controls);
  // the quiet HUD's fight keys: a press brings the guns and powers out (the writer's presence holds them out after)
  useEffect(() => {
    if (!quiet || !flying || foot) return undefined;
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typingIn(e.target)) return;
      if (FIGHT_KEYS.has(e.key.toLowerCase())) pokeHud(hudRef?.current ?? null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quiet, flying, foot, hudRef]);
  // a touch screen's quiet: the thumbs awake (data-awake) for a while after each touch, quiet.css's
  useEffect(() => {
    const deck = thumbsEl.current;
    if (!quiet || !flying || !foot || !deck) return undefined;
    let t = 0;
    const wake = () => {
      clearTimeout(t);
      deck.toggleAttribute('data-awake', true);
      t = setTimeout(() => deck.toggleAttribute('data-awake', false), AWAKE_MS);
    };
    wake();
    window.addEventListener('pointerdown', wake, { passive: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener('pointerdown', wake);
    };
  }, [quiet, flying, foot, touchy]);
  // (and the touch buttons' Fire and Weapon, the same)
  const poked = (fn) => (quiet && fn ? (x) => (pokeHud(hudRef?.current ?? null), fn(x)) : fn);
  const fire = poked(controls?.fire);
  const weapon = poked(controls?.weapon);
  const autoFire = poked(controls?.autoFire);
  const countermeasure = poked(controls?.countermeasure);
  // the cluster's height on the map (--hud-cluster-h), for what sits over it (the jump button, the prompt, the keys card): it grows
  // when the row wraps in a narrow window, or the strip over it fills. (On a touch screen the row has no box of its own: 0.) And on
  // the page round the map, for what's beside it rather than in it: the side panel stops short of the cluster (universe.css)
  useEffect(() => {
    const root = clusterEl.current;
    const map = root?.parentElement;
    const page = map?.closest('.universe-page') ?? null;
    const row = root?.querySelector('.hud-cluster-row');
    const strip = root?.querySelector('.hud-cluster-over')?.firstElementChild ?? null;
    if (!row || !map || typeof ResizeObserver !== 'function') return undefined;
    const fit = () => {
      const h = `${clusterHeight(row, strip)}px`;
      map.style.setProperty('--hud-cluster-h', h);
      page?.style.setProperty('--hud-cluster-h', h);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(row);
    if (strip) watch.observe(strip);
    fit();
    return () => {
      watch.disconnect();
      map.style.removeProperty('--hud-cluster-h');
      page?.style.removeProperty('--hud-cluster-h');
    };
  }, [flying, foot]);
  // the way home by touch, beside the top row (the menu's chip and the ways out): 8 px on from the row's right edge, level
  // with it, in the button's own frame (--home-x, --home-y; quiet.css), measured again as the row or the window changes
  const homeOn = Boolean(home) && !foot;
  useEffect(() => {
    const btn = homeEl.current;
    const frame = btn?.offsetParent;
    const row = btn?.ownerDocument?.querySelector('.universe-toprow');
    if (!btn || !frame || !row || typeof ResizeObserver !== 'function') return undefined;
    const fit = () => {
      const f = frame.getBoundingClientRect();
      const r = row.getBoundingClientRect();
      if (!(r.width > 0)) return;
      const b = btn.getBoundingClientRect();
      const rightAnchored = r.left - f.left > f.width * 0.5;
      const rawX = rightAnchored ? r.left - f.left - (b.width || 92) - 8 : r.right - f.left + 8;
      const clampedX = Math.max(8, Math.min(Math.round(rawX), Math.max(8, Math.round(f.width - (b.width || 92) - 8))));
      btn.style.setProperty('--home-x', `${clampedX}px`);
      btn.style.setProperty('--home-y', `${Math.round(r.top - f.top + (r.height - 44) / 2)}px`);
      btn.style.setProperty('--home-shift', '0 0');
      // (and where it ends, 8 px on, on the page: what shares the top line after it starts there, the galaxy's war line)
      const pr = page?.getBoundingClientRect();
      if (page && pr && b.width > 0) page.style.setProperty('--home-end', `${Math.round(b.right - pr.left + 8)}px`);
    };
    const page = btn.closest('.universe-page');
    const watch = new ResizeObserver(fit);
    watch.observe(row);
    watch.observe(frame);
    watch.observe(btn);
    fit();
    return () => {
      watch.disconnect();
      page?.style.removeProperty('--home-end');
    };
  }, [homeOn]);
  // the thumbs' size (--thumbs-h, --thumbs-w) on the page, for what sits over them on a touch screen (the prompt, the jump, the
  // way in, what you've just earned) and the first-flight hint beside them; nothing on a desktop, where the grid has no box
  useEffect(() => {
    const deck = thumbsEl.current;
    const page = deck?.closest('.universe-page') ?? deck?.parentElement;
    if (!deck || !page || typeof ResizeObserver !== 'function') return undefined;
    const fit = () => {
      page.style.setProperty('--thumbs-h', `${deck.offsetHeight}px`);
      page.style.setProperty('--thumbs-w', `${deck.offsetWidth}px`);
      fitted.current?.();
    };
    const watch = new ResizeObserver(fit);
    watch.observe(deck);
    fit();
    return () => {
      watch.disconnect();
      page.style.removeProperty('--thumbs-h');
      page.style.removeProperty('--thumbs-w');
    };
  }, [flying, touchy]);
  // the fight kit's single canvas: measured only on mount/resize/pointer-change, disposed cleanly on unmount,
  // and its three reusable power key caps created client-side so static markup keeps the exact cap count
  useEffect(() => {
    const canvas = fightCanvasRef.current;
    if (!canvas || !flying || foot) return undefined;
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null;
    const fit = () => {
      resizeFightSurface(canvas, {
        width: canvas.clientWidth,
        height: canvas.clientHeight,
        touch: Boolean(mq?.matches),
        ratio: window.devicePixelRatio || 1,
      });
    };
    fit();
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    watch?.observe(canvas);
    mq?.addEventListener?.('change', fit);
    const capsHost = fightCapsRef.current;
    if (capsHost && capsHost.childElementCount === 0) {
      for (let i = 0; i < 3; i++) {
        const kbd = document.createElement('kbd');
        kbd.className = 'fight-cap fight-power-cap';
        kbd.hidden = true;
        capsHost.appendChild(kbd);
      }
    }
    const metaHost = fightMetaRef.current;
    if (metaHost && metaHost.childElementCount === 0) {
      for (let i = 0; i < 3; i++) {
        const fig = document.createElement('span');
        fig.className = 'fight-word fight-power-fig';
        fig.setAttribute('data-role', 'figure');
        fig.hidden = true;
        metaHost.appendChild(fig);
      }
      const arms = document.createElement('span');
      arms.className = 'fight-word fight-arms-fig';
      arms.setAttribute('data-role', 'figure');
      arms.hidden = true;
      metaHost.appendChild(arms);
    }
    const arcHost = fightArcMetaRef.current;
    if (arcHost && arcHost.childElementCount === 0) {
      const roles = ['accent', 'figure', 'amber', 'figure'];
      for (let i = 0; i < roles.length; i++) {
        const tag = document.createElement('span');
        tag.className = 'fight-word fight-arc-tag';
        tag.setAttribute('data-role', roles[i]);
        tag.hidden = true;
        arcHost.appendChild(tag);
      }
    }
    return () => {
      watch?.disconnect();
      mq?.removeEventListener?.('change', fit);
      disposeFightSurface(canvas);
    };
  }, [flying, foot]);
  // (three places, the same with a ship or without, so the world's overlay, a battle's HUD, is never made again as one comes or goes)
  return (
    <>
      {flying && (
        <>
          <div ref={stickRef} className="universe-stick" aria-hidden="true">
            <span />
          </div>
          {/* the ship's height: a mark on a strip at the left, brighter while it climbs or dives */}
          <div className="universe-alt" aria-hidden="true">
            <span className="universe-alt-mark" />
          </div>
          <Cluster rootRef={clusterEl} className={`fc ${quiet ? 'fc-quiet' : ''} ${foot ? 'fc-foot' : ''} ${className}`.replace(/\s+/g, ' ').trim()} label={foot ? 'On foot' : 'Flight'} over={over}>
            {!foot && (radarTools ? (
              <div className="fc-radar-place">
                <canvas className="fc-radar" width="264" height="264" aria-hidden="true" />
                {radarTools}
              </div>
            ) : <canvas className="fc-radar fc-radar-place" width="264" height="264" aria-hidden="true" />)}
            <Vitals className="fc-ship" label={foot ? 'Health' : 'Shields'} icon={vitalsIcon}>
              {!foot && (
                <>
                  <div className="hud-line fc-sub">
                    <span className="fc-speed-lead">
                      {speedIcon}
                      <b className="fc-speed-n">SPD 0</b>
                    </span>
                    <span className="hud-label">
                      Kills <b className="fc-kills-n">0</b>
                    </span>
                  </div>
                  <span className="hud-bar fc-speed">
                    <span />
                  </span>
                  {/* the four systems (lib/combat/flight/shipDamage.js), a lamp each, out only while one is hurt: sound an
                      outline, amber under 0.6 (half filled), red under 0.25 (filled, struck through), and the worst one's
                      word and share beside them (flightHud.js) */}
                  <div className="fc-lamps">
                    {LAMPS.map(([part, word]) => (
                      <i key={part} className="fc-lamp" data-part={part} title={word}>
                        {word[0]}
                      </i>
                    ))}
                    <b className="fc-lamps-word" />
                  </div>
                </>
              )}
            </Vitals>
            {/* (its keys are on the keys card on the galaxy: the row has no room for them beside the radar and the target) */}
            <Arms keys={armsKeys} />
            {/* how to shoot (the keys', a pad's fire, none by touch, which has its Fire, Weapon and Auto buttons) and the AUTO lamp, lit while assisted fire is on (lib/combat/flight/autoFire.js) */}
            {!foot && (
              <div className="hud-glass fc-shoot" aria-hidden="true">
                {(!touchy || pad) && (
                  <span className="hud-keys">
                    <kbd className="hud-cap">{pad ? PAD_CAPS.fire : 'F'}</kbd> fire · <kbd className="hud-cap">R</kbd> weapon · <kbd className="hud-cap">N</kbd> auto-fire
                  </span>
                )}
                <b className="fc-auto">AUTO</b>
              </div>
            )}
            {!foot && (
              <div className="hud-glass fc-target" aria-hidden="true">
                <span className="hud-label">
                  Target <b className="fc-target-side" /> <span className="fc-target-on">On you</span>
                </span>
                <b className="fc-target-name" />
                <span className="hud-line">
                  <b className="fc-target-dist" />
                  {/* (the hints by the hand in use: the keys', a pad's, and none by touch, which has its Target button) */}
                  {(!touchy || pad) && (
                    <span className="hud-keys">
                      <kbd className="hud-cap">{pad ? PAD_CAPS.nextTarget : 'T'}</kbd> next <kbd className="hud-cap">{pad ? PAD_CAPS.prevTarget : 'Q'}</kbd> back
                    </span>
                  )}
                </span>
                <span className="hud-bar fc-target-hp">
                  <span />
                </span>
                <span className="fc-none">{touchy && !pad ? 'No target · Target, or tap one' : <>No target · <kbd className="hud-cap">{pad ? PAD_CAPS.nextTarget : 'T'}</kbd></>}</span>
              </div>
            )}
            {powers}
            {row}
            {/* (the quiet HUD's jump, at the strip's end: a keyboard's; a touch screen keeps its button, below) */}
            {quiet && !foot && <JumpMark jump={jump} />}
            {quiet && !foot && home && <HomeMark home={home} />}
          </Cluster>
          {/* the law: stars, the word for what it's doing, the bounty on you */}
          <div className="universe-wanted" aria-hidden="true">
            <span className="universe-wanted-stars">
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
            <b className="universe-wanted-word" />
            <b className="universe-wanted-bounty" />
          </div>
          <FlightOverlay hudRef={hudRef} crosshair={crosshair} quiet={quiet} />
          {!foot && (
            <>
              <canvas ref={fightCanvasRef} className="fight-surface" aria-hidden="true" />
              <span className="fight-caution" role="status" aria-live="polite" hidden>
                <svg className="fight-mark fight-caution-mark" viewBox="-12 -12 24 24" aria-hidden="true" hidden>
                  <g className="fight-casing" />
                  <g className="fight-line" />
                </svg>
                <span className="fight-word fight-caution-word" data-size="prompt" />
              </span>
              <div ref={fightCapsRef} className="fight-power-caps" aria-hidden="true" />
              <div ref={fightMetaRef} className="fight-power-meta" aria-hidden="true" />
              <div ref={fightArcMetaRef} className="fight-arc-meta" aria-hidden="true" />
            </>
          )}
        </>
      )}
      {overlay}
      {flying && (
        <>
          {after}
          {/* the star the nose is on, to jump to (or the course plotted, on a touch screen): J, or this */}
          {jump && (
            <button type="button" className={`${jump.className}${quiet ? ' fc-jump-touch' : ''}`} data-course={jump.course ? '' : undefined} style={jump.accent ? { '--star': jump.accent } : undefined} onClick={jump.onPress}>
              <kbd className="hud-cap" aria-hidden="true">
                {pad ? PAD_CAPS.jump : 'J'}
              </kbd>
              <span className="universe-jump-label">{jump.label ?? `Jump to ${jump.name}`}</span>
            </button>
          )}
          {/* the way home, on a touch screen (no U there, and no strip to hold its mark): a small button of its own, its short word
              from the start (the longer words of a visit's first moments, 180 px, met the galaxy's war banner on a tablet on its side:
              hud-overlap-check.mjs); `wide` is the desk strip's */}
          {home && !foot && (
            <button ref={homeEl} type="button" className="fc-home-touch" style={home.accent ? { '--star': home.accent } : undefined} onClick={home.onPress} aria-label={home.label}>
              {HOME_GLYPH}
              <span>{home.name}</span>
            </button>
          )}
          {/* the thumbs: every touch button in one grid in the right thumb's corner (thumbs.css lays it out, wider and lower with
              the phone on its side), the left of the screen free to drag the ship about; no box of its own on a desktop */}
          {controls && (
            <div ref={thumbsEl} className="universe-thumbs" data-quiet={quiet ? '' : undefined}>
              {thumbs}
              <div className="universe-climbs">
                <HeldButton size={52} className="universe-climb" aria-label={foot ? 'Jump' : 'Nose up'} on={1} off={0} onHold={controls.climb}>
                  {climbIcon(1)}
                </HeldButton>
                {!foot && (
                  <HeldButton size={52} className="universe-climb" aria-label="Nose down" on={-1} off={0} onHold={controls.climb}>
                    {climbIcon(-1)}
                  </HeldButton>
                )}
              </div>
              {/* (the slide rocker, beside the nose's: while A and D is Strafe, thumbs.css giving the grid its row) */}
              {!foot && controls.strafe && (
                <div className="universe-strafes">
                  <HeldButton size={52} className="universe-strafe" aria-label="Slide left" on={-1} off={0} onHold={controls.strafe}>
                    {slideIcon(-1)}
                  </HeldButton>
                  <HeldButton size={52} className="universe-strafe" aria-label="Slide right" on={1} off={0} onHold={controls.strafe}>
                    {slideIcon(1)}
                  </HeldButton>
                </div>
              )}
              {(foot || !quiet) && (
                <button type="button" className="universe-view" onPointerDown={pressed(controls.view)} onContextMenu={noMenu}>
                  {controls.viewName ?? (foot ? 'Switch' : 'View')}
                </button>
              )}
              {/* (the Target button: a tap the next target, held what's on you; the finger's own, as the held ones are) */}
              {!foot && controls.target && (
                <button
                  type="button"
                  className="universe-target"
                  onPointerDown={(e) => (e.preventDefault(), e.currentTarget.setPointerCapture?.(e.pointerId), controls.target(true, e.timeStamp))}
                  onPointerUp={(e) => controls.target(false, e.timeStamp)}
                  onPointerCancel={(e) => controls.target(false, e.timeStamp)}
                  onContextMenu={noMenu}
                >
                  Target
                </button>
              )}
              {weapon && (
                <button type="button" className="universe-weapon" onPointerDown={pressed(weapon)} onContextMenu={noMenu}>
                  Weapon
                </button>
              )}
              {fire && (
                <HeldButton className="universe-fire" onHold={fire}>
                  Fire
                </HeldButton>
              )}
              {/* (Auto: assisted fire on or off, in Fire's own cell, at its corner; its aria-pressed is written by flightHud.js) */}
              {fire && autoFire && (
                <button type="button" className="universe-autofire" aria-pressed="false" aria-label="Auto-fire" onPointerDown={(e) => e.stopPropagation()} onClick={autoFire} onContextMenu={noMenu}>
                  Auto
                </button>
              )}
              <HeldButton size={76} className="universe-boost" onHold={controls.boost}>
                {foot ? 'Run' : 'Boost'}
              </HeldButton>
              {!foot && countermeasure && (
                <button type="button" className="universe-countermeasure" aria-label="Countermeasure" onPointerDown={(e) => e.stopPropagation()} onClick={countermeasure} onContextMenu={noMenu}>
                  Flare
                </button>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
