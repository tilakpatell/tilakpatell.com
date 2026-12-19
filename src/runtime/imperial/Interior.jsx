import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMediaQuery } from '../../lib/hooks';
import { useScene } from '../../lib/three/useScene';
import { usePooledTour } from './usePooledTour';
import { disposePooledTour, pooledTourStats } from './tourPool';
import { Hud, Stick, Prompt, MiniMap, TouchButton } from '../hud';
import DuelHud from '../../components/universe/duel/DuelHud';
import { entryView } from './rules';
import { STATION_NAMES, STATION_VERBS } from './capital/deck';
import { HOLO_SCALES } from './capital/holoRules';
import { NAMES } from './people';
import { Schematic } from './Schematic';
import './tour.css';

const load = () => import('./tour');
const names = {
  exterior: 'Exterior',
  bridge: 'Bridge',
  corridor: 'Corridor',
  flightway: 'Flight deck passage',
  batteryway: 'Battery deck passage',
  deck: 'Command deck',
  hangar: 'Hangar',
  cockpit: 'TIE cockpit',
  training: 'Training room',
  holocomm: 'Holocomm chamber',
  gunnery: 'Gunnery',
  control: 'Flight control',
};
// Every room and station name for the prompt and loading notice.
const all = { ...names, ...STATION_NAMES, lift: 'Lift' };
const DECK_NAMES = { command: 'the command deck', battery: 'the battery deck', control: 'flight control', flight: 'the flight deck' };
const verbOf = (door) => STATION_VERBS[door] ?? (door === 'palpatine' ? 'Answer the Emperor' : door === 'spar' ? 'Spar with the duelist' : door === 'aboard' ? 'Go aboard' : door.startsWith('ride:') ? 'Ride to ' + DECK_NAMES[door.slice(5)] : door === 'cockpit' ? 'Board TIE fighter' : 'Go to ' + all[door].toLowerCase());
const HELM_HINT = ['Stick to turn · Ahead and Astern for the engines · Target for the batteries · Drag to look', 'A D turn · W S engines · ↑ ↓ pitch · T target · P its guns · 1–5 attacks · G ground target · H hologram · E leave'];
const DUEL_HINT = ['Stick to move · Strike (hold: heavy) · Guard · Dodge · Push', 'W A S D move · Shift run · F or click strike (hold: heavy) · R or right button guard · Space dodge · E push · Q special · 1–7 form · ← → or mouse turn · Esc stop'];
const DUEL_BUTTONS = [['DuelStrike', 'Strike', 76], ['DuelGuard', 'Guard', 64], ['DuelDodge', 'Dodge', 52], ['DuelPush', 'Push', 52], ['DuelSpecial', 'Special', 52]];
const HINTS = {
  sortie: ['Stick to fly · Hold Fire or Boost · Dock to return aboard', 'W S pitch · A D turn · ↑ ↓ throttle · Shift boost · Space fire · B dock to bridge · E land in bay'],
  battery: ['Stick or drag to lay the gun · Hold Fire · lead the mark', 'Drag or W A S D to lay the gun · Space fire · Tab next battery · lead the mark'],
};

// who says a line of the Emperor's call (./palpatineLines.js's `by`)
const CALL_BY = Object.freeze({ emperor: 'The Emperor', vader: 'Vader', piett: 'Piett' });
const WING_KEYS = Object.freeze({ fighters: 'Shift+1', interceptors: 'Shift+2', bombers: 'Shift+3' });
const WING_NAMES = Object.freeze({ fighters: 'TIE Fighters 6x', interceptors: 'Interceptors 4x', bombers: 'Bombers 3x' });
const ATTACK_SHORT = Object.freeze({ broadside: 'Broadside', ionBarrage: 'Ion', tractor: 'Tractor', squadrons: 'Squadrons', orbitalStrike: 'Orbital' });

// The HUD's look (./tour.css): thin, the graphics standard's (docs/health/GRAPHICS.md); `&hud=boxed`
// keeps the old boxed rows for comparison.
const hudLook = () => (typeof window !== 'undefined' && /[?&]hud=boxed\b/.test(window.location.hash + window.location.search) ? 'boxed' : 'thin');

function wingStatus(wing, hangarOk) {
  if (!hangarOk) return { text: 'Offline', tone: 'offline' };
  if (wing.queued > 0) return { text: 'Launching', tone: 'launching' };
  if (wing.wait > 0) return { text: `${wing.wait}s`, tone: 'wait' };
  return { text: 'Ready', tone: 'ready' };
}

function targetPartLabel(target) {
  if (!target) return 'Standby';
  if (!target.part) return 'Hull focus';
  const match = String(target.part).match(/^gun:(\d+)$/);
  if (!match) return String(target.part);
  const index = Number(match[1]) + 1;
  return target.totalGuns ? `Gun ${index} of ${target.totalGuns}` : `Gun ${index}`;
}

// Roving-tabindex keyboard fallback for role="toolbar" when native focusgroup is unsupported.
function useToolbarRoving(ref, active) {
  useEffect(() => {
    const bar = ref.current;
    if (!bar || !active || (typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype)) return;
    const buttons = () => Array.from(bar.querySelectorAll('button'));
    const sync = (focused) => buttons().forEach((b, i) => { b.tabIndex = focused ? (b === focused ? 0 : -1) : (i === 0 ? 0 : -1); });
    sync(null);
    const onFocusIn = (e) => { if (e.target.tagName === 'BUTTON') sync(e.target); };
    const onKeyDown = (e) => {
      const items = buttons();
      const idx = items.indexOf(document.activeElement);
      if (idx < 0) return;
      const rtl = getComputedStyle(bar).direction === 'rtl';
      let next = -1;
      if (e.key === 'ArrowRight') next = (idx + (rtl ? -1 : 1) + items.length) % items.length;
      else if (e.key === 'ArrowLeft') next = (idx + (rtl ? 1 : -1) + items.length) % items.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = items.length - 1;
      if (next >= 0) {
        e.preventDefault();
        sync(items[next]);
        items[next].focus();
      }
    };
    bar.addEventListener('focusin', onFocusIn);
    bar.addEventListener('keydown', onKeyDown);
    return () => {
      bar.removeEventListener('focusin', onFocusIn);
      bar.removeEventListener('keydown', onKeyDown);
    };
  }, [ref, active]);
}

export default function Interior({ onLeave, onMenu, way, start, station, loadDeck, loadFoes, loadDuel, system, war, against, aboard = false, onFighterHit, viewRef }) {
  const [target, setTarget] = useState('');
  const [expanded, expand] = useState(false);
  const touch = useMediaQuery('(pointer: coarse)');
  const entry = entryView(start);
  const [ui, report] = useState({ busy: true, entering: entry.room, spots: [] });
  const toolbarRef = useRef(null);
  // the Force meter, written by the frame loop (numbers through refs, never state)
  const meter = useRef(null);
  const onForce = ({ meter: value, max }) => {
    const el = meter.current;
    if (el) el.style.setProperty('--force', String(Math.max(0, Math.min(1, value / max))));
  };
  const props = { report, onLeave, onMenu, entry, station, loadDeck, loadFoes, loadDuel, system, war, against, aboard, onForce, onFighterHit };
  // Aboard (the map's lift, ShipLift.jsx) the one tour of the visit is taken and parked again as the lift
  // opens and shuts (./tourPool.js): its context, renderer and rooms kept. On its own page, a tour of its own.
  const own = useScene(load, { enabled: !aboard, id: 'imperial-tour', props });
  const pooled = usePooledTour(load, { enabled: aboard, props });
  const { wrap, view, status } = aboard ? pooled : own;
  // (the tour on its own page: the lift's parked one, kept for a map left behind, is let go)
  useEffect(() => {
    if (!aboard && pooledTourStats().state === 'parked') disposePooledTour('page');
  }, [aboard]);
  // Hand the single mounted tour handle to ShipLift so deck switches stay in one tour with live battle state.
  useEffect(() => {
    if (!viewRef) return;
    const current = view.current;
    viewRef.current = current;
    return () => { if (viewRef.current === current) viewRef.current = null; };
  });
  const walked = ui.room === 'bridge' || ui.room === 'corridor' || ui.room === 'flightway' || ui.room === 'batteryway' || ui.room === 'hangar';
  const afoot = !ui.duel && !ui.holoMode && (walked || ui.room === 'gunnery' || ui.room === 'control' || ui.room === 'training' || ui.room === 'holocomm' || ui.room === 'lift');
  const vader = ui.who !== 'piett';
  const other = NAMES[vader ? 'piett' : 'vader'];
  const outside = ui.room === 'exterior';
  const flying = ui.room === 'sortie';
  const taken = ui.duel ? DUEL_HINT : ui.helm ? HELM_HINT : HINTS[ui.room];
  const orbitHint = touch ? 'Drag to orbit · Pinch to zoom · Two fingers to pan' : 'Drag to orbit · Scroll to zoom · Shift-drag to pan';
  const failed = status === 'failed' || status === 'lost';
  // (the Emperor's call holds the walker: no stations, no hints, no stick until it ends)
  const call = ui.call ?? null;
  const showSwitch = Boolean(ui.room) && !ui.busy && !ui.error && !ui.duel && !call;
  // (and the combat panels too: the call is framed on Vader, the Emperor and the caption alone)
  const showHoloReadout = Boolean(!ui.busy && !ui.error && !call && (ui.holoMode || ui.helm || ui.room === 'bridge') && ui.holo);
  const showLaunchRail = Boolean(!ui.busy && !ui.error && !call && ui.launch);
  const showHint = !ui.busy && !ui.error && !ui.holoMode && !call && !ui.duel;
  const showPrompt = Boolean(ui.door && !ui.busy && !call && !(ui.holoMode && ui.door === 'holo-off'));
  useToolbarRoving(toolbarRef, showSwitch);
  useEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute('data-imperial-tour', true);
    return () => root.removeAttribute('data-imperial-tour');
  }, []);
  const activeRange = ui.holo?.range ?? HOLO_SCALES[1];
  const locked = ui.holo?.target ?? null;
  const contacts = (ui.holo?.counts?.enemyCapitals ?? 0) + (ui.holo?.counts?.enemyFighters ?? 0);
  const escAction = onMenu && !aboard ? onMenu : onLeave;
  return (
    <section className="imperial-tour" data-hud={hudLook()} aria-label="Star Destroyer tour" data-room={ui.room ?? ''} data-holo={ui.holoMode ? 'true' : 'false'} data-ready={Boolean(ui.room) && !ui.busy && !ui.error}>
      <div ref={wrap} className="absolute inset-0" />
      {ui.duel && ui.duelHud && (
        <DuelHud
          hud={ui.duelHud}
          onForm={(i) => view.current?.duelAction('form', i)}
          onStyle={(s) => view.current?.duelAction('style', s)}
          onLevel={(l) => view.current?.duelAction('level', l)}
          onToggleDrill={() => view.current?.duelAction('drill')}
        />
      )}
      {flying && !ui.busy && !ui.error && (
        <div className="imperial-sortie-overlay" aria-hidden="true">
          <div className="imperial-sortie-reticle">
            <svg viewBox="-32 -32 64 64" focusable="false">
              <g className="imperial-reticle-keel">
                <path d="M-20 0h9M11 0h9M0-14v6M0 8v6M-12-7l-4 7 4 7M12-7l4 7-4 7" />
                <circle r="1.5" />
              </g>
              <g className="imperial-reticle-line">
                <path d="M-20 0h9M11 0h9M0-14v6M0 8v6M-12-7l-4 7 4 7M12-7l4 7-4 7" />
                <circle r="1.2" />
              </g>
            </svg>
          </div>
          {ui.sortie?.targetScreen?.[2] && (
            <div
              className={`imperial-sortie-bracket${ui.sortie.lock?.locked ? ' is-locked' : ''}`}
              style={{ left: `${ui.sortie.targetScreen[0] * 100}%`, top: `${ui.sortie.targetScreen[1] * 100}%` }}
            >
              <svg viewBox="-20 -20 40 40" focusable="false">
                <path d="M-16-8v-8h8M8-16h8v8M16 8v8h-8M-8 16h-8v-8" />
              </svg>
              {ui.sortie.target && (
                <span className="imperial-sortie-tag">
                  {ui.sortie.target.kind} · {(ui.sortie.target.distance / 1000).toFixed(1)} km
                </span>
              )}
            </div>
          )}
          {ui.sortie?.leadScreen?.[2] && (
            <div
              className="imperial-sortie-lead"
              style={{ left: `${ui.sortie.leadScreen[0] * 100}%`, top: `${ui.sortie.leadScreen[1] * 100}%` }}
            >
              <svg viewBox="-12 -12 24 24" focusable="false">
                <circle r="7" />
                <circle r="1.5" className="is-dot" />
              </svg>
            </div>
          )}
        </div>
      )}
      <Hud
        touch={touch}
        brand={<>
          {showSwitch && (
            <div ref={toolbarRef} className="imperial-command-bar" role="toolbar" {...{ focusgroup: 'toolbar wrap' }} aria-label="Star Destroyer stations">
              <div className="imperial-command-group" role="group" aria-label="Compartments">
                <button type="button" className="hud-btn imperial-bar-btn" aria-pressed={ui.room === 'bridge' && !ui.holoMode} onClick={() => view.current?.jumpTo('bridge')}>Bridge</button>
                <button type="button" className="hud-btn imperial-bar-btn" aria-pressed={ui.room === 'holocomm'} onClick={() => view.current?.jumpTo('holocomm')}>Holocomm</button>
                <button type="button" className="hud-btn imperial-bar-btn" aria-pressed={Boolean(ui.holoMode)} onClick={() => view.current?.openHolo(!ui.holoMode)}>Hologram</button>
                <button type="button" className="hud-btn imperial-bar-btn" aria-pressed={ui.room === 'gunnery' || ui.room === 'battery'} onClick={() => view.current?.jumpTo('gunnery')}>Gunnery</button>
                <button type="button" className="hud-btn imperial-bar-btn" aria-pressed={ui.room === 'control'} onClick={() => view.current?.jumpTo('control')}>Control</button>
                <button type="button" className="hud-btn imperial-bar-btn" aria-pressed={ui.room === 'hangar'} onClick={() => view.current?.jumpTo('hangar')}>Hangar</button>
              </div>
              <span className="imperial-command-sep" role="separator" aria-orientation="vertical" />
              <div className="imperial-command-group" role="group" aria-label="Launch and plan">
                {flying ? (
                  <>
                    <button type="button" className="hud-btn imperial-bar-btn" onClick={() => view.current?.dockCraft('bridge')}>Dock · Bridge</button>
                    <button type="button" className="hud-btn imperial-bar-btn" onClick={() => view.current?.dockCraft('hangar')}>Dock · Hangar</button>
                  </>
                ) : (
                  <button type="button" className="hud-btn imperial-bar-btn imperial-bar-launch" onClick={() => view.current?.launchPersonal()}>Launch &amp; fly</button>
                )}
                <button type="button" className="hud-btn imperial-bar-btn" aria-pressed={Boolean(ui.schematic)} onClick={() => view.current?.openPlan()}>Plan</button>
                {!flying && (
                  <button
                    type="button"
                    className="hud-btn imperial-bar-btn"
                    aria-pressed={outside}
                    aria-keyshortcuts="O"
                    onClick={() => (outside ? view.current?.jumpTo('exterior') : view.current?.outside())}
                  >
                    {!touch && <kbd className="imperial-cap">O</kbd>}
                    <span>{outside ? 'Go aboard' : aboard ? 'Flight' : 'Outside'}</span>
                  </button>
                )}
              </div>
            </div>
          )}
          {showHint && (
            <p className="imperial-hint hud-chip" aria-live="polite">
              {outside ? orbitHint : taken ? taken[touch ? 0 : 1] : ui.room === 'cockpit' ? 'Drag to look around' : touch ? 'Stick to move · Drag to look' : 'WASD to walk · Shift to run · Drag to look'}
              {walked && vader && !ui.helm && !touch && ' · Q push · F pull · G grip · X slam · C sense'}
              {afoot && !ui.helm && !touch && (ui.room === 'bridge' ? ' · H hologram' : '') + ` · V walk as ${other} · O outside · M plan · P ${ui.view === 'first' ? 'third' : 'first'} person`}
              {walked && !ui.helm && !touch && ' · Hold right button on the crew to talk'}
            </p>
          )}
          {afoot && !ui.busy && ui.who && <p className="imperial-who hud-chip" aria-live="polite">{NAMES[ui.who]}</p>}
          {walked && vader && !ui.holoMode && !ui.busy && (
            <p className="imperial-force hud-chip" ref={meter}>
              <span>Force</span>
              <span className="imperial-force-bar" aria-hidden="true"><i /></span>
            </p>
          )}
        </>}
        tools={
          <div className="imperial-tools-bar" role="group" aria-label="Menu and navigation">
            <button
              type="button"
              className="hud-btn imperial-tool-btn"
              onClick={escAction}
              aria-keyshortcuts="Escape"
              aria-label={aboard ? 'Back to flight' : onMenu ? 'Open menu' : 'Leave'}
            >
              {!touch && <kbd className="imperial-cap">Esc</kbd>}
              <span>{aboard ? 'Back to flight' : onMenu ? 'Menu' : 'Leave'}</span>
            </button>
            {!aboard && way && (
              <>
                <span className="imperial-command-sep" role="separator" aria-orientation="vertical" />
                <Link to={way.to} className="hud-btn imperial-tool-btn imperial-tool-link">
                  {way.label}
                </Link>
              </>
            )}
          </div>
        }
        thumbs={ui.room && !outside && ui.room !== 'cockpit' && <>
          {!ui.holoMode && !call && <Stick onMove={(x, y) => view.current?.move(x, y)} />}
          {ui.helm && touch && (
            <div className="imperial-powers">
              <TouchButton size={64} aria-label="Engines ahead" onPress={() => view.current?.press('KeyW', true)} onRelease={() => view.current?.press('KeyW', false)}>Ahead</TouchButton>
              <TouchButton size={64} aria-label="Engines astern" onPress={() => view.current?.press('KeyS', true)} onRelease={() => view.current?.press('KeyS', false)}>Astern</TouchButton>
              <TouchButton size={52} aria-label="Next target" onPress={() => view.current?.target()}>Target</TouchButton>
              <TouchButton size={52} aria-label="Next gun of the target" onPress={() => view.current?.part()}>Gun</TouchButton>
              <TouchButton size={52} aria-label="Tactical hologram" onPress={() => view.current?.openHolo(true)}>Holo</TouchButton>
            </div>
          )}
          {ui.holoMode && touch && (
            <div className="imperial-powers">
              <TouchButton size={52} aria-label="Next target" onPress={() => view.current?.target()}>Target</TouchButton>
              <TouchButton size={52} aria-label="Next gun of the target" onPress={() => view.current?.part()}>Gun</TouchButton>
              <TouchButton size={52} aria-label="Cycle plot range" onPress={() => view.current?.holoZoom()}>Scale</TouchButton>
              <TouchButton size={64} aria-label="Launch and fly personal craft" onPress={() => view.current?.launchPersonal()}>Fly</TouchButton>
            </div>
          )}
          {ui.room === 'battery' && touch && (
            <div className="imperial-powers">
              <TouchButton size={76} aria-label="Fire" onPress={() => view.current?.press('Space', true)} onRelease={() => view.current?.press('Space', false)}>Fire</TouchButton>
              <TouchButton size={52} aria-label="Next battery" onPress={() => view.current?.next()}>Next</TouchButton>
            </div>
          )}
          {flying && touch && (
            <div className="imperial-powers">
              <TouchButton size={76} aria-label="Fire cannons" onPress={() => view.current?.press('Space', true)} onRelease={() => view.current?.press('Space', false)}>Fire</TouchButton>
              <TouchButton size={64} aria-label="Boost" onPress={() => view.current?.press('ShiftLeft', true)} onRelease={() => view.current?.press('ShiftLeft', false)}>Boost</TouchButton>
              <TouchButton size={52} aria-label="Dock and return to bridge" onPress={() => view.current?.dockCraft('bridge')}>Dock</TouchButton>
            </div>
          )}
          {ui.duel && touch && (
            <div className="imperial-powers">
              {DUEL_BUTTONS.map(([code, label, size]) => (
                <TouchButton key={code} size={size} aria-label={label} onPress={() => view.current?.press(code, true)} onRelease={() => view.current?.press(code, false)}>{label}</TouchButton>
              ))}
            </div>
          )}
          {afoot && !ui.helm && !call && touch && (
            <div className="imperial-powers">
              {ui.room === 'bridge' && <TouchButton size={52} aria-label="Open tactical hologram" onPress={() => view.current?.openHolo(true)}>Holo</TouchButton>}
              <TouchButton size={52} aria-label={`Walk as ${other}`} onPress={() => view.current?.swap()}>{vader ? 'Piett' : 'Vader'}</TouchButton>
              <TouchButton size={52} aria-label={ui.view === 'first' ? 'Third person' : 'First person'} aria-pressed={ui.view === 'first'} onPress={() => view.current?.view()}>{ui.view === 'first' ? 'Behind' : 'Eyes'}</TouchButton>
              <TouchButton size={52} aria-label="See the ship from outside" onPress={() => view.current?.outside()}>Outside</TouchButton>
              <TouchButton size={52} aria-label="The ship’s plan" onPress={() => view.current?.openPlan()}>Plan</TouchButton>
            </div>
          )}
          {walked && vader && !ui.helm && !ui.holoMode && !call && touch && (
            <div className="imperial-powers">
              {[['push', 'Push'], ['pull', 'Pull'], ['grip', 'Grip'], ['slam', 'Slam'], ['sense', 'Sense']].map(([name, label]) => (
                <TouchButton key={name} size={52} aria-label={label} onPress={() => view.current?.power(name)}>{label}</TouchButton>
              ))}
            </div>
          )}
        </>}
        foot={
          <div className="imperial-foot-grid">
            <div className="imperial-foot-left">
              {showHoloReadout && (
                <div className="imperial-holo-readout imperial-vec-panel" role="region" aria-label="Tactical hologram readout">
                  <div className="imperial-readout-row" role="group" aria-label="Tactical plot zoom">
                    <span className="imperial-readout-label">Zoom</span>
                    <span className="imperial-zoom-steps">
                      {HOLO_SCALES.map((scale, i) => (
                        <span key={scale} className="imperial-zoom-step">
                          {i > 0 && <span className="imperial-readout-slash" aria-hidden="true">/</span>}
                          <button
                            type="button"
                            className="imperial-vec-btn"
                            aria-pressed={activeRange === scale}
                            onClick={() => view.current?.setHoloRange(scale)}
                          >
                            {(scale / 1000).toFixed(1)}
                          </button>
                        </span>
                      ))}
                      <span className="imperial-readout-unit">km</span>
                    </span>
                    <button type="button" className="imperial-vec-key" onClick={() => view.current?.holoZoom()} aria-label="Cycle plot zoom" aria-keyshortcuts="Z">
                      <kbd className="imperial-cap">Z</kbd>
                    </button>
                  </div>
                  <div className="imperial-readout-row">
                    <button type="button" className="imperial-vec-row-btn" onClick={() => view.current?.target()} aria-keyshortcuts="T">
                      <span className={`imperial-readout-pip${locked ? ' is-locked' : ''}`} aria-hidden="true" />
                      <span className="imperial-readout-value">
                        {locked ? (
                          <>
                            <strong>{locked.name}</strong>
                            <span className="imperial-readout-sep" aria-hidden="true">·</span>
                            <span>Shields {locked.shieldPct}%</span>
                            <span className="imperial-readout-sep" aria-hidden="true">·</span>
                            <span className="imperial-readout-dim">{locked.distKm} km</span>
                          </>
                        ) : (
                          <span>{contacts > 0 ? `Acquire target · ${contacts} contacts` : 'No hostiles on plot'}</span>
                        )}
                      </span>
                      <kbd className="imperial-cap">T</kbd>
                    </button>
                  </div>
                  <div className="imperial-readout-row">
                    <button type="button" className="imperial-vec-row-btn" onClick={() => view.current?.part()} aria-keyshortcuts={ui.helm || ui.holoMode ? 'P' : undefined}>
                      <span className="imperial-readout-label">Battery</span>
                      <span className="imperial-readout-value imperial-readout-dim">{targetPartLabel(locked)}</span>
                      {/* (P is the target's next gun at the helm and the plot; on foot it is the view) */}
                      {(ui.helm || ui.holoMode) && <kbd className="imperial-cap">P</kbd>}
                    </button>
                  </div>
                  {(ui.helm || ui.holoMode) && ui.attacks && (
                    <div className="imperial-attacks-strip" role="group" aria-label="Heavy attacks">
                      {ui.attacks.map(({ id, label, wait }, i) => (
                        <button key={id} type="button" className="hud-btn imperial-attack-btn" disabled={wait > 0} onClick={() => view.current?.attack(id)}>
                          {!touch && <kbd className="imperial-cap">{i + 1}</kbd>}
                          <span>{ATTACK_SHORT[id] ?? label}{wait > 0 ? ` · ${wait}s` : ''}</span>
                        </button>
                      ))}
                      <button type="button" className="hud-btn imperial-attack-btn" onClick={() => view.current?.ground()}>
                        {!touch && <kbd className="imperial-cap">G</kbd>}
                        <span>Ground</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
              {!showHoloReadout && ui.helm && ui.attacks && !ui.busy && (
                <div className="imperial-views" role="group" aria-label="Heavy attacks">
                  {ui.attacks.map(({ id, label, wait }, i) => (
                    <button key={id} type="button" className="hud-btn" disabled={wait > 0} onClick={() => view.current?.attack(id)}>
                      {touch ? label : `${i + 1} ${label}`}{wait > 0 ? ` · ${wait} s` : ''}
                    </button>
                  ))}
                  <button type="button" className="hud-btn" onClick={() => view.current?.ground()}>{touch ? 'Ground target' : 'G Ground target'}</button>
                </div>
              )}
              {flying && ui.sortie && !ui.busy && (
                <div className="imperial-holo-readout imperial-vec-panel imperial-sortie-readout" role="region" aria-label="Sortie flight readout">
                  <div className="imperial-readout-row">
                    <span className="imperial-readout-label">{ui.sortie.name}</span>
                    <span className="imperial-readout-value">
                      Hull {Math.round((ui.sortie.hull.value / Math.max(1, ui.sortie.hull.max)) * 100)}%
                      {ui.sortie.shields.max > 0 && ` · Shd ${Math.round((ui.sortie.shields.value / ui.sortie.shields.max) * 100)}%`}
                    </span>
                  </div>
                  <div className="imperial-readout-row">
                    <span className="imperial-readout-label">Arm</span>
                    <span className="imperial-readout-value">
                      {ui.sortie.weapon === 'torpedoes'
                        ? `Torpedoes (${ui.sortie.torpedoes.count}) · ${ui.sortie.lock?.locked ? 'Locked' : `${Math.round((ui.sortie.lock?.progress ?? 0) * 100)}%`}`
                        : `Lasers${ui.sortie.torpedoes.max > 0 ? ` · Q Torp (${ui.sortie.torpedoes.count})` : ''}`}
                    </span>
                  </div>
                  {ui.sortie.target && (
                    <div className="imperial-readout-row">
                      <span className={`imperial-readout-pip${ui.sortie.lock?.locked ? ' is-locked' : ''}`} aria-hidden="true" />
                      <span className="imperial-readout-value">
                        <strong>{ui.sortie.target.kind}</strong>
                        <span className="imperial-readout-sep" aria-hidden="true">·</span>
                        <span>Hull {Math.round((ui.sortie.target.hull.value / Math.max(1, ui.sortie.target.hull.max)) * 100)}%</span>
                        <span className="imperial-readout-sep" aria-hidden="true">·</span>
                        <span className="imperial-readout-dim">{(ui.sortie.target.distance / 1000).toFixed(1)} km</span>
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="imperial-foot-center">
              {call && (
                <div className="imperial-call" role="region" aria-label="The Emperor’s transmission">
                  {call.line && (
                    <p className="imperial-call-line" aria-live="polite">
                      <span className="imperial-call-by">{CALL_BY[call.line.by] ?? ''}</span>
                      <span>{call.line.text}</span>
                    </p>
                  )}
                  {call.choices.length > 0 && (
                    <div className="imperial-call-choices" role="group" aria-label="Answer the Emperor">
                      {call.choices.map((c) => (
                        <button key={c.id} type="button" className="imperial-call-choice" onClick={() => view.current?.call('choose', c.id)} aria-keyshortcuts={c.key}>
                          {!touch && <kbd className="imperial-cap">{c.key}</kbd>}
                          <span>{c.label}</span>
                        </button>
                      ))}
                      {call.who === 'vader' && (
                        <button type="button" className="imperial-call-choice imperial-call-view" onClick={() => view.current?.call('view')} aria-keyshortcuts="C" aria-pressed={call.view === 'first'}>
                          {!touch && <kbd className="imperial-cap">C</kbd>}
                          <span>Through his eyes</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
              {ui.note && !ui.busy && !call && !ui.duel && <p className="imperial-status-note hud-chip" role="status">{ui.note}</p>}
              {showPrompt && <Prompt touch={touch} verb={verbOf(ui.door)} onClick={() => view.current?.enter()} />}
            </div>
            <div className="imperial-foot-right">
              {showLaunchRail && (
                <div className="imperial-launch-rail" role="region" aria-label="Ventral bay launch control">
                  <div className="imperial-rail-head">
                    <span>Ventral bay</span>
                    <span className="imperial-rail-meta">
                      {ui.launch.totalActive > 0
                        ? `${ui.launch.totalActive} airborne`
                        : ui.launch.hangarOk
                          ? 'Ready'
                          : 'Offline'}
                    </span>
                  </div>
                  <div className="imperial-rail-wings" role="group" aria-label="Launch squadrons">
                    {ui.launch.wings.map((w) => {
                      const state = wingStatus(w, ui.launch.hangarOk);
                      return (
                        <button
                          key={w.id}
                          type="button"
                          className="imperial-rail-row"
                          aria-disabled={!w.ready || undefined}
                          onClick={() => w.ready && view.current?.launchWing(w.id)}
                        >
                          {!touch && <kbd className="imperial-cap">{WING_KEYS[w.id]}</kbd>}
                          <span className="imperial-rail-name">{WING_NAMES[w.id] ?? w.short}</span>
                          <span className={`imperial-rail-state is-${state.tone}`}>{state.text}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="imperial-rail-personal">
                    <button
                      type="button"
                      className="imperial-rail-row imperial-rail-fly"
                      aria-disabled={!ui.launch.hangarOk || undefined}
                      onClick={() => ui.launch.hangarOk && view.current?.launchPersonal()}
                    >
                      {!touch && <kbd className="imperial-cap">L</kbd>}
                      <span className="imperial-rail-name">Personal Launch · {ui.launch.craftLabel}</span>
                      <span className={`imperial-rail-state is-${ui.launch.hangarOk ? 'ready' : 'offline'}`}>
                        {ui.launch.hangarOk ? 'Ready' : 'Offline'}
                      </span>
                    </button>
                    <div className="imperial-craft-picker" role="group" aria-label="Personal launch craft">
                      {ui.launch.personalCraft.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className="imperial-craft-btn"
                          aria-pressed={ui.launch.selectedCraft === c.id}
                          onClick={() => view.current?.pickCraft(c.id)}
                        >
                          {c.short}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        }
      >
        {ui.room === 'deck' && !ui.busy && (
          <MiniMap size={expanded ? 272 : 156} onOpen={() => expand(!expanded)}
            label={expanded ? 'Shrink deck plan' : 'Enlarge deck plan'}
            draw={(ctx, size) => view.current?.drawMap(ctx, size, target) ?? null}>
            <select className="hud-btn imperial-destination" value={target} aria-label="Find a room"
              onChange={(event) => { setTarget(event.target.value); event.target.blur(); }}>
              <option value="">Find a room</option>
              {ui.destinations.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
            </select>
          </MiniMap>
        )}
        {/* the ship's plan (M or Tab): hung under the top row, interactive for quick compartment jumps */}
        {ui.schematic && !ui.busy && (
          <Schematic
            {...ui.schematic}
            otherName={other}
            onSelect={(id) => view.current?.jumpTo(id)}
            onClose={() => view.current?.openPlan(false)}
          />
        )}
        {failed || ui.error ? (
          <div className="imperial-status hud-chip" role="alert">
            {failed ? 'The 3D view is unavailable.' : 'The view couldn’t load.'}
            {!failed && <button className="hud-btn" type="button" onClick={() => view.current?.change(ui.entering)}>Retry</button>}
          </div>
        ) : ui.busy ? (
          <p className="imperial-status hud-chip" role="status">Loading {all[ui.entering]}…</p>
        ) : null}
      </Hud>
    </section>
  );
}
