// The sun: a DirectionalLight casting through three's CSMShadowNode
// (three/addons/csm), its colour, strength and direction from the weather's
// entry (entry.js), its shadow from the record's ShadowsComponentData and
// OutdoorLightComponentData (lane S of the fidelity design).
//
// - Four cascades on ultra and high, two on mid and on low (low's at a
//   512 map, and its far one on the cadence below unless told otherwise:
//   LOW_CADENCE), split by the
//   practical scheme at lambda 0.5 (CSMShadowNode's 'practical', the same
//   as splitsFor), out to the record's SunShadowmapViewDistance for the
//   tier: 30 m on low to high on Hoth, 70 m on its ultra; the site's ultra
//   takes ULTRA_SHADOW_FAR (the game's ultra was a 2017 console).
// - Each cascade's bias scales with its texel (biasFor), so a figure's feet
//   touch its shadow in the first cascade and the far ones do not acne.
// - The shadow sun: where the record has ShadowSunRotationX/Y, the
//   cascades are cast along it while the light shines along
//   SunRotationX/Y (Hoth Sunny: lit from 33° up, cast from 82° up, so the
//   shadows stay short and tight at any sun). CSMShadowNode fits its
//   cascades along the light's position → target; SunCSM moves the
//   position to the shadow sun for that fit only, so the light's own
//   direction (its matrixWorld) is untouched.
// - The far edge: over the last BLEND of the last cascade the cascades fade
//   into `farShadow` (the record's SmoothTransitionToDistantShadows): lane
//   G's distant shadow cache once it lands (its PR #833 left it for lane L);
//   until then a lit 1, so the seam is a fade and not a line.
// - The filter: `filter` (shadows.js's PCSS, or null for three's own)
//   is set on every cascade's shadow, since LightShadow.copy() does not
//   carry `filterNode` into CSMShadowNode's clones.
// - The clouds: `cloud` (clouds.js's term) multiplies the whole shadow.
//
// GodraysNode marches a plain DirectionalLight's or a PointLight's shadow
// map, not a CSM's cascades, so a chain with god rays asks for `rays`: a
// DirectionalLight that casts and adds no light, following the camera,
// whose one shadow map the rays read (assumption B2 is lane V's), on every
// level, its map and how often it is drawn by the level (RAYS).
//
// - The cadence (GPU-first lane N3, Virtual Shadow Maps' caching on
//   cascades): with `cadence`, the near half of the cascades is drawn every
//   frame and each far one every fourth (staggered, so two far ones never
//   fall on one frame), unless a tracked body (track(object): the figures,
//   the vehicles) is in that cascade's fit now but outside what its cached
//   map covers, or the view has moved past the map's slack (CSMShadowNode's
//   own fade margin: the map is that much wider than the cascade needs), or
//   the shadow sun turned: then at once. A cascade not drawn keeps its map
//   and its matrix together (three moves a cascade's shadow matrix only when
//   it draws), so a cached map is read where it was drawn. csm.draws counts
//   each cascade's draws, for the evidence. A tracked object with no
//   geometry of its own (a figure's holder, a ride's group) is taken as a
//   body BODY_RADIUS round its origin. The shadow sun turns only past
//   TURN_EPS (sunTurned): a world that moves the light with the view
//   rebuilds its direction each frame from large coordinates, and the
//   rounding alone made every cached cascade due (the galaxy's surface).
//
// - Another view's pass: three draws a shadow map through the layers of the
//   camera whose pass asked for it (ShadowNode.renderShadow), and the
//   cascades are fitted to one view. A second camera on layers of its own,
//   a lake's mirror that draws only what it reflects, asked first in a frame
//   and so drew every due cascade with only its own layers' casters in it;
//   the view's pass then found the cascade drawn and, on a cadence, left it:
//   Hogwarts' castle is not on its mirror's layer, and its far shadows went
//   out for a frame or two each time the sun turned, ten times a second.
//   A pass whose camera's layers are not the view's draws no cascade and
//   counts no frame (otherView); it reads the maps the view drew.
//
// readShadowRecord(entry) → { viewDistance: { low, mid, high, ultra }, shadowSun: [x, y] | null }   (pure)
// cascadesFor(tier, viewDistance, video?) → { n, far, map }   (pure; video: lib/video.js's `shadows` and `shadowDistance` over the tier's,
//   and `cascades`: at most that many, at the tier's map size: a world near the camera that wants fewer passes, not smaller maps)
// splitsFor(near, far, n, lambda = 0.5) → n + 1 distances  (pure)
// biasFor(texel, { bias, normalBias }) → { bias, normalBias }   (pure)
// cadenceFor(n) → { near, far, split } | null; cascadeDue(i, frame, cadence, entered) → boolean   (pure)
// inCascade(p, r, centre, { right, up, forward }, { half, near, far }) → boolean   (pure)
// sunTurned(was, now, eps = TURN_EPS) → boolean: a direction moved past rounding   (pure; Vector3s or anything with x, y, z)
// otherView(view, pass) → boolean: a pass's camera is not the view's and sees other layers   (pure; cameras, or null)
// castCascades(light, entry, { tier, filter, farShadow, cloud, cadence, video }) → Promise<null | { csm, shadowDir, setShadowSun, follow(), track(object), untrack(object), update(camera), dispose }>
//   (the same cascades on a light a world already has: the galaxy surface's)
// createSun(entry, { tier, rays, filter, farShadow, cloud, cadence }) → Promise<{ light, rays, csm, shadowDir, cadence, set(params), setShadowSun([x, y] | null), track(object), untrack(object), update(camera), dispose }>

import { readEntry, sunDir } from './entry.js';
import { loadCSM, loadThree } from './three.js';
import { guardShadowNodes } from '../shadowGuard.js';
import { snapCascadeCamera } from '../../../astra/post/csmSnap.js';

export const ULTRA_SHADOW_FAR = 140; // m: the site's ultra (the record's Ultra is 70, a 2017 console's)
export const BLEND = 0.15; // the last cascade's share faded into the distant shadow
// m: the texel the entry's bias and normal bias are set for (a 2048 map
// over 40 m, the first cascade on ultra); each cascade scales from it
export const REF_TEXEL = 40 / 2048;
const MIN_BIAS_SHARE = 0.25; // a cascade's bias never under this share of the base
const LIGHT_MARGIN = 120; // m: casters this far sunward of a cascade still cast into it (Hoth's walkers stand 22 m)
const SUN_DISTANCE = 1; // the light shines from its position to its target: only the direction counts
const RAYS_BOX = 80; // m: half the side of the god rays' shadow box round the camera
const RAYS_FAR = 400; // m
// The rays' helper by level: its one shadow map's side, and every how many
// frames it is drawn (it moves with the camera only when drawn, so the map
// and its matrix stay together, as a cached cascade's do). Low's is a
// sixteenth of ultra's texels and a quarter of a pass of the casters a frame.
export const RAYS = { ultra: { map: 1024, every: 1 }, high: { map: 1024, every: 1 }, mid: { map: 512, every: 2 }, low: { map: 256, every: 4 } };
// Hoth's record where an entry has none
const VIEW_DISTANCE = { low: 30, mid: 30, high: 30, ultra: 70 };
// Every level casts (the owner, 2026-12-14: Low gets the same picture, made
// to run by amount). Low's cost, as arithmetic (no GPU here to measure on):
// two 512² depth maps are 0.52 M texels, 2 MB, a quarter of mid's and a
// thirty-second of high's; with its far cascade drawn every fourth frame
// (LOW_CADENCE) that is 0.33 M texels filled and 1.25 passes of the casters
// a frame, against a 1080p frame's 2.07 M pixels.
const TIERS = { ultra: { n: 4, map: 2048 }, high: { n: 4, map: 2048 }, mid: { n: 2, map: 1024 }, low: { n: 2, map: 512 } };
// low's cascades are cached on the cadence where the caller did not say
export const LOW_CADENCE = true;
// the video setting's shadow quality (lib/video.js `shadows`), over the tier's
// ('least' is Low's own amount, for lib/video.js's row to name)
export const SHADOWS = { off: { n: 0, map: 0 }, least: TIERS.low, low: { n: 2, map: 1024 }, medium: { n: 4, map: 2048 }, high: { n: 4, map: 2048 }, ultra: { n: 4, map: 4096 } };
const RECORD_TIER = { low: 'Low', mid: 'Medium', high: 'High', ultra: 'Ultra' };
// frames between draws: the near cascades every frame, the far every fourth (lane N3; the design's §4 "Shadows cached")
export const CADENCE = { near: 1, far: 4 };
// a unit direction rebuilt from positions hundreds of metres out differs in
// its last bits frame to frame; a sun a weather turns moves by far more
export const TURN_EPS = 1e-9;
const BODY_RADIUS = 2; // m: a tracked holder with no geometry, a figure standing in it

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? undefined : Number(v));
const field = (o, name, sub) => num(o?.[`${name}.${sub}`] ?? o?.[name]?.[sub]);

export function readShadowRecord(entry) {
  const r = entry?.record ?? {};
  const shadows = r.ShadowsComponentData?.[0] ?? entry?.shadows ?? {};
  const outdoor = r.OutdoorLightComponentData?.[0] ?? entry?.sun?.raw ?? {};
  const viewDistance = {};
  for (const [tier, name] of Object.entries(RECORD_TIER)) {
    const v = field(shadows, 'SunShadowmapViewDistance', name);
    viewDistance[tier] = v > 0 ? v : VIEW_DISTANCE[tier];
  }
  const x = num(outdoor.ShadowSunRotationX);
  const y = num(outdoor.ShadowSunRotationY);
  return { viewDistance, shadowSun: x !== undefined && y !== undefined ? [x, y] : null };
}

export function cascadesFor(tier, viewDistance = VIEW_DISTANCE, video = null) {
  const t = (video?.shadows && SHADOWS[video.shadows]) || TIERS[tier] || TIERS.high;
  if (!t.n) return { n: 0, far: 0, map: 0 };
  const key = TIERS[tier] ? tier : 'high';
  const asked = Number(video?.shadowDistance);
  const far = Number.isFinite(asked) && asked > 0 ? asked : key === 'ultra' ? ULTRA_SHADOW_FAR : (viewDistance[key] ?? VIEW_DISTANCE[key]);
  const most = Number(video?.cascades);
  return { n: Number.isFinite(most) && most > 0 ? Math.min(t.n, Math.round(most)) : t.n, far, map: t.map };
}

// The practical split: each inner edge the average, weighted by lambda, of
// the logarithmic and the uniform split.
export function splitsFor(near, far, n, lambda = 0.5) {
  if (!(n > 0)) return [near];
  const out = [near];
  for (let i = 1; i < n; i++) {
    const f = i / n;
    const uniform = near + (far - near) * f;
    const log = near > 0 ? near * (far / near) ** f : uniform;
    out.push(lambda * log + (1 - lambda) * uniform);
  }
  out.push(far);
  return out;
}

// A cascade's biases: the depth error a texel can hide grows with the
// texel's size, the light's depth range being the same for every cascade.
export function biasFor(texel, base) {
  const k = Math.max(MIN_BIAS_SHARE, texel / REF_TEXEL);
  return { bias: base.bias * k, normalBias: base.normalBias * k };
}

// (the cadence a caller asked for, or low's own: true, rows, or none)
const paceFor = (cadence, n, tier) => {
  const asked = cadence ?? (tier === 'low' ? LOW_CADENCE : null);
  return asked === true ? cadenceFor(n) : asked ? { ...cadenceFor(n), ...asked } : null;
};

export function cadenceFor(n) {
  if (!(n > 0)) return null;
  return { ...CADENCE, split: Math.ceil(n / 2) };
}

export function cascadeDue(i, frame, cadence, entered) {
  if (!cadence || entered) return true;
  const every = i < cadence.split ? cadence.near : cadence.far;
  return every <= 1 || (frame + i) % every === 0;
}

export function sunTurned(was, now, eps = TURN_EPS) {
  return Math.abs(was.x - now.x) > eps || Math.abs(was.y - now.y) > eps || Math.abs(was.z - now.z) > eps;
}

// a pass through a camera that is not the cascades' view and does not see the view's layers
export function otherView(view, pass) {
  if (!view || !pass || view === pass) return false;
  return view.layers?.mask !== pass.layers?.mask;
}

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function inCascade(p, r, centre, axes, { half, near, far }) {
  const v = [p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]];
  const z = dot3(v, axes.forward);
  return Math.abs(dot3(v, axes.right)) <= half + r && Math.abs(dot3(v, axes.up)) <= half + r && z >= near - r && z <= far + r;
}

let SunCSM = null;
async function sunCSM() {
  if (SunCSM) return SunCSM;
  const [CSMShadowNode, { tsl }] = await Promise.all([loadCSM(), loadThree()]);
  const { float, mix, normalWorld, positionView, smoothstep, uniform, vec4 } = tsl;
  SunCSM = class extends CSMShadowNode {
    constructor(light, data, { shadowDir, filter, farShadow, cloud, base, cadence = null }) {
      super(light, data);
      // (three's CSMShadowNode carries no flag; post.js's raysLight reads this
      // one to keep god rays off the cascades, which have no single map)
      this.isCSMShadowNode = true;
      this.cloud = cloud;
      this.shadowDir = shadowDir;
      this.filter = filter;
      this.farShadow = farShadow;
      this.base = base;
      this.cadence = cadence;
      this.tracked = new Set();
      this.draws = [];
      this._frame = 0;
      this._drawn = []; // each cascade's shadow sun at its last draw
    }

    _init(builder) {
      super._init(builder);
      // (the cascades' own class guarded, whichever copy of three made them:
      // createWebGPU guards the one it imports, and a second copy of the module,
      // a dev server's re-optimised one, would not be it; ../shadowGuard.js)
      if (this._shadowNodes[0]) guardShadowNodes(Object.getPrototypeOf(this._shadowNodes[0]).constructor);
      for (const lw of this.lights) lw.shadow.filterNode = this.filter ?? undefined;
      this.applyBias();
    }

    // each cascade's bias from its texel (after a fit: CSMShadowNode sizes
    // the cascades' cameras when the view's projection changes)
    applyBias() {
      for (const lw of this.lights) {
        const cam = lw.shadow.camera;
        const b = biasFor((cam.right - cam.left) / lw.shadow.mapSize.width, this.base);
        lw.shadow.bias = b.bias;
        lw.shadow.normalBias = b.normalBias;
      }
    }

    // the cascades' maps freed too (CSMShadowNode.dispose only detaches its
    // lights), with the sun: castCascades' and createSun's own dispose.
    // Not in dispose() itself, which three calls on a light's shadow node
    // whenever a material is built while the light casts no shadow
    // (AnalyticLightNode.setup: a door into a zone, the scene's warm-up
    // with the shadow off, the quality stepping down). The shaders built
    // before still list the cascades' shadow nodes, and one drawn after
    // that, before any had been built again, read a map that was gone:
    // "Cannot read properties of null (reading 'depthTexture')" in
    // ShadowNode.updateShadow, and the runtime failed the world (Scarif,
    // once in four loads with its level streaming in, 2026-12-06).
    free() {
      for (const n of this._shadowNodes) n.dispose();
      this.dispose();
    }

    updateFrustums() {
      super.updateFrustums();
      if (this.lights.length) this.applyBias();
    }

    // the cascades fitted along the shadow sun; the light keeps its own
    updateBefore(frame) {
      // (another view's pass, on layers of its own: no cascade is drawn for it, and it is no frame of the cadence)
      if (otherView(this.camera, frame?.camera)) {
        for (const lw of this.lights) {
          lw.shadow.autoUpdate = false;
          lw.shadow.needsUpdate = false;
        }
        return;
      }
      const light = this.light;
      const was = light.position.clone();
      light.position.copy(light.target.position).addScaledVector(this.shadowDir, SUN_DISTANCE);
      try {
        super.updateBefore(frame);
      } finally {
        light.position.copy(was);
      }
      this.schedule();
    }

    // Which cascades draw this frame (the cadence): a cascade not due has
    // its shadow's autoUpdate and needsUpdate off, so ShadowNode skips it
    schedule() {
      const f = this._frame++;
      for (let i = 0; i < this.lights.length; i++) {
        const shadow = this.lights[i].shadow;
        const due = !this.cadence || !this._drawn[i] || !this._drawn[i].equals(this.shadowDir) || cascadeDue(i, f, this.cadence, this.entered(i));
        shadow.autoUpdate = due;
        shadow.needsUpdate = due;
        if (due) {
          this.draws[i] = (this.draws[i] ?? 0) + 1;
          (this._drawn[i] ??= this.shadowDir.clone()).copy(this.shadowDir);
        }
      }
    }

    // A cached cascade must draw now: a tracked body in its fit but outside
    // its cached map, or the view moved past the map's slack
    entered(i) {
      const lw = this.lights[i];
      const cam = lw.shadow.camera;
      const e = cam.matrixWorld.elements;
      const axes = { right: [e[0], e[1], e[2]], up: [e[4], e[5], e[6]], forward: [-e[8], -e[9], -e[10]] };
      const cached = [e[12], e[13], e[14]];
      const now = [lw.position.x, lw.position.y, lw.position.z];
      const box = { half: cam.right, near: cam.near, far: cam.far };
      // (CSMShadowNode widened each cascade by its fade margin, 0.25 × its
      // far edge's depth² × the range: half of that each side is slack)
      const f = this.frustums[i];
      const range = Math.max(this.camera.far, this.maxFar) - this.camera.near;
      const depth = f ? f.vertices.far[0].z / range : 1;
      const slack = (0.25 * depth * depth * range) / 2;
      const d = [now[0] - cached[0], now[1] - cached[1], now[2] - cached[2]];
      if (Math.abs(dot3(d, axes.right)) > slack || Math.abs(dot3(d, axes.up)) > slack) return true;
      for (const o of this.tracked) {
        if (!o.visible) continue;
        const g = o.geometry;
        let p;
        let r;
        if (g) {
          if (!g.boundingSphere) g.computeBoundingSphere();
          const c = g.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
          r = g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis();
          p = [c.x, c.y, c.z];
        } else {
          const e = o.matrixWorld.elements;
          r = o.userData?.castRadius ?? BODY_RADIUS;
          p = [e[12], e[13], e[14]];
        }
        if (inCascade(p, r, now, axes, box) && !inCascade(p, r, cached, axes, box)) return true;
      }
      return false;
    }

    // over the last BLEND of the last cascade, into the distant shadow.
    // Built once and handed to every material the sun falls on: three's setup
    // makes a new reference to the cascades' splits each time it is asked, a
    // uniform block of its own name in every material's program, so no two
    // materials shared a program (Tatooine's 379 materials, 369 programs, each
    // a link of its own; the Fn's body is still built for each material)
    setup(builder) {
      if (this.made) {
        if (this.camera === null) this._init(builder);
        return this.made;
      }
      this.made = this.cascadeShadow(builder);
      return this.made;
    }

    cascadeShadow(builder) {
      const cascades = super.setup(builder);
      const far = uniform(this.maxFar).onRenderUpdate(() => Math.min(this.maxFar, this.camera.far));
      const t = positionView.z.negate().div(far);
      const w = smoothstep(float(1 - BLEND), float(1), t);
      const distant = this.farShadow ?? float(1);
      // (past the far, the distant shadow alone: no cascade is read there)
      const out = t.greaterThanEqual(1).select(vec4(distant), mix(cascades, vec4(distant), w));
      const shadow = this.cloud ? out.mul(vec4(this.cloud)) : out;
      // The world normal read here, ahead of the branches (an operator
      // builds its first operand first). three assigns `normalWorld` in the
      // shader where it is first read, and that was each cascade's normal
      // bias, inside the cascades' own branch: a point past the far, or in
      // no cascade's range, never ran the assignment, and the sky light
      // after it read a normal nobody had written. Every lit thing past
      // the shadow's far took the sky's halfway colour: a line across the
      // ground 30 m out on mid and high, on every surface.
      return normalWorld.x.mul(0).add(shadow);
    }
  };
  return SunCSM;
}

// The cascades on a DirectionalLight a world already has (the galaxy
// surface's sun, which its weather, rooms and day move): the same cascades,
// filter, clouds, cadence and shadow sun as createSun's, its colour, strength
// and direction left to the world. Null only where the visitor's video
// setting turned the shadows off.
const csmOptionsFor = (cascades, maxFar, lightMargin, lambda) =>
  Number.isFinite(lambda)
    ? {
        cascades,
        maxFar,
        mode: 'custom',
        lightMargin,
        customSplitsCallback: (amount, near, far, target) => {
          const splits = splitsFor(near, far, amount, lambda);
          for (let i = 1; i < splits.length; i++) target.push(i === splits.length - 1 ? 1 : splits[i] / Math.max(far, 1e-6));
        },
      }
    : { cascades, maxFar, mode: 'practical', lightMargin };

export async function castCascades(light, entry, { tier = 'high', filter = null, farShadow = null, cloud = null, cadence = null, video = null, lambda = null } = {}) {
  const { THREE } = await loadThree();
  const record = readShadowRecord(entry);
  const { n, far, map } = cascadesFor(tier, record.viewDistance, video);
  if (!(n > 0)) return null;
  const params = readEntry(entry);
  const shadowDir = new THREE.Vector3();
  let lockShadow = false;
  // the record's shadow sun, or (null) cast along the light
  const setShadowSun = (rot) => {
    lockShadow = Boolean(rot);
    if (lockShadow) shadowDir.set(...sunDir(rot[0], rot[1])).normalize();
    else shadowDir.copy(light.position).sub(light.target.position).normalize();
  };
  setShadowSun(record.shadowSun);
  light.castShadow = true;
  const size = Math.min(map, params.shadow.mapSize);
  light.shadow.mapSize.set(size, size);
  light.shadow.bias = params.shadow.bias;
  light.shadow.normalBias = params.shadow.normalBias;
  Object.assign(light.shadow.camera, { near: 0.5, far: LIGHT_MARGIN * 2 + far * 2 });
  const Csm = await sunCSM();
  const pace = paceFor(cadence, n, tier);
  const csm = new Csm(light, csmOptionsFor(n, Math.min(far, params.shadow.far ?? far), LIGHT_MARGIN, lambda), { shadowDir, filter, farShadow, cloud, base: { bias: params.shadow.bias, normalBias: params.shadow.normalBias }, cadence: pace });
  csm.fade = true;
  light.shadow.shadowNode = csm;
  let projection = '';
  const now = new THREE.Vector3();
  return {
    csm,
    shadowDir,
    setShadowSun,
    get locked() {
      return lockShadow;
    },
    // (cast along the light: its direction, each frame, unless the record's shadow sun holds it)
    follow() {
      if (lockShadow) return;
      now.copy(light.position).sub(light.target.position).normalize();
      if (sunTurned(shadowDir, now)) shadowDir.copy(now);
    },
    // a body whose entering a cached cascade redraws it at once (the cadence)
    track: (object) => csm.tracked.add(object),
    untrack: (object) => csm.tracked.delete(object),
    // (the cascades follow the view's pose each frame by themselves; a new
    // projection, a resize or a zoom, refits their splits and sizes)
    update(camera) {
      if (csm.camera && camera?.isCamera) {
        const key = `${camera.fov},${camera.aspect},${camera.near},${camera.far},${camera.zoom}`;
        if (projection && key !== projection) csm.updateFrustums();
        projection = key;
      }
    },
    dispose() {
      csm.free();
      if (light.shadow.shadowNode === csm) light.shadow.shadowNode = null;
    },
  };
}

export async function createSun(entry, { tier = 'high', rays = false, filter = null, farShadow = null, cloud = null, cadence = null, video = null, lambda = null } = {}) {
  const { THREE } = await loadThree();
  const record = readShadowRecord(entry);
  const { n, far, map } = cascadesFor(tier, record.viewDistance, video);
  const params = readEntry(entry);
  const light = new THREE.DirectionalLight(new THREE.Color(...params.sun.color), params.sun.intensity);
  light.name = 'sun';
  light.castShadow = n > 0;
  const shadowDir = new THREE.Vector3();
  let lockShadow = false;
  // the record's shadow sun, or (null) cast along the light
  const setShadowSun = (rot) => {
    lockShadow = Boolean(rot);
    if (lockShadow) shadowDir.set(...sunDir(rot[0], rot[1])).normalize();
    else shadowDir.copy(light.position).sub(light.target.position).normalize();
  };
  setShadowSun(record.shadowSun);
  let csm = null;
  if (light.castShadow) {
    const size = Math.min(map, params.shadow.mapSize);
    light.shadow.mapSize.set(size, size);
    light.shadow.bias = params.shadow.bias;
    light.shadow.normalBias = params.shadow.normalBias;
    Object.assign(light.shadow.camera, { near: 0.5, far: LIGHT_MARGIN * 2 + far * 2 });
    const Csm = await sunCSM();
    const pace = paceFor(cadence, n, tier);
    csm = new Csm(light, csmOptionsFor(n, Math.min(far, params.shadow.far ?? far), LIGHT_MARGIN, lambda), { shadowDir, filter, farShadow, cloud, base: { bias: params.shadow.bias, normalBias: params.shadow.normalBias }, cadence: pace });
    csm.fade = true;
    light.shadow.shadowNode = csm;
  }
  let raysLight = null;
  const raysOf = RAYS[tier] ?? RAYS.high;
  let raysFrame = 0;
  if (rays && light.castShadow) {
    raysLight = new THREE.DirectionalLight(0xffffff, 0);
    raysLight.name = 'sun-rays';
    raysLight.castShadow = true;
    raysLight.shadow.mapSize.set(raysOf.map, raysOf.map);
    raysLight.shadow.autoUpdate = raysOf.every <= 1;
    Object.assign(raysLight.shadow.camera, { left: -RAYS_BOX, right: RAYS_BOX, top: RAYS_BOX, bottom: -RAYS_BOX, near: 1, far: RAYS_FAR });
    raysLight.shadow.camera.updateProjectionMatrix();
  }
  const dir = new THREE.Vector3();
  const set = (p) => {
    dir.set(...p.sun.dir).normalize();
    if (!lockShadow) shadowDir.copy(dir);
    light.position.copy(light.target.position).addScaledVector(dir, SUN_DISTANCE);
    light.color.setRGB(...p.sun.color);
    light.intensity = p.sun.intensity;
    light.updateMatrixWorld();
  };
  set(params);
  let projection = '';
  return {
    light,
    rays: raysLight,
    csm,
    shadowDir,
    cadence: csm?.cadence ?? null,
    set,
    setShadowSun,
    // a body whose entering a cached cascade redraws it at once (the cadence)
    track: (object) => csm?.tracked.add(object),
    untrack: (object) => csm?.tracked.delete(object),
    // (the cascades follow the view's pose each frame by themselves; a new
    // projection, a resize or a zoom, refits their splits and sizes)
    update(camera) {
      if (csm?.camera && camera?.isCamera) {
        const key = `${camera.fov},${camera.aspect},${camera.near},${camera.far},${camera.zoom}`;
        if (projection && key !== projection) csm.updateFrustums();
        projection = key;
      }
      if (!raysLight || !camera) return;
      if (raysOf.every > 1) {
        if (raysFrame++ % raysOf.every !== 0) return;
        raysLight.shadow.needsUpdate = true;
      }
      raysLight.target.position.copy(camera.position);
      raysLight.position.copy(camera.position).addScaledVector(dir, RAYS_FAR / 2);
      raysLight.target.updateMatrixWorld();
      raysLight.updateMatrixWorld();
      Object.assign(raysLight.shadow.camera, { left: -RAYS_BOX, right: RAYS_BOX, top: RAYS_BOX, bottom: -RAYS_BOX });
      raysLight.shadow.camera.position.copy(raysLight.position);
      raysLight.shadow.camera.lookAt(raysLight.target.position);
      snapCascadeCamera(raysLight.shadow.camera, raysOf.map);
    },
    dispose() {
      csm?.free();
      light.removeFromParent();
      light.target.removeFromParent();
      light.dispose();
      raysLight?.removeFromParent();
      raysLight?.target.removeFromParent();
      raysLight?.dispose();
    },
  };
}
