import { useRef, useState } from 'react';
import { useMediaQuery } from '../../lib/hooks';
import { useScene } from '../../lib/three/useScene';
import { Hud, Stick, Prompt, Exit, Menu, MiniMap, TouchButton } from '../hud';
import { entryView } from './rules';
import { STATION_NAMES, STATION_VERBS } from './capital/deck';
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
  gunnery: 'Gunnery',
  control: 'Flight control',
};
// every room's name, for the one prompt and the loading notice (no row of buttons: the ship is walked, its
// decks reached by the lift, a station taken where it stands)
const all = { ...names, ...STATION_NAMES, lift: 'Lift' };
// what the one prompt says: a station's verb, a ride to a deck from the lift's panel, a fighter boarded, a door
const DECK_NAMES = { command: 'the command deck', battery: 'the battery deck', control: 'flight control', flight: 'the flight deck' };
const verbOf = (door) => STATION_VERBS[door] ?? (door === 'spar' ? 'Spar with the duelist' : door === 'aboard' ? 'Go aboard' : door.startsWith('ride:') ? 'Ride to ' + DECK_NAMES[door.slice(5)] : door === 'cockpit' ? 'Board TIE fighter' : 'Go to ' + all[door].toLowerCase());
const HELM_HINT = ['Stick to turn · Ahead and Astern for the engines · Target for the batteries · Drag to look', 'A D turn · W S engines · ↑ ↓ pitch · T target · P its guns · 1–5 attacks · G ground target · Drag to look · E leave the helm'];
// the duel at the training room's console (./training.js): the fight's own keys and touch buttons
const DUEL_HINT = ['Stick to move · Strike (hold: heavy) · Guard · Dodge · Push', 'W A S D move · Shift run · F or click strike (hold: heavy) · R or right button guard · Space dodge · E push · Q special · 1–7 form · ← → or mouse turn · Esc stop'];
const DUEL_BUTTONS = [['DuelStrike', 'Strike', 76], ['DuelGuard', 'Guard', 64], ['DuelDodge', 'Dodge', 52], ['DuelPush', 'Push', 52], ['DuelSpecial', 'Special', 52]];
const HINTS = {
  sortie: ['Stick to fly · Hold Boost', 'W S pitch · A D turn · ↑ ↓ throttle · Shift boost'],
  battery: ['Stick or drag to lay the gun · Hold Fire · lead the mark', 'Drag or W A S D to lay the gun · Space fire · Tab next battery · lead the mark'],
};

// the HUD's look (./tour.css): thin, the graphics standard's (docs/health/GRAPHICS.md); `&hud=boxed` in
// the address keeps the old boxed rows, for setting the two side by side
const hudLook = () => (typeof window !== 'undefined' && /[?&]hud=boxed\b/.test(window.location.hash + window.location.search) ? 'boxed' : 'thin');

export default function Interior({ onLeave, way, start, station, loadDeck, loadFoes, loadDuel, system, war, against, aboard = false, onFighterHit }) {
  const [target, setTarget] = useState('');
  const [expanded, expand] = useState(false);
  const touch = useMediaQuery('(pointer: coarse)');
  const entry = entryView(start);
  const [ui, report] = useState({ busy: true, entering: entry.room, spots: [] });
  // the Force meter, written by the frame loop (numbers through refs, never state)
  const meter = useRef(null);
  const onForce = ({ meter: value, max }) => {
    const el = meter.current;
    if (el) el.style.setProperty('--force', String(Math.max(0, Math.min(1, value / max))));
  };
  const { wrap, view, status } = useScene(load, { id: 'imperial-tour', props: { report, onLeave, entry, station, loadDeck, loadFoes, loadDuel, system, war, against, aboard, onForce, onFighterHit } });
  const walked = ui.room === 'bridge' || ui.room === 'corridor' || ui.room === 'flightway' || ui.room === 'batteryway' || ui.room === 'hangar';
  // the rooms walked on a person's own feet, where the two people are switched between
  const afoot = !ui.duel && (walked || ui.room === 'gunnery' || ui.room === 'control' || ui.room === 'training' || ui.room === 'lift');
  const vader = ui.who !== 'piett';
  const other = NAMES[vader ? 'piett' : 'vader'];
  const outside = ui.room === 'exterior';
  const taken = ui.duel ? DUEL_HINT : ui.helm ? HELM_HINT : HINTS[ui.room];
  const orbitHint = touch ? 'Drag to orbit · Pinch to zoom · Two fingers to pan' : 'Drag to orbit · Scroll to zoom · Shift-drag to pan';
  const failed = status === 'failed' || status === 'lost';
  return (
    <section className="imperial-tour" data-hud={hudLook()} aria-label="Star Destroyer tour" data-room={ui.room ?? ''} data-ready={Boolean(ui.room) && !ui.busy && !ui.error}>
      <div ref={wrap} className="absolute inset-0" />
      <Hud
        touch={touch}
        brand={<>
          {!ui.busy && !ui.error && (
            <p className="imperial-hint hud-chip" aria-live="polite">
              {outside ? orbitHint : taken ? taken[touch ? 0 : 1] : ui.room === 'cockpit' ? 'Drag to look around' : touch ? 'Stick to move · Drag to look' : 'WASD to walk · Shift to run · Drag to look'}
              {walked && vader && !ui.helm && !touch && ' · Q push · F pull · G grip · X slam · C sense'}
              {afoot && !ui.helm && !touch && ` · V walk as ${other} · O see her from outside · M the ship’s plan`}
            </p>
          )}
          {afoot && !ui.busy && ui.who && <p className="imperial-who hud-chip" aria-live="polite">{NAMES[ui.who]}</p>}
          {walked && vader && !ui.busy && (
            <p className="imperial-force hud-chip" ref={meter}>
              <span>Force</span>
              <span className="imperial-force-bar" aria-hidden="true"><i /></span>
            </p>
          )}
        </>}
        tools={<>
          <Exit label={aboard ? 'Back to command deck' : 'Leave'} className="hud-btn" touch={touch} onLeave={onLeave} />
          {!aboard && <Menu way={way} controls={false} voices={false} renderer={false} />}
        </>}
        thumbs={ui.room && !outside && ui.room !== 'cockpit' && <>
          <Stick onMove={(x, y) => view.current?.move(x, y)} />
          {ui.helm && touch && (
            <div className="imperial-powers">
              <TouchButton size={64} aria-label="Engines ahead" onPress={() => view.current?.press('KeyW', true)} onRelease={() => view.current?.press('KeyW', false)}>Ahead</TouchButton>
              <TouchButton size={64} aria-label="Engines astern" onPress={() => view.current?.press('KeyS', true)} onRelease={() => view.current?.press('KeyS', false)}>Astern</TouchButton>
              <TouchButton size={52} aria-label="Next target" onPress={() => view.current?.target()}>Target</TouchButton>
              <TouchButton size={52} aria-label="Next gun of the target" onPress={() => view.current?.part()}>Gun</TouchButton>
            </div>
          )}
          {ui.room === 'battery' && touch && (
            <div className="imperial-powers">
              <TouchButton size={76} aria-label="Fire" onPress={() => view.current?.press('Space', true)} onRelease={() => view.current?.press('Space', false)}>Fire</TouchButton>
              <TouchButton size={52} aria-label="Next battery" onPress={() => view.current?.next()}>Next</TouchButton>
            </div>
          )}
          {ui.room === 'sortie' && touch && (
            <div className="imperial-powers">
              <TouchButton size={64} aria-label="Boost" onPress={() => view.current?.press('ShiftLeft', true)} onRelease={() => view.current?.press('ShiftLeft', false)}>Boost</TouchButton>
            </div>
          )}
          {ui.duel && touch && (
            <div className="imperial-powers">
              {DUEL_BUTTONS.map(([code, label, size]) => (
                <TouchButton key={code} size={size} aria-label={label} onPress={() => view.current?.press(code, true)} onRelease={() => view.current?.press(code, false)}>{label}</TouchButton>
              ))}
            </div>
          )}
          {afoot && !ui.helm && touch && (
            <div className="imperial-powers">
              <TouchButton size={52} aria-label={`Walk as ${other}`} onPress={() => view.current?.swap()}>{vader ? 'Piett' : 'Vader'}</TouchButton>
              <TouchButton size={52} aria-label="See the ship from outside" onPress={() => view.current?.outside()}>Outside</TouchButton>
              <TouchButton size={52} aria-label="The ship’s plan" onPress={() => view.current?.openPlan()}>Plan</TouchButton>
            </div>
          )}
          {walked && vader && !ui.helm && touch && (
            <div className="imperial-powers">
              {[['push', 'Push'], ['pull', 'Pull'], ['grip', 'Grip'], ['slam', 'Slam'], ['sense', 'Sense']].map(([name, label]) => (
                <TouchButton key={name} size={52} aria-label={label} onPress={() => view.current?.power(name)}>{label}</TouchButton>
              ))}
            </div>
          )}
        </>}
        foot={<>
          {ui.helm && ui.attacks && !ui.busy && (
            <div className="imperial-views" role="group" aria-label="Heavy attacks">
              {ui.attacks.map(({ id, label, wait }, i) => (
                <button key={id} type="button" className="hud-btn" disabled={wait > 0} onClick={() => view.current?.attack(id)}>
                  {touch ? label : `${i + 1} ${label}`}{wait > 0 ? ` · ${wait} s` : ''}
                </button>
              ))}
              <button type="button" className="hud-btn" onClick={() => view.current?.ground()}>{touch ? 'Ground target' : 'G Ground target'}</button>
            </div>
          )}
          {ui.note && !ui.busy && <p className="hud-chip" role="status">{ui.note}</p>}
          {ui.door && !ui.busy && <Prompt touch={touch} verb={verbOf(ui.door)} onClick={() => view.current?.enter()} />}
        </>}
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
        {/* the ship's plan (M): hung under the top row, as the kit hangs what goes there */}
        {ui.schematic && !ui.busy && <Schematic {...ui.schematic} otherName={other} onClose={() => view.current?.openPlan(false)} />}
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
