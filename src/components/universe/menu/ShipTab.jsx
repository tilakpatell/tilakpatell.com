import { useRef, useState } from 'react';
import { CREWS, crewById } from '../crews';
import { linesFor } from '../weapons';
import { POWERS, picksFor } from '../shipPowers';
import { paintById } from '../paint';
import { shipAhead } from '../shipLoad';
import Face from '../Faces';
import { Row, sheetLook } from '../../../runtime/hud/menu/index.js';

// The flight menu's Ship tab (game UI design §6.4): a frameless two-column
// Cover layout. Left holds the ship portrait, crew, status, compact telemetry
// and quick-access ship switcher (including the Star Destroyer and every fleet
// ship); right holds a flat single-column hairline rail for Crew, Arms, Systems,
// Powers, Skills, Paint and Shipyard, each row carrying the skin's 3 px accent
// leading bar, 5% wash on focus and a concise one-line summary.
// With no ship (the camera looking round), offers the five ships to fly (Pick).

// With no ship: the five to fly, each its portrait, its name and its crew
function Pick({ onShip }) {
  return (
    <div className="fm-pick">
      <div className="fm-pick-head">
        <h2 className="hm-title fm-title">Pick a ship</h2>
        <p className="fm-text">Fly it yourself to any place on the map, its crew talking as you go. Till then, the camera takes you.</p>
      </div>
      <div className="fm-pick-ships" role="group" aria-label="Pick a ship">
        {CREWS.map((c) => (
          <button
            key={c.id}
            type="button"
            className="fm-btn fm-pick-ship"
            disabled={!onShip}
            onPointerEnter={() => shipAhead(c.id)}
            onFocus={() => shipAhead(c.id)}
            onClick={() => onShip?.(c.id)}
          >
            <img className="fm-portrait" src={`/menu/ships/${c.id}.webp`} alt="" width="480" height="260" loading="eager" decoding="async" />
            <span className="fm-pick-name">{c.ship}</span>
            <span className="fm-sub">
              <span className="fm-faces" aria-hidden="true">
                {Object.keys(c.speakers)
                  .slice(0, 2)
                  .map((w) => (
                    <Face key={w} who={w} className="fm-face" />
                  ))}
              </span>
              with {c.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

const joinLine = (parts, fallback) => {
  const clean = parts.filter(Boolean);
  return clean.length ? clean.join(', ') : fallback;
};

export default function ShipTab({
  ship,
  dress = null,
  edge: edgeProp = null,
  loadout = null,
  picks = null,
  carry = null,
  fx = null,
  systems = [],
  skillPoints = 0,
  onHangar,
  onPaint = null,
  onShip = null,
  coming = false,
}) {
  const crew = crewById(ship);
  const [focusIdx, setFocusIdx] = useState(0);
  const [changing, setChanging] = useState(false);
  const [shipFocus, setShipFocus] = useState(null);
  const railRef = useRef(null);

  if (!crew) return <Pick onShip={onShip} />;

  const edge = edgeProp ?? sheetLook({ skin: dress ?? ship }).edge;
  const gunLines = linesFor(ship, fx);
  const own = picksFor(ship, picks, carry);
  const powerNames = own ? ['primary', 'ultimate'].map((slot) => POWERS[own[slot]]?.name).filter(Boolean) : [];
  const paint = paintById(loadout?.paint);
  const paintLine = paint.hull ? `${paint.name} paint` : 'Stock paint';
  const systemSummary = systems.length
    ? systems.slice(0, 4).map((r) => `${r.label} ${r.mk}`).join(', ')
    : 'Hull, shields, engines and drive';

  const sections = [
    {
      id: 'crew',
      name: 'Crew',
      note: `with ${crew.label}`,
      open: () => onHangar?.('crew'),
    },
    {
      id: 'arms',
      name: 'Arms',
      note: joinLine(gunLines.map((l) => l.name), 'Blaster, secondary and heavy ordnance'),
      open: () => onHangar?.('arms'),
    },
    {
      id: 'systems',
      name: 'Systems',
      note: systemSummary,
      open: () => onHangar?.('systems'),
    },
    {
      id: 'powers',
      name: 'Powers',
      note: joinLine(powerNames, 'Your crew’s power and the big one'),
      open: () => onHangar?.('powers'),
    },
    {
      id: 'skills',
      name: 'Skills',
      note: skillPoints > 0 ? `${skillPoints} ${skillPoints === 1 ? 'skill point' : 'skill points'} ready` : 'What your kills have taught',
      end: skillPoints > 0 ? `${skillPoints} free` : null,
      open: () => onHangar?.('skills'),
    },
    {
      id: 'paint',
      name: 'Paint',
      note: paintLine,
      open: () => (onPaint ? onPaint() : onHangar?.('shipyard')),
    },
    {
      id: 'shipyard',
      name: 'Shipyard',
      note: 'Fit, paint and every ship you can fly',
      open: () => onHangar?.('shipyard'),
    },
  ];

  const onRailKey = (index) => (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      sections[index].open();
      return;
    }
    let next = null;
    if (e.key === 'ArrowDown') next = (index + 1) % sections.length;
    else if (e.key === 'ArrowUp') next = (index - 1 + sections.length) % sections.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = sections.length - 1;
    if (next === null) return;
    e.preventDefault();
    setFocusIdx(next);
    const rows = railRef.current?.querySelectorAll('[role="button"]');
    rows?.[next]?.focus({ preventScroll: true });
  };

  const names = Object.keys(crew.speakers).slice(0, 2);

  return (
    <div className="fm-ship">
      <div className="fm-ship-stage">
        <div className="fm-ship-visual">
          <img className="fm-portrait" src={`/menu/ships/${ship}.webp`} alt="" width="480" height="260" loading="eager" fetchPriority="high" decoding="async" />
        </div>
        <div className="fm-ship-meta">
          <h2 className="hm-title fm-ship-title">{crew.ship}</h2>
          {/* (after a change of ship, till its own model is whole on the map: lib/shipReady) */}
          <p className="fm-ready" role="status" data-coming={coming ? '' : undefined}>
            <i aria-hidden="true" />
            {coming ? 'Coming in…' : 'Ready to fly'}
          </p>
          <p className="fm-sub">
            <span className="fm-faces" aria-hidden="true">
              {names.map((w) => (
                <Face key={w} who={w} className="fm-face" />
              ))}
            </span>
            with {crew.label}
          </p>
          <dl className="fm-ship-telemetry" aria-label="Ship telemetry">
            <div>
              <dt>Finish</dt>
              <dd>{paintLine}</dd>
            </div>
            {gunLines[0] && (
              <div>
                <dt>Primary</dt>
                <dd>{gunLines[0].name}</dd>
              </div>
            )}
            {systems.length > 0 && (
              <div>
                <dt>Systems</dt>
                <dd>{systems.map((s) => s.mk).slice(0, 4).join(' · ')}</dd>
              </div>
            )}
          </dl>
        </div>
        {onShip && (
          <div className="fm-ship-switch">
            <button
              type="button"
              className="fm-ship-switch-btn"
              aria-expanded={changing}
              onClick={() => setChanging((v) => !v)}
            >
              <span>Change ship</span>
              <span className="fm-ship-switch-note">{changing ? 'Close fleet' : 'Star Destroyer and fleet'}</span>
            </button>
            {changing && (
              <div className="hm-list fm-ships" role="group" aria-label="Pick a ship">
                {CREWS.map((c, idx) => (
                  <Row
                    key={c.id}
                    name={c.ship}
                    note={`with ${c.label}`}
                    end={c.id === ship ? 'Active' : null}
                    current={c.id === ship}
                    focus={shipFocus === idx}
                    edge={edge}
                    tabIndex={0}
                    onFocus={() => {
                      setShipFocus(idx);
                      if (c.id !== ship) shipAhead(c.id);
                    }}
                    onConfirm={() => {
                      setChanging(false);
                      onShip(c.id);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div ref={railRef} className="hm-list fm-ship-rail" role="group" aria-label="Ship sections">
        {sections.map((s, i) => (
          <Row
            key={s.id}
            name={s.name}
            note={s.note}
            end={s.end ? <span className="fm-rail-badge">{s.end}</span> : null}
            opens
            focus={focusIdx === i}
            edge={edge}
            tabIndex={0}
            data-section={s.id}
            onFocus={() => setFocusIdx(i)}
            onConfirm={s.open}
            onKeyDown={onRailKey(i)}
          />
        ))}
      </div>
    </div>
  );
}
