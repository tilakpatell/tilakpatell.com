import { schematicOf } from './shipSchematic';

// The ship's plan, opened on M or Tab (./tour.js's `schematic`): each deck the lift serves a row,
// top deck first, its rooms as plates joined where a doorway is walked, and the lift's shaft down
// the right with its car at the deck it stands at. Clicking any plate or compartment button moves
// straight to that room while walking and the lift stay available on foot.
const ROW = 46, PLATE = 30, GAP = 14, LEFT = 112, CHAR = 6.6, PAD = 14, SHAFT = 22;

export function Schematic({ here, other, otherName, car, onSelect, onClose }) {
  const plan = schematicOf({ here, other, car });
  // (each plate as wide as its name)
  const width = (name) => Math.max(64, Math.round(name.length * CHAR) + PAD * 2);
  const rows = plan.rows.map((row, r) => {
    let x = LEFT;
    const plates = row.rooms.map((room) => {
      const w = width(room.name);
      const plate = { ...room, x, w };
      x += w + GAP;
      return plate;
    });
    return { ...row, y: PAD + r * ROW, plates, end: x - GAP };
  });
  const shaft = Math.max(...rows.map((r) => r.end)) + SHAFT;
  const tall = PAD * 2 + rows.length * ROW - (ROW - PLATE);
  const wide = shaft + SHAFT;
  const pick = (id) => {
    if (!onSelect) return;
    onSelect(id);
    onClose?.();
  };
  return (
    <section className="imperial-schematic" role="dialog" aria-label="The ship’s plan">
      <header className="imperial-schematic-head">
        <h2>The ship’s plan</h2>
        <button type="button" className="hud-btn" onClick={onClose} aria-label="Close the ship’s plan">
          <kbd className="hud-cap">M</kbd> Close
        </button>
      </header>
      <svg viewBox={`0 0 ${wide} ${tall}`} width={wide} height={tall} role="img" aria-label={`The ship’s decks: you are ${plan.riding ? 'in the lift' : plan.away ? 'outside the decks' : 'on ' + (rows.find((r) => r.plates.some((p) => p.here))?.name.toLowerCase() ?? 'board')}`}>
        <line className="imperial-schematic-shaft" x1={shaft} x2={shaft} y1={PAD + PLATE / 2} y2={rows.at(-1).y + PLATE / 2} />
        {rows.map((row) => {
          const lift = row.plates.find((p) => p.id === row.lift);
          return (
            <g key={row.deck}>
              {/* (a lobby: the room's door to the shaft, under the plates it passes) */}
              <line className="imperial-schematic-lobby" x1={lift.x + lift.w} x2={shaft} y1={row.y + PLATE / 2 + 6} y2={row.y + PLATE / 2 + 6} />
              <text className="imperial-schematic-deck" x={0} y={row.y + PLATE / 2}>{row.name}</text>
              {row.plates.map((p, i) => (
                <g key={p.id} className={onSelect ? 'imperial-schematic-pick' : undefined} onClick={onSelect ? () => pick(p.id) : undefined}>
                  {p.door && <line className="imperial-schematic-door" x1={row.plates[i - 1].x + row.plates[i - 1].w} x2={p.x} y1={row.y + PLATE / 2} y2={row.y + PLATE / 2} />}
                  <rect className={`imperial-schematic-room${p.here ? ' is-here' : ''}${p.other ? ' is-other' : ''}`} x={p.x} y={row.y} width={p.w} height={PLATE} rx={3} />
                  <text className="imperial-schematic-name" x={p.x + p.w / 2} y={row.y + PLATE / 2}>{p.name}</text>
                  {p.here && <text className="imperial-schematic-mark" x={p.x + p.w / 2} y={row.y + PLATE + 10}>{p.other ? `You · ${otherName}` : 'You'}</text>}
                  {p.other && !p.here && <text className="imperial-schematic-mark is-other" x={p.x + p.w / 2} y={row.y + PLATE + 10}>{otherName}</text>}
                </g>
              ))}
              {row.car && <rect className={`imperial-schematic-car${plan.riding ? ' is-here' : ''}`} x={shaft - 7} y={row.y + PLATE / 2 - 1} width={14} height={14} rx={2} />}
            </g>
          );
        })}
      </svg>
      {onSelect && (
        <div className="imperial-schematic-jump" role="group" aria-label="Jump to compartment">
          {rows.flatMap((row) => row.plates).map((p) => (
            <button key={p.id} type="button" className="hud-btn" aria-current={p.here ? 'location' : undefined} onClick={() => pick(p.id)}>
              {p.name}
            </button>
          ))}
          <button type="button" className="hud-btn" onClick={() => pick('holo')}>Tactical hologram</button>
          <button type="button" className="hud-btn" onClick={() => pick('sortie')}>Launch &amp; fly</button>
        </div>
      )}
      {plan.riding && <p className="imperial-schematic-note">You are in the lift. Its panel takes you to any deck.</p>}
      {plan.away && <p className="imperial-schematic-note">You are not on the decks: pick any compartment or go back aboard.</p>}
    </section>
  );
}
