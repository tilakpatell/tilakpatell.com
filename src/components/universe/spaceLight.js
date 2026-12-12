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
// C. The key's shadow from the ship you fly, on itself (mid and up): the
//    renderer's shadow map turned on once, here, before anything is
//    compiled (borrow.js puts it back when the map goes).
// B. A live probe round the ship, a cube face a frame (high and ultra),
//    as what metal and glass reflect; today's environment behind it.
// F. A pool of point lights for the ship's engines and the blasts (2 on
//    mid, 4 on high and ultra), the count fixed for the visit.
//
// When the pace steps down: the probe first (from step 1, today's
// environment back), the shadow's size halved (2), the pool's lights out (3).
//
// createSpaceLight({ renderer, scene, map, camera, house, key, ambient, sky,
//   detail, hero, hide, worlds, engine, blasts }) → {
//   frame({ yaw, indoors })   after the map's lights are set, once a frame
//   draw(render)              inside the relative draw (scene.js's drawn): render() and around it
//   setStep(step)             the pace's step
//   parts({ probe, finish, shadow, lights })   DEV: a part off (false) or on, at once, compiling nothing
//   plan, probe, dispose() }
//   hero() → the ship's group or null; hide() → what the probe leaves out;
//   worlds: { near() → [{ p }] nearest first, sun(id), lit(id), albedo(id), key? }
//     (key: the key's whole light, before a world's shadow on the ship took any:
//     what a world's day side has; the key itself if not given);
//   engine() → the exhaust ({ plume, colour }); blasts: lib/three/explosions' pool
//
// Pure, and tested: PLAN, shed, aoOf, worldLight.

import * as THREE from 'three';
import { liftFor } from '../../lib/three/light/aoBake';
import { createFaceProbe } from '../../lib/three/light/faceProbe';
import { FINISH, teachFinish } from '../../lib/three/light/finish';
import { createHeroShadow } from '../../lib/three/light/heroShadow';
import { choose, createLightPool } from '../../lib/three/light/lightPool';
import { levelTo, planetSH, projectSky, rotateY, shAdd, shWindow, shZero } from '../../lib/three/light/spaceSH';

// what each level of detail draws
export const PLAN = {
  low: { worlds: false, shadow: 0, probe: false, lights: 0 },
  mid: { worlds: true, shadow: 1024, probe: false, lights: 2 },
  high: { worlds: true, shadow: 2048, probe: true, lights: 4 },
  ultra: { worlds: true, shadow: 2048, probe: true, lights: 4 },
};
export const planOf = (detail) => PLAN[detail] ?? PLAN.low;

// what's kept at the pace's step: the probe goes first, then the shadow's sharpness, then the lights
export function shed(plan, step = 0) {
  return {
    probe: plan.probe && step < 1,
    shadow: plan.shadow ? (step >= 2 ? plan.shadow / 2 : plan.shadow) : 0,
    lights: step >= 3 ? 0 : plan.lights,
  };
}

// a mesh's baked occlusion: whether it has it, and how far its ambient is raised for it
export function aoOf(geometry) {
  const ao = Boolean(geometry?.attributes?._ao);
  const mean = geometry?.userData?.aoMean;
  return { ao, lift: ao && mean > 0 ? liftFor(mean) : 1 };
}

const NEAREST = 2; // worlds whose light is reckoned
const ENGINE_REACH = 2.5; // an engine's light, out to this many of the ship's radii
const ENGINE_K = 0.8; // its light at a radius, full throttle, against the key's 2.35
const ENGINE_AFT = 0.3; // set back from the nozzles by this many radii
const BLAST_REACH = 6; // a blast's, out to this many of its size
const BLAST_K = 1.5;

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

export function createSpaceLight({ renderer, scene, map, camera, house, key, ambient, sky, detail, hero, hide, worlds, engine, blasts }) {
  const plan = planOf(detail);
  let now = shed(plan, 0);
  const skyLight = skySH(sky);

  // A: the probe, the ambient kept as the value it was
  const probe = new THREE.LightProbe();
  scene.add(probe);
  ambient.visible = false;
  FINISH.uSlShade.value = 1;
  const level = [0, 0, 0];
  const albedo = new Map();
  const albedoOf = (id) => {
    if (!albedo.has(id)) {
      const c = linear(worlds.albedo(id));
      albedo.set(id, [c.r, c.g, c.b]);
    }
    return albedo.get(id);
  };
  const seen = [];
  const lit = (sh) => {
    for (let i = 0; i < 9; i++) probe.sh.coefficients[i].set(sh[i][0], sh[i][1], sh[i][2]);
  };

  // D, E: the finish on whatever the house look takes on
  const teach = (root) =>
    root?.traverse?.((o) => {
      if (!o.material) return;
      const opts = aoOf(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m?.userData?.house) teachFinish(m, opts);
    });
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
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }

  // B: the probe round the ship
  const live = plan.probe ? createFaceProbe(renderer, { size: 256 }) : null;
  let skyEnv = scene.environment;

  // F: the pool
  const pool = plan.lights ? createLightPool(map, plan.lights) : null;
  const glows = [];
  const candidates = [];
  const engineLight = { at: new THREE.Vector3(), colour: new THREE.Color(), strength: 0, reach: 1 };

  // the ship's bounds in its own frame, found again when it changes (and now and then: its model comes after its stand-in)
  const bounds = { of: null, at: new THREE.Vector3(), r: 0, frames: 0 };
  const box = new THREE.Box3();
  const ball = new THREE.Sphere();
  const inv = new THREE.Matrix4();
  const shipBounds = (group) => {
    if (!group) return null;
    if (bounds.of === group && bounds.frames++ % 120) return bounds.r > 0 ? bounds : null;
    bounds.of = group;
    bounds.frames = 1;
    group.updateWorldMatrix(true, true);
    box.setFromObject(group);
    if (box.isEmpty()) {
      bounds.r = 0;
      return null;
    }
    box.getBoundingSphere(ball);
    inv.copy(group.matrixWorld).invert();
    bounds.at.copy(ball.center).applyMatrix4(inv);
    bounds.r = ball.radius / Math.max(1e-6, group.matrixWorld.getMaxScaleOnAxis());
    // (its own opaque lit parts cast the key's shadow and take it)
    if (shadow)
      group.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        const solid = mats.every((m) => m && !m.transparent && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial));
        o.castShadow = solid;
        o.receiveShadow = solid;
      });
    return bounds;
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
  const centre = new THREE.Vector3();
  const eyeAt = new THREE.Vector3();
  const size = new THREE.Vector2();

  let indoorsNow = false;
  // (DEV: each part off and on, compiling nothing: the same frame with and without it)
  const on = { probe: true, finish: true, shadow: true, lights: true };
  const me = {
    plan,
    probe,
    frame({ yaw = 0, indoors = false } = {}) {
      indoorsNow = indoors;
      ambient.visible = !on.probe;
      probe.intensity = on.probe ? 1 : 0;
      level[0] = ambient.color.r * ambient.intensity;
      level[1] = ambient.color.g * ambient.intensity;
      level[2] = ambient.color.b * ambient.intensity;
      FINISH.uSlMean.value.set(level[0], level[1], level[2]);
      seen.length = 0;
      const group = hero();
      const b = !indoors && plan.worlds ? shipBounds(group) : null;
      if (b) {
        placeNow(group, b.at, centre);
        map.worldToLocal(centre); // (the map's own axes: where the worlds are)
        const sunlit = worlds.key ?? key; // (a world's day side isn't in the ship's shadow)
        for (const n of worlds.near().slice(0, NEAREST)) {
          const p = n.p;
          const at = p.group.position;
          const s = worlds.sun(p.id);
          const e = sunlit.intensity * worlds.lit(p.id);
          seen.push({ toCentre: [at.x - centre.x, at.y - centre.y, at.z - centre.z], R: p.radius, sun: s, albedo: albedoOf(p.id), E: [sunlit.color.r * e, sunlit.color.g * e, sunlit.color.b * e] });
        }
      }
      lit(indoors ? levelTo(shZero(), level) : worldLight({ sky: skyLight, level, worlds: seen, yaw }));
      // what's reflected: today's environment, or the live probe once it's whole
      if (scene.environment !== live?.texture) skyEnv = scene.environment;
      const probing = live && now.probe && !indoors;
      if (!probing && live) {
        live.ready = false;
        live.face = 0;
      }
      scene.environment = probing && live.ready ? live.texture : skyEnv;
    },
    draw(render) {
      const group = indoorsNow ? null : hero();
      const b = group ? shipBounds(group) : null;
      // C: the box round the ship where it's drawn (the map moved round the camera)
      if (shadow && b) {
        renderer.shadowMap.enabled = true; // (as the map wants it, whatever had the renderer last)
        placeNow(group, b.at, centre);
        shadow.fit(centre, b.r * group.matrixWorld.getMaxScaleOnAxis());
      }
      // F: the lights given to what glows most on screen
      if (pool) {
        candidates.length = 0;
        const shining = !indoorsNow && now.lights && on.lights;
        const ex = shining ? engine() : null;
        if (ex?.plume?.heat > 0 && b) {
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
        if (shining) for (const g of blasts.glows(glows)) candidates.push({ at: g.at, colour: g.colour, strength: BLAST_K * g.strength * g.size * g.size, reach: BLAST_REACH * g.size });
        placeNow(map, eyeAt.set(0, 0, 0), eyeAt); // (the map's place now: the camera's, in its axes, is its inverse)
        const eye = inv.copy(chain).invert();
        eyeAt.setFromMatrixPosition(eye);
        renderer.getDrawingBufferSize(size);
        const focal = size.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
        pool.set(choose(candidates, now.lights, { eye: eyeAt, focal }));
      }
      const out = render();
      // B: a face of the probe, from the ship as it was drawn
      if (live && now.probe && !indoorsNow && group && b) {
        centre.copy(b.at).applyMatrix4(group.matrixWorld);
        // (its cube turned as what it reflects is: drawn in the map's axes, so faces drawn frames apart agree as the map turns)
        const turn = scene.environmentRotation.y;
        live.draw(scene, { at: centre, turn, near: camera.near, far: camera.far, layers: camera.layers, hide: [group, camera, ...hide()], background: skyEnv, backgroundTurn: turn });
      }
      return out;
    },
    parts(o = {}) {
      Object.assign(on, o);
      const k = on.finish ? 1 : 0;
      FINISH.uSlBurley.value = FINISH.uSlF90.value = FINISH.uSlAo.value = k;
      FINISH.uSlShade.value = on.finish && on.probe ? 1 : 0; // (the shade's tint is the probe's: none without it)
      key.shadow.intensity = on.shadow ? 1 : 0;
      return { ...on };
    },
    setStep(step) {
      now = shed(plan, step);
      if (shadow) shadow.setSize(now.shadow);
      if (pool && !now.lights) pool.set([]);
    },
    get busy() {
      return Boolean(live && now.probe && !indoorsNow && !live.ready);
    },
    dispose() {
      if (scene.environment === live?.texture) scene.environment = skyEnv;
      live?.dispose();
      pool?.dispose();
      probe.removeFromParent();
      house.adopt = adopt;
      house.material = made;
      ambient.visible = true;
    },
  };
  return me;
}
