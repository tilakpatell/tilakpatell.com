// The galaxy's three tiers of light (src/lib/space/rtPtContract.js), in orbit
// and on a surface. In orbit each body is an orbital probe of itself (its day
// and night faces, its air's glow at the limb, its rings), so Naboo's chrome
// and a Royal Cruiser's mirror hull show the planet and its rings; its day
// side throws its light on the nearest capital hull by the inverse square of
// the distance and its phase; the engines, bolts and turbolasers are lights,
// and at Endor the Death Star II's shield beam and superlaser dish are too.
// On a surface one probe holds the sky to the horizon. Nothing here draws or
// reaches into the galaxy's scene: the session hands these to Wave 1.
//
//   body: { id, position, radius, albedo?, color | dayColor?, nightColor?, atmo?: { color, top (radii) },
//     rings?: { inner, outer (radii), tint?, opacity?, normal? } | ringsAt: [inner, outer] }
//   state: { view: 'orbit' | 'surface', planetId, bodies, star, reference?, ships, bolts,
//     deathStar?: { shieldBeam?: { start, end }, superlaser?: { focus, beamEnd?, firing?, lensRadius? } },
//     surface?: { at, planetRadius, eye?, sky?, horizon?, ground?, airHeight? } }
//   buildPlanetRingProbeDescriptor(body, star) → a normalized orbital probe | null
//   extractPlanetShineEmitters(bodies, star, referencePos) → one planetShine emitter a lit body
//   extractGalaxyEmitters(state) → raw emitters; buildGalaxyProbes(state) → normalized probes
//   applyGalaxyHeroParity(root, { shipKind, isVader }); createGalaxyRtPtAdapter(opts) → the session
//   SHIP_CYCLES_CALIBRATION: gal_108_v3's Naboo chrome, Star Destroyer hull and ion engines, the contract's (one source for both maps)

import { applySpaceMaterialParity, createSpaceRtPtSession, normalizeProbeDescriptor, planetShineEmitter, vec3 } from '../../lib/space/rtPtContract';

export { SHIP_CYCLES_CALIBRATION, reflectionsAsked } from '../../lib/space/rtPtContract';

const NABOO_CHROME = Object.freeze(['n1', 'nubian', 'naboocruiser']);
// engine glow by side (as the universe map's), and the capital hulls planet-shine falls on
const ENGINES = Object.freeze({ imperial: '#7cc8ff', rebel: '#ff9b4a', naboo: '#ffd699', republic: '#88c8ff', separatist: '#ff8a3c' });
const BOLTS = Object.freeze({ imperial: '#4dff6a', rebel: '#ff3b2f', naboo: '#ff6a3a', republic: '#5aa8ff', separatist: '#ff3b2f' });
const CAPITALS = Object.freeze(['destroyer', 'executor', 'moncal', 'venator', 'acclamator', 'lucrehulk', 'munificent', 'coreship']);
export const SUPERLASER_COLOR = '#4aff68';
export const SHIELD_BEAM_COLOR = '#8fd0ff';

const list = (v) => (Array.isArray(v) ? v : []);
const placed = (v) => list(v).filter((b) => vec3(b?.position));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dist = (a, b) => Math.hypot(...sub(a, b));
const unit = (a) => {
  const n = Math.hypot(...a);
  return n > 0 ? a.map((v) => v / n) : null;
};
const ringsOf = (b) => {
  const [inner, outer] = Array.isArray(b.ringsAt) ? b.ringsAt : Array.isArray(b.skin?.ringsAt) ? b.skin.ringsAt : [b.rings?.inner, b.rings?.outer];
  return Number.isFinite(inner) && Number.isFinite(outer) && outer > inner && inner >= 0 ? { ...(b.rings ?? {}), inner, outer } : null;
};

export function buildPlanetRingProbeDescriptor(body, star = null) {
  const at = vec3(body?.position);
  const r = body?.radius;
  if (!at || !(r > 0)) return null;
  const ring = ringsOf(body);
  const top = body.atmo?.top > 1 ? body.atmo.top : 1;
  const toStar = vec3(star?.position) ? unit(sub(vec3(star.position), at)) : null;
  const self = {
    id: String(body.id ?? 'body'), position: at, radius: r, albedo: body.albedo ?? 0.3,
    dayColor: body.dayColor ?? body.color ?? '#808890', nightColor: body.nightColor ?? '#05070c',
    limb: body.atmo ? { color: body.atmo.color ?? '#9cc4ff', thickness: (top - 1) * r } : null,
    sunDir: toStar, keyColor: star?.color ?? '#fff4e0',
  };
  const rings = ring ? [{ id: `${self.id}-rings`, centre: at, inner: ring.inner * r, outer: ring.outer * r, tint: ring.tint, opacity: ring.opacity, normal: ring.normal ?? [0, 1, 0] }] : [];
  return normalizeProbeDescriptor({ id: `planet-${self.id}`, kind: 'orbital', centre: at, radius: r * Math.max(top, ring?.outer ?? 1), bodies: [self], rings, resolution: 256, refreshPolicy: 'onChange' });
}

export function extractPlanetShineEmitters(bodies = [], star = null, referencePos = [0, 0, 0]) {
  return placed(bodies).map((b) => planetShineEmitter(b, star, referencePos)).filter((e) => e && e.intensity > 0);
}

const isCapital = (s) => s.capital ?? CAPITALS.includes(s.kind);
const sideOf = (s) => s.faction ?? (NABOO_CHROME.includes(s.kind) ? 'naboo' : ['moncal', 'xwing'].includes(s.kind) ? 'rebel' : 'imperial');

function engineBell(s) {
  const fwd = unit(vec3(s.forward) ?? [0, 0, 1]) ?? [0, 0, 1];
  const len = s.length > 0 ? s.length : isCapital(s) ? 1200 : 12;
  const throttle = Number.isFinite(s.throttle) ? Math.min(1, Math.max(0, s.throttle)) : 1;
  return {
    kind: 'engineBell', id: `${s.id}-engines`, position: vec3(s.position).map((v, i) => v - fwd[i] * len * 0.5), normal: fwd.map((v) => -v),
    radius: s.bell ?? len * (isCapital(s) ? 0.03 : 0.07), color: ENGINES[sideOf(s)] ?? ENGINES.imperial, intensity: (isCapital(s) ? 24 : 6) * (0.2 + 0.8 * throttle),
  };
}

// the Death Star II at Endor: the shield's beam down from the moon, the dish's lens charging and its beam firing
function deathStarEmitters(ds) {
  if (!ds) return [];
  const out = [];
  const beam = ds.shieldBeam;
  // (a long lit segment like the superlaser's, so it is that kind)
  if (beam?.start && beam?.end) out.push({ kind: 'superlaser', id: 'ds2-shield-beam', start: beam.start, end: beam.end, radius: beam.radius ?? 12, color: SHIELD_BEAM_COLOR, intensity: beam.intensity ?? 4 });
  const sl = ds.superlaser;
  if (vec3(sl?.focus)) {
    out.push({ kind: 'superlaser', id: 'ds2-superlaser-lens', position: sl.focus, radius: sl.lensRadius ?? 40, color: SUPERLASER_COLOR, intensity: sl.firing ? 60 : 4, priority: sl.firing ? 50 : undefined });
    if (sl.firing && vec3(sl.beamEnd)) out.push({ kind: 'superlaser', id: 'ds2-superlaser-beam', start: sl.focus, end: sl.beamEnd, radius: sl.beamRadius ?? 25, color: SUPERLASER_COLOR, intensity: 80, priority: 60 });
  }
  return out;
}

export function extractGalaxyEmitters(state = {}) {
  const ships = placed(state.ships);
  const hulls = ships.filter(isCapital);
  // each body's light on the capital hull nearest it (the reference, with no capital in orbit)
  const shine = placed(state.bodies).map((b) => {
    const hull = hulls.length ? hulls.reduce((a, h) => (dist(vec3(h.position), vec3(b.position)) < dist(vec3(a.position), vec3(b.position)) ? h : a)) : null;
    return extractPlanetShineEmitters([b], state.star, hull ? hull.position : vec3(state.reference) ?? [0, 0, 0])[0];
  }).filter(Boolean);
  const bolts = list(state.bolts).map((b, i) => ({
    kind: 'blasterBolt', id: b.id ?? `bolt-${i}`, start: b.start, end: b.end, direction: b.direction, length: b.length,
    color: b.color ?? BOLTS[b.faction] ?? BOLTS.imperial, radius: b.turbolaser ? 0.6 : 0.04, intensity: b.turbolaser ? 30 : 6,
  }));
  return [...shine, ...ships.map(engineBell), ...bolts, ...deathStarEmitters(state.deathStar)];
}

// on a surface: the sky to the horizon, √(2Rh + h²) away for an eye h up on a world of radius R
function surfaceProbe(state) {
  const s = state.surface;
  const at = vec3(s?.at);
  if (!at) return null;
  const eye = s.eye > 0 ? s.eye : 1.7;
  const R = s.planetRadius > 0 ? s.planetRadius : 6.371e6;
  const horizon = Math.sqrt(2 * R * eye + eye * eye);
  return normalizeProbeDescriptor({
    id: `surface-${state.planetId ?? 'world'}`, kind: 'orbital', centre: at, radius: horizon, resolution: 256, refreshPolicy: 'onRest',
    bodies: [{ id: 'sky', position: at, radius: horizon, dayColor: s.sky ?? '#7fb0e8', nightColor: s.night ?? '#03050a', ground: s.ground ?? '#5a5040', limb: { color: s.horizon ?? '#cfe0f4', thickness: s.airHeight ?? 8000 } }],
  });
}

export function buildGalaxyProbes(state = {}) {
  if (state.view === 'surface') return [surfaceProbe(state)].filter(Boolean);
  return placed(state.bodies).map((b) => buildPlanetRingProbeDescriptor(b, state.star)).filter(Boolean);
}

// Vader's gloss-black armour and wool cape, or Naboo's mirror chrome; smooth creases and sharp textures on every hull
export function applyGalaxyHeroParity(root, { shipKind, isVader = false } = {}) {
  const heroPreset = isVader ? 'vader' : NABOO_CHROME.includes(shipKind) ? 'nabooChrome' : null;
  return applySpaceMaterialParity(root, { heroPreset, creaseDeg: 48, anisotropy: 16 });
}

export function createGalaxyRtPtAdapter({ renderer, scene, camera, gfx, search, mode, rtEnabled, planetId = 'naboo', view = 'orbit', deps } = {}) {
  const session = createSpaceRtPtSession({
    route: '/galaxy/*', renderer, scene, camera, gfx, search, mode, rtEnabled, deps,
    profile: { emitters: (s) => extractGalaxyEmitters({ planetId, view, ...s }), probes: (s) => buildGalaxyProbes({ planetId, view, ...s }), maxEmitters: 64 },
  });
  return Object.assign(session, { planetId, view, applyHeroParity: applyGalaxyHeroParity });
}
