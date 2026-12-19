// Rick's space cruiser, the classic one: you're Rick, at the wheel, and
// Morty rides beside you. Both seats use the same textured cruiser as the
// outside view. The passenger keeps the skin of their seated model.
// ./cruiserDeck.js fits the car to the moving hands (./cruiserHands.js)
// and instruments (./cruiserDetail.js). You're
// hovering over the street outside the Smiths' house at dusk
// (./cruiserStreet.js). Going: your right hand drops off the wheel for the
// portal gun (./cruiserGun.js) at your hip, raises it and fires, the
// portal opens in the air ahead, Morty panics, the gun goes back down and
// you floor it, the houses stream past, the swirl fills the glass, and the
// green flash; or, with the universe still being made, on through the
// portal into the flume, the far mouth rushing in for the flash once it's
// made (./cruiserFlume.js).
//
// The cruiser's floor is y = 0, its nose down −z; units are metres.

import * as THREE from 'three';
import { createMeshyCast } from '../../rickmorty/portal/meshyCast';
import { glowSprite, painted, rng, roundedBox, screen, tubeAlong } from '../kit';
import { clamp01, smooth } from '../timeline';
import { gltfLoader } from '../../../lib/three/gltf';
import { prefetchPortalAssets } from '../../../lib/three/portal/assets';
import { WHEEL } from './cruiserDetail';
import { cruiserDeck, fitDome, loadDeck } from './cruiserDeck';
import { GUN_GRIP, PORTAL_GUN_URL, loadPortalGun } from './cruiserGun';
import { onRim, riderArms } from './cruiserHands';
import { cruiserCrew, mateIds, seatMate } from './cruiserMate';
import { GOO_LIGHT, cruiserFlume, flumeAt, portalDisc } from './cruiserFlume';
import { STREET_FILES, cruiserStreet } from './cruiserStreet';

const INK = 0x1b1424;
const EYE = [-0.36, 1.42, 0.38];
const HOVER = 3.4; // how high over the street the cruiser hangs
const PORTAL_Z = -38; // where the portal opens, ahead

// Rick's, for your own arms
const COAT = 0xe6eaec;
const SHIRT = 0x9fd0e6;
const SKIN = 0xf0d6bf;
// Morty's, for your arms when he has the wheel
const TEE = 0xf4e45c;
const MORTY_SKIN = 0xf6c8a8;
// (where the gun's grip sits from the fist's is ./cruiserGun.js's GUN_GRIP;
// the left hand's place on the wheel, ./cruiserDetail.js's WHEEL.hold)

export function prefetch() {
  for (const f of ['/games/meshy/morty.glb', '/games/meshy/morty-sit.glb', '/games/meshy/morty-walk.glb', PORTAL_GUN_URL, ...STREET_FILES])
    fetch(f).catch(() => {});
  // (the portal’s fluid and the flume’s: lib/three/portal/’s atlases)
  prefetchPortalAssets();
}

// The ink line: each mesh's back faces drawn flat dark, pushed out along
// the normals in view space (so `width` is in metres whatever the scale),
// skinned meshes included.
function ink(root, width, { skip = () => false } = {}) {
  const mat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        #ifdef USE_SKINNING
          vec3 inkN = normalize(transformedNormal);
        #elif defined( USE_INSTANCING )
          vec3 inkN = normalize(normalMatrix * (mat3(instanceMatrix) * normal));
        #else
          vec3 inkN = normalize(normalMatrix * normal);
        #endif
        mvPosition.xyz += inkN * ${width.toFixed(4)} * max(1.0, -mvPosition.z * 0.35);
        gl_Position = projectionMatrix * mvPosition;
      }`,
    );
  };
  mat.customProgramCacheKey = () => `cockpit-ink-${width}`;
  const meshes = [];
  root.traverse((o) => {
    if (o.isMesh && !o.userData.ink && !skip(o)) meshes.push(o);
  });
  for (const o of meshes) {
    let h;
    if (o.isSkinnedMesh) {
      // (from its hull when it has one, the normals turned in: the turn a
      // skinned mesh's get on a back-side material sends its line out)
      h = new THREE.SkinnedMesh(o.userData.hull ?? o.geometry, mat);
      h.bind(o.skeleton, o.bindMatrix);
      h.bindMode = o.bindMode;
    } else if (o.isInstancedMesh) {
      // (a row of them: the line drawn round every one, in one draw too)
      h = new THREE.InstancedMesh(inkShape(o.geometry), mat, o.count);
      h.instanceMatrix = o.instanceMatrix;
    } else h = new THREE.Mesh(inkShape(o.geometry), mat);
    h.userData.ink = true;
    h.frustumCulled = false;
    h.renderOrder = o.renderOrder;
    // a child of its mesh, so it moves with it
    o.add(h);
  }
  return mat;
}

// The line round a hard-edged shape (a box's faces each have their own
// normals at its corners) would split open at the edges: it's drawn from a
// copy whose normals are averaged where points meet, so it stays whole.
const inked = new WeakMap();
function inkShape(geo) {
  if (inked.has(geo)) return inked.get(geo);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', geo.attributes.position);
  if (geo.index) g.setIndex(geo.index);
  const pos = geo.attributes.position;
  const key = (i) => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
  const sum = new Map();
  const nrm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const v = sum.get(k) ?? [0, 0, 0];
    if (nrm) {
      v[0] += nrm.getX(i);
      v[1] += nrm.getY(i);
      v[2] += nrm.getZ(i);
    }
    sum.set(k, v);
  }
  const out = new Float32Array(pos.count * 3);
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const v = sum.get(key(i));
    n.set(v[0], v[1], v[2]).normalize();
    out.set([n.x, n.y, n.z], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  inked.set(geo, g);
  return g;
}

// The show's light: flat colour and one soft step of shadow, no more.
let ramp = null;
function flatRamp() {
  if (ramp) return ramp;
  ramp = new THREE.DataTexture(new Uint8Array([196, 196, 196, 255, 255, 255, 255, 255]), 2, 1, THREE.RGBAFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  return ramp;
}
const cel = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: flatRamp(), ...extra });

// A Meshy character's texture as a cel: every texel snapped to the nearest
// of the show's colours for them (the darkest stay ink), so the soft paint
// and smudges a generated texture has come out as clean flat shapes.
function drawnSkin(map, palette) {
  const m = cel(0xffffff, { map });
  const pal = palette.map((c) => new THREE.Color(c));
  m.onBeforeCompile = (s) => {
    s.uniforms.uPal = { value: pal };
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform vec3 uPal[${pal.length}];\nvoid main() {`).replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        vec3 c = sqrt(max(diffuseColor.rgb, 0.0));
        vec3 best = uPal[0];
        float bd = 1e9;
        for (int i = 0; i < ${pal.length}; i++) {
          vec3 d = c - sqrt(uPal[i]);
          float e = dot(d, d);
          if (e < bd) { bd = e; best = uPal[i]; }
        }
        float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb = lum < 0.025 ? vec3(0.008, 0.005, 0.012) : best;
      }`,
    );
  };
  m.customProgramCacheKey = () => `drawn-skin-${palette.join('')}`;
  return m;
}

// Rick's portal gun drawn, for a file that doesn't load (./cruiserGun.js
// fits the model): a chunky grey-white body with a grip, a round glass
// bulb of green fluid on top, the emitter at the front with its green
// light, a dial on the side. Points along +z.
function portalGun(m) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(roundedBox(0.058, 0.05, 0.13, 0.014), m.gun);
  body.position.set(0, 0.03, 0.06);
  const grip = new THREE.Mesh(roundedBox(0.034, 0.075, 0.038, 0.01), m.gunDark);
  grip.position.set(0, -0.012, 0.012);
  grip.rotation.x = -0.25;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.04, 16), m.gunDark);
  neck.rotation.x = Math.PI / 2;
  neck.position.set(0, 0.03, 0.14);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 8, 20), m.gunDark);
  lip.position.set(0, 0.03, 0.161);
  const light = new THREE.Mesh(new THREE.CircleGeometry(0.014, 20), m.green);
  light.position.set(0, 0.03, 0.163);
  light.userData.noInk = true;
  const fluid = new THREE.Mesh(new THREE.SphereGeometry(0.02, 18, 12), m.green);
  fluid.position.set(0, 0.07, 0.07);
  fluid.userData.noInk = true;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.025, 18, 12), m.bulb);
  bulb.position.copy(fluid.position);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.012, 16), m.gunDark);
  cap.position.set(0, 0.055, 0.07);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.012, 16), m.gunDark);
  dial.rotation.z = Math.PI / 2;
  dial.position.set(-0.034, 0.035, 0.03);
  g.add(body, grip, neck, lip, light, cap, fluid, bulb, dial);
  g.userData.tip = light;
  return g;
}

// a model from a folder, or null
const loader = gltfLoader();
const loadModel = (url) => loader.loadAsync(url).then((g) => g.scene).catch(() => null);

export async function build({ rich, coarse, reduced = false, crew: who = null }) {
  const crew = cruiserCrew(who);
  const inside = new THREE.Group();
  const outside = new THREE.Group();
  const r = rng(13);
  const disposers = [];

  // the drawn portal gun's, for a file that doesn't load (your arms' are
  // added below, once it's known which car you sit in)
  const M = {
    gun: cel(0xdfe6e8),
    gunDark: cel(0x8d979e),
    green: new THREE.MeshBasicMaterial({ color: 0x9dff5a, toneMapped: false }),
    bulb: new THREE.MeshBasicMaterial({ color: 0xe6fff4, transparent: true, opacity: 0.28, depthWrite: false }),
  };
  Object.values(M)
    .flat()
    .forEach((m) => disposers.push(m));

  const ship = new THREE.Group();
  inside.add(ship);

  const basic = (o) => new THREE.MeshBasicMaterial(o);
  const Standard = THREE.MeshStandardMaterial;
  const kit = { painted, roundedBox, screen, tubeAlong, glowSprite };
  const cast = createMeshyCast();
  const [deck, gun] = await Promise.all([
    loadDeck(Standard),
    loadPortalGun({ Standard, fallback: () => portalGun(M) }),
    crew.mate && cast.load(null, mateIds(crew.mate), { clips: ['sit', 'walk'] }),
  ]);
  const { wheel, WHEEL_AT, COLUMN, scr, detail } = cruiserDeck({ ship, deck, cel, Standard, basic, ink, kit, EYE, rich, r, disposers });
  const skin = deck ? (map) => new Standard({ map, roughness: 0.62 }) : drawnSkin;
  const mate = crew.mate ? seatMate({ ship, cast, id: crew.mate, drawnSkin: skin, disposers }) : null;
  disposers.push({ dispose: () => cast.dispose() });

  // ── your arms, in the lab coat (./cruiserHands.js) ──
  // (lit as the car is: the show's colours in the model's light and shadow,
  // or flat in the drawn car; their folds and creases painted on them)
  const wear = (color, roughness) => (deck ? new Standard({ color, roughness, metalness: 0, vertexColors: true }) : cel(color, { vertexColors: true }));
  Object.assign(M, { coat: wear(COAT, 0.78), shirt: wear(SHIRT, 0.72), skin: wear(SKIN, 0.58), tee: wear(TEE, 0.8), mortySkin: wear(MORTY_SKIN, 0.58) });
  disposers.push(M.coat, M.shirt, M.skin, M.tee, M.mortySkin);
  const { arms, grip: closeOn, aim, pose } = riderArms({ ship, M, eye: EYE, who: crew.driver });
  // the gun: in the right hand, its grip in the fist (the barrel along the
  // knuckles, its top to the thumb); in its cradle on the dash in flight; or
  // at your hip, out of sight, while both hands are on the wheel (the
  // model's lifted in the cradle: it lies on its side, wider than the drawn)
  let gunAt = null;
  const holster = (at) => {
    if (at === gunAt) return;
    gunAt = at;
    (at === 'dock' ? detail.dock : arms.r.hand).add(gun);
    gun.visible = at !== 'hip';
    gun.scale.setScalar(1.25);
    gun.rotation.set(0, 0, at === 'dock' ? 0 : -Math.PI / 2);
    if (at === 'dock') gun.position.set(gun.userData.lift ?? 0, -0.0375, -0.075);
    else gun.position.copy(arms.r.hand.userData.grip).add(GUN_GRIP);
  };
  holster('hip');
  // the hands round the rim, at nine and three, sliding along it half as far
  // as the wheel turns (a hand that turned all the way with it would come
  // over the top, its forearm along the rim); the rim's middle there, along
  // it, and the way the back of the hand faces (./cruiserHands.js's onRim)
  const barAt = new THREE.Vector3();
  const barAlong = new THREE.Vector3();
  const barBack = new THREE.Vector3();
  const onWheel = (a, at, roll) => {
    onRim(wheel, at - wheel.rotation.z * 0.5, barAt, barAlong, barBack);
    closeOn(a, barAt, barAlong, barBack, roll);
  };
  onWheel(arms.l, WHEEL.hold, 0);
  // the gun hand's places: at the hip (below the view, where the gun waits),
  // and up and aimed at the street ahead
  const HIP = { w: new THREE.Vector3(-0.02, 0.74, 0.1), dir: new THREE.Vector3(0.1, -0.5, -1).normalize() };
  const AIM = { w: new THREE.Vector3(-0.08, 1.16, -0.1), dir: new THREE.Vector3(0.02, 0.05, -1).normalize() };
  // The right hand's launch, pose to pose (ms): off the wheel and down for
  // the gun at the hip, up and aimed, fired (its kick at `fire`), held while
  // the portal opens, down again, and onto the throttle to floor it.
  const RIGHT = { take: 150, up: 320, fire: 330, lower: 860, stow: 1060, lever: 1380 };
  // a pose taken of the right arm, and two of them blended (the wrist
  // between, the hand's turn between, the elbow's way between)
  const shape = () => ({ w: new THREE.Vector3(), q: new THREE.Quaternion(), pole: new THREE.Vector3() });
  const take = (a, s) => (s.w.copy(a.hand.position), s.q.copy(a.hand.quaternion), s.pole.copy(a.pole), s);
  const from = shape();
  const to = shape();
  const blendW = new THREE.Vector3();
  const blend = (a, k) => {
    a.hand.quaternion.slerpQuaternions(from.q, to.q, k);
    a.pole.lerpVectors(from.pole, to.pole, k).normalize();
    pose(a, blendW.lerpVectors(from.w, to.w, k));
  };
  const rw = new THREE.Vector3();
  const rd = new THREE.Vector3();
  const tipAt = new THREE.Vector3();
  const sense = { throttle: 0, boost: 0, turn: 0, climb: 0, roll: 0, reduced };
  let squeeze = 0;

  // the dome: a bubble of glass, faintly cyan, white where it turns away
  const domeMat = new THREE.MeshBasicMaterial({ color: 0xc8f4f4, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  domeMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'varying vec3 vV;\nvarying vec3 vN;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvV = -mvPosition.xyz;\nvN = normalize(normalMatrix * normal);');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vV;\nvarying vec3 vN;\nvoid main() {').replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
      diffuseColor.a = 0.05 + f * f * 0.5;`,
    );
  };
  domeMat.customProgramCacheKey = () => 'cruiser-dome';
  disposers.push(domeMat);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.0, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
  fitDome(dome, deck);
  dome.renderOrder = 10;
  ship.add(dome);
  // two highlights painted on the glass, as the show does
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide });
  disposers.push(shine);
  for (const [a, w] of [[0.9, 0.05]]) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(1.003, 32, 4, Math.PI * 1.55 + a * 0.3, 0.6, 0.55 + w, 0.035), shine);
    s.scale.copy(dome.scale);
    s.position.copy(dome.position);
    s.renderOrder = 11;
    ship.add(s);
  }

  // ink round everything but the glass and the screen; your arms on a finer
  // line of their own, drawn out round them (./cruiserHands.js's hull)
  const inkMat = ink(ship, deck ? 0.004 : 0.0105, { skip: (o) => o.userData.noInk || o.userData.fine || o.userData.riderArm || (deck && o.isSkinnedMesh) || o === dome || o.material === shine || o === scr.mesh || o.material === M.bulb });
  const armInk = ink(ship, deck ? 0.0025 : 0.0045, { skip: (o) => !o.userData.riderArm });
  disposers.push(inkMat, armInk);

  // ── light: dusk ──
  // (near-white, so the lab coat reads white; the dusk is outside)
  const hemi = new THREE.HemisphereLight(0xf2f2ff, 0x6a6478, 1.9);
  const sun = new THREE.DirectionalLight(0xffe6cc, 1.6);
  sun.position.set(1.5, 2.5, 4);
  // Rick's phosphor scope lights the adjacent knobs and lip of the dash.
  // The dome still admits the sky, while the footwell stays out of reach.
  const scopeGlow = new THREE.PointLight(deck ? 0x62e0c4 : 0x94f38b, deck ? 0.055 : 0.14, 0.68, 2);
  scopeGlow.position.copy(scr.mesh.position);
  scopeGlow.position.y += 0.08;
  scopeGlow.position.z += 0.11;
  // the portal's light: its own, from where it hangs ahead, and what of it
  // comes back up off the hood and the dash onto your arms and faces
  const green = new THREE.PointLight(GOO_LIGHT.lime, 0, 30, 1.2);
  green.position.set(0, 1.4, -4);
  const bounce = new THREE.PointLight(GOO_LIGHT.lime, 0, 2.4, 2);
  bounce.position.set(0, 1.02, -0.62);
  inside.add(hemi, sun, scopeGlow, green, bounce);
  const DUSK = { hemi: hemi.intensity, sun: sun.intensity };

  // ── outside: the street at dusk (./cruiserStreet.js), and the flume past the portal (./cruiserFlume.js) ──
  const { street, show: showStreet } = await cruiserStreet({ outside, cel, ramp: flatRamp(), ink, loadModel, glowSprite, rich, coarse, r, disposers, hover: HOVER });
  // the portal, and the shot that opens it
  const portal = portalDisc();
  portal.mesh.position.set(0, 1.4, PORTAL_Z);
  portal.mesh.visible = false;
  outside.add(portal.mesh);
  disposers.push(portal);
  const flume = cruiserFlume({ y: 1.4 });
  outside.add(flume.group);
  disposers.push(flume);
  const dive = { in: 0, cut: null };
  const shot = glowSprite('#9dff6e', 0.9, 1);
  shot.visible = false;
  outside.add(shot);
  const shotFrom = new THREE.Vector3();
  // the gun's flash as it fires
  const muzzle = glowSprite('#b8ff7a', 0.22, 0);
  gun.userData.tip.add(muzzle);

  return {
    inside,
    outside,
    // the cabin rig's handles (cockpit/rigLights.js's bindRig): the flight turns and colours these
    rig: { key: sun, hemi, practicals: [scopeGlow] },
    eye: EYE,
    rest: [-0.06, -0.24],
    restShare: 1, // (in flight too, all of the look down: the wheel and your hands above the HUD's middle)
    range: [1.5, 0.5],
    hfov: 90,
    vmin: 56,
    vmax: 98,
    envIntensity: deck ? 0.48 : 0.15,
    flash: '#b4f36c',
    glance: -0.8, // over at Morty
    rumble: 0.6,
    triggers: [wheel],
    launch() {},
    update(dt, t, { launching, t: lt, plan, throttle, fly = null, cruise = null, cruised = false }) {
      scr.tick(t);
      // beside you: sat up, glancing over, hands on the knees; arms up as you go
      mate?.update(t, { launching, lt, fly, dt, reduced });
      // flown from the seat (the map's `fly`): the wheel over with the turn
      // and the roll and back along its column as the nose comes up, the
      // throttle forward with the speed and past its stop with the boost
      // (in the launch, the throttle alone, your hand on the gun)
      if (fly) Object.assign(sense, fly);
      else Object.assign(sense, { throttle: launching ? throttle : 0, boost: 0, turn: 0, climb: 0, roll: 0 });
      detail.update(t, sense);
      wheel.rotation.z = -Math.min(1, Math.max(-1, sense.turn * 0.7 + sense.roll * 0.6)) * 0.6;
      wheel.position.copy(WHEEL_AT).addScaledVector(COLUMN, sense.climb * 0.03);
      // your hands on them: a slow settle of each grip round its bar and a
      // tighter one on the boost (both still with reduced motion)
      const settle = reduced ? 0 : Math.sin(t * 0.9) * 0.025 + Math.sin(t * 2.3 + 1) * 0.01;
      squeeze += ((reduced ? 0 : sense.boost) - squeeze) * Math.min(1, dt * 6);
      onWheel(arms.l, WHEEL.hold, settle - squeeze * 0.1);
      // the right: on the throttle in flight; in the launch, off the wheel
      // for the gun, the shot, and onto the throttle; else on the wheel at three
      const L = launching ? lt : -1;
      holster(fly ? 'dock' : L > RIGHT.take && L < RIGHT.stow ? 'hand' : 'hip');
      const kick = launching ? Math.max(0, 1 - Math.abs(lt - RIGHT.fire) / 160) * (lt > RIGHT.fire - 30 ? 1 : 0) : 0;
      const place = (kind, s) => {
        if (kind === 'wheel') onWheel(arms.r, Math.PI - WHEEL.hold, -settle * 0.6);
        else if (kind === 'lever') {
          detail.lever.handle(barAt, barAlong, barBack);
          closeOn(arms.r, barAt, barAlong, barBack, squeeze * 0.14 - settle * 0.6);
        } else if (kind === 'hip') aim(arms.r, HIP.w, HIP.dir);
        else {
          rw.copy(AIM.w);
          rw.z += kick * 0.035;
          rd.copy(AIM.dir);
          rd.y += kick * 0.25;
          aim(arms.r, rw, rd.normalize());
        }
        return s && take(arms.r, s);
      };
      const step = (a, b, t0, t1) => {
        place(a, from);
        place(b, to);
        blend(arms.r, smooth((L - t0) / (t1 - t0)));
      };
      if (fly || L >= RIGHT.lever) place('lever');
      else if (L < 0) place('wheel');
      else if (L < RIGHT.take) step('wheel', 'hip', 0, RIGHT.take);
      else if (L < RIGHT.up) step('hip', 'aim', RIGHT.take, RIGHT.up);
      else if (L < RIGHT.lower) place('aim');
      else if (L < RIGHT.stow) step('aim', 'hip', RIGHT.lower, RIGHT.stow);
      else step('hip', 'lever', RIGHT.stow, RIGHT.lever);
      muzzle.material.opacity = launching ? Math.max(0, 1 - Math.abs(lt - 330) / 120) : 0;
      muzzle.scale.setScalar(0.12 + 0.25 * muzzle.material.opacity);
      if (!launching || lt < 300) {
        gun.userData.tip.getWorldPosition(tipAt);
        shotFrom.copy(tipAt);
      }
      // the shot, then the portal opening
      const fired = launching ? clamp01((lt - 300) / 420) : 0;
      shot.visible = launching && lt > 300 && lt < 760;
      if (shot.visible) shot.position.lerpVectors(shotFrom, portal.mesh.position, smooth(fired));
      const open = launching ? smooth((lt - 700) / 650) : 0;
      portal.mesh.visible = open > 0.001;
      // (the face’s time and opening, and its drops moved on with them)
      portal.update(t, open);
      const R = 5.2;
      portal.mesh.scale.set(R, R * 1.25, R);
      // floor it: the street comes at you, the portal with it; and in a
      // cruise on through it into the flume, its far mouth rushing in for the flash
      const d = flumeAt(dive, { launching, lt, plan, cruise, cruised });
      let travel = 0;
      if (launching && d.at > plan.spool) travel = -PORTAL_Z * Math.pow(clamp01((d.at - plan.spool) / (plan.peak - plan.spool)), 2.2);
      showStreet(!d.through);
      flume.update(t, d);
      if (d.through) portal.mesh.visible = false;
      street.position.z = travel;
      // hovering: a slow bob, settling as you go
      street.position.y = -HOVER + Math.sin(t * 1.3) * 0.07 * (1 - throttle) + Math.sin(t * 0.7) * 0.03;
      portal.mesh.position.z = PORTAL_Z + travel;
      // the goo's light on you: the portal's as it comes, the flume's all round
      // (flickering as the rings go by), the far mouth's as it comes
      // (lime as it opens, to the chartreuse of its heart as it fills the glass; the dusk giving way to it,
      // the canopy taking its colour; in flight the cabin's lights are the rig's, and left to it)
      const glow = d.through ? 1 : launching ? open * (0.3 + 0.7 * throttle) : 0;
      const beat = d.through && !reduced ? Math.sin(t * 11) : 0;
      green.color.lerpColors(GOO_LIGHT.lime, GOO_LIGHT.crest, d.through ? 0.55 + 0.45 * d.exit : glow * glow);
      green.intensity = d.through ? 16 + 10 * d.exit * d.exit + beat * 2.5 : 30 * glow;
      green.position.z = d.through ? -3 : Math.min(-1.5, PORTAL_Z + travel);
      bounce.color.copy(green.color);
      bounce.intensity = d.through ? 0.42 + 0.3 * d.exit * d.exit + beat * 0.05 : 0.5 * glow;
      if (!fly) {
        hemi.intensity = DUSK.hemi * (1 - 0.5 * glow);
        sun.intensity = DUSK.sun * (1 - 0.65 * glow);
      }
      domeMat.color.lerpColors(GOO_LIGHT.glass, GOO_LIGHT.lit, glow * 0.8);
      shine.color.lerpColors(GOO_LIGHT.white, GOO_LIGHT.lit, glow);
      shine.opacity = 0.14 + 0.12 * glow;
    },
    resize(w, h) {
      flume.resize(h);
    },
    dispose() {
      for (const d of disposers) d.dispose?.();
    },
  };
}
