// The Death Star's three tiers of light, inside and out (src/lib/space/
// rtPtContract.js). Inside, Vader's blade is the brightest light in a room
// and the first a ReSTIR DI sample takes, so its red lies sharp on his
// gloss-black armour and the polished black decks; a duelist's blade, the
// ceiling's light strips, the wall grids and the troopers' bolts light the
// rest, and each room has a box-projected probe of itself (its box as the
// deck's probeBox makes it, so a light's reflection lies under the light). Out
// on the surface and in the trench, the superlaser's lens and beam, the
// turbolasers and the fighters' engines are the lights. Nothing here draws or
// reaches into the inside's scene: the session hands these to Wave 1.
//
//   VADER_CYCLES_CALIBRATION (gal_108_v3); VADER_SABER_EMITTER_PRESET; DEATHSTAR_ROOM_PROBES: kind → { resolution, eye, refreshPolicy, strips: { rows, width, color, intensity } }
//   buildDeathStarRoomProbe(room) → a normalized box probe | null   room: { id, kind, box: { x0, x1, z0, z1 }, y, h }
//   roomLightStrips(room) → its ceiling's strips, each a corridorLight line along the room's long side
//   extractDeathStarEmitters(state) → raw emitters
//     inside: { area: 'inside', sabers: [{ id, who?: 'vader', start, end | direction + length, color?, lit? }], rooms, wallGrids: [{ id, position, size, normal, color? }], bolts }
//     outside: { area: 'exterior' | 'trench', superlaser?: { focus, beamEnd?, firing?, lensRadius? }, bolts, ships: [{ id, kind: 'xwing' | 'tie', position, forward?, engines? }] }
//   applyVaderAndFloorParity({ vaderRoot, floorRoot, corridorRoot, calibrated = true }) → { vader, floor, corridor }
//   createDeathStarRtPtAdapter(opts) → the session, with applyVaderAndFloorParity and syncSaberAreaLights(state) → RectAreaLight[] | null
//     (Wave 1's ensureRectAreaLightLTC() and createSaberAreaLights(parent, { mid, axis, length, color, power }), from deps or
//     webgpuParity once it has them: four rect area lights round each lit blade for tier 1, under state.parent or the scene)

import { applySpaceMaterialParity, collectSpaceEmitters, createSpaceRtPtSession, normalizeProbeDescriptor, vec3, wave1Parity } from '../../lib/space/rtPtContract';

export { reflectionsAsked } from '../../lib/space/rtPtContract';

const deepFreeze = (o) => {
  Object.values(o).forEach((v) => v && typeof v === 'object' && deepFreeze(v));
  return Object.freeze(o);
};

// gal_108_v3, the owner's Cycles calibration of Vader's scene: a dim dome, armour that shines less, a matte deck
// where the wet mirror was, a deep-crimson blade (plasma: its core and aura) and the four lights it throws, a soft bloom
export const VADER_CYCLES_CALIBRATION = deepFreeze({
  domeEnv: { range: [0.22, 0.26], intensity: 0.24 },
  helmet: { clearcoat: 0.55, roughness: 0.085, specularIntensity: 0.65, envMapIntensity: 0.45 },
  body: { clearcoat: 0.5, roughness: 0.12, specularIntensity: 0.6, envMapIntensity: 0.42 },
  floor: { clearcoat: 0, roughness: 0.44, specularIntensity: 0.32, envMapIntensity: 0.2 },
  plasma: { color: [1, 0.004, 0.002], core: 20, aura: 11.5 },
  saberLights: { color: [1, 0.005, 0.002], power: 20 },
  bloom: { strength: 0.14, radius: 0.2, threshold: 2.2, saturation: 1.35 },
});

const SABER_LIGHTS = VADER_CYCLES_CALIBRATION.saberLights;
export const VADER_SABER_EMITTER_PRESET = Object.freeze({
  kind: 'lightsaber', color: '#ff1a1a', core: '#fff0ee', linearColor: SABER_LIGHTS.color, length: 1.05, radius: 0.018, power: SABER_LIGHTS.power, intensity: 20, priority: 100,
});

const strips = (rows, width, color, intensity) => Object.freeze({ rows, width, color, intensity });
export const DEATHSTAR_ROOM_PROBES = Object.freeze({
  corridor: Object.freeze({ resolution: 128, eye: 1.5, refreshPolicy: 'once', strips: strips(1, 0.3, '#e6eeff', 6) }),
  hangar: Object.freeze({ resolution: 256, eye: 3, refreshPolicy: 'once', strips: strips(4, 0.6, '#dfe8ff', 10) }),
  control: Object.freeze({ resolution: 128, eye: 1.5, refreshPolicy: 'onChange', strips: strips(2, 0.3, '#cfe0ff', 5) }),
  detention: Object.freeze({ resolution: 128, eye: 1.5, refreshPolicy: 'once', strips: strips(1, 0.25, '#f0f4ff', 5) }),
  throne: Object.freeze({ resolution: 256, eye: 1.6, refreshPolicy: 'onChange', strips: strips(2, 0.4, '#ffe8d8', 4) }),
  shaft: Object.freeze({ resolution: 128, eye: 1.5, refreshPolicy: 'once', strips: strips(2, 0.3, '#dfe8ff', 6) }),
});

export const SUPERLASER_COLOR = '#4aff68';
export const FIGHTER_ENGINES = Object.freeze({ xwing: Object.freeze({ color: '#ff5a36', length: 12.5, bell: 0.9 }), tie: Object.freeze({ color: '#9be0ff', length: 7.2, bell: 0.5 }) });
const TROOPER_BOLT = '#ff2a1a';
const TURBOLASER = '#5aff5a';
const DUEL_CORE = '#f2f8ff';
const FLOOR_NAMES = /floor|deck|ground/i;
const MAX_SABER_LIGHT_BLADES = 4; // four rect lights a blade: at most sixteen in a room

const list = (v) => (Array.isArray(v) ? v : []);
const templateOf = (room) => DEATHSTAR_ROOM_PROBES[room?.kind] ?? DEATHSTAR_ROOM_PROBES.corridor;

// the box the deck's probeBox makes of a room: its floor plan, from y up h
function roomBox(room) {
  const b = room?.box;
  if (!b || ![b.x0, b.x1, b.z0, b.z1].every(Number.isFinite)) return null;
  const y0 = Number.isFinite(room.y) ? room.y : 0;
  const h = room.h > 0 ? room.h : 2.5;
  return { centre: [(b.x0 + b.x1) / 2, y0 + h / 2, (b.z0 + b.z1) / 2], half: [(b.x1 - b.x0) / 2, h / 2, (b.z1 - b.z0) / 2] };
}

export function buildDeathStarRoomProbe(room) {
  const box = roomBox(room);
  if (!box) return null;
  const t = templateOf(room);
  return normalizeProbeDescriptor({ id: `room-${room.id ?? 'room'}`, kind: 'box', ...box, eye: t.eye, resolution: t.resolution, refreshPolicy: t.refreshPolicy });
}

// rows of strips just under the ceiling, spread evenly across the room's short side and running 0.9 of its long one
export function roomLightStrips(room) {
  const box = roomBox(room);
  if (!box || box.half.some((v) => v <= 0)) return [];
  const { rows, width, color, intensity } = templateOf(room).strips;
  const [cx, cy, cz] = box.centre;
  const [hx, hy, hz] = box.half;
  const alongX = hx >= hz;
  const [long, short] = alongX ? [hx, hz] : [hz, hx];
  return Array.from({ length: rows }, (_, i) => {
    const across = ((i + 0.5) / rows) * 2 * short - short;
    const at = (t) => (alongX ? [cx + t, cy + hy - 0.02, cz + across] : [cx + across, cy + hy - 0.02, cz + t]);
    return { kind: 'corridorLight', id: `${room.id ?? 'room'}-strip-${i}`, start: at(-long * 0.9), end: at(long * 0.9), radius: width / 2, normal: [0, -1, 0], color, intensity };
  });
}

function saber(s, i) {
  const vader = s.who === 'vader' || s.vader === true;
  const base = vader ? VADER_SABER_EMITTER_PRESET : { kind: 'lightsaber', color: s.color ?? 'blue', core: DUEL_CORE, length: 1, power: SABER_LIGHTS.power, intensity: 12 };
  return {
    ...base, id: s.id ?? (vader ? 'vader-saber' : `saber-${i}`), start: s.start ?? s.hilt, end: s.end ?? s.tip, direction: s.direction,
    length: s.length ?? base.length, color: vader ? base.color : s.color ?? base.color, power: s.power ?? base.power, active: s.lit !== false && s.active !== false,
  };
}

const bolt = (outside) => (b, i) => ({
  kind: 'blasterBolt', id: b.id ?? `bolt-${i}`, start: b.start, end: b.end, direction: b.direction, length: b.length,
  color: b.color ?? (outside || b.turbolaser ? TURBOLASER : TROOPER_BOLT), radius: b.turbolaser ? 0.5 : 0.04, intensity: b.turbolaser ? 24 : 6,
});

function fighterEngines(ship) {
  const f = FIGHTER_ENGINES[ship.kind];
  if (!f || !vec3(ship.position)) return [];
  const fwd = vec3(ship.forward) ?? [0, 0, 1];
  const n = Math.hypot(...fwd) || 1;
  const back = fwd.map((v) => -v / n);
  const engines = list(ship.engines).length ? ship.engines : [{ position: vec3(ship.position).map((v, i) => v + back[i] * f.length * 0.5) }];
  const radius = f.bell / Math.sqrt(engines.length);
  return engines.map((e, i) => ({ kind: 'engineBell', id: `${ship.id}-engine-${i}`, position: e.position, radius: e.radius ?? radius, normal: back, color: f.color, intensity: 6 }));
}

function superlaser(sl) {
  if (!vec3(sl?.focus)) return [];
  const lens = { kind: 'superlaser', id: 'superlaser-lens', position: sl.focus, radius: sl.lensRadius ?? 40, color: SUPERLASER_COLOR, intensity: sl.firing ? 60 : 4, priority: sl.firing ? 50 : undefined };
  const beam = sl.firing && vec3(sl.beamEnd) ? [{ kind: 'superlaser', id: 'superlaser-beam', start: sl.focus, end: sl.beamEnd, radius: sl.beamRadius ?? 25, color: SUPERLASER_COLOR, intensity: 80, priority: 60 }] : [];
  return [lens, ...beam];
}

export function extractDeathStarEmitters(state = {}) {
  const outside = state.area === 'exterior' || state.area === 'trench';
  const bolts = list(state.bolts).map(bolt(outside));
  if (outside) return [...superlaser(state.superlaser), ...bolts, ...list(state.ships).flatMap(fighterEngines)];
  const grids = list(state.wallGrids).map((g, i) => ({ kind: 'corridorLight', id: g.id ?? `grid-${i}`, position: g.position, size: g.size ?? [1.2, 0.8], normal: g.normal, color: g.color ?? '#dfe8ff', intensity: g.intensity ?? 3 }));
  return [...list(state.sabers).map(saber), ...list(state.rooms).flatMap(roomLightStrips), ...grids, ...bolts];
}

// the deck as Cycles shows it (gal_108_v3): matte, no clearcoat, a dim reflection; only what a material already has is set
// (a standard material gains no clearcoat), and with `match` only what it names or marks userData.floor
function calibrateFloor(root, match = null) {
  const done = new Set();
  root?.traverse?.((o) => {
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      if (done.has(m) || (match && !match.test(`${m.name ?? ''} ${o.name ?? ''}`) && !m.userData?.floor)) continue;
      for (const [k, v] of Object.entries(VADER_CYCLES_CALIBRATION.floor)) if (Number.isFinite(m[k])) m[k] = v;
      m.needsUpdate = true;
      done.add(m);
    }
  });
  return done.size;
}

// Vader: gloss-black armour (clearcoat 0.95, 0.06 rough) and a matte wool cape (sheen 0.45). The decks: calibrated, gal_108_v3's
// matte floor (no wet-mirror glare); uncalibrated, the older polish to near-mirror (roughness ≤ 0.12, envMapIntensity ≥ 1.35)
export function applyVaderAndFloorParity({ vaderRoot = null, floorRoot = null, corridorRoot = null, calibrated = true } = {}) {
  const base = { creaseDeg: 48, anisotropy: 16 };
  const deck = (root, match) => ({
    ...applySpaceMaterialParity(root, { ...base, polishFloor: calibrated ? false : match }),
    calibrated: calibrated ? calibrateFloor(root, match === true ? null : match) : 0,
  });
  return { vader: applySpaceMaterialParity(vaderRoot, { ...base, heroPreset: 'vader' }), floor: deck(floorRoot, true), corridor: deck(corridorRoot, FLOOR_NAMES) };
}

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const quietly = (fn) => {
  try { return Promise.resolve(fn()).catch(() => false); } catch { return Promise.resolve(false); }
};

// what Wave 1's createSaberAreaLights takes for a lit blade: its middle, its unit axis and length, its linear colour and power (W)
function saberLightOptions(e, raw = {}) {
  const mid = e.start.map((v, i) => (v + e.end[i]) / 2);
  const axis = e.end.map((v, i) => (v - e.start[i]) / e.length);
  const color = Array.isArray(raw.linearColor) ? [...raw.linearColor] : e.color.map(toLinear);
  return { mid, axis, length: e.length, color, power: Number.isFinite(raw.power) ? raw.power : SABER_LIGHTS.power };
}

export function createDeathStarRtPtAdapter({ renderer = null, scene = null, camera, gfx, search, mode, rtEnabled, area = 'inside', deps = {} } = {}) {
  const { strength, radius, threshold } = VADER_CYCLES_CALIBRATION.bloom;
  const session = createSpaceRtPtSession({
    route: area === 'inside' ? '/deathstar/inside' : '/deathstar', renderer, scene, camera, gfx, search, mode, rtEnabled, deps,
    profile: {
      emitters: (s) => extractDeathStarEmitters({ ...s, area }), probes: (s) => list(s.rooms).map(buildDeathStarRoomProbe).filter(Boolean), maxEmitters: 64,
      tracer: area === 'inside' ? { bloom: { strength, radius, threshold } } : undefined,
    },
  });
  let saberLights = null; // { key, parent, lights }
  let ltc = null;
  const clearSaberLights = () => {
    for (const light of saberLights?.lights ?? []) { light.parent?.remove?.(light); light.dispose?.(); }
    saberLights = null;
  };
  // tier 1's own light from the blades: Wave 1's four rect area lights round each, made again only when a blade moves; null until Wave 1 has them
  const syncSaberAreaLights = (state = {}) => {
    const make = wave1Parity('createSaberAreaLights', deps);
    if (typeof make !== 'function' || area !== 'inside') return null;
    const raws = list(state.sabers).map(saber);
    const byId = new Map(raws.map((r) => [r.id, r]));
    const blades = collectSpaceEmitters(raws, { maxEmitters: MAX_SABER_LIGHT_BLADES }).map((e) => saberLightOptions(e, byId.get(e.id)));
    const parent = state.parent ?? scene;
    const key = JSON.stringify(blades);
    if (saberLights?.key === key && saberLights.parent === parent) return saberLights.lights;
    ltc ??= quietly(() => wave1Parity('ensureRectAreaLightLTC', deps)?.());
    clearSaberLights();
    saberLights = { key, parent, lights: [] };
    try {
      for (const b of blades) saberLights.lights.push(...list(make(parent, b)));
    } catch {
      clearSaberLights();
      return null;
    }
    return saberLights.lights;
  };
  const dispose = session.dispose;
  return Object.assign(session, {
    area,
    applyVaderAndFloorParity,
    syncSaberAreaLights,
    dispose() {
      clearSaberLights();
      dispose();
    },
  });
}
