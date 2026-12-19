// The flown hull seen from its own stations: the one scene the helm's view, a battery's and the
// fighter's all look into, so what one station does is there from the others. The hull is the
// fleet's own model at its true 1,600 m, built and lit exactly as the hull lane does it for
// ../exterior.js (lib/three/destroyer.js's loadDestroyer and lightDestroyer, the one picture with
// the sky's glow as its environment, the hero shadow and the deck's finer one): no look is decided
// here. It sits at the watch's pose in space under a key that stays where it is as the ship turns,
// so its own shadow moves down its decks as the helm comes round.
//
//   buildOutside({ renderer, watch }) → Promise<{
//     scene, hull (the ship's frame: add what rides the ship), model (the hull lane's own root), sun,
//     sync()        the hull at the watch's pose, the key's shadow kept on it
//     shade()       the shadow owed again (something small moved by the hull)
//     draw(camera)  the frame, through the bloom and the picture's film
//     look: null | { at: [x, y, z], to: [x, y, z], fov }   a second eye, in the ship's frame, for a picture
//       of what a station does from outside it (scripts/capital-check.mjs's angles); while it is set
//       the frame is drawn from there instead, and the station carries on as it was
//     dispose() }>
//   skyStars(count, seed) → Float32Array [x, y, z, light] × count   pure: the directions and the
//     light of a sky's stars (few bright, many faint)

import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { detailLevel } from '../../../lib/detail';
import { BLOOM } from '../../../lib/three/bloom';
import { HouseBloomPass } from '../../../lib/three/bloomPass';
import { lightDestroyer, loadDestroyer } from '../../../lib/three/destroyer';
import { plateHull } from '../../../lib/three/hullSurface';
import { lightImperial } from '../../../lib/three/imperial';
import { createDeckShadow } from '../../../lib/three/light/detailShadow';
import { aoOf, teachFinish } from '../../../lib/three/light/finish';
import { createHeroShadow, heroSphere, shadowRoles } from '../../../lib/three/light/heroShadow';
import { joinPicture } from '../../../lib/three/picture';
import { envSize, shadowPlan } from '../../../lib/three/pictureRules';
import { fitTexture } from '../../../lib/three/textures';
import { applyAnisotropy, createOptionalPathTracer } from '../../../lib/three/webgpuParity';

// how far the hull turns before its shadow is drawn again (radians): under a texel at the bow
export const SHADOW_TURN = 0.002;

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function skyStars(count, seed = 7) {
  const rand = mulberry(seed);
  const out = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const z = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    // (as many stars again for each magnitude fainter: a power law, the brightest a handful)
    const light = 0.02 * (1 - rand()) ** -0.85;
    out.set([r * Math.cos(a), z, r * Math.sin(a), Math.min(light, 9)], i * 4);
  }
  return out;
}

function sky(count) {
  const stars = skyStars(count);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(count * 3, 3));
  g.setAttribute('light', new T.Float32BufferAttribute(count, 1));
  for (let i = 0; i < count; i++) {
    g.attributes.position.setXYZ(i, stars[i * 4], stars[i * 4 + 1], stars[i * 4 + 2]);
    g.attributes.light.setX(i, stars[i * 4 + 3]);
  }
  const m = new T.ShaderMaterial({
    uniforms: { ratio: { value: 1 } },
    // (drawn first, with the opaque things, so whatever is nearer covers them: a desk, the hull)
    depthWrite: false, depthTest: false, transparent: false, blending: T.AdditiveBlending,
    // a star is a point: its light spread over a sprite a few pixels wide, never a disc
    vertexShader: `attribute float light; uniform float ratio; varying float vLight;
      void main() { vLight = light; gl_PointSize = 3.2 * ratio;
        vec4 p = viewMatrix * vec4(position, 0.0); gl_Position = projectionMatrix * vec4(p.xyz, 1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `varying float vLight;
      void main() { vec2 d = gl_PointCoord - 0.5; float r2 = dot(d, d) * 4.0;
        gl_FragColor = vec4(vec3(0.86, 0.92, 1.0) * vLight * (exp(-25.0 * r2) + 0.13 * exp(-5.5 * r2)), 1.0); }`,
  });
  const points = new T.Points(g, m);
  points.frustumCulled = false;
  points.renderOrder = -999;
  return points;
}

export async function buildOutside({ renderer, watch }) {
  const tier = detailLevel();
  // (the hull lane's paint at the ship's size, and its gun houses on the hull's eight turret stacks)
  const [model, glow] = await Promise.all([loadDestroyer(undefined, { plate: plateHull, turrets: true }), new T.TextureLoader().loadAsync(import.meta.env.BASE_URL + 'textures/universe/sky-glow-sm.webp')]);
  if (!model) throw new Error('Could not load the Imperial hull');
  // (three takes a quarter of an equirect's width for each cube face)
  fitTexture(glow, 4 * envSize(tier));
  glow.colorSpace = T.SRGBColorSpace;
  glow.mapping = T.EquirectangularReflectionMapping;
  const scene = new T.Scene();
  scene.background = new T.Color(0x000000);
  const hull = new T.Group();
  hull.rotation.order = 'YXZ';
  hull.add(model);
  const stars = sky(tier === 'low' ? 2500 : 6000);
  // the key stays in space, carried along with the ship but never turned with it
  const rig = new T.Group();
  const sun = new T.DirectionalLight(0xfff5e8);
  sun.position.set(830, 1020, -1190);
  rig.add(sun, sun.target);
  scene.add(hull, rig, stars);
  const picture = joinPicture({ renderer, scene, tier, sun, shadows: false, space: true });
  scene.environment = glow;
  const size = Math.min(renderer.capabilities.maxTextureSize, shadowPlan(tier).size);
  const shadow = createHeroShadow(sun, { size });
  const deck = createDeckShadow(renderer, sun);
  const plate = model.getObjectByName('Hull');
  model.traverse((o) => {
    if (!o.isMesh) return;
    const { cast, receive } = shadowRoles(o.material);
    o.castShadow = cast;
    o.receiveShadow = receive;
    teachFinish(o.material, { ...aoOf(o.geometry), detailShadow: o === plate ? deck : null });
  });
  const bounds = heroSphere(model, { at: new T.Vector3() });
  sun.shadow.autoUpdate = false;
  lightImperial('destroyer', model);
  lightDestroyer(model);
  applyAnisotropy(model, Math.min(16, renderer.capabilities.getMaxAnisotropy?.() || 16));
  const magField = model.getObjectByName('Primary hangar mag-con field') ?? null;

  const shadows = renderer.shadowMap;
  const original = { enabled: shadows.enabled, type: shadows.type };
  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: Math.min(4, renderer.capabilities.maxSamples ?? 0) });
  const composer = new EffectComposer(renderer, target);
  const pass = new RenderPass(scene, new T.PerspectiveCamera());
  const bloom = new HouseBloomPass(new T.Vector2(256, 256), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
  const output = new OutputPass();
  composer.addPass(pass);
  composer.addPass(bloom);
  composer.addPass(output);
  const dim = new T.Vector2(), centre = new T.Vector3();
  let w = 0, h = 0, drawnYaw = NaN, drawnPitch = NaN;
  let deckDirty = true;
  const lastCamPos = new T.Vector3(NaN, NaN, NaN);
  const lastCamQuat = new T.Quaternion(0, 0, 0, 1);
  let lastCamInit = false;
  const curCamPos = new T.Vector3();
  const curCamQuat = new T.Quaternion();

  const witness = new T.PerspectiveCamera(40, 1, 1, 90000);
  const seenFrom = new T.Vector3(), seenTo = new T.Vector3();
  let lastCamera = pass.camera;
  let pathTracerHandle = null;
  const self = {
    scene, hull, sun, model, magField,
    look: null,
    sync() {
      const { at, yaw, pitch } = watch.pose;
      hull.position.set(at[0], at[1], at[2]);
      hull.rotation.set(pitch, -yaw, 0);
      rig.position.copy(hull.position);
      hull.updateMatrixWorld(true);
      rig.updateMatrixWorld(true);
      if (!(Math.abs(yaw - drawnYaw) < SHADOW_TURN && Math.abs(pitch - drawnPitch) < SHADOW_TURN)) {
        drawnYaw = yaw;
        drawnPitch = pitch;
        sun.shadow.needsUpdate = true;
        deckDirty = true;
      }
      // (the map's box follows the hull every frame, so a map drawn a turn ago is still read where it was drawn)
      shadow.fit(model.localToWorld(centre.copy(bounds.at)), bounds.reach * model.matrixWorld.getMaxScaleOnAxis());
    },
    shade() { sun.shadow.needsUpdate = true; deckDirty = true; },
    async enablePathTracer(opts = {}) {
      const res = await createOptionalPathTracer(renderer, scene, lastCamera, opts);
      if (!res.available) return res;
      pathTracerHandle?.dispose();
      pathTracerHandle = res;
      await res.setScene();
      return res;
    },
    draw(camera) {
      shadows.enabled = true;
      shadows.type = T.PCFShadowMap;
      renderer.getDrawingBufferSize(dim);
      if (dim.x !== w || dim.y !== h) {
        w = dim.x;
        h = dim.y;
        composer.setPixelRatio(1);
        composer.setSize(w, h);
        deckDirty = true;
      }
      stars.material.uniforms.ratio.value = Math.max(1, h / 720);
      if (self.look) {
        witness.fov = self.look.fov ?? 40;
        witness.aspect = w / Math.max(1, h);
        witness.updateProjectionMatrix();
        witness.position.copy(hull.localToWorld(seenFrom.fromArray(self.look.at)));
        witness.up.set(0, 1, 0).applyQuaternion(hull.quaternion);
        witness.lookAt(hull.localToWorld(seenTo.fromArray(self.look.to)));
        witness.updateMatrixWorld(true);
        pass.camera = witness;
      } else pass.camera = camera;
      lastCamera = pass.camera;
      if (plate) {
        lastCamera.getWorldPosition(curCamPos);
        lastCamera.getWorldQuaternion(curCamQuat);
        const camMoved = !lastCamInit || curCamPos.distanceToSquared(lastCamPos) > 0.0625 || Math.abs(curCamQuat.angleTo(lastCamQuat)) > 0.002;
        if (deckDirty || camMoved) {
          deck.draw(plate, size);
          deckDirty = false;
          lastCamInit = true;
          lastCamPos.copy(curCamPos);
          lastCamQuat.copy(curCamQuat);
        }
      }
      if (pathTracerHandle?.pathTracer?.renderToCanvas && typeof pathTracerHandle.pathTracer.renderSample === 'function') {
        pathTracerHandle.pathTracer.renderSample();
        return;
      }
      composer.render();
    },
    dispose() {
      pathTracerHandle?.dispose();
      pathTracerHandle = null;
      Object.assign(shadows, original);
      deck.dispose();
      sun.shadow.dispose();
      picture.dispose();
      glow.dispose();
      stars.geometry.dispose();
      stars.material.dispose();
      bloom.dispose();
      output.dispose();
      composer.dispose();
      target.dispose();
    },
  };
  return self;
}
