// Who the ship fights: a side of one of the galaxy's own battles (its flagship, its escorts, its
// fighters: src/components/galaxy/battles.js's templates, handed in by the page) laid out in space
// off the ship's beam, in metres. Pure. No ship or fighter is invented here: the kinds and their
// lengths are the galaxy's.
//
//   lineFrom({ ships: [{ kind, metres, name }], fighters: [{ kind, metres }] }, { range, squadron }) → [foe]
//     addFoe's shape (./battle.js). The first ship (the flagship) stands `range` off the starboard
//     beam, the rest in line ahead and astern of it, a ship's length and a half apart, each drifting
//     slowly on the ship's own heading; `squadron` fighters, the kinds taken in turn, circle the ship.
//   STRENGTH: hull and shields a metre of a ship's length; a fighter's

export const STRENGTH = Object.freeze({ hull: 0.5, shields: 0.3, fighter: 6 });

export function lineFrom({ ships = [], fighters = [] } = {}, { range = 5200, squadron = 6, round = () => [0, 0, 0] } = {}) {
  const out = [];
  let ahead = 0, astern = 0;
  ships.forEach((s, i) => {
    // the flagship abeam, then one ahead, one astern, and so on down the line
    let z = 0;
    if (i > 0) {
      const gap = s.metres * 1.5 + 300;
      if (i % 2) z = -(ahead += gap);
      else z = astern += gap;
    } else ahead = astern = s.metres * 0.75;
    out.push({ id: `${s.kind}-${i + 1}`, kind: s.kind, name: s.name ?? null, small: false, ai: 'capital', maneuverSide: i % 2 ? -1 : 1, phaseOffset: i * 1.7, at: [range, ((i % 3) - 1) * 120, z], velocity: [0, 0, -18], radius: s.metres * 0.32, metres: s.metres, guns: s.guns ?? null, fire: s.fire ?? null, hull: Math.round(s.metres * STRENGTH.hull), shields: Math.round(s.metres * STRENGTH.shields) });
  });
  const c = round();
  for (let i = 0; i < squadron && fighters.length; i++) {
    const f = fighters[i % fighters.length];
    const r = 700 + (i % 3) * 180;
    const phase = (i / squadron) * Math.PI * 2;
    const lift = 260;
    const at = [c[0] + Math.cos(phase) * r, c[1] + lift + Math.sin(phase * 0.7) * r * 0.25, c[2] + Math.sin(phase) * r];
    const speed = 240;
    out.push({ id: `${f.kind}-f${i + 1}`, kind: f.kind, name: null, small: true, ai: 'fighter', phaseOffset: phase, at, velocity: [-Math.sin(phase) * speed, 0, Math.cos(phase) * speed], radius: Math.max(6, f.metres * 0.6), metres: f.metres, fire: f.fire ?? null, hull: STRENGTH.fighter, shields: 0, orbit: { round, r, rate: 0.16 + (i % 2) * 0.05, phase, lift } });
  }
  return out;
}
