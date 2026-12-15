import { useState } from 'react';
import { useMediaQuery } from '../../lib/hooks';
import { useScene } from '../../lib/three/useScene';
import { Hud, Stick, Prompt, Exit, Menu } from '../hud';
import { entryView } from './rules';
import './tour.css';

const load = () => import('./tour');
const names = {
  exterior: 'Exterior',
  bridge: 'Bridge',
  corridor: 'Corridor',
  hangar: 'Hangar',
  cockpit: 'TIE cockpit',
  training: 'Training room',
};

export default function Interior({ onLeave, way, start }) {
  const touch = useMediaQuery('(pointer: coarse)');
  const entry = entryView(start);
  const [ui, report] = useState({ busy: true, entering: entry.room, spots: [] });
  const { wrap, view, status } = useScene(load, { id: 'imperial-tour', props: { report, onLeave, entry } });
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
            </p>
          )}
        </>}
        tools={<>
          <Exit className="hud-btn" touch={touch} onLeave={onLeave} />
          <Menu way={way} controls={false} voices={false} renderer={false} />
        </>}
        thumbs={ui.room && !outside && ui.room !== 'cockpit' && <Stick onMove={(x, y) => view.current?.move(x, y)} />}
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
