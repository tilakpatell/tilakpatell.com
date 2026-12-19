// The space light on the map (the design:
// docs/superpowers/specs/2026-12-11-space-light-design.md), lib/three/light's
// pieces hung on the map's own lights, which scene.js's lights() and the
// dock still set as they did:
//
// A. The ambient's light from a LightProbe instead: the sky's glow picture
//    as nine numbers a colour, at the ambient's own level (the AmbientLight
//    kept, hidden, as the value the house look and the crash's smoke read),
//    with the nearest worlds' lit sides on top (mid and up), turned with the
//    map. Indoors (a station's inside) an even light at the ambient's level.
// D, E. Every material the house look takes on is taught the finish
//    (lib/three/light/finish.js), with its model's baked occlusion and lift
//    (the `_ao` and `aoMean` scripts/bake-ao.mjs writes into the GLB).
// C. The key's shadow from the ship you fly, on itself (every level), and
//    from a planned station by it on itself, its hangar and the ship (the box
//    round both, the map grown on High while it is: heroShadow.js's fitOf): the
//    renderer's shadow map turned on once, here, before anything is
//    compiled (borrow.js puts it back when the map goes).
// B. The probe round the ship (./skyReflect.js: the map drawn into a cube
//    at the ship, a face a frame, the environment made again from it when
//    it's whole; mid and up) stepped here, just after the frame is drawn:
//    in the relative draw, the world's matrices and the shadow map as they
//    were drawn, the ship, its flames, the dust and the camera left out.
// F. A pool of point lights for the ship's engines and the blasts (2 on
//    mid, 4 on high and ultra), the count fixed for the visit.
//
// G. Light traced against the nearest worlds as spheres (every level, against
//    TRACE.tier's count: 1 on low, 2 on mid, 3 on high and ultra, 1 by touch:
//    lib/three/light/traced.js): the key's shadow worked out from
//    each lit point (a world's shadow where things are, not one number at
//    the ship), and the worlds a glossy face's reflected ray meets laid over
//    what the probe saw. The casters and the key's star (lighting.js's
//    litBy) are read in the map's axes each frame and handed to the shader
//    in the view's as the frame is drawn; the probe's own captures draw
//    without them (another camera).
//
// When the pace steps down: the probe first (from step 1: no captures, the
// last environment kept), the shadow's size halved (2), the pool's lights out
// (3); the trace a world fewer at steps 1 and 2, never fewer than one. The
// shadow's map is made once, at the plan's size, and kept at every step: only
// the floor (`setStep(step, true)`, the pace's last word) makes it again at the
// halved size. Halved and made again at each step, it was freed and made anew
// as a lag spike stepped the pace down and back (mapSize, 2026-12-19).
//
// createSpaceLight({ renderer, scene, map, camera, house, key, ambient, sky,
//   detail, hero, hide, worlds, engine, blasts, reflect, touch, skyLevel, station, fleet }) → {
//   frame({ yaw, indoors, dt })   after the map's lights are set, once a frame
//   draw(render)              inside the relative draw (scene.js's drawn): render() and around it
//   setStep(step, floor)      the pace's step, and whether it is the floor
//   parts({ probe, finish, shadow, lights, trace, edge })   DEV: a part off (false) or on, at once, compiling nothing
//     (but edge: off is three's PCF in place of the star's edge, which compiles the lit materials again)
//   traced()                  DEV: what the trace has this frame ({ on, count, casters, at, star, fix, plan })
//   plan, probe, dispose() }
//   hero() → the ship's group or null; hide() → what the probe leaves out besides it;
//   station(out) → the nearest planned station's sphere where it is drawn (`out`'s at and r filled), or null;
//   fleet(p, r) → the fleet's ships within `r` of `p` (the map's space), as traffic.js's near ([{ ref: { model: { group } } }]):
//     with no station by the ship, the nearest of them within STATION_REACH of its radii shares the key's map, casting
//     on itself and the ship and taking the ship's (shadowRoles, as the hero's own meshes);
//   worlds: { near() → [{ p }] nearest first, sun(id), lit(id), albedo(id), key? }
//     (key: the key's whole light, before a world's shadow on the ship took any:
//     what a world's day side has; the key itself if not given);
//   engine() → the exhaust ({ plume, colour }); blasts: lib/three/explosions' pool;
//   glints(into) → into with more of the pool's candidates ({ at, colour, strength, reach }): bolts and hits (lib/three/fx/hitFx.js);
//   skyLevel() → the sky's own light, linear [r, g, b], or null: given, the probe takes its level from it
//     in space (not the ambient, which may then be gone: ambient null) and the cube round the ship lights
//     reflections only (FINISH.uSlEnvDiffuse 0), so a shade is lit once; house: the house look or the
//     picture (lib/three/picture.js: adopt and material alike, its materials marked userData.picture; one marked
//     userData.ownPicture is under a picture of its own, aboard/falconWalk.js's room, and left to it);
//   reflect: { probe() → ./skyReflect.js's, or null (low), ready() → whether
//     the sky may be taken, whole() → the environment made from its cube }
//
// Pure, and tested: PLAN, shed, aoOf, worldLight, tracePlan.

import * as THREE from 'three';
import { createDeckShadow } from '../../lib/three/light/detailShadow';
import { FINISH, aoOf, teachFinish } from '../../lib/three/light/finish';
import { ownProbeOn } from '../../lib/three/light/ownProbe';
import { SHADOW_TYPE, STATION_REACH, createHeroShadow, fitOf, heroSignature, heroSphere, shadowRoles } from '../../lib/three/light/heroShadow';
import { angularRadius, teachPcss } from '../../lib/three/light/starShadow';
import { castBothSides } from '../../lib/three/light/sheetShadow';
import { choose, createLightPool } from '../../lib/three/light/lightPool';
import { discAlbedo, levelTo, planetSH, projectSky, rotateY, shAdd, shWindow, shZero } from '../../lib/three/light/spaceSH';
import { TRACE, TRACED, castersFor, keyFix, shadeAt } from '../../lib/three/light/traced';
import { litBy } from './lighting';
import { tintOf } from './keyShade';
import { byId } from './universes';
import { WORLD_SHADOW } from './worldShadow';
import { resolvePlanetArchetype } from '../../astra/light/lightingStandard';

// what each level of detail draws
export const PLAN = {
  // (the near worlds' light on the probe on every level, 2026-12-16: without it Low's hull in a world's light was the sky's
  // shade alone; it is two worlds' 128 rays on the CPU a frame, and nothing drawn)
  low: { worlds: true, shadow: 512, probe: true, lights: 1, trace: TRACE.tier.low }, // (one light: the nozzle that shows most, so Low's stern is lit by its engines as Ultra's is, 2026-12-15)
  // (the ship's shadow on every level, Low's at a quarter of Mid's texels: 1 MB of 32-bit depth against Mid's 4 MB, one draw of the ship into it a frame; and the cube round the ship, small and slow (skyReflect.js's low): with no fill and no ambient in space, what it reflects is most of the light in a hull's shade, and without it Low's ship is a different picture)
  mid: { worlds: true, shadow: 1024, probe: true, lights: 2, trace: TRACE.tier.mid },
  high: { worlds: true, shadow: 2048, probe: true, lights: 4, trace: TRACE.tier.high },
  ultra: { worlds: true, shadow: 4096, probe: true, lights: 4, trace: TRACE.tier.ultra },
};
export const planOf = (detail) => PLAN[detail] ?? PLAN.low;

// what's kept at the pace's step: the probe goes first, then the shadow's sharpness, then the lights; the
// trace is never let go, a world fewer traced at each of TRACE.shedAt's steps (one, at the least)
export function shed(plan, step = 0) {
  return {
    probe: plan.probe && step < 1,
    shadow: plan.shadow ? (step >= 2 ? plan.shadow / 2 : plan.shadow) : 0,
    lights: step >= 3 ? 0 : plan.lights,
    trace: plan.trace ? Math.max(1, plan.trace - TRACE.shedAt.filter((at) => step >= at).length) : 0,
  };
}

// the tier's plan, the worlds traced on a touch screen held to TRACE.touch (a tablet's chip, whatever its level)
export const tracePlan = (detail, touch = false) => ({ ...planOf(detail), trace: castersFor(detail, { touch }) });
const coarse = () => (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) ?? false;

export { aoOf };

const NEAREST = 2; // worlds whose light is reckoned
const CAPITAL_EVERY = 30; // frames between looks for capital ships to give their own probe
const ENGINE_REACH = 2.5; // an engine's light, out to this many of the ship's radii
const ENGINE_K = 0.8; // its light at a radius, full throttle, against the key's 2.35
const ENGINE_AFT = 0.3; // set back from the nozzles by this many radii
// a blast's light: `k` its strength at its own size off, out to `reach` of its size
export const BLAST = Object.freeze({ k: 1.5, reach: 6 });

// A blast's light for the pool, held at least its own size off the ship's plating: a blast is as big as its fire, not a
// point, so a hunter shot down beside the ship lights it no more than its edge would, however close its middle is
// (2026-12-17: a 7 m kill a metre off the cruiser lit it at 11 times the star, a bigger one 67 times, and Low, with no
// other light to share the frame, drew the hull white). Further off than that, where it is and as strong. `hull`: the
// ship's sphere in the pool's frame ({ at, r }), or null.
export function blastLight(g, hull, out = null) {
  const c = out ?? { at: g.at, colour: g.colour, strength: 0, reach: 0 };
  c.colour = g.colour;
  c.strength = BLAST.k * g.strength * g.size * g.size;
  c.reach = BLAST.reach * g.size;
  let ax = g.at.x;
  let ay = g.at.y;
  let az = g.at.z;
  let moved = false;
  if (hull) {
    const least = g.size + hull.r;
    const dx = ax - hull.at.x;
    const dy = ay - hull.at.y;
    const dz = az - hull.at.z;
    const d = Math.hypot(dx, dy, dz);
    if (Number.isFinite(d) && d < least) {
      moved = true;
      if (d > 1e-9) {
        const k = least / d;
        ax = hull.at.x + dx * k;
        ay = hull.at.y + dy * k;
        az = hull.at.z + dz * k;
      } else {
        ax = hull.at.x;
        ay = hull.at.y + least;
        az = hull.at.z;
      }
    }
  }
  if (out) {
    c.at.x = ax;
    c.at.y = ay;
    c.at.z = az;
  } else {
    c.at = moved ? { x: ax, y: ay, z: az } : g.at;
  }
  return c;
}

// The light at a point in the map (map axes, turned into the world's by `yaw`):
// `sky` the sky's SH at the ambient's level `level` ([r, g, b]), and each
// world's lit side seen from there ({ toCentre, R, sun, albedo, E }). Windowed.
export function worldLight({ sky, level, worlds = [], yaw = 0 }) {
  const sh = levelTo(sky ?? shZero(), level);
  for (const w of worlds) shAdd(sh, planetSH(w));
  return shWindow(rotateY(sh, yaw));
}

// the sky picture's light, read once (its pixels drawn small: they're only
// ever nine numbers a colour); an upright copy whichever way it was decoded
function skySH(texture) {
  const img = texture?.image;
  if (!img?.width || typeof document === 'undefined') return null;
  try {
    const w = 64;
    const h = 32;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    if (texture.flipY === false) {
      // (an ImageBitmap decoded upside down for the chip: lib/three/textures.js)
      g.translate(0, h);
      g.scale(1, -1);
    }
    g.drawImage(img, 0, 0, w, h);
    return projectSky(g.getImageData(0, 0, w, h).data, w, h);
  } catch {
    return null; // (a picture the page may not read: the even light)
  }
}

const linear = (hex) => new THREE.Color(hex ?? '#808080');

export function createSpaceLight({ renderer, scene, map, camera, house, key, ambient = null, sky, detail, hero, hide, worlds, engine, blasts, glints = null, reflect = null, touch = coarse(), skyLevel = null, station = () => null, fleet = () => [], capital = () => false, envDiffuse = false, skyBase = null }) {
  const plan = tracePlan(detail, touch);
  let now = shed(plan, 0);
  let mapSize = now.shadow; // (the shadow's map as made: kept at every step but the floor, setStep)
  const skyLight = skySH(sky);

  // A: the probe, the ambient kept as the value it was
  const probe = new THREE.LightProbe();
  scene.add(probe);
  if (ambient) ambient.visible = false;
  FINISH.uSlShade.value = 1;
  const level = [0, 0, 0];
  const albedo = new Map();
  const albedoOf = (id) => {
    if (!albedo.has(id)) {
      const raw = worlds.albedo(id);
      if (raw != null) {
        const c = linear(raw);
        // (a page's colour is not a planet's: seen whole it is whitened by its air and cloud, spaceSH.js's discAlbedo)
        albedo.set(id, discAlbedo([c.r, c.g, c.b]));
      } else {
        const arch = resolvePlanetArchetype(id);
        albedo.set(id, arch.planetShineColor.map((v) => v * Math.max(0.2, arch.bondAlbedo)));
      }
    }
    return albedo.get(id);
  };
  const seen = [];
  const lit = (sh) => {
    for (let i = 0; i < 9; i++) probe.sh.coefficients[i].set(sh[i][0], sh[i][1], sh[i][2]);
  };

  let deck = null;
  const underGroup = (o, group) => {
    if (!group) return false;
    for (let p = o; p; p = p.parent) if (p === group) return true;
    return false;
  };
  const safeHero = () => {
    // (scene.js creates spaceLight before declaring footOn/state, so its hero() thunk throws ReferenceError during init)
    try {
      return hero?.() ?? null;
    } catch (err) {
      if (err instanceof ReferenceError) return null;
      throw err;
    }
  };
  // D, E: the finish on whatever the house look takes on
  const teach = (root) => {
    const heroGroup = root === scene ? safeHero() : null;
    root?.traverse?.((o) => {
      if (!o.material) return;
      const heroMesh = heroGroup !== null && underGroup(o, heroGroup);
      if (plan.shadow && o.isMesh && (root !== scene || heroMesh)) {
        const { cast, receive } = shadowRoles(o.material);
        o.receiveShadow = receive;
        if (root.userData?.destroyer || heroMesh) o.castShadow = cast;
      }
      const opts = aoOf(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m?.userData?.house && !m?.userData?.picture) continue;
        // (a room under a picture of its own, the walk aboard's: not the map's light, and taught now and then, as
        // anything new came into the scene, its programs were made again mid-walk)
        if (m.userData.ownPicture) continue;
        if (m.userData.destroyer) {
          deck ??= createDeckShadow(renderer, key);
          teachFinish(m, { ...opts, detailShadow: deck });
        } else teachFinish(m, opts);
        if (plan.shadow) teachPcss(m, detail); // (C: the edge from the star's size, lib/three/light/starShadow.js)
      }
    });
  };
  const adopt = house.adopt;
  house.adopt = (root) => {
    const n = adopt(root);
    if (n > 0) teach(root);
    return n;
  };
  const made = house.material;
  house.material = (opts) => {
    const m = made(opts);
    teachFinish(m);
    return m;
  };
  teach(scene); // (what houseOn took on before this)

  // C: the shadow, on from the start for the tier
  const shadow = plan.shadow ? createHeroShadow(key, { size: plan.shadow }) : null;
  if (shadow) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = SHADOW_TYPE; // (raw depth: the star's edge, lib/three/light/starShadow.js; DEV parts({ edge }))
  }

  // B: the probe round the ship, where the tier has one
  const live = plan.probe ? reflect : null;
  const PROBE_MOVE = 120;
  const PROBE_MOVE_SQ = PROBE_MOVE * PROBE_MOVE;
  const probeAt = new THREE.Vector3();
  let lastProbeAt = null;
  const unseen = [];
  let dtNow = 0;

  // F: the pool
  const pool = plan.lights ? createLightPool(map, plan.lights) : null;
  const glows = [];
  const candidates = [];
  const engineLight = { at: new THREE.Vector3(), colour: new THREE.Color(), strength: 0, reach: 1 };
  const mouthLight = []; // (one a nozzle: the hero's engines, shipExhaust.js's plume.mouths)
  const blastLights = []; // (reused each frame: zero per-frame allocations in draw())

  // the ship’s bounds in its own frame (lib/three/light/heroShadow.js), found
  // again in the frame its meshes change (its model mounted on its stand-in,
  // a part fitted), and with them which of its meshes cast the key’s shadow
  // and which take it
  const bounds = { of: null, sig: 0, at: new THREE.Vector3(), r: 0, reach: 0, deck: null };
  const takes = (o) => shadowRoles(o.material).receive;
  const shipBounds = (group) => {
    if (!group) return null;
    const sig = heroSignature(group);
    if (bounds.of !== group || bounds.sig !== sig) {
      bounds.of = group;
      bounds.sig = sig;
      bounds.deck = null;
      heroSphere(group, bounds, takes); // (its shadow's box round what takes the shadow)
      if (shadow) {
        group.traverse((o) => {
          if (!o.isMesh) return;
          const { cast, receive } = shadowRoles(o.material);
          o.castShadow = cast;
          o.receiveShadow = receive;
          if (receive) for (const m of Array.isArray(o.material) ? o.material : [o.material]) teachPcss(m, detail);
          if (group.userData.destroyer && o.material?.userData?.destroyer && cast) bounds.deck = o;
        });
        // (a fin or a panel modelled as one open sheet casts from both sides, as in the galaxy:
        // lib/three/light/sheetShadow.js; not the Star Destroyer, whose hull reads 11% open and
        // whose deck shadow was measured on the back faces, till its own lane measures it)
        if (!group.userData.destroyer) castBothSides(group);
      }
    }
    return bounds.r > 0 ? bounds : null;
  };
  // where a thing is as it'll be drawn: its own and its parents' matrices as they are now
  const chain = new THREE.Matrix4();
  const placeNow = (object, local, out) => {
    chain.identity();
    for (let o = object; o; o = o.parent) {
      if (o.matrixAutoUpdate) o.updateMatrix();
      chain.premultiply(o.matrix);
    }
    return out.copy(local).applyMatrix4(chain);
  };
  const inv = new THREE.Matrix4();
  const centre = new THREE.Vector3();
  const fitAt = new THREE.Vector3();
  const stationNow = { at: new THREE.Vector3(), r: 0 }; // (station(out) fills it: the nearest planned station's sphere where it's drawn, or null)
  const wingNow = { at: new THREE.Vector3(), r: 0 }; // (wing(): the nearest fleet ship's sphere where it's drawn)
  const seenWing = new WeakSet(); // (the fleet ships whose meshes were given their shadow roles)
  const localAt = new THREE.Vector3();
  const hullNow = { at: new THREE.Vector3(), r: 0 }; // (the ship's sphere in the map's frame, for the blasts' light)
  const hullInv = new THREE.Matrix4();
  const sphereOf = new WeakMap(); // (a fleet ship's sphere in its own frame, found once: its parts don't change)
  // the nearest fleet ship by the ship you fly, its meshes given the key's shadow (cast and take) once, or null
  const wing = (at, r) => {
    if (!map) return null;
    localAt.copy(at);
    map.worldToLocal(localAt);
    const scale = map.matrixWorld.getMaxScaleOnAxis() || 1;
    let best = null;
    let bestD = Infinity;
    for (const s of fleet(localAt, (r * (STATION_REACH + 1)) / scale) ?? []) {
      const g = s.ref?.model?.group;
      if (!g?.visible) continue;
      const d = g.position.distanceToSquared(localAt);
      if (d < bestD) (best = g), (bestD = d);
    }
    if (!best) return null;
    let own = sphereOf.get(best);
    if (!own) {
      best.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(best);
      const sph = box.isEmpty() ? new THREE.Sphere() : box.getBoundingSphere(new THREE.Sphere());
      const inv = best.matrixWorld.clone().invert();
      own = { at: sph.center.clone().applyMatrix4(inv), r: sph.radius / (best.matrixWorld.getMaxScaleOnAxis() || 1) };
      sphereOf.set(best, own);
    }
    if (!(own.r > 0)) return null;
    if (!seenWing.has(best)) {
      seenWing.add(best);
      best.traverse((o) => {
        if (!o.isMesh) return;
        const roles = shadowRoles(o.material);
        o.castShadow = roles.cast;
        o.receiveShadow = roles.receive;
      });
    }
    wingNow.at.copy(own.at).applyMatrix4(best.matrixWorld);
    wingNow.r = own.r * best.matrixWorld.getMaxScaleOnAxis();
    return wingNow;
  };
  const eyeAt = new THREE.Vector3();
  const size = new THREE.Vector2();

  // G: the trace (lib/three/light/traced.js), its casters in the map's axes from frame() to draw()
  const casters = []; // ({ at, r, air, ring, sun, tone, p }), nearest first
  const star = { at: [0, 0, 0], r: 0 };
  let tracing = false;
  const airs = new Map();
  const airOf = (id) => {
    if (!airs.has(id)) {
      const w = byId(id);
      airs.set(id, !w?.airless && w?.air?.sunset ? tintOf(w.air.sunset) : null);
    }
    return airs.get(id);
  };
  // (a world drawn as a ball: not a station's sign, not a hidden gate)
  const traceable = (p) => p && !p.sign && p.body && p.body.material?.visible !== false && p.radius >= WORLD_SHADOW.least;
  const fix = [1, 1, 1];
  const traceFrame = (at, sunlit) => {
    casters.length = 0;
    const lit = at ? litBy([at.x, at.y, at.z]) : null;
    // (C: the star's angular radius at the ship, which sets the shadow's edge: lib/three/light/starShadow.js)
    shadow?.star(lit ? angularRadius(lit.r ?? 0, Math.hypot(at.x - lit.at[0], at.y - lit.at[1], at.z - lit.at[2])) : 0);
    tracing = Boolean(lit) && !indoorsNow && on.trace && now.trace > 0;
    if (!tracing) return;
    star.at = lit.at;
    star.r = lit.r ?? 0;
    for (const n of worlds.near()) {
      if (casters.length >= now.trace) break;
      const p = n.p;
      if (!traceable(p)) continue;
      const g = p.group.position;
      const e = (sunlit.intensity * worlds.lit(p.id)) / Math.PI;
      const a = albedoOf(p.id);
      const air = airOf(p.id);
      casters.push({ p, at: [g.x, g.y, g.z], r: p.radius, air, ring: air ? WORLD_SHADOW.ring : 0, sun: worlds.sun(p.id), tone: [a[0] * sunlit.color.r * e, a[1] * sunlit.color.g * e, a[2] * sunlit.color.b * e] });
    }
    // (the shadow the trace finds at the ship, undone on the key: the scene dimmed the key by it already)
    const at3 = [at.x, at.y, at.z];
    const k = star.r > 0 ? keyFix(shadeAt(at3, star, casters)) : [1, 1, 1];
    fix[0] = k[0];
    fix[1] = k[1];
    fix[2] = k[2];
  };
  const toView = new THREE.Matrix4();
  const camNow = new THREE.Matrix4();
  const v3 = new THREE.Vector3();
  const w3 = new THREE.Vector3();
  const traceOff = () => TRACED.uSlTrace.value.set(0, 0);
  const traceDraw = () => {
    if (!tracing) return traceOff();
    // (the map's axes into the view's, as this frame is drawn: the map's place and the camera's)
    placeNow(camera, v3.set(0, 0, 0), v3);
    camNow.copy(chain).invert();
    placeNow(map, v3.set(0, 0, 0), v3);
    toView.multiplyMatrices(camNow, chain);
    const scale = Math.cbrt(Math.abs(toView.determinant())) || 1;
    const u = TRACED;
    v3.set(...star.at).applyMatrix4(toView);
    u.uSlStar.value.set(v3.x, v3.y, v3.z, star.r * scale);
    for (let i = 0; i < TRACE.casters; i++) {
      const c = casters[i];
      if (!c) {
        u.uSlWorld.value[i].set(0, 0, 0, 0);
        continue;
      }
      v3.set(...c.at).applyMatrix4(toView);
      u.uSlWorld.value[i].set(v3.x, v3.y, v3.z, c.r * scale);
      u.uSlWorldAir.value[i].set(c.air?.[0] ?? 1, c.air?.[1] ?? 1, c.air?.[2] ?? 1, c.ring);
      u.uSlWorldSun.value[i].set(...c.sun).transformDirection(toView);
      u.uSlWorldTone.value[i].set(...c.tone);
    }
    u.uSlKeyFix.value.set(...fix);
    // (the way to the key as three works it out: the light's place less its target's, in the view)
    placeNow(key, v3.set(0, 0, 0), v3);
    placeNow(key.target, w3.set(0, 0, 0), w3);
    u.uSlKeyDir.value.subVectors(v3, w3).transformDirection(camNow);
    u.uSlTrace.value.set(1, 1);
  };

  let indoorsNow = false;
  // (DEV: each part off and on, compiling nothing: the same frame with and without it)
  // (edge: false is three's PCF as the map had it before the star's edge, lib/three/light/starShadow.js: a taught
  // material falls back to it by itself, three's PCF branch coming first in the chunk)
  // the near worlds' lit sides seen from `at` (the map's axes), the probe's NEAREST of them, nearest `at` first
  const byNear = [];
  const gather = (at, into) => {
    if (!plan.worlds) return into;
    const sunlit = worlds.key ?? key; // (a world's day side isn't in the ship's shadow)
    byNear.length = 0;
    for (const n of worlds.near()) byNear.push(n.p);
    byNear.sort((a, b) => a.group.position.distanceToSquared(at) - b.group.position.distanceToSquared(at));
    for (const p of byNear.slice(0, NEAREST)) {
      const w = p.group.position;
      const e = sunlit.intensity * worlds.lit(p.id);
      into.push({ toCentre: [w.x - at.x, w.y - at.y, w.z - at.z], R: p.radius, sun: worlds.sun(p.id), albedo: albedoOf(p.id), E: [sunlit.color.r * e, sunlit.color.g * e, sunlit.color.b * e] });
    }
    return into;
  };

  // A capital ship's own probe (lib/three/light/ownProbe.js): the frame's sky, at its level and turn, and the worlds
  // seen from the capital's own centre (heroSphere's, as the flown ship's), summed as the probe is. So a hull at the
  // flown ship's place takes the probe's own nine numbers, flown or not. Once a frame a ship; null indoors.
  const last = { indoors: true, yaw: 0, level: [0, 0, 0] };
  let frameNo = 0;
  const ownOf = new WeakMap(); // (a capital's centre in its own frame, found once; its light and the frame it's for)
  const ownAt = new THREE.Vector3();
  const ownWorlds = [];
  const lightAt = (group) => {
    if (last.indoors || !on.probe || !group) return null;
    let own = ownOf.get(group);
    if (!own) {
      own = { at: new THREE.Vector3(), r: 0, reach: 0, frame: -1, sh: null };
      heroSphere(group, own, takes);
      ownOf.set(group, own);
    }
    if (own.frame === frameNo) return own.sh;
    own.frame = frameNo;
    if (!(own.r > 0)) return (own.sh = null);
    placeNow(group, own.at, ownAt);
    map.worldToLocal(ownAt);
    ownWorlds.length = 0;
    own.sh = worldLight({ sky: skyLight, level: last.level, worlds: gather(ownAt, ownWorlds), yaw: last.yaw });
    return own.sh;
  };
  // (the fleet's capital ships given the hook that sets their own probe as each is drawn: their materials taught
  // as they were dressed, capitalLight.js, so nothing compiles here; looked for every CAPITAL_EVERY frames)
  const ownProbes = (at) => {
    if (!map) return;
    for (const s of fleet(at ?? localAt.set(0, 0, 0), Infinity) ?? []) {
      const g = s.ref?.model?.group;
      if (g && capital(s.kind)) ownProbeOn(g, lightAt);
    }
  };

  const on = { probe: true, finish: true, shadow: true, lights: true, trace: true, edge: true };
  const shadowType = () => (on.edge ? SHADOW_TYPE : THREE.PCFShadowMap);
  const me = {
    plan,
    probe,
    lightAt,
    frame({ yaw = 0, indoors = false, dt = 0 } = {}) {
      indoorsNow = indoors;
      dtNow = dt;
      if (ambient) ambient.visible = !on.probe;
      probe.intensity = on.probe ? 1 : 0;
      // (the sky's own light where the scene hands it in, skyLevel(): the probe is then the one diffuse light
      // and the cube round the ship lights nothing but reflections; else, and indoors, the ambient's level)
      const own = !indoors && skyLevel ? skyLevel() : null;
      if (own) for (let i = 0; i < 3; i++) level[i] = own[i];
      else for (const [i, c] of ['r', 'g', 'b'].entries()) level[i] = ambient ? ambient.color[c] * ambient.intensity : 0;
      // (with the captured sky lighting the shade itself, lightMode.js's envDiffuse, the probe carries only what the floor
      // adds over the sky's own level, skyBase(), and the near worlds: the sky counted once. From scratch there is no
      // floor, so the probe carries the worlds alone)
      const base = own && envDiffuse ? (skyBase?.() ?? own) : null;
      const skyOnProbe = base ? level.map((v, i) => Math.max(0, v - base[i])) : level;
      FINISH.uSlEnvDiffuse.value = own && on.probe && !envDiffuse ? 0 : 1;
      FINISH.uSlMean.value.set(level[0], level[1], level[2]);
      seen.length = 0;
      const group = hero();
      // (the ship's place for the trace on every level; the worlds' glow on the probe from mid up)
      const b = !indoors && (plan.worlds || plan.trace) ? shipBounds(group) : null;
      if (b) {
        placeNow(group, b.at, centre);
        map.worldToLocal(centre); // (the map's own axes: where the worlds are)
        gather(centre, seen);
      }
      traceFrame(b ? centre : null, worlds.key ?? key);
      // (what a capital ship's own probe is summed from, this frame: ./lightAt)
      frameNo += 1;
      last.indoors = indoors;
      last.yaw = yaw;
      for (let i = 0; i < 3; i++) last.level[i] = skyOnProbe[i];
      lit(indoors ? levelTo(shZero(), level) : worldLight({ sky: skyLight, level: skyOnProbe, worlds: seen, yaw }));
      if (!indoors && frameNo % CAPITAL_EVERY === 1) ownProbes(b ? centre : null);
    },
    draw(render) {
      const group = indoorsNow ? null : hero();
      const b = group ? shipBounds(group) : null;
      // C: the box round the ship where it's drawn (the map moved round the camera)
      if (shadow && b) {
        renderer.shadowMap.enabled = true; // (as the map wants it, whatever had the renderer last)
        renderer.shadowMap.type = shadowType();
        placeNow(group, b.at, centre);
        // (and round a planned station by it, so it shadows itself, its hangar and the ship: the map grown on
        // High while it does, the ship's texels kept near where they were; lib/three/light/heroShadow.js's fitOf)
        // (with none, round the nearest fleet ship by it the same way, so a wingman and the ship shade each other)
        const own = b.reach * group.matrixWorld.getMaxScaleOnAxis();
        const st = station(stationNow) ?? (on.shadow ? wing(centre, own) : null);
        const f = fitOf({ at: [centre.x, centre.y, centre.z], r: own }, st ? { at: [st.at.x, st.at.y, st.at.z], r: st.r } : null);
        shadow.setSize(mapSize);
        shadow.fit(fitAt.set(f.at[0], f.at[1], f.at[2]), f.r);
      }
      // Same scale as the outer map up to 2,048, over just the tower
      // and its deck. Never draw the 46,967 instances a second time.
      deck?.draw(on.shadow && group?.visible ? b?.deck : null, mapSize);
      // F: the lights given to what glows most on screen
      if (pool) {
        candidates.length = 0;
        const shining = !indoorsNow && now.lights && on.lights;
        const ex = shining ? engine() : null;
        const mouths = ex?.plume?.mouths;
        if (mouths?.length) {
          // (each nozzle a light of its own just inside its mouth, lighting the stern plates and the bells' rims round
          // it, nozzle.js: till 2026-12-15 one round light for the whole ship, set aft of its middle; the owner,
          // “proper lighting in the exhaust directly mapped to the model area, not just a round light”)
          mouths.forEach((m, i) => {
            const c = (mouthLight[i] ??= { at: new THREE.Vector3(), colour: new THREE.Color(), strength: 0, reach: 1 });
            c.at.copy(m.at);
            c.colour.set(ex.colour);
            c.strength = m.strength;
            c.reach = m.reach;
            if (c.strength > 0) candidates.push(c);
          });
        } else if (ex?.plume?.heat > 0 && b && !ex.plume.banked) {
          const r = b.r * (group?.matrixWorld.getMaxScaleOnAxis() ?? 1);
          // (a little aft of the nozzles, down the flame: not on the hull itself)
          engineLight.at.subVectors(ex.plume.to, ex.plume.from);
          const run = engineLight.at.length();
          engineLight.at.multiplyScalar(run > 1e-6 ? (ENGINE_AFT * r) / run : 0).add(ex.plume.from);
          engineLight.colour.set(ex.colour);
          engineLight.reach = ENGINE_REACH * r;
          engineLight.strength = ENGINE_K * ex.plume.heat * r * r;
          candidates.push(engineLight);
        }
        if (shining) {
          // (the ship's sphere in the pool's frame, the map's: a blast's light kept its own size off its plating)
          let hull = null;
          if (b && group && map) {
            placeNow(map, hullNow.at.set(0, 0, 0), hullNow.at);
            const mapScale = chain.getMaxScaleOnAxis() || 1;
            hullInv.copy(chain).invert();
            placeNow(group, b.at, hullNow.at).applyMatrix4(hullInv);
            hullNow.r = (b.r * (chain.getMaxScaleOnAxis() || 1)) / mapScale;
            hull = hullNow;
          }
          const list = blasts.glows(glows);
          for (let i = 0; i < list.length; i++) {
            const c = (blastLights[i] ??= { at: { x: 0, y: 0, z: 0 }, colour: null, strength: 0, reach: 0 });
            candidates.push(blastLight(list[i], hull, c));
          }
        }
        if (shining && glints) glints(candidates); // (bolts in flight and hits' flashes, in the pool's own units: lib/three/fx/hitFx.js)
        placeNow(map, eyeAt.set(0, 0, 0), eyeAt); // (the map's place now: the camera's, in its axes, is its inverse)
        const eye = inv.copy(chain).invert();
        eyeAt.setFromMatrixPosition(eye);
        renderer.getDrawingBufferSize(size);
        const focal = size.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
        pool.set(choose(candidates, now.lights, { eye: eyeAt, focal }));
      }
      traceDraw();
      const out = render();
      traceOff(); // (the probe's captures and anything else drawn after: another view)
      // B: a face of the probe, from the ship as it was drawn
      const cube = live && now.probe && on.probe && !indoorsNow ? live.probe() : null;
      if (cube) {
        const at = b ? centre.copy(b.at).applyMatrix4(group.matrixWorld) : null;
        if (at && map) map.worldToLocal(probeAt.copy(at));
        const moved = !at || !map || !lastProbeAt || probeAt.distanceToSquared(lastProbeAt) > PROBE_MOVE_SQ;
        unseen.length = 0;
        if (group) unseen.push(group);
        unseen.push(camera, ...hide());
        if (cube.step(dtNow, { ready: live.ready(), at, hide: unseen, drawn: true, moved })) {
          if (at && map) (lastProbeAt ??= new THREE.Vector3()).copy(probeAt);
          live.whole();
        }
      }
      return out;
    },
    // DEV: what is traced this frame (the casters, the star, the key's fix at the ship, which halves are on)
    traced: () => ({ on: tracing ? [true, true] : [false, false], count: tracing ? now.trace : 0, casters: casters.map((c) => c.p.id), at: casters.map((c) => ({ id: c.p.id, at: [...c.at], r: c.r })), star: { at: [...star.at], r: star.r }, fix: [...fix], plan: plan.trace }),
    parts(o = {}) {
      Object.assign(on, o);
      const k = on.finish ? 1 : 0;
      FINISH.uSlBurley.value = FINISH.uSlF90.value = FINISH.uSlAo.value = k;
      FINISH.uSlShade.value = on.finish && on.probe ? 1 : 0; // (the shade's tint is the probe's: none without it)
      key.shadow.intensity = on.shadow ? 1 : 0;
      return { ...on };
    },
    setStep(step, floor = false) {
      now = shed(plan, step);
      mapSize = floor ? now.shadow : plan.shadow;
      if (shadow) shadow.setSize(mapSize);
      if (pool && !now.lights) pool.set([]);
    },
    dispose() {
      deck?.dispose();
      pool?.dispose();
      probe.removeFromParent();
      house.adopt = adopt;
      house.material = made;
      if (ambient) ambient.visible = true;
      FINISH.uSlEnvDiffuse.value = 1;
    },
  };
  return me;
}
