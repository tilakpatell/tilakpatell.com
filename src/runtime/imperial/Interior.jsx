import { useRef, useState } from 'react';
import { useMediaQuery } from '../../lib/hooks';
import { useScene } from '../../lib/three/useScene';
import { Hud, Stick, Prompt, Exit, Menu, MiniMap, TouchButton } from '../hud';
import { entryView } from './rules';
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

export default function Interior({ onLeave, way, start, loadDeck, aboard = false }) {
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
  const { wrap, view, status } = useScene(load, { id: 'imperial-tour', props: { report, onLeave, entry, loadDeck, aboard, onForce } });
  const walked = ui.room === 'bridge' || ui.room === 'corridor' || ui.room === 'hangar';
  const outside = ui.room === 'exterior';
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
          {!ui.busy && !ui.error && (
            <p className="imperial-hint hud-chip" aria-live="polite">
              {outside ? orbitHint : ui.room === 'cockpit' ? 'Drag to look around' : touch ? 'Stick to move · Drag to look' : 'WASD to walk · Shift to run · Drag to look'}
              {walked && !touch && ' · Q push · F pull · G grip · X slam · C sense'}
            </p>
          )}
          {walked && !ui.busy && (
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
          {walked && touch && (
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
          {ui.door && !ui.busy && <Prompt touch={touch} verb={ui.door === 'cockpit' ? 'Board TIE fighter' : 'Go to ' + names[ui.door].toLowerCase()} onClick={() => view.current?.enter()} />}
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
          <p className="imperial-status hud-chip" role="status">Loading {names[ui.entering]}…</p>
        ) : null}
      </Hud>
    </section>
  );
}
