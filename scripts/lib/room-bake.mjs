// A room's lights as a baker reads them: scripts/imperial-room-export.mjs writes one sheet a room beside its
// geometry, for the lightmap bake on the owner's desktop (Blender's Cycles or Houdini's Karma). Pure: the page
// hands in its lights as plain numbers (where each stands in the room, its colour, its strength), and this says
// what each is, in the units three draws it in, so the bake lights the room as the site does.
//
//   UNITS                          the unit of each kind's strength, as three's physical lights take it
//   lightRow(light) → a row, or null for one that gives nothing, is off, or is not a lamp (an ambient: none is kept)
//   bakeSheet({ room, bounds, lights, fixtures, geometry }) → the sheet: its frame, units, walked floor, lights by name
//     (each with `bake`: false for the star's light through the glass, which turns with the ship), fittings

export const UNITS = Object.freeze({ point: 'candela', spot: 'candela', area: 'nits (luminance of its face)', sun: 'lux' });

const r3 = (v) => Math.round(v * 1000) / 1000;
const vec = (v) => (Array.isArray(v) ? v.map(r3) : [r3(v.x), r3(v.y), r3(v.z)]);

const kindOf = (l) => (l.isRectAreaLight ? 'area' : l.isSpotLight ? 'spot' : l.isPointLight ? 'point' : l.isDirectionalLight ? 'sun' : null);

export function lightRow(l) {
  const kind = l ? kindOf(l) : null;
  if (!kind || l.visible === false || !(l.intensity > 0)) return null;
  const row = { kind, name: l.name ?? '', at: vec(l.position), colour: vec([l.color.r, l.color.g, l.color.b]), strength: r3(l.intensity), unit: UNITS[kind] };
  if (kind === 'point' || kind === 'spot') Object.assign(row, { reach: r3(l.distance ?? 0), decay: r3(l.decay ?? 2) });
  if (kind === 'spot') Object.assign(row, { cone: r3(l.angle), penumbra: r3(l.penumbra ?? 0) });
  if (kind === 'area') row.size = [r3(l.width), r3(l.height)];
  if (kind === 'spot' || kind === 'area' || kind === 'sun') row.facing = vec(l.facing ?? [0, -1, 0]);
  row.shadow = Boolean(l.castShadow);
  // (a room's fittings stand still and are baked; the star's light through its glass turns with the ship
  // as the helm steers her, runtime/imperial/outsideState.js, so it stays live and is not baked)
  row.bake = kind !== 'sun';
  return row;
}

// (a room's `bounds` are its walked floor, [x0, x1, z0, z1]: the walls and the roof stand outside them)
const walkedOf = (b) => (Array.isArray(b) && b.length === 4 && b.every(Number.isFinite) ? { x: [b[0], b[1]], z: [b[2], b[3]] } : null);

export function bakeSheet({ room, bounds = null, lights = [], fixtures = [], geometry = null }) {
  const rows = lights.map(lightRow).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name) || a.at[0] - b.at[0] || a.at[2] - b.at[2]);
  return {
    room,
    frame: "metres, the room's own origin, y up (src/runtime/imperial/shipWalk.js's toHull places it in the hull)",
    units: UNITS,
    walked: walkedOf(bounds),
    geometry,
    lights: rows,
    fixtures,
  };
}
