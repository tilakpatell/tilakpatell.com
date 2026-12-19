// The universe map's three tiers of light (src/lib/space/rtPtContract.js): what
// on the map lights a hull, and what a chrome hull sees. The engines glow in
// their fleet's colour, a bolt and a lit blade are lights of their own, a
// planet's day side throws its light on the nearest capital hull, and each
// Naboo hull (an N-1, the Nubian, the Royal Cruiser) carries an orbital probe
// of the planets, moons, rings and star round it, so its mirror chrome shows
// them; a capital ship near the camera carries one too. Nothing here draws:
// the session hands these to Wave 1's tracer and reflections.
//
//   state: { ships: [{ id, kind, position, forward?, throttle?, faction?, length?, capital?, engines?: [{ position, radius? }] }],
//     bolts: [{ id, start, end, faction?, color?, heavy? }], sabers: [{ id, start, end | direction + length, color, lit? }],
//     planets, moons: [{ id, position, radius, albedo?, color?, rings?: { inner, outer (radii), tint?, opacity?, normal? } }],
//     star: { position, color?, radius?, irradiance | luminosity }, reference?: [x, y, z] (the camera), extraEmitters?, extraProbes?: raw ones }
//   extractUniverseEmitters(state) → raw emitters; buildUniverseProbes(state) → raw probes
//   applyUniverseShipParity(root, shipKind, opts) → applySpaceMaterialParity's count; SHIP_CYCLES_CALIBRATION (gal_108_v3, the contract's)
//   createStarDestroyerRtPtBridge({ session, bridge, hangar, ventralBay, bayLights?, holoActive?, holoAt? })
//     → { note, zones, emitters(), probes(), decorate(state), feed(state), setZone(zone, patch), setBayLights, setHoloActive }
//   createUniverseRtPtAdapter({ renderer, scene, camera, gfx, search, mode, rtEnabled, deps }) → the session, with applyShipParity and bridgeStarDestroyer

import { applySpaceMaterialParity, createSpaceRtPtSession, normalizeProbeDescriptor, planetShineEmitter, vec3 } from '../../lib/space/rtPtContract';

export { SHIP_CYCLES_CALIBRATION, reflectionsAsked } from '../../lib/space/rtPtContract';

export const NABOO_CHROME_SHIPS = Object.freeze(['n1', 'nubian', 'naboocruiser']);

// an ion engine's glow by whose fleet it is
export const CAPITAL_ENGINE_PALETTES = Object.freeze({ imperial: '#7cc8ff', rebel: '#ff9b4a', naboo: '#ffd699', republic: '#88c8ff' });
const BOLT_COLOURS = Object.freeze({ imperial: '#4dff6a', rebel: '#ff3b2f', naboo: '#ff6a3a', republic: '#5aa8ff' });
const BLADE_CORES = Object.freeze({ crimson: '#fff0ee', red: '#fff0ee', blue: '#f2f8ff', green: '#f2fff4', purple: '#fbf2ff' });

// length (metres), the radius of a disc as bright as its engines together, whose it is, and whether it is a capital hull
export const UNIVERSE_SHIP_CLASSES = Object.freeze({
  destroyer: Object.freeze({ length: 1600, bell: 52, faction: 'imperial', capital: true }),
  executor: Object.freeze({ length: 19000, bell: 430, faction: 'imperial', capital: true }),
  moncal: Object.freeze({ length: 1200, bell: 40, faction: 'rebel', capital: true }),
  xwing: Object.freeze({ length: 12.5, bell: 0.9, faction: 'rebel', capital: false }),
  tie: Object.freeze({ length: 7.2, bell: 0.5, faction: 'imperial', capital: false }),
  n1: Object.freeze({ length: 11, bell: 0.7, faction: 'naboo', capital: false }),
  nubian: Object.freeze({ length: 47, bell: 2.2, faction: 'naboo', capital: false }),
  naboocruiser: Object.freeze({ length: 115, bell: 4.2, faction: 'naboo', capital: false }),
});

const KEEP = 4; // the nearest chrome hulls and capital ships given a probe
const SHINE_REACH = 40; // a planet lights a hull within this many of its radii
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dist = (a, b) => Math.hypot(...sub(a, b));
const classOf = (ship) => UNIVERSE_SHIP_CLASSES[ship?.kind] ?? null;
const lengthOf = (ship) => (ship.length > 0 ? ship.length : classOf(ship)?.length ?? 20);
const factionOf = (ship) => ship.faction ?? classOf(ship)?.faction ?? 'imperial';
const isCapital = (ship) => ship.capital ?? classOf(ship)?.capital ?? false;
const list = (v) => (Array.isArray(v) ? v : []);
const placed = (v) => list(v).filter((s) => vec3(s?.position));
const nearest = (list, at, n) => (at ? [...list].sort((a, b) => dist(vec3(a.position), at) - dist(vec3(b.position), at)) : list).slice(0, n);

// the engines' glow: each one given, or one disc at the stern as bright as them all
function engineBells(ship) {
  const cls = classOf(ship);
  const color = CAPITAL_ENGINE_PALETTES[factionOf(ship)] ?? CAPITAL_ENGINE_PALETTES.imperial;
  const throttle = Math.min(1, Math.max(0, Number.isFinite(ship.throttle) ? ship.throttle : 1));
  const intensity = (isCapital(ship) ? 24 : 6) * (0.2 + 0.8 * throttle);
  const fwd = vec3(ship.forward) ?? [0, 0, 1];
  const n = Math.hypot(...fwd) || 1;
  const back = fwd.map((v) => -v / n);
  if (Array.isArray(ship.engines) && ship.engines.length) {
    const r = (cls?.bell ?? lengthOf(ship) * 0.03) / Math.sqrt(ship.engines.length);
    return ship.engines.map((e, i) => ({ kind: 'engineBell', id: `${ship.id}-engine-${i}`, position: e.position, radius: e.radius ?? r, normal: back, color, intensity }));
  }
  const at = vec3(ship.position).map((v, i) => v + back[i] * lengthOf(ship) * 0.5);
  return [{ kind: 'engineBell', id: `${ship.id}-engines`, position: at, radius: cls?.bell ?? lengthOf(ship) * 0.03, normal: back, color, intensity }];
}

const bolt = (b, i) => ({
  kind: 'blasterBolt', id: b.id ?? `bolt-${i}`, start: b.start, end: b.end, direction: b.direction, length: b.length,
  color: b.color ?? BOLT_COLOURS[b.faction] ?? BOLT_COLOURS.imperial, radius: b.heavy ? 0.6 : 0.04, intensity: b.heavy ? 30 : 6,
});

export function saberEmitter(s, i = 0) {
  const color = s.color ?? 'blue';
  return {
    kind: 'lightsaber', id: s.id ?? `saber-${i}`, start: s.start ?? s.hilt, end: s.end ?? s.tip, direction: s.direction, length: s.length ?? 1,
    color, core: s.core ?? BLADE_CORES[String(color).toLowerCase()] ?? '#ffffff', intensity: s.intensity ?? 12, active: s.lit !== false && s.active !== false,
    priority: s.priority,
  };
}

// each lit body's day side on the nearest capital hull within reach (any hull, with no capital near)
function planetShine(state, ships) {
  const hulls = ships.filter(isCapital).length ? ships.filter(isCapital) : ships;
  const out = [];
  for (const body of [...placed(state.planets), ...placed(state.moons)]) {
    const [hull] = nearest(hulls, vec3(body.position), 1);
    if (!hull || !(body.radius > 0) || dist(vec3(hull.position), vec3(body.position)) > body.radius * SHINE_REACH) continue;
    const e = planetShineEmitter(body, state.star, vec3(hull.position));
    if (e) out.push(e);
  }
  return out;
}

export function extractUniverseEmitters(state = {}) {
  const ships = placed(state.ships);
  return [
    ...ships.flatMap(engineBells),
    ...list(state.bolts).map(bolt),
    ...list(state.sabers).map(saberEmitter),
    ...planetShine(state, ships),
    ...list(state.extraEmitters),
  ];
}

// the planets, moons, rings and star a hull at `at` sees, as an orbital probe's bodies and rings
function surroundings(state) {
  const bodies = [...placed(state.planets), ...placed(state.moons)].filter((b) => b.radius > 0);
  const star = vec3(state.star?.position) ? [{ id: 'star', position: state.star.position, radius: state.star.radius ?? 1, color: state.star.color ?? '#fff4e0', emissive: true }] : [];
  const rings = bodies.filter((b) => b.rings?.outer > b.rings?.inner).map((b) => ({
    id: `${b.id}-rings`, centre: b.position, inner: b.rings.inner * b.radius, outer: b.rings.outer * b.radius, tint: b.rings.tint, opacity: b.rings.opacity, normal: b.rings.normal ?? [0, 1, 0],
  }));
  return { bodies: [...bodies.map((b) => ({ id: b.id, position: b.position, radius: b.radius, color: b.color ?? '#8a8f99', albedo: b.albedo })), ...star], rings };
}

export function buildUniverseProbes(state = {}) {
  const ships = placed(state.ships);
  const at = vec3(state.reference);
  const around = surroundings(state);
  const chrome = nearest(ships.filter((s) => NABOO_CHROME_SHIPS.includes(s.kind)), at, KEEP);
  const capitals = nearest(ships.filter((s) => isCapital(s) && !NABOO_CHROME_SHIPS.includes(s.kind)), at, KEEP);
  return [
    ...chrome.map((s) => ({ id: `chrome-${s.id}`, kind: 'orbital', centre: s.position, radius: lengthOf(s) * 0.75, ...around, resolution: 256, refreshPolicy: 'onChange' })),
    ...capitals.map((s) => ({ id: `fleet-${s.id}`, kind: 'orbital', centre: s.position, radius: lengthOf(s) * 0.5, ...around, resolution: 128, refreshPolicy: 'onChange' })),
    ...list(state.extraProbes),
  ];
}

// Naboo's chrome takes the mirror preset; every hull its smooth creases and sharp textures at a glancing angle
export function applyUniverseShipParity(root, shipKind, opts = {}) {
  return applySpaceMaterialParity(root, { heroPreset: NABOO_CHROME_SHIPS.includes(shipKind) ? 'nabooChrome' : null, creaseDeg: 48, anisotropy: 16, ...opts });
}

export const STAR_DESTROYER_RT_PT_HOOK_NOTE = (
  'The Star Destroyer sessions (agy/photoreal-bay-launch: outside.js, tour.js, and the bridge, hangar and ventral bay routes) plug into '
  + 'Wave 2 through createStarDestroyerRtPtBridge({ session, bridge, hangar, ventralBay }), each zone { centre, half, eye? } a box-projected '
  + 'probe of itself (zone \'bridge\', \'hangar\' or \'ventralBay\'). The bridge: its hologram table (#5ab4ff) while lit, { holoActive, holoAt }, '
  + 'and its viewport and pit light strips, strips: [{ id, start, end, width?, color?, intensity? }]. The hangar: its shuttle and TIE bays\' '
  + 'ceiling light banks, banks: [{ id, position, size: [w, h], normal?, color?, intensity? }]. The ventral bay: its louvred light banks '
  + '(the 2K WebP louvres\' light), bayLights in the same shape, and its mag-con containment field\'s cyan-blue rim, magField: '
  + '{ position, size, normal?, color?, intensity?, active? }. emitters() and probes() say what they are, decorate(state) appends them to '
  + 'extraEmitters and extraProbes, feed(state) hands them to the session. Nothing of the Star Destroyer\'s is imported or changed by Wave 2.'
);

// each zone's probe: how sharp, its eye's height off the deck, and how often it is baked again
export const STAR_DESTROYER_ZONE_PROBES = Object.freeze({
  bridge: Object.freeze({ resolution: 256, eye: 1.7, refreshPolicy: 'onChange' }),
  hangar: Object.freeze({ resolution: 256, eye: 2, refreshPolicy: 'once' }),
  ventralBay: Object.freeze({ resolution: 256, eye: 2, refreshPolicy: 'onChange' }),
});
export const STAR_DESTROYER_ZONES = Object.freeze(Object.keys(STAR_DESTROYER_ZONE_PROBES));
const SD_LIGHT = Object.freeze({ bay: '#dfe9ff', hangar: '#e8efff', strip: '#cfe0ff', holo: '#5ab4ff', magField: '#62d0ff' });

// a ceiling bank, a rect facing down; a strip, a line light
const bank = (prefix, color, size, intensity) => (l, i) => ({
  kind: 'corridorLight', id: `${prefix}-${l.id ?? i}`, position: l.position, size: l.size ?? size, normal: l.normal ?? [0, -1, 0], color: l.color ?? color, intensity: l.intensity ?? intensity,
});
const strip = (l, i) => ({
  kind: 'corridorLight', id: `sd-bridge-strip-${l.id ?? i}`, start: l.start, end: l.end, radius: (l.width ?? 0.2) / 2, normal: l.normal ?? [0, -1, 0], color: l.color ?? SD_LIGHT.strip, intensity: l.intensity ?? 4,
});

export function createStarDestroyerRtPtBridge({ session = null, bridge = {}, hangar = {}, ventralBay = {}, bayLights, holoActive, holoAt } = {}) {
  // the older flat options (bayLights, holoActive, holoAt) under a zone's own
  const zones = { bridge: { holoActive, holoAt, ...bridge }, hangar: { ...hangar }, ventralBay: { bayLights, ...ventralBay } };
  const emitters = () => {
    const { bridge: b, hangar: h, ventralBay: v } = zones;
    const mag = v.magField;
    return [
      ...list(v.bayLights).map(bank('sd-bay', SD_LIGHT.bay, [2, 12], 8)),
      ...list(h.banks).map(bank('sd-hangar', SD_LIGHT.hangar, [3, 18], 10)),
      ...list(b.strips).map(strip),
      ...(b.holoActive && vec3(b.holoAt) ? [{ kind: 'corridorLight', id: 'sd-holo', position: b.holoAt, size: [1.2, 1.2], normal: [0, 1, 0], color: SD_LIGHT.holo, intensity: 3 }] : []),
      ...(mag && mag.active !== false && vec3(mag.position) ? [{
        kind: 'corridorLight', id: 'sd-bay-magfield', position: mag.position, size: mag.size ?? [40, 12], normal: mag.normal ?? [0, 1, 0], color: mag.color ?? SD_LIGHT.magField, intensity: mag.intensity ?? 2.5,
      }] : []),
    ];
  };
  const probes = () => STAR_DESTROYER_ZONES.map((zone) => {
    const [z, t] = [zones[zone], STAR_DESTROYER_ZONE_PROBES[zone]];
    return normalizeProbeDescriptor({ id: `sd-${zone}`, kind: 'box', zone, centre: z.centre ?? z.center, half: z.half, eye: z.eye ?? t.eye, resolution: z.resolution ?? t.resolution, refreshPolicy: z.refreshPolicy ?? t.refreshPolicy });
  }).filter(Boolean);
  const decorate = (state = {}) => ({ ...state, extraEmitters: [...list(state.extraEmitters), ...emitters()], extraProbes: [...list(state.extraProbes), ...probes()] });
  return {
    note: STAR_DESTROYER_RT_PT_HOOK_NOTE,
    zones: STAR_DESTROYER_ZONES,
    emitters,
    probes,
    decorate,
    feed: (state = {}) => session?.updateSceneState?.(decorate(state)) ?? null,
    setZone(zone, patch = {}) { if (STAR_DESTROYER_ZONES.includes(zone)) zones[zone] = { ...zones[zone], ...patch }; },
    setBayLights(next = []) { zones.ventralBay.bayLights = [...list(next)]; },
    setHoloActive(on, at = zones.bridge.holoAt) { Object.assign(zones.bridge, { holoActive: Boolean(on), holoAt: at }); },
  };
}

export function createUniverseRtPtAdapter({ renderer, scene, camera, gfx, search, mode, rtEnabled, deps } = {}) {
  const session = createSpaceRtPtSession({
    route: '/universe', renderer, scene, camera, gfx, search, mode, rtEnabled, deps,
    profile: { emitters: extractUniverseEmitters, probes: buildUniverseProbes, maxEmitters: 64 },
  });
  return Object.assign(session, {
    applyShipParity: applyUniverseShipParity,
    bridgeStarDestroyer: (opts = {}) => createStarDestroyerRtPtBridge({ ...opts, session }),
  });
}
