// Wave 2's contract for space and Star Wars light: the three tiers a world runs
// at, the lights and probes it hands over, and the session that binds Wave 1's
// core (lib/three/livePathTracer.js, hybridReflections.js) once it is on main,
// falling back cleanly before then. Tier 1 (default): probes, SSR, a ray-traced
// fallback, the AgX Punchy LUT, 60 to 120 fps. Tier 2 (?pt=live): path traced
// at 1 sample a pixel, upscaled. Tier 3 (?pt=1, on, settle): refined while the
// camera rests, handed back to tier 1 the instant it moves or a key is pressed.
//
//   isWave2Route(route); resolveSpaceRtPtTier({ search, mode, rtEnabled }) → { tier, ptMode, hybridReflections, restirDi, fsrTemporal, oidnDenoise, autoRefineOnRest, samples }
//   normalizeEmitterDescriptor(raw) | null; collectSpaceEmitters(list, { maxEmitters }) → sorted by priority, capped
//   planetShineEmitter(body, star, receiver) | null; normalizeProbeDescriptor(raw) → a box or orbital probe | null
//   createCameraRestController(opts) → { sample(camera, nowMs), notifyInput(nowMs), reset(), restDelayMs }
//   applySpaceMaterialParity(root, opts) → { hero, smoothed, anisotropic, polished }; SHIP_CYCLES_CALIBRATION (gal_108_v3, both maps')
//   createSpaceRtPtSession(opts) → { init, applyParity, updateSceneState, notifyInput, isActive, step, setMode, getDiagnostics, dispose }
//     isActive(): a live tracer or live reflections bound (false on WebGL 2, or before either comes): step() is then
//     no work at all, and a world asks it before it gathers its state for a frame. A frame's step bakes the probes
//     PROBE_BAKE_COOLDOWN_MS apart at the most, and none while the ship boosts or flies past FAST_FLIGHT_SPEED
//     (state.boosting, state.fastFlight, state.speed): a probe baked behind a ship at speed is out of date as it's
//     made. updateSceneState() itself, a world's own word that the scene changed, bakes at once, as it did.
//     profile: { emitters(state), probes(state), maxEmitters, tracer?: { backend, maxBounces, clampIndirect, exposure, bloom }, reflections?: { tier, rayTracing, preset, denoiser, settings } }
//     search: the page's address unless given; in a browser init() sets window.__WAVE2_RT_PT__ = { route, adapter, getDiagnostics, setMode, notifyInput }, dispose() clears its own
//   reflectionsAsked(search) → ?rt=1 | on | true: a route's mount takes Wave 1's hybrid reflections only then (Reflections.create bakes
//     the whole scene into scene.environmentNode, and its render() draws a frame of its own the route's chain then draws over)

import * as parity from '../three/webgpuParity';

const { applyAnisotropy, applyHeroMaterialParity, createOptionalPathTracer, smoothCreaseNormals, DEFAULT_AGX_LUT_URL } = parity;

function deepFreeze(o) { if (o && typeof o === 'object' && !Object.isFrozen(o)) Object.values(Object.freeze(o)).forEach(deepFreeze); return o; }
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const WAVE2_ROUTES = Object.freeze(['/universe', '/galaxy/*', '/deathstar', '/deathstar/inside']);
export const WAVE4_EXCLUDED_ROUTES = Object.freeze(['/hogwarts', '/middle-earth', '/c-137', '/albuquerque']);

const bare = (route) => (String(route ?? '').split(/[?#]/)[0].replace(/\/+$/, '') || '/').toLowerCase();
const under = (path, base) => path === base || path.startsWith(`${base}/`);

export function isWave2Route(route) {
  const path = bare(route);
  if (WAVE4_EXCLUDED_ROUTES.some((r) => under(path, r))) return false;
  return WAVE2_ROUTES.some((r) => (r.endsWith('/*') ? under(path, r.slice(0, -2)) : path === r));
}

export const RT_PT_TIERS = Object.freeze({ TIER1_HYBRID: 'tier1', TIER2_LIVE_PT: 'tier2', TIER3_CONVERGED_PT: 'tier3' });
const { TIER1_HYBRID: T1, TIER2_LIVE_PT: T2, TIER3_CONVERGED_PT: T3 } = RT_PT_TIERS;
const LOOK = { lut: DEFAULT_AGX_LUT_URL, name: 'AgX - Punchy', size: 33, outputColorTransform: false };

// (what each tier is made of, as descriptors: none of these packages is imported here)
export const TIER_SPECS = deepFreeze({
  [T1]: { name: 'Hybrid ray-traced reflections', fps: [60, 120], flags: ['?pt=0'], samples: [0, 0], look: LOOK, nodes: ['SSGINode', 'GTAONode', 'TRAANode'],
    reflections: ['@pmndrs/reflections@0.1.0 box-projected probes', 'SSR', '@pmndrs/raytracer@0.3.0 + @pmndrs/bvh@0.1.5 ray-traced fallback'],
    parity: ['applyHeroMaterialParity', 'smoothCreaseNormals', 'applyAnisotropy(16)'] },
  [T2]: { name: 'Live path tracing', flags: ['?pt=live'], samples: [1, 1], look: LOOK, tracer: '@pmndrs/pathtracer@0.3.0',
    lighting: 'ReSTIR DI many-light emitters', bvh: 'GPU-refit two-level BVH', upscaler: '@pmndrs/upscaler@0.6.2 FSR2/3 temporal' },
  [T3]: { name: 'Converged path tracing', flags: ['?pt=1', '?pt=on', '?pt=settle'], samples: [16, 64], look: LOOK,
    reference: 'Blender Cycles 1:1 progressive refine', denoiser: 'oidn-webgpu@0.7.1', yields: 'to tier1 on camera motion or input' },
});

const TIER_OF = Object.freeze({ live: T2, 1: T3, on: T3, settle: T3, 0: T1, off: T1, hybrid: T1, [T1]: T1, [T2]: T2, [T3]: T3 });
const tierOf = (v) => (v == null ? undefined : TIER_OF[String(v).trim().toLowerCase()]);

// search: '?pt=live&rt=0', a whole address, URLSearchParams or { pt, rt }; `mode` (a tier or a ?pt= word) wins over it
function readParam(search, key) {
  if (!search) return null;
  if (typeof search.get === 'function') return search.get(key);
  if (typeof search === 'object') return search[key] == null ? null : String(search[key]);
  const q = String(search).split('#')[0];
  return new URLSearchParams(q.slice(q.indexOf('?') + 1)).get(key);
}

const here = () => globalThis.location?.search ?? '';
export const reflectionsAsked = (search = here()) => ['1', 'on', 'true'].includes(String(readParam(search, 'rt') ?? '').trim().toLowerCase());

export function resolveSpaceRtPtTier({ search, mode, rtEnabled } = {}) {
  const tier = tierOf(mode) ?? tierOf(readParam(search, 'pt')) ?? T1;
  const rt = readParam(search, 'rt');
  return { tier, ptMode: tier === T2 ? 'live' : tier === T3 ? 'settle' : 'off', hybridReflections: rtEnabled !== false && rt !== '0' && rt !== 'off',
    restirDi: tier !== T1, fsrTemporal: tier === T2, oidnDenoise: tier === T3, autoRefineOnRest: tier === T3, samples: [...TIER_SPECS[tier].samples] };
}

const NAMED = Object.freeze({ crimson: '#ff1a1a', red: '#ff1a1a', blue: '#2f7bff', green: '#36ff5a', purple: '#b04dff', white: '#ffffff' });

export function toRgb(c) {
  if (typeof c === 'string') {
    const m = /^#?([0-9a-f]{6})$/i.exec((NAMED[c.trim().toLowerCase()] ?? c).trim());
    return m ? toRgb(parseInt(m[1], 16)) : null;
  }
  if (Number.isInteger(c) && c >= 0 && c <= 0xffffff) return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
  const v = Array.isArray(c) ? c.slice(0, 3) : c && typeof c === 'object' ? [c.r, c.g, c.b] : null;
  return v?.length === 3 && v.every((x) => fin(x) && x >= 0) ? v : null;
}

export function vec3(v) {
  const a = Array.isArray(v) ? v.slice(0, 3) : v && typeof v === 'object' ? [v.x, v.y, v.z] : null;
  return a?.length === 3 && a.every(fin) ? a : null;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const scaled = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const unit = (a) => (len(a) > 0 ? scaled(a, 1 / len(a)) : null);

// ── emitters ──

// shape: what ReSTIR DI samples; ends: endpoints are required (a blade, a bolt); weight: its share of the cap
export const EMITTER_KINDS = deepFreeze({
  lightsaber: { shape: 'capsule', radius: 0.018, weight: 1, ends: true },
  blasterBolt: { shape: 'segment', radius: 0.03, weight: 0.6, ends: true },
  superlaser: { shape: 'sphere', radius: 2, weight: 0.9, ends: false },
  engineBell: { shape: 'disc', radius: 1, weight: 0.5, ends: false },
  planetShine: { shape: 'area', radius: 1, weight: 0.35, ends: false },
  corridorLight: { shape: 'rect', radius: 0.25, weight: 0.4, ends: false },
});

const round6 = (v) => Math.round(v * 1e6) / 1e6;

export function normalizeEmitterDescriptor(raw) {
  const spec = EMITTER_KINDS[raw?.kind];
  if (!spec || raw.active === false) return null;
  const [intensity, radius, color] = [raw.intensity ?? 1, raw.radius ?? spec.radius, toRgb(raw.color ?? '#ffffff')];
  if (!fin(intensity) || intensity <= 0 || !fin(radius) || radius <= 0 || !color || Math.max(...color) <= 0) return null;
  const out = { id: raw.id == null ? null : String(raw.id), kind: raw.kind, shape: spec.shape, radius, color, intensity };
  // a blade or a bolt by its two ends, or by where it starts, which way and how long
  const [start, dir] = [vec3(raw.start), unit(vec3(raw.direction) ?? [0, 0, 0])];
  const end = vec3(raw.end) ?? (start && dir && fin(raw.length) && raw.length > 0 ? start.map((s, i) => s + dir[i] * raw.length) : null);
  if (start && end && len(sub(end, start)) > 0) Object.assign(out, { start, end, position: start.map((s, i) => (s + end[i]) / 2), length: len(sub(end, start)), shape: spec.ends ? spec.shape : 'segment' });
  else if (spec.ends || !vec3(raw.position)) return null;
  else out.position = vec3(raw.position);
  const [normal, core] = [unit(vec3(raw.normal) ?? [0, 0, 0]), raw.core === undefined ? null : toRgb(raw.core)];
  if (normal) out.normal = normal;
  if (core) out.core = core;
  if (spec.shape === 'rect') out.size = Array.isArray(raw.size) && raw.size.length === 2 && raw.size.every((s) => fin(s) && s > 0) ? [...raw.size] : [radius * 2, radius * 2];
  if (fin(raw.solidAngle)) out.solidAngle = raw.solidAngle;
  out.priority = fin(raw.priority) ? raw.priority : round6(spec.weight * (1 + Math.log2(1 + intensity)));
  return out;
}

// valid ones only, one an id (the brighter kept), highest priority first then by id, at most maxEmitters
export function collectSpaceEmitters(emitters, { maxEmitters = 64 } = {}) {
  const byId = new Map();
  (Array.isArray(emitters) ? emitters : []).forEach((raw, i) => {
    const e = normalizeEmitterDescriptor(raw);
    if (e && !(byId.get((e.id ??= `${e.kind}-${i}`))?.priority >= e.priority)) byId.set(e.id, e);
  });
  return [...byId.values()].sort((a, b) => b.priority - a.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(0, Math.max(0, Math.floor(fin(maxEmitters) ? maxEmitters : 64)));
}

// A planet's day side as a Lambert sphere of albedo A and radius R lit by E
// (star.irradiance at the planet, or star.luminosity / D²): at d, phase angle
// α, the hull it faces takes (2/3)·A·E·(R/d)²·Φ(α), Φ(α) = (sin α + (π − α) cos α) / π,
// through the solid angle 2π(1 − √(1 − (R/d)²)). Dark side on: nothing.
export function planetShineEmitter(body, star, receiver) {
  const [c, at, r] = [vec3(body?.position), vec3(receiver), body?.radius];
  const d = c && at ? len(sub(at, c)) : 0;
  if (!fin(r) || r <= 0 || !(d > r)) return null;
  const n = scaled(sub(at, c), 1 / d);
  const toStar = vec3(star?.position) ? sub(vec3(star.position), c) : null;
  const ds = toStar ? len(toStar) : 0;
  const alpha = Math.acos(ds > 0 ? clamp((n[0] * toStar[0] + n[1] * toStar[1] + n[2] * toStar[2]) / ds, -1, 1) : 1);
  const E = fin(star?.luminosity) && ds > 0 ? star.luminosity / (ds * ds) : fin(star?.irradiance) ? star.irradiance : 1;
  const lit = (Math.sin(alpha) + (Math.PI - alpha) * Math.cos(alpha)) / Math.PI;
  const phase = lit > 1e-12 ? lit : 0; // (sin π is 1e-16, not 0: the night side gives nothing)
  const [s, albedo] = [r / d, clamp(fin(body.albedo) ? body.albedo : 0.3, 0, 1)];
  const [tint, key] = [toRgb(body.dayColor ?? body.color ?? '#ffffff') ?? [1, 1, 1], toRgb(star?.color ?? '#ffffff') ?? [1, 1, 1]];
  return { id: `shine-${body.id ?? 'body'}`, kind: 'planetShine', position: c.map((v, i) => v + n[i] * r), normal: n, radius: r, phase,
    color: tint.map((t, i) => t * key[i]), intensity: (2 / 3) * albedo * E * s * s * phase, solidAngle: 2 * Math.PI * (1 - Math.sqrt(1 - s * s)) };
}

// ── probes ──

export const PROBE_REFRESH = Object.freeze(['once', 'onChange', 'onRest', 'perFrame']);
const pow2 = (v, def) => (fin(v) && v > 0 ? 2 ** clamp(Math.round(Math.log2(v)), 4, 10) : def);

const probeBody = (b) => (!vec3(b?.position) || !fin(b.radius) || b.radius <= 0 ? null : Object.assign({ ...b, id: String(b.id ?? 'body'), position: vec3(b.position) },
  ...['color', 'dayColor', 'nightColor'].filter((k) => k in b).map((k) => ({ [k]: toRgb(b[k]) ?? [1, 1, 1] }))));
const probeRing = (r) => (!fin(r?.inner) || !fin(r.outer) || r.inner < 0 || r.outer <= r.inner ? null
  : { ...r, tint: toRgb(r.tint ?? '#d8d0c0') ?? [0.85, 0.82, 0.75], opacity: clamp(fin(r.opacity) ? r.opacity : 0.6, 0, 1) });

export function normalizeProbeDescriptor(raw) {
  const centre = vec3(raw?.centre ?? raw?.center);
  if (!centre) return null;
  const id = String(raw.id ?? `${raw.kind}-probe`);
  const refreshPolicy = PROBE_REFRESH.includes(raw.refreshPolicy) ? raw.refreshPolicy : 'onChange';
  if (raw.kind === 'box') {
    const half = vec3(raw.half);
    if (!half || half.some((h) => h <= 0)) return null;
    // eye: a point, or a height up from the box's floor (the deck's PROBE.eye); the middle if neither
    const eye = vec3(raw.eye) ?? (fin(raw.eye) ? [centre[0], centre[1] - half[1] + raw.eye, centre[2]] : [...centre]);
    return { id, kind: 'box', centre, half, eye: eye.map((v, i) => clamp(v, centre[i] - half[i], centre[i] + half[i])), resolution: pow2(raw.resolution, 128), refreshPolicy, ...(raw.zone ? { zone: String(raw.zone) } : {}) };
  }
  if (raw.kind !== 'orbital' || !fin(raw.radius) || raw.radius <= 0) return null;
  const bodies = (Array.isArray(raw.bodies) ? raw.bodies : []).map(probeBody).filter(Boolean);
  const rings = (Array.isArray(raw.rings) ? raw.rings : []).map(probeRing).filter(Boolean);
  return { id, kind: 'orbital', centre, radius: raw.radius, bodies, rings, resolution: pow2(raw.resolution, 256), refreshPolicy };
}

// ── the camera at rest ──

// moving: the camera (place, turn, lens) changed or a key was pressed since the last sample; resting: neither for
// restDelayMs; justYielded: a change or an input this sample, the instant tier 3 hands back; interruptedRest: it cut a rest
export function createCameraRestController({ restDelayMs = 280, posEpsilon = 1e-4, rotEpsilon = 1e-4 } = {}) {
  const fresh = () => ({ held: null, activeAt: -Infinity, input: false, wasResting: false });
  let s = fresh();
  const read = (c) => [c?.position?.x, c?.position?.y, c?.position?.z, c?.quaternion?.x, c?.quaternion?.y, c?.quaternion?.z, c?.quaternion?.w ?? 1, c?.fov ?? 0, c?.zoom ?? 1].map((v) => (fin(v) ? v : 0));
  return {
    sample(camera, nowMs = 0) {
      const now = read(camera);
      const h = s.held;
      const turned = h ? 1 - Math.abs(now[3] * h[3] + now[4] * h[4] + now[5] * h[5] + now[6] * h[6]) > rotEpsilon : false;
      const moved = !h || turned || Math.hypot(now[0] - h[0], now[1] - h[1], now[2] - h[2]) > posEpsilon || now[7] !== h[7] || now[8] !== h[8];
      const yielded = (moved && h !== null) || s.input;
      if (moved || s.input) s.activeAt = nowMs;
      const idleMs = Math.max(0, nowMs - s.activeAt);
      const resting = !moved && !yielded && idleMs >= restDelayMs;
      const out = { moving: moved || yielded, resting, idleMs, justYielded: yielded, interruptedRest: yielded && s.wasResting };
      Object.assign(s, { held: now, input: false, wasResting: resting });
      return out;
    },
    notifyInput: (nowMs = 0) => void Object.assign(s, { input: true, activeAt: nowMs }),
    reset: () => void (s = fresh()), restDelayMs,
  };
}

// ── materials ──

// gal_108_v3, the owner's Cycles calibration: Naboo's chrome bare of clearcoat, a Star Destroyer's hull matte, its ion engines' cores
export const SHIP_CYCLES_CALIBRATION = deepFreeze({
  nabooChrome: { clearcoat: 0, yellowRoughness: 0.34, chromeRoughness: [0.032, 0.062], specularIntensity: 0.55, n1HdrEnv: 1.8 },
  isdHull: { hdrEnv: 0.22, metalness: 0.04, minRoughness: 0.72, specularIntensity: 0.22, envMapIntensity: 0.2 },
  isdIonEngine: { coreColor: [0.28, 0.66, 1], coreIntensity: 14, linerIntensity: 6.5, bloom: { strength: 0.05, radius: 0.22, threshold: 4 } },
});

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

export function applySpaceMaterialParity(root, { heroPreset = null, creaseDeg = 48, anisotropy = 16, polishFloor = false } = {}) {
  const out = { hero: null, smoothed: 0, anisotropic: 0, polished: 0 };
  if (!root || typeof root.traverse !== 'function') return out;
  if (heroPreset) out.hero = applyHeroMaterialParity(root, heroPreset);
  const geometries = new Set();
  const materials = new Map();
  root.traverse((o) => {
    if (o.isMesh && o.geometry?.attributes?.position && !o.geometry.userData?.keepNormals) geometries.add(o.geometry);
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) materials.set(m, o);
  });
  if (fin(creaseDeg) && creaseDeg > 0) for (const g of geometries) if (smoothCreaseNormals(g, creaseDeg)) out.smoothed += 1;
  if (fin(anisotropy) && anisotropy > 0) out.anisotropic = applyAnisotropy(root, anisotropy);
  if (!polishFloor) return out;
  // a polished Imperial deck: near-mirror, its probe brighter (polishFloor a RegExp: only what it names)
  for (const [m, o] of materials) {
    if (polishFloor instanceof RegExp && !polishFloor.test(`${m.name ?? ''} ${o.name ?? ''}`) && !m.userData?.floor) continue;
    if (fin(m.roughness)) m.roughness = Math.min(m.roughness, 0.12);
    m.envMapIntensity = Math.max(fin(m.envMapIntensity) ? m.envMapIntensity : 1, 1.35);
    m.needsUpdate = true;
    out.polished += 1;
  }
  return out;
}

// ── the session ──

// Wave 1's core, bundled lazily once it is on main (until then the glob matches nothing and the session falls back)
const WAVE1 = import.meta.glob(['../three/livePathTracer.js', '../three/hybridReflections.js']);
const BIND = deepFreeze({
  tracer: { hook: 'attachPathTracer', make: 'createLivePathTracer', file: '../three/livePathTracer.js' },
  reflections: { hook: 'attachHybridReflections', make: 'createHybridReflections', file: '../three/hybridReflections.js' },
});
const NOT_YET = Object.freeze({ available: false, source: null, reason: 'not attached' });
export const PROBE_BAKE_COOLDOWN_MS = 1500;
export const FAST_FLIGHT_SPEED = 6; // (map units a second: about twice the universe map's cruise, 3.3, its boost 12)
const flyingFast = (state) => Boolean(state?.boosting || state?.fastFlight) || (Number.isFinite(state?.speed) ? Math.abs(state.speed) : 0) > FAST_FLIGHT_SPEED;
const clock = () => globalThis.performance?.now?.() ?? Date.now();
const why = (err) => err?.message ?? String(err);

/** A Wave 1 parity export (createSaberAreaLights, createOidn07Denoiser, DEFAULT_OIDN_WEIGHTS_URL…): `deps`'s, the module's once it has it, or null. */
export const wave1Parity = (name, deps = {}) => deps[name] ?? parity[name] ?? null;

// three-gpu-pathtracer through webgpuParity's optional hook, in the shape of Wave 1's live tracer
async function optionalTracer(make, renderer, scene, camera, opts) {
  const o = await make(renderer, scene, camera, opts);
  if (!o?.available) return o ?? null;
  await o.setScene?.();
  const p = o.pathTracer;
  return { enabled: true, mode: opts.mode, setMode(m) { this.mode = m; }, updateCamera: () => p.updateCamera?.(), notifyInput: () => p.reset?.(), refreshScene: () => o.setScene?.(),
    renderFrame() { if (typeof p.renderSample !== 'function') return false; p.renderSample(); return true; }, getState: () => ({ samples: p.samples ?? 0 }), dispose: () => o.dispose?.() };
}

export function createSpaceRtPtSession({ route, renderer = null, scene = null, camera = null, gfx = null, search = here(), mode, rtEnabled, profile = {}, deps = {} } = {}) {
  const allowed = isWave2Route(route);
  const rest = createCameraRestController(deps.rest);
  const live = { tracer: null, reflections: null };
  const info = { tracer: NOT_YET, reflections: NOT_YET };
  const pending = {};
  let tier = resolveSpaceRtPtTier({ search, mode, rtEnabled });
  let status = allowed ? 'idle' : 'excluded';
  let [emitters, probes, probeKey, frames, lastError] = [[], [], null, 0, null];
  const off = () => !allowed || status === 'disposed';
  const call = (o, m, ...a) => {
    if (typeof o?.[m] !== 'function') return undefined;
    try { return o[m](...a); } catch (err) { lastError = `${m}: ${why(err)}`; return undefined; }
  };
  // a probe is baked again when the set changes or one moves a quarter of its size ('once': never for moving)
  const keyOf = (p) => `${p.id}:${p.refreshPolicy}:${p.refreshPolicy === 'once' ? '' : p.centre.map((v) => Math.round(v / ((p.half ? Math.min(...p.half) : p.radius) / 4)))}`;
  // (`frame`: a frame's step, { nowMs, fast }, which bakes PROBE_BAKE_COOLDOWN_MS apart at the most and none at speed;
  // a probe left unbaked is baked by a later frame's, its key still not the one baked)
  let bakedAt = -Infinity;
  const sync = (frame = null) => {
    if (live.reflections && !(frame && (frame.fast || frame.nowMs - bakedAt < PROBE_BAKE_COOLDOWN_MS))) {
      const key = probes.map(keyOf).join('|');
      if (key !== (probeKey ?? '')) {
        probeKey = key;
        bakedAt = frame ? frame.nowMs : clock();
        call(live.reflections, 'setProbes', probes);
        call(live.reflections, 'bake');
      }
    }
    call(live.tracer, 'setEmitters', emitters);
  };
  // in Wave 1's own keys (createHybridReflections', createLivePathTracer's: the header's profile names the rest), the profile's over ours
  // (no `probes`: Wave 1 hands it to Reflections.create, which takes true or a ReflectionProbes set, and a list there is an empty
  // set that is never baked as the scene's environment; ours go by setProbes, its own whole-scene probe till Wave 1 takes them)
  const options = (kind) => (kind === 'reflections' ? { look: LOOK, ...profile.reflections } : {
    mode: tier.ptMode, maxSamples: tier.samples[1], restDelayMs: rest.restDelayMs, denoise: tier.oidnDenoise, lutUrl: LOOK.lut, restir: tier.restirDi,
    oidnWeightsUrl: wave1Parity('DEFAULT_OIDN_WEIGHTS_URL', deps) ?? undefined, restirDi: tier.restirDi, fsrTemporal: tier.fsrTemporal, enableOidn: tier.oidnDenoise,
    minSamples: tier.samples[0], outputColorTransform: false, emitters, ...profile.tracer,
  });
  // gfx's hook, then deps', then Wave 1's module, then (the tracer) webgpuParity's optional one: the first available wins
  const attach = (kind) => (pending[kind] ??= (async () => {
    const [b, opts, reasons] = [BIND[kind], options(kind), []];
    const tries = [['gfx', () => gfx?.[b.hook]?.(scene, camera, opts)], ['deps', () => deps[b.make]?.(renderer, scene, camera, opts)],
      ['wave1', async () => (await (deps.importer ? deps.importer(b.file) : WAVE1[b.file]?.()))?.[b.make]?.(renderer, scene, camera, opts)]];
    if (kind === 'tracer') tries.push(['optional', () => optionalTracer(deps.createOptionalPathTracer ?? createOptionalPathTracer, renderer, scene, camera, opts)]);
    for (const [source, make] of tries) {
      const inst = await Promise.resolve().then(make).catch((err) => ({ available: false, reason: why(err) }));
      if (!inst || inst.available === false || inst.enabled === false) { reasons.push(`${source}: ${inst?.reason ?? 'none'}`); call(inst, 'dispose'); continue; }
      if (status === 'disposed') return void call(inst, 'dispose');
      [live[kind], info[kind]] = [inst, { available: true, source, reason: null }];
      if (kind === 'reflections') probeKey = null;
      if (kind === 'tracer' && inst.mode !== undefined && inst.mode !== tier.ptMode) call(inst, 'setMode', tier.ptMode);
      return void sync();
    }
    info[kind] = { available: false, source: null, reason: reasons.join('; ') };
  })());
  const attachAll = async () => { if (!off()) await Promise.all([tier.hybridReflections && attach('reflections'), tier.tier !== T1 && attach('tracer')]); };
  const gather = (state) => {
    try {
      emitters = collectSpaceEmitters(profile.emitters?.(state) ?? [], { maxEmitters: profile.maxEmitters ?? 64 });
      probes = (profile.probes?.(state) ?? []).map(normalizeProbeDescriptor).filter(Boolean);
    } catch (err) { lastError = `profile: ${why(err)}`; }
  };
  const updateSceneState = (state = {}) => {
    if (off()) return { emitterCount: 0, probeCount: 0, emitters: [], probes: [] };
    gather(state);
    sync();
    return { emitterCount: emitters.length, probeCount: probes.length, emitters, probes };
  };
  const isActive = () => !off() && Boolean(live.tracer || live.reflections);
  // (a step's answer, one object refilled: a frame's step makes none)
  const out = { tier: T1, renderedPathTraced: false, hybridReflectionsRendered: false, yieldedToTier1: false, emitterCount: 0, probeCount: 0, resting: false };
  const frameSync = { nowMs: 0, fast: false };
  const idle = (yielded) => {
    out.tier = tier.tier;
    out.renderedPathTraced = out.hybridReflectionsRendered = out.resting = false;
    out.yieldedToTier1 = yielded;
    out.emitterCount = out.probeCount = 0;
    return out;
  };
  const getDiagnostics = () => ({
    route, allowed, status, ...tier, samples: [...tier.samples], webgpu: Boolean(renderer?.backend?.isWebGPUBackend), emitterCount: emitters.length, probeCount: probes.length, frames, lastError,
    pathTracer: { ...info.tracer, state: call(live.tracer, 'getState') ?? null },
    reflections: { ...info.reflections, hasRayTracing: Boolean(live.reflections?.hasRayTracing), state: call(live.reflections, 'getState') ?? null },
    wave1: Object.fromEntries(['createSaberAreaLights', 'createOidn07Denoiser', 'ensureRectAreaLightLTC', 'patchAtlasChurn'].map((n) => [n, typeof wave1Parity(n, deps) === 'function'])),
  });
  function step({ dt = 0, width = 0, height = 0, nowMs = clock(), state } = {}) {
    if (off()) return idle(false);
    // (nothing live to trace or reflect with: no work, and a tier past the first said handed back to it)
    if (!isActive()) return idle(tier.tier !== T1);
    idle(false);
    if (state) {
      gather(state);
      frameSync.nowMs = nowMs;
      frameSync.fast = flyingFast(state);
      sync(frameSync);
    }
    const r = rest.sample(camera, nowMs);
    if (r.justYielded) {
      call(live.tracer, 'notifyInput');
      call(live.tracer, 'updateCamera');
    }
    // tier 2 traces every frame; tier 3 only at rest, handing the frame to tier 1 the instant the camera moves
    out.renderedPathTraced = Boolean((tier.tier === T2 || (tier.tier === T3 && r.resting)) && call(live.tracer, 'renderFrame', width, height));
    out.yieldedToTier1 = tier.tier !== T1 && !out.renderedPathTraced;
    if (!out.renderedPathTraced && tier.hybridReflections) out.hybridReflectionsRendered = Boolean(call(live.reflections, 'render', camera, { dt, width, height }));
    frames += 1;
    out.emitterCount = emitters.length;
    out.probeCount = probes.length;
    out.resting = r.resting;
    return out;
  }
  // the page's handle on the session for a proof in a browser (read-only; the adapter is this session, whatever it adds)
  const win = () => (typeof window === 'undefined' ? null : window);
  const self = {
    get tier() { return tier.tier; },
    async init() {
      if (status !== 'disposed' && win()) win().__WAVE2_RT_PT__ = Object.freeze({ route, adapter: self, getDiagnostics: () => self.getDiagnostics(), setMode: (m) => self.setMode(m), notifyInput: () => self.notifyInput() });
      await attachAll(); status = status === 'idle' ? 'ready' : status; return getDiagnostics();
    },
    applyParity: (root, opts) => applySpaceMaterialParity(root, opts),
    updateSceneState,
    notifyInput(nowMs = clock()) { rest.notifyInput(nowMs); call(live.tracer, 'notifyInput'); },
    isActive,
    step,
    async setMode(next) {
      tier = resolveSpaceRtPtTier({ search, mode: next, rtEnabled });
      call(live.tracer, 'setMode', tier.ptMode); rest.reset(); await attachAll();
      return { ...tier, samples: [...tier.samples] };
    },
    getDiagnostics,
    dispose() {
      status = 'disposed'; for (const k of Object.keys(live)) { call(live[k], 'dispose'); live[k] = null; } [emitters, probes] = [[], []];
      if (win()?.__WAVE2_RT_PT__?.adapter === self) delete win().__WAVE2_RT_PT__;
    },
  };
  return self;
}
