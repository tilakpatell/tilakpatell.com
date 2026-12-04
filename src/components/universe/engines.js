// Every ship's engines alight with its throttle: the hero ship's, the
// traffic's and the hunters', as one draw. Each engine is a small glow
// across the mouth of its nozzle, its colour the ship's own, a
// paler core, flickering a little, and never smaller on the screen than
// three pixels (so a fighter far off still glints as it turns away).
//
// And behind each, its exhaust: a flame out of the nozzle along the ship's
// own stern, a body of light looked through and not a skin (flameFrag): a
// soft sheath in its colour, no wider than the nozzle, cooling as it's drawn
// out to a point and shivering, a white-hot heart a third as wide, and the
// diamonds a hard jet stands in itself; a few nozzles long idling and most of
// a ship's length at full throttle, longer boosting (flameLength). Every
// flame on the map is one more draw, the ship you fly's and its boosters'
// among them (`flame: false` for none; a handle's `power` for a booster that
// only burns as you boost).
//
// The engines sit under the ship (ENGINE_CAP): no glow brighter at its
// hottest than 0.8, below a lit hull's 1 and the bloom's threshold, so the
// ship is the brightest thing in its own picture and not its exhaust; and
// the hero's plumes (trail.js, capped by capPlume) never longer than 0.6 of
// the ship. The boost adds size and length, never brightness. One thing is
// over it: the flame's heart (FLAME_HEART), a third of a nozzle wide.
//
// HERO_ENGINES: { [kind]: [{ at: [x, y, z], r, colour }] }: the ships you
//   fly, in BUILT units inside their pivot (from where their plumes leave)
// ENGINES: { [kind]: [{ at, r, colour, box }] }: the traffic's and the
//   hunters', as shares of its model's box (`box`), nose +z, the radius a
//   share of its smaller side. A kind not listed has its engines guessed
//   (guessEngines); one listed empty has none
// enginesFor(kind, size) → that kind's engines in its model's own units
// guessEngines(size) → one engine in the middle of the stern face of a box
//   `size` ({ x, y, z }) whose nose is +z
// glowSize(throttle, boost, min, r) → an engine's half-size, pure:
//   max(min, r × (0.6 + 0.9 × throttle + 1.2 × boost))
// ENGINE_CAP: { length, luminance }: a plume's longest, as a share of the
//   ship's length, and an engine's brightest (linear luminance)
// plumeLength(throttle, boost, length) → how long the hero's plume is, in
//   the units of `length` (the ship's): a share of the cap, all of it boosting
// capPlume(look) → a trail.js look whose length at the boost's full stretch
//   (MAX_STRETCH) is the cap, with { cap: { length, peak } } for the trail
// enginePeak([r, g, b]) → an engine's luminance at its centre, glow and core
// flameLength(throttle, boost) → an uncapped flame's length in nozzle radii
// FLAME_HEART: how hot a flame's heart is
// createEngines({ parent, max, steps }) → { add(kind, object, { size, list, aft, flame }) →
//   handle, set(handle, { throttle, boost, power, colour, list }), remove(handle), update(t,
//   camera, viewport), count, dispose }: `object` is what the engines ride
//   on (their places are in its space), `parent` where the one mesh is drawn;
//   `aft` which way its exhaust goes in that space ([0, 0, −1]: a model's nose
//   is +z), `flame: false` for none; `flames` is the exhausts' mesh

import * as THREE from 'three';
import { FALCON_ENGINES, XWING_ENGINES } from './hulls';
import { ENGINES as PLUMES } from './shipModels';
import { LENGTH } from './scale';

export const ENGINE_CAP = { length: 0.6, luminance: 0.8 };
// how far the scene stretches a plume at the boost's full (scene.js's
// updatePlumes: 1 + 1.3 × the streak)
export const MAX_STRETCH = 2.3;

export function plumeLength(throttle, boost, length = LENGTH) {
  if (throttle <= 0) return 0;
  const b = Math.max(0, Math.min(1, boost));
  return (ENGINE_CAP.length * length * (1 + (MAX_STRETCH - 1) * b)) / MAX_STRETCH;
}

export function capPlume(look, length = LENGTH) {
  const cap = ENGINE_CAP.length * length;
  return { ...look, length: Math.min(look.length, cap / MAX_STRETCH), cap: { length: cap, peak: ENGINE_CAP.luminance } };
}

// the glow's core, as a share of its colour's brightest channel (FRAG below)
const CORE = 0.6;
export const enginePeak = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b + CORE * Math.max(r, g, b);

const at = (list, r, colour, box = false) => list.map((p) => ({ at: [...p], r, colour, box }));

// (a ring of exhausts round the back of a saucer's rim)
const ring = (n, radius, z, r, colour, box = false) => Array.from({ length: n }, (_, i) => ({ at: [Math.cos(((i + 0.5) / n) * Math.PI - Math.PI) * radius, 0, z], r, colour, box }));

export const HERO_ENGINES = {
  // Three sections of the Falcon’s broad, shallow sublight band (hulls.js).
  falcon: at(FALCON_ENGINES, 0.033, '#8fd0ff').map((e) => ({ ...e, heightRatio: 0.005 / e.r })),
  xwing: at(XWING_ENGINES, 0.012, '#ffb0c8'),
  rv: at(PLUMES.rv, 0.0095, '#ffb060'),
  cruiser: at([[0, 0, 0.162]], 0.03, '#7dff9a'),
};

// The flight models are centred, scaled and turned at mount (shipModelsCore).
// These mouths are measured in the fitted pivot. The GLBs have no nozzle sockets.
export const MOUNTED_ENGINES = {
  xwing: at([-1, 1].flatMap((sy) => [-1, 1].map((sx) => [sx * 0.04359, sy * 0.02523, 0.18])), 0.0085, '#ffb0c8'),
  falcon: HERO_ENGINES.falcon.map((e) => {
    const centre = e.at[0] === 0;
    return { ...e, at: [e.at[0], -0.0031, centre ? 0.132 : 0.123], heightRatio: (centre ? 0.00545 : 0.004) / e.r };
  }),
};

export const ENGINES = {
  // by hand where its engines aren't one in the middle of its stern, or its
  // glow isn't the guess's
  xwing: at([[-0.13, 0.12, -0.45], [0.13, 0.12, -0.45], [-0.13, -0.12, -0.45], [0.13, -0.12, -0.45]], 0.1, '#ffb0c8', true),
  tie: at([[0, 0, -0.3]], 0.25, '#ff8a6a', true),
  interceptor: at([[0, 0, -0.3]], 0.22, '#ff8a6a', true),
  tiebomber: at([[-0.22, 0, -0.45], [0.22, 0, -0.45]], 0.18, '#ff8a6a', true),
  awing: at([[-0.3, 0, -0.5], [0.3, 0, -0.5]], 0.16, '#9fd8ff', true),
  ywing: at([[-0.35, 0, -0.5], [0.35, 0, -0.5]], 0.14, '#ff9a6a', true),
  slave1: at([[-0.2, -0.3, -0.5], [0.2, -0.3, -0.5]], 0.14, '#ffb36a', true),
  corvette: at([[-0.25, 0, -0.5], [0.25, 0, -0.5], [0, 0.3, -0.5], [0, -0.3, -0.5]], 0.12, '#ff7f6a', true),
  // (the model's three great bells, low on its stern: a quarter of its height under its middle)
  destroyer: at([[-0.2, -0.25, -0.5], [0.2, -0.25, -0.5], [0, -0.25, -0.5]], 0.1, '#9fd8ff', true),
  // (Rick's saucer, glbFleet.js: its two cans, rickmorty/cruiser3dCore.js's CANS)
  councilship: at([[-0.322, 0.09, -0.48], [0.322, 0.09, -0.48]], 0.1, '#7dff9a', true),
  saucer: ring(4, 0.45, -0.3, 0.1, '#7dff9a', true),
  federation: ring(3, 0.35, -0.48, 0.1, '#7dff9a', true),
  // no jets: a balloon goes by the wind, a Meeseeks floats
  balloon: [],
  meeseeks: [],
  birdperson: [],
};

// the colour of a guessed engine: the side's own light
const GUESS = '#ffc080';

export function guessEngines(size) {
  const s = size ?? { x: 1, y: 1, z: 1 };
  return [{ at: [0, 0, -s.z / 2], r: 0.18 * Math.min(s.x, s.y), colour: GUESS }];
}

export function enginesFor(kind, size = null) {
  const list = ENGINES[kind];
  if (!list) return guessEngines(size);
  const s = size ?? { x: 1, y: 1, z: 1 };
  return list.map((e) => (e.box ? { at: [e.at[0] * s.x, e.at[1] * s.y, e.at[2] * s.z], r: e.r * Math.min(s.x, s.y), colour: e.colour } : e));
}

// how bright an engine burns, 0.35 idle to 1 at full throttle and 1.5 boosting
export const burn = (throttle, boost) => 0.35 + 0.65 * throttle + 0.5 * boost;

export function glowSize(throttle, boost, min = 0.004, r = 1) {
  return Math.max(min, r * (0.6 + 0.9 * throttle + 1.2 * boost));
}

// a flame's length in its nozzle's radii: a pilot light idling, a jet at
// full throttle, an afterburner boosting
export const flameLength = (throttle, boost) => 2.2 + 6.5 * Math.max(0, Math.min(1, throttle)) + 7 * Math.max(0, Math.min(1, boost));
const MAX_FLAME = flameLength(1, 1);

// The flame's heart, alone, is hotter than the cap: a third of a nozzle wide,
// over the bloom's threshold, so a jet has a white-hot middle and glows as one
// (the owner's later word: an exhaust has to look like an exhaust). Its
// sheath, and the wide glow round the nozzle, stay under ENGINE_CAP.
export const FLAME_HEART = 2.1;

// The room a flame is drawn in, in its own units: a nozzle's radius across
// (x, y) and its whole length along z, 0 at the nozzle and 1 at its tip. The
// flame is the light in that room, not a skin round it: the shader looks
// through the room along each pixel's line of sight and adds up what's there
// (flameFrag), so it's a jet from the side, a bright mouth from dead astern
// and right from anywhere between.
const ROOM = 1.5; // half the room's width, in nozzle radii
const ROOM_BACK = -0.06;
function flameGeometry() {
  return new THREE.BoxGeometry(ROOM * 2, ROOM * 2, 1 - ROOM_BACK).translate(0, 0, (1 + ROOM_BACK) / 2);
}

const FLAME_VERT = /* glsl */ `
varying vec3 vColour;
varying vec3 vAt;
varying vec3 vEye;
varying float vLong;
varying float vHeight;
varying float vSeed;
varying float vVisibility;
void main() {
  vColour = instanceColor;
  mat4 mv = modelViewMatrix * instanceMatrix;
  vAt = position;
  // (the eye in the flame's own room: one inverse a corner, eight corners a flame)
  vEye = inverse(mv)[3].xyz;
  // The dimensions of the jet in units of its nozzle's half-width.
  float radius = max(length(mv[0].xyz), 1e-6);
  vLong = length(mv[2].xyz) / radius;
  vHeight = length(mv[1].xyz) / radius;
  // Fade as the camera approaches the room. Once the eye is inside, the
  // front faces disappear, so the flame has already faded to zero.
  vec3 nearWall = vec3(-${ROOM.toFixed(2)}, -${ROOM.toFixed(2)}, ${ROOM_BACK.toFixed(2)});
  vec3 farWall = vec3(${ROOM.toFixed(2)}, ${ROOM.toFixed(2)}, 1.0);
  vec3 clearance = max(max(nearWall - vEye, vEye - farWall), 0.0);
  vVisibility = smoothstep(0.25, 1.25, length(clearance * vec3(1.0, vHeight, vLong)));
  vSeed = float(gl_InstanceID) * 1.618;
  gl_Position = projectionMatrix * mv * vec4(position, 1.0);
}`;

const flameFrag = (steps) => /* glsl */ `
uniform float uTime;
varying vec3 vColour;
varying vec3 vAt;
varying vec3 vEye;
varying float vLong;
varying float vHeight;
varying float vSeed;
varying float vVisibility;

// the light at a point of the room: (its sheath, its heart, the sheath's new fire)
vec3 flame(vec3 p) {
  float z = p.z;
  if (z < 0.0 || z > 1.0) return vec3(0.0);
  float zr = z * vLong; // nozzle radii from the nozzle
  // its edge: a little wider just out of the nozzle, then drawn out to a
  // point, shivering as it goes
  float shiver = 1.0 + 0.06 * sin(zr * 2.3 - uTime * 31.0 + vSeed) + 0.045 * sin(zr * 5.1 - uTime * 47.0 + vSeed * 2.0);
  float edge = (0.8 + 0.15 * sin(min(1.0, z * 3.0) * 3.14159)) * pow(1.0 - z, 0.65) * shiver;
  float q = length(p.xy) / max(edge, 1e-3);
  // (soft all the way out: fire has no skin)
  float sheath = exp(-q * q * 2.2) * pow(1.0 - z, 0.6);
  // the heart: a third as wide, burnt out before the flame is
  float heart = exp(-q * q * 10.0) * pow(max(0.0, 1.0 - z * 1.3), 1.3);
  // the diamonds a hard-driven jet stands in itself: one every 2.4 nozzle
  // radii, each fainter than the last, none in a pilot light
  float beat = pow(0.5 + 0.5 * cos(6.2832 * (zr - 1.3) / 2.4), 6.0) * exp(-zr / 6.0) * smoothstep(3.0, 6.0, vLong);
  // (and none past the flame's own end: the last of them isn't a spark left behind it)
  heart += exp(-q * q * 4.5) * beat * 0.9 * (1.0 - smoothstep(0.5, 0.95, z));
  // (and how much of the sheath is fresh out of the nozzle, for its colour)
  return vec3(sheath, heart, sheath * (1.0 - z) * (1.0 - z));
}

void main() {
  if (vVisibility <= 0.0) discard;
  vec3 rd = normalize(vAt - vEye);
  // The visible front face is the ray's entry point. March from it in
  // nozzle space to keep the samples stable even far out in the map.
  vec3 wall = mix(vec3(-${ROOM.toFixed(2)}, -${ROOM.toFixed(2)}, ${ROOM_BACK.toFixed(2)}), vec3(${ROOM.toFixed(2)}, ${ROOM.toFixed(2)}, 1.0), step(vec3(0.0), rd));
  vec3 toExit = abs(wall - vAt) / max(abs(rd), vec3(1e-9));
  // A ray parallel to a wall can only leave through one of the other walls.
  toExit = mix(vec3(1e9), toExit, greaterThanEqual(abs(rd), vec3(1e-8)));
  float dt = min(toExit.x, min(toExit.y, toExit.z)) / ${steps.toFixed(1)};
  // (each pixel starts a different way into its first step: steps a few samples wide never show as bands)
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 p = vAt + rd * dt * jitter;
  vec3 lit = vec3(0.0);
  for (int i = 0; i < ${steps}; i++) {
    lit += flame(p);
    p += rd * dt;
  }
  // (a step's length in nozzle radii: the room is its flame's length deep)
  vec3 stride = rd * dt;
  lit *= length(stride * vec3(1.0, vHeight, vLong));
  // light through fire: thin at its skin, full through its middle, and no
  // more than full however far down it the look is
  float body = 1.0 - exp(-lit.x * 2.0);
  float hot = 1.0 - exp(-lit.y * 2.2);
  float level = max(vColour.r, max(vColour.g, vColour.b));
  vec3 tint = vColour / max(level, 1e-4);
  // (fire cools as it goes: its own colour out of the nozzle, deeper and dimmer down its tail)
  vec3 flameColour = vColour * mix(tint * 0.7, vec3(1.0), clamp(lit.z / max(lit.x, 1e-4) * 1.6, 0.0, 1.0));
  // (the heart goes with how hard it burns: none to speak of idling)
  vec3 heart = mix(tint, vec3(1.0), 0.72) * hot * ${FLAME_HEART.toFixed(2)} * smoothstep(0.08, 0.6, level);
  gl_FragColor = vec4((flameColour * body + heart) * vVisibility, 1.0);
}`;

// (three declares instanceMatrix and instanceColor for an instanced mesh's shader)
const VERT = /* glsl */ `
uniform float uTime;
uniform float uMinPx; // the least half-size on the screen, in the drawing's pixels
uniform float uHalfH; // half the drawing's height, in its pixels
varying vec2 vUv;
varying vec3 vColour;
varying float vFlick;
void main() {
  vUv = position.xy;
  vColour = instanceColor;
  // where the engine is, and its half-size (the matrix's scale)
  mat4 nozzle = modelViewMatrix * instanceMatrix;
  vec4 mv = nozzle[3];
  float size = length(nozzle[0].xyz);
  // three pixels at least: what that size is on the screen, raised to it
  float px = size * projectionMatrix[1][1] * uHalfH / max(-mv.z, 1e-4);
  float floorScale = max(1.0, uMinPx / max(px, 1e-6));
  // a flicker of its own (gl_InstanceID: no attribute for it)
  float id = float(gl_InstanceID);
  vFlick = 0.88 + 0.12 * sin(uTime * 23.0 + id * 7.31) * sin(uTime * 9.7 + id * 3.17);
  // Project the aperture in its own plane: edge-on the glow narrows and
  // a banking ship carries the long axis of a slot nozzle with it.
  mv.xyz += (nozzle[0].xyz * position.x + nozzle[1].xyz * position.y) * floorScale;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vColour;
varying float vFlick;
void main() {
  float d = dot(vUv, vUv);
  if (d > 1.0) discard;
  // a soft glow in its colour and a paler core, held under the bloom's
  // threshold (its colour carries how hard it's burning, capped: dim at idle)
  float level = max(vColour.r, max(vColour.g, vColour.b));
  float glow = pow(1.0 - d, 2.2);
  float core = exp(-d * 18.0) * ${CORE.toFixed(2)} * level;
  gl_FragColor = vec4((vColour * glow + vec3(core)) * vFlick, 1.0);
}`;

const AFT = [0, 0, -1]; // (a model's nose is +z: glbFleet.js)
const AHEAD = new THREE.Vector3(0, 0, 1); // the flame's own axis

// (`steps`: how many samples the look through a flame takes; fewer on a phone)
export function createEngines({ parent, max = 256, steps = 12 } = {}) {
  const geo = new THREE.PlaneGeometry(2, 2);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uTime: { value: 0 }, uMinPx: { value: 1.5 }, uHalfH: { value: 360 } },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.count = 0;
  mesh.frustumCulled = false; // (its instances are anywhere: the matrices place them)
  mesh.renderOrder = 4;
  mesh.name = 'engines';
  mesh.setColorAt(0, new THREE.Color());
  parent?.add(mesh);
  // the exhausts, one draw for every flame
  const flameGeo = flameGeometry();
  // (the room's near walls are what's drawn, so a hull in front of a flame hides it and the
  // engine a flame comes out of doesn't: its far wall is inside the nozzle, behind the engine's own face)
  const flameMat = new THREE.ShaderMaterial({ vertexShader: FLAME_VERT, fragmentShader: flameFrag(Math.max(4, Math.round(steps))), uniforms: { uTime: mat.uniforms.uTime }, side: THREE.FrontSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const flames = new THREE.InstancedMesh(flameGeo, flameMat, max);
  flames.count = 0;
  flames.frustumCulled = false;
  flames.renderOrder = 4;
  flames.name = 'exhausts';
  flames.setColorAt(0, new THREE.Color());
  parent?.add(flames);
  const live = new Set();
  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const col = new THREE.Color();
  const inv = new THREE.Matrix4();
  const relative = new THREE.Matrix4();
  const rotation = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  return {
    mesh,
    flames,
    add(kind, object, { list = null, size = null, aft = AFT, flame = true } = {}) {
      // (`long`: the ship's own length in its units, for the cap on its flames)
      const aim = new THREE.Quaternion().setFromUnitVectors(AHEAD, new THREE.Vector3(...aft).normalize());
      const h = { kind, object, list: list ?? enginesFor(kind, size), throttle: 0.4, boost: 0, power: 1, colour: null, aim, flame, long: size?.z ?? 1 };
      live.add(h);
      return h;
    },
    // (`power`: all of it, 0 to 1: a booster that only burns as you boost is out till then)
    set(h, { throttle = h?.throttle, boost = h?.boost, power = h?.power, colour = h?.colour, list = h?.list } = {}) {
      if (!h) return;
      h.throttle = Math.max(0, Math.min(1, throttle));
      h.boost = Math.max(0, Math.min(1, boost));
      h.power = Math.max(0, Math.min(1, power));
      h.colour = colour;
      h.list = list;
    },
    remove(h) {
      live.delete(h);
    },
    get count() {
      return mesh.count;
    },
    // each frame, after everything has moved: `viewport`, the drawing's
    // height in its own pixels (for the three-pixel floor)
    update(t, camera, viewport = 720) {
      mat.uniforms.uTime.value = t;
      mat.uniforms.uHalfH.value = viewport / 2;
      mesh.updateWorldMatrix(true, false);
      inv.copy(mesh.matrixWorld).invert();
      let n = 0;
      let nf = 0;
      for (const h of live) {
        const o = h.object;
        if (!o.parent || !o.visible || !h.list.length || h.power < 0.01) continue;
        // (anywhere up the tree hidden: none of it)
        let shown = true;
        for (let a = o.parent; a && shown; a = a.parent) shown = a.visible;
        if (!shown) continue;
        o.updateWorldMatrix(true, false);
        // Work entirely in the batch’s space. The ship’s rotation carries
        // the nozzle’s roll as well as its axis. Its width stays constant
        // when a jumping ship is stretched along its length.
        relative.multiplyMatrices(inv, o.matrixWorld);
        const s = sc.setFromMatrixColumn(relative, 0).length();
        turn.setFromRotationMatrix(rotation.extractRotation(relative)).multiply(h.aim);
        const stretch = flameLength(h.throttle, h.boost) / MAX_FLAME;
        const most = ENGINE_CAP.length * h.long * s; // (no flame longer than the cap's share of its ship)
        for (const e of h.list) {
          if (n >= max) break;
          p.fromArray(e.at).applyMatrix4(relative);
          const height = e.heightRatio ?? 1;
          const half = glowSize(h.throttle, h.boost, 0.004, e.r) * s;
          m4.compose(p, turn, sc.set(half, half * height, half));
          mesh.setMatrixAt(n, m4);
          // (how hard it burns: a third at idle, all of it at full throttle, more boosting)
          col.set(h.colour ?? e.colour).multiplyScalar(burn(h.throttle, h.boost));
          // (no brighter than the cap, however hard it burns; and only as much of that as it's lit)
          col.multiplyScalar(Math.min(1, ENGINE_CAP.luminance / Math.max(1e-6, enginePeak([col.r, col.g, col.b]))) * h.power);
          mesh.setColorAt(n, col);
          n++;
          if (h.flame && nf < max) {
            const r = e.r * s;
            // Apply the size cap to the full boost length so a wide nozzle
            // still has room to grow between cruise and boost.
            const length = Math.min(r * MAX_FLAME, most) * stretch;
            flames.setMatrixAt(nf, m4.compose(p, turn, sc.set(r, r * height, length)));
            flames.setColorAt(nf, col);
            nf++;
          }
        }
      }
      flames.count = nf;
      flames.instanceMatrix.needsUpdate = true;
      if (flames.instanceColor) flames.instanceColor.needsUpdate = true;
      flames.visible = nf > 0;
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.visible = n > 0;
    },
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      mat.dispose();
      mesh.dispose();
      flames.removeFromParent();
      flameGeo.dispose();
      flameMat.dispose();
      flames.dispose();
      live.clear();
    },
  };
}
