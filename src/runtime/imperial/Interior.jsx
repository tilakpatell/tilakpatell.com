import { useRef, useState } from 'react';
import { useMediaQuery } from '../../lib/hooks';
import { useScene } from '../../lib/three/useScene';
import { Hud, Stick, Prompt, Exit, Menu, MiniMap, TouchButton } from '../hud';
import { entryView } from './rules';
import { STATIONS } from '../../lib/capital/stations';
import { STATION_NAMES, STATION_VERBS } from './capital/deck';
import { NAMES } from './people';
import './tour.css';

const load = () => import('./tour');
const names = {
  exterior: 'Exterior',
  bridge: 'Bridge',
  corridor: 'Corridor',
  deck: 'Command deck',
  hangar: 'Hangar',
  cockpit: 'TIE cockpit',
  training: 'Training room',
  gunnery: 'Gunnery',
  control: 'Flight control',
};
// the stations' views are reached from their stations, not from the rooms' row
const all = { ...names, ...STATION_NAMES, lift: 'Lift' };
// what the one prompt says: a station's verb, a ride to a deck from the lift's panel, a fighter boarded, a door
const DECK_NAMES = { command: 'command deck', battery: 'battery deck', flight: 'flight deck' };
const verbOf = (door) => STATION_VERBS[door] ?? (door.startsWith('ride:') ? 'Ride to the ' + DECK_NAMES[door.slice(5)] : door === 'cockpit' ? 'Board TIE fighter' : 'Go to ' + all[door].toLowerCase());
const HELM_HINT = ['Stick to turn · Ahead and Astern for the engines · Target for the batteries · Drag to look', 'A D turn · W S engines · ↑ ↓ pitch · T target · P its guns · 1–5 attacks · G ground target · Drag to look · E leave the helm'];
const HINTS = {
  sortie: ['Stick to fly · Hold Boost', 'W S pitch · A D turn · ↑ ↓ throttle · Shift boost'],
  battery: ['Stick or drag to lay the gun · Hold Fire · lead the mark', 'Drag or W A S D to lay the gun · Space fire · Tab next battery · lead the mark'],
};

export default function Interior({ onLeave, way, start, station, loadDeck, loadFoes, system, war, against, aboard = false, onFighterHit }) {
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
  const { wrap, view, status } = useScene(load, { id: 'imperial-tour', props: { report, onLeave, entry, station, loadDeck, loadFoes, system, war, against, aboard, onForce, onFighterHit } });
  const walked = ui.room === 'bridge' || ui.room === 'corridor' || ui.room === 'hangar';
  // the rooms walked on a person's own feet, where the two people are switched between
  const afoot = walked || ui.room === 'gunnery' || ui.room === 'control' || ui.room === 'training' || ui.room === 'lift';
  const vader = ui.who !== 'piett';
  const other = NAMES[vader ? 'piett' : 'vader'];
  const outside = ui.room === 'exterior';
  const taken = ui.helm ? HELM_HINT : HINTS[ui.room];
  const orbitHint = touch ? 'Drag to orbit · Pinch to zoom · Two fingers to pan' : 'Drag to orbit · Scroll to zoom · Shift-drag to pan';
  const failed = status === 'failed' || status === 'lost';
  return (
    <section className="imperial-tour" aria-label="Star Destroyer tour">
      <div ref={wrap} className="absolute inset-0" />
      <Hud
        touch={touch}
        brand={<>
          <nav aria-label="Ship views" className="imperial-rooms">
          {Object.entries(names).map(([id, name]) => (
            <button key={id} type="button" className="hud-btn" aria-pressed={ui.room === id}
              disabled={ui.busy} onClick={() => view.current?.change(id)}>{name}</button>
          ))}
          </nav>
          <nav aria-label="Stations" className="imperial-rooms">
            {STATIONS.map(({ id, label, does }) => (
              <button key={id} type="button" className="hud-btn" title={does} disabled={ui.busy} onClick={() => view.current?.spawn(id)}>{label}</button>
            ))}
          </nav>
          {!ui.busy && !ui.error && (
            <p className="imperial-hint hud-chip" aria-live="polite">
              {outside ? orbitHint : taken ? taken[touch ? 0 : 1] : ui.room === 'cockpit' ? 'Drag to look around' : touch ? 'Stick to move · Drag to look' : 'WASD to walk · Shift to run · Drag to look'}
              {walked && vader && !ui.helm && !touch && ' · Q push · F pull · G grip · X slam · C sense'}
              {afoot && !ui.helm && !touch && ` · V walk as ${other}`}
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
          {afoot && !ui.helm && touch && (
            <div className="imperial-powers">
              <TouchButton size={52} aria-label={`Walk as ${other}`} onPress={() => view.current?.swap()}>{vader ? 'Piett' : 'Vader'}</TouchButton>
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
          <div className="imperial-views">
            {ui.spots.map((name, index) => (
              <button key={name} type="button" className="hud-btn" disabled={ui.busy}
                aria-pressed={ui.spot === index} onClick={() => view.current?.place(index)}>{name}</button>
            ))}
          </div>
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
