// The jump to lightspeed in WebGL, with real depth: a field of stars in front
// of a perspective camera rushes toward it, so near stars sweep across the
// screen while far ones barely move. Each star is drawn as a streak whose
// length is how far it travels while the eye holds its light: a dot while
// drifting, a line snapping long at the jump, a long blue-white stroke
// running down the tunnel (curling round its vanishing point in the Rift’s),
// then a dot again as the ship drops out. Same timeline and callbacks as the
// 2D version.
//
// Behind the streaks, once the flash has gone over: the tunnel itself, the
// films’ (tunnel.js: ultramarine cloud, the tin foil’s facets and creases,
// streaks and bands of light running down it toward a small white heart).
// And the way out is through it: the far end opens from the middle and the
// place the ship has come to rushes out to the edges behind a ring of
// light, rather than the whole picture fading at once.
//
// A jump with a `ride` (jumps/styles.js) takes
// the ship through with it (rideShip.js), and holds its tunnel RIDE seconds
// so the ship has its time in hyperspace. A tunnel held long for the galaxy
// shows its loading as a thin line (timeline.js’s heldProgress).
//
// A ride through one of the great portals (crossing.js’s four: into the
// galaxy far, far away and home from it, into the Central Finite Curve and
// home from it) is no tunnel: the portal sucks the ship in and the camera
// after it, and its own picture plays, with ships coming out of it the
// other way (crossingScene.js). Same timeline, same hold and the same
// callbacks; its way out is longer (crossing.js’s END). Into the galaxy its
// tunnel ends as the films drop out of lightspeed instead of opening: the
// streaks snapped back to points with a lurch and a quick blue-white flash,
// onto the galaxy’s page (reversion.js).
//
// The canvas, its renderer and the four passes’ linked programs are one
// stage, kept between jumps (keep.js; `keepStage` below makes it ahead): a
// jump takes it, sets it back to its start and gives it back at its end,
// off the page with a drawing buffer of 1 × 1. What a jump adds (the ship’s
// copy, a crossing’s picture, its traffic and fire) is its own, made and
// freed each time.

import * as THREE from 'three';
import { createRenderer, maxRatio, precompile } from '../../lib/three/renderer';
import { uploadSlices, warmDraw } from '../../lib/three/gpuWork';
import { setScreenCover, setScreenOpaque } from '../../lib/screenCover';
import { device, holdsSharp } from '../../lib/device';
import { jumpShip } from '../../lib/jumpShip';
import { emerge, expectEmerge } from '../../lib/emerge';
import { rideShip } from './rideShip';
import { ridePicture } from './ridePicture';
import { blueTunnel, tunnelMaker } from './tunnelStage';
import { beatOf, setJumpBeat } from './beats';
import { crossingScene } from './crossingScene';
import { TUNNEL_LOOK } from './tunnel';
import { isCrossing } from './crossing';
import { DROP_STOPS, REVERSION, dropOutAt } from './reversion';
import { createPace, shows } from './pace';
import { createKeep } from './keep';
import { freeWith } from './stages';
export { warmCrossing } from './crossingTraffic'; // (load.js’s, for a page to warm its crossing’s ships)
import { HOLD_AT, RIDE, T, atPeak, clamp, clampStart, coveredAt, darkAt, ease, exposureAt, exposureGain, FLASH_STOPS, flashAt, heldProgress, holdFor, holdJump, holdStart, joinFade, jumpHeld, OPAQUE_LEAD, jumpStarted, opaqueAt, progressShown, ride as rideClock, SETTLE_AT, speedAt, starOf, streaksIn, swirlOn } from './timeline';

const SEG = 10; // segments along a streak, so the swirl can bend it
const DEPTH = 80; // how deep the field is (world units)
const NEAR = 1.2; // a star this close goes round to the back again
const FOV = 60;
const PACE = 40; // world units a second per unit of the 2D speed curve
const MAX_LEN = DEPTH * 0.85;
const SPACE = [3 / 255, 7 / 255, 18 / 255]; // the deep blue-black behind the stars

// The tunnel’s look: the films’ (tunnel.js’s TUNNEL_LOOK)
const LOOKS = { hyper: TUNNEL_LOOK };

const STAR_VERT = /* glsl */ `
attribute vec2 aRow;   // x: -1 head cap, 0..1 along the streak, 2 tail cap; y: side
attribute vec4 aStar;  // xy: place in the unit disc, z: depth phase, w: size
attribute vec2 aLook;  // x: tint, y: brightness
uniform float uTravel;
uniform float uLen;
uniform float uSwirl;
uniform float uTunnel;
uniform float uFade;
uniform vec2 uSpread;
uniform vec2 uView;
uniform float uPx;
uniform vec4 uTint; // the look's colour in the tunnel, and how much of it
varying float vAcross;
varying float vCap;
varying float vHalf;
varying float vF;
varying float vGlow;
varying vec3 vColor;

const float DEPTH = ${DEPTH.toFixed(1)};
const float NEAR = ${NEAR.toFixed(1)};

// a point f of the way from the head (nearest) to the tail, in view space;
// the swirl turns the far end more, so long streaks curve
vec3 along(float f, float dHead, float turn) {
  float d = dHead + f * uLen;
  float a = uSwirl * turn * clamp(d / (NEAR + DEPTH), 0.0, 1.0);
  vec2 xy = aStar.xy * uSpread;
  float c = cos(a);
  float s = sin(a);
  return vec3(c * xy.x - s * xy.y, s * xy.x + c * xy.y, -d);
}

vec2 toPx(vec4 clip) {
  return clip.xy / clip.w * 0.5 * uView;
}

void main() {
  float dHead = NEAR + mod(aStar.z * DEPTH - uTravel, DEPTH);
  float turn = 0.4 + aLook.x * 0.6;
  float f = clamp(aRow.x, 0.0, 1.0);
  vec3 p = along(f, dHead, turn);
  vec4 clip = projectionMatrix * vec4(p, 1.0);
  // which way the streak runs on screen here, head toward tail
  float g = f < 0.99 ? f + 0.02 : f - 0.02;
  vec2 here = toPx(clip);
  vec2 there = toPx(projectionMatrix * vec4(along(g, dHead, turn), 1.0));
  vec2 dir = f < 0.99 ? there - here : here - there;
  float len = length(dir);
  dir = len > 0.001 ? dir / len : (length(here) > 0.001 ? -normalize(here) : vec2(1.0, 0.0));
  vec2 side = vec2(-dir.y, dir.x);

  // nearer is thicker; anything under a pixel is drawn a pixel wide and dimmer
  float d = -p.z;
  float near = clamp(1.0 - (d - NEAR) / DEPTH, 0.0, 1.0);
  float hw = (0.35 + 1.25 * near * near) * aStar.w * uPx;
  float shown = max(hw, 0.7 * uPx);
  vec2 off = side * aRow.y * (shown + uPx);
  float cap = 0.0;
  if (aRow.x < 0.0) { off -= dir * shown; cap = shown; }
  if (aRow.x > 1.0) { off += dir * shown; cap = shown; }

  vAcross = aRow.y * (shown + uPx);
  vCap = cap;
  vHalf = shown;
  vF = f;
  // a star fades in as it comes out of the far dark, so nothing pops
  float arrive = 1.0 - smoothstep(NEAR + DEPTH * 0.72, NEAR + DEPTH, dHead);
  vGlow = aLook.y * arrive * uFade * (hw / shown) * (0.7 + 0.3 * near);
  // its own colour, by its temperature (aLook.x): a few orange and yellow, most white, some
  // blue-white, as the sky's are; bluer as the jump goes into the tunnel, then the look's
  float k = aLook.x;
  vec3 own = mix(vec3(1.0, 0.74, 0.5), vec3(1.0, 0.91, 0.8), smoothstep(0.0, 0.14, k));
  own = mix(own, vec3(1.0, 0.98, 0.96), smoothstep(0.14, 0.32, k));
  own = mix(own, vec3(0.74, 0.84, 1.0), smoothstep(0.62, 0.92, k));
  vec3 blued = mix(own, vec3(0.62, 0.8, 1.0), 0.35 + 0.3 * k);
  vColor = mix(mix(own, blued, uTunnel), uTint.rgb, uTint.a * uTunnel);
  gl_Position = vec4((here + off) / (0.5 * uView) * clip.w, clip.z, clip.w);
}
`;

const STAR_FRAG = /* glsl */ `
uniform float uPx;
varying float vAcross;
varying float vCap;
varying float vHalf;
varying float vF;
varying float vGlow;
varying vec3 vColor;

void main() {
  float dist = length(vec2(vAcross, vCap));
  float a = 1.0 - smoothstep(vHalf - 0.6 * uPx, vHalf + 0.6 * uPx, dist);
  // the tail is light from further back: let it fall away
  a *= vGlow * mix(1.0, 0.18, vF * vF);
  gl_FragColor = vec4(vColor * a, a);
}
`;

// full-screen passes: the glow at the vanishing point, and the flash
const SCREEN_VERT = /* glsl */ `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const GLOW_FRAG = /* glsl */ `
uniform vec2 uView;
uniform float uGlow;
uniform vec3 uCore;
uniform vec3 uHalo;
void main() {
  float r = length(gl_FragCoord.xy - 0.5 * uView) / (0.5 * length(uView));
  // a blue-white core inside a wider blue, as the 2D version's gradient (or the look's)
  vec3 core = uCore * 0.5 * exp(-r * r / 0.03);
  vec3 halo = uHalo * 0.3 * exp(-r * r / 0.28);
  float a = (0.5 * exp(-r * r / 0.03) + 0.3 * exp(-r * r / 0.28)) * uGlow;
  gl_FragColor = vec4((core + halo) * uGlow, min(a, 1.0));
}
`;

// the flash: radial exposure burst from the tunnel heart, not a flat card. Drawn with `expose`,
// it multiplies what the overlay has drawn by 1 + uFlash * shape, a touch bluer than white, so
// the heart and streaks burn white first while outer walls stay legible.
const FLASH_FRAG = /* glsl */ `
uniform vec2 uView;
uniform float uFlash;
uniform float uAlpha;
uniform vec3 uColour;
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uView) / (0.5 * min(uView.x, uView.y));
  float r2 = dot(p, p);
  float shape = exp(-r2 / 0.14) + 0.35 * exp(-r2 / 0.95);
  float k = uFlash * shape;
  gl_FragColor = vec4(uAlpha > 0.0 ? min(uColour * k, vec3(1.0)) : uColour * k, min(k * uAlpha, 1.0));
}
`;

// premultiplied colour: streaks add up, but the canvas's alpha never passes 1
const additive = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};
// the picture under it times (1 + src), its alpha kept
const expose = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.DstColorFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
};
const over = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

const STARS = { most: 2600, few: 1500 }; // (a big screen’s field, and a smaller one’s)

function streakGeometry() {
  const rows = SEG + 3;
  const row = new Float32Array(rows * 2 * 2);
  const index = [];
  for (let r = 0; r < rows; r++) {
    const f = r === 0 ? -1 : r === rows - 1 ? 2 : (r - 1) / SEG;
    row.set([f, -1, f, 1], r * 4);
    if (r < rows - 1) {
      const a = r * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('aRow', new THREE.Float32BufferAttribute(row, 2));
  // three needs a position attribute to draw; the shader builds its own
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(rows * 2 * 3), 3));
  geo.setIndex(index);
  // (room for the most: a jump scatters its own and draws as many as its screen takes)
  geo.setAttribute('aStar', new THREE.InstancedBufferAttribute(new Float32Array(STARS.most * 4), 4));
  geo.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(STARS.most * 2), 2));
  geo.instanceCount = 0;
  return geo;
}

// A jump’s own stars, `count` of them, scattered afresh: a place in the unit
// disc (kept off the very centre so none flies straight into the lens), a
// depth, a size, a tint and a brightness
function scatter(geo, count) {
  const star = geo.attributes.aStar;
  const look = geo.attributes.aLook;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(0.0025 + Math.random() * 0.9975);
    const { glow, size } = starOf(Math.random());
    star.array.set([Math.cos(a) * r, Math.sin(a) * r, Math.random(), size], i * 4);
    look.array.set([Math.random(), glow], i * 2);
  }
  star.needsUpdate = true;
  look.needsUpdate = true;
  geo.instanceCount = count;
}

function screenPass(frag, uniforms, blend, order) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mat = new THREE.ShaderMaterial({ vertexShader: SCREEN_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, ...blend });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return mesh;
}

function shipFor(look, crossing) {
  try {
    return rideShip(jumpShip(), look, { crossing });
  } catch (err) {
    if (import.meta.env.DEV) console.warn('[hyperspace] the ship would not copy', err);
    return null;
  }
}

// (a look’s colour, for a shader’s vec3)
const rgb = (c) => new THREE.Vector3(c[0], c[1], c[2]);

// The galaxy’s loading, as a thin line inside a tunnel held past
// PROGRESS_AFTER for it (extras.css’s .hyperspace-progress): made only once
// it shows, written only when it moves, faded out once the hold lets go.
// update(now, held): `held`, the jump waiting at its hold point.
function progressLine(look) {
  let el = null;
  let since = 0;
  let shown = -1;
  return {
    update(now, held) {
      if (!held) {
        since = 0;
        if (el && !('gone' in el.dataset)) el.dataset.gone = '';
        return;
      }
      if (!since) since = now;
      const p = heldProgress();
      if (p === null || !progressShown(now - since)) return;
      if (!el || 'gone' in el.dataset) {
        el?.remove();
        el = document.createElement('div');
        el.className = 'hyperspace-progress';
        el.dataset.look = look;
        el.setAttribute('aria-hidden', 'true');
        document.body.appendChild(el);
        shown = -1;
      }
      if (Math.abs(p - shown) > 0.002) {
        shown = p;
        el.style.setProperty('--p', p.toFixed(3));
      }
    },
    dispose() {
      el?.remove();
      el = null;
    },
  };
}

// The stage: the full-screen canvas over everything, its renderer, and the
// scene of the four passes (the tunnel, the glow, the streaks, the flash)
// with their uniforms. Throws if WebGL can’t start.
function makeStage() {
  const canvas = document.createElement('canvas');
  canvas.className = 'hyperspace-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const look = LOOKS.hyper;
  const stage = { canvas, onLost: null }; // (onLost: the jump that has it, while one has)
  const gl = createRenderer(canvas, { antialias: false, ratio: 1.5, onLost: () => stage.onLost?.() });
  const scene = new THREE.Scene();
  const view = new THREE.Vector2(1, 1);
  const starU = {
    uTravel: { value: 0 },
    uLen: { value: 0 },
    uSwirl: { value: 0 },
    uTunnel: { value: 0 },
    uFade: { value: 1 },
    uSpread: { value: new THREE.Vector2(1, 1) },
    uView: { value: view },
    uPx: { value: 1 },
    uTint: { value: new THREE.Vector4(...look.streak) },
  };
  const stars = new THREE.Mesh(
    streakGeometry(),
    // double-sided: a streak's winding flips with the way it points
    new THREE.ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms: starU, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, ...additive }),
  );
  stars.frustumCulled = false;
  stars.renderOrder = 1;
  const glowU = { uView: { value: view }, uGlow: { value: 0 }, uCore: { value: rgb(look.glowCore) }, uHalo: { value: rgb(look.glowHalo) } };
  const flashU = { uView: { value: view }, uFlash: { value: 0 }, uAlpha: { value: 0 }, uColour: { value: rgb(look.flash) } };
  // the tunnel, as any tunnel is handed to the stage (tunnelStage.js): today's blue hyperspace,
  // its walls made ahead fetched as the stage is made and bound when they come (tunnelVolume.js:
  // the tunnel's one program reads them, so nothing links again)
  const hyper = blueTunnel({ view });
  const tunnelU = hyper.uniforms;
  const tunnel = screenPass(hyper.frag, tunnelU, over, -1);
  const glow = screenPass(GLOW_FRAG, glowU, over, 0);
  const flash = screenPass(FLASH_FRAG, flashU, expose, 2);
  const passes = [tunnel, glow, stars, flash];
  scene.add(...passes);
  return Object.assign(stage, { gl, scene, view, look, starU, glowU, flashU, tunnelU, hyper, stars, tunnel, glow, flash, passes });
}

// As a jump finds it: every pass there to be linked and drawn, nothing
// showing, the sharpness its own (the intro runs while the page is still
// loading, so it draws at 1x)
function resetStage(stage, entry) {
  const { gl, starU, glowU, flashU, tunnelU } = stage;
  for (const o of stage.passes) o.visible = true;
  for (const u of [starU.uTravel, starU.uLen, starU.uSwirl, starU.uTunnel, glowU.uGlow, flashU.uFlash, flashU.uAlpha, tunnelU.uTime, tunnelU.uAmount, tunnelU.uHole]) u.value = 0;
  Object.assign(stage.flash.material, expose);
  starU.uFade.value = 1;
  gl.renderer.autoClear = true;
  gl.renderer.debug.onShaderError = null;
  gl.setRatio(maxRatio(entry ? 1 : 1.5));
}

// What a jump added to the scene (the passes stay), and that freed and taken out
const ownOf = (stage) => stage.scene.children.filter((c) => !stage.passes.includes(c));
const freeUnder = (root) =>
  root.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
function clearStage(stage) {
  for (const o of ownOf(stage)) {
    freeUnder(o);
    stage.scene.remove(o);
  }
}

const keep = createKeep({
  lost: (stage) => stage.gl.lost,
  // off the page, its picture let go; the context and its programs stay
  park(stage) {
    stage.onLost = null;
    stage.gl.renderer.debug.onShaderError = null; // (the jump’s own: let go with it)
    stage.canvas.remove();
    stage.gl.setSize(1, 1);
  },
  drop(stage) {
    stage.onLost = null;
    stage.hyper?.dispose();
    stage.canvas.remove();
    stage.scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
    stage.gl.dispose();
  },
});

// The stage made ahead and its four programs linked in the background
// (load.js, once the scene is here and the page has a quiet moment), so the
// first jump links nothing as it starts. Never throws: where WebGL won’t
// start, the jump finds that out itself.
export function keepStage() {
  if (keep.has() || typeof document === 'undefined') return;
  let stage = null;
  try {
    stage = makeStage();
  } catch {
    return;
  }
  resetStage(stage, false);
  keep.give(stage);
  // (a jump that takes it meanwhile waits on the same links, as it would on its own)
  if (keep.has()) precompile(stage.gl.renderer, stage.scene, new THREE.PerspectiveCamera(FOV, 1, 0.1, 400));
}

// Runs the jump on the stage’s canvas (full-screen, fixed, put on the page
// here and taken off at its end), from `from` ms along its timeline
// (Hyperspace.jsx), calling onExit as its tunnel opens (after any hold);
// `ride` ({ look }) takes the ship through with it, a crossing’s look
// through its great portal. Returns { stop }.
// Throws if WebGL can't start; calls onFail if the context is lost mid-jump.
export function run(options) {
  // the kept stage if it’s free and has its context still, or one made now
  // (the first jump’s where none was made ahead, kept from its end on)
  const stage = keep.take() ?? makeStage();
  try {
    return play(stage, options);
  } catch (err) {
    // (it never started: nothing of it left on the page, and the stage not trusted again)
    clearStage(stage);
    keep.give(stage, false);
    throw err;
  }
}

function play(stage, { entry = false, from = 0, ride = null, tunnel: tunnelName = null, seed = 0, onPeak, onExit, onDone, onFail, uncover }) {
  const riding = !entry && Boolean(ride);
  const crossing = riding && isCrossing(ride.look) ? ride.look : null;
  const lookName = crossing ?? 'hyper';
  let failed = false;
  const fail = () => {
    if (failed) return;
    failed = true;
    stop(false);
    onFail?.();
  };
  const { canvas, gl, scene, view, look, starU, glowU, flashU, hyper, stars, tunnel, glow, flash } = stage;
  const { renderer } = gl;
  stage.onLost = fail;
  resetStage(stage, entry);
  document.body.appendChild(canvas);
  // (a crossing, long, steps its sharpness down while its frames run slow:
  // pace.js; not on a device that keeps its sharpness, High and Ultra)
  // the tunnel the jump asked for by name (tunnelStage.js's TUNNELS), if it is here, in its own
  // pass in place of the blue one; else the stage's own blue hyperspace (`hyper`)
  const make = !entry && tunnelName && tunnelName !== 'hyperspace' ? tunnelMaker(tunnelName) : null;
  const own = make ? make({ level: device().detail, seed, view }) : null;
  const ownPass = own ? screenPass(own.frag, own.uniforms, over, -1) : null;
  if (ownPass) scene.add(ownPass);
  const way = own ?? hyper;
  const pace = createPace(gl.ratio, { on: Boolean(crossing) && !holdsSharp() });
  // (a crossing’s traffic comes from further off: crossing.js’s FAR)
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, crossing ? 700 : 400);

  scatter(stars.geometry, window.innerWidth * window.innerHeight > 900000 ? STARS.most : STARS.few);
  // through a great portal: its own picture, traffic and lights in their
  // place (hidden, they’re neither linked nor drawn), or, through the Star
  // Wars gates, hyperspace’s own tunnel once the gate has swallowed the view
  // (crossingScene.js’s `hyper`). The overlay's own passes are drawn as they
  // show, never tone-mapped; what is lit (the ship, a crossing's traffic) is
  // drawn through the one picture's film (./ridePicture.js, below)
  const cross = crossing ? crossingScene(crossing, { from, view, aspect: () => camera.aspect, portal: jumpShip()?.portal }) : null;
  if (cross) {
    if (!cross.hyper) for (const o of [tunnel, glow, stars, flash]) o.visible = false;
    scene.add(...cross.objects);
  }
  // the page this crossing opens on plays its end, the ship out of its
  // portal, once the overlay’s way out has begun (lib/emerge.js): told now,
  // before the page changes, and given its word however the overlay ends
  let lastFrame = null;
  // (its word given anyway 30 s after its last drawn frame: a slow machine’s gate, with its TIE wave, runs past 30 s from its start)
  const unexpect = cross ? expectEmerge(crossing, { lastFrame: () => lastFrame }) : () => {};
  // the ship that rides it (none, if the map has none to give or it won’t
  // copy: it rides without), added now so its shaders link with the rest
  // before the first frame
  // Every jump carries the page's own ship through (the standard's "inside" beat: your own ship in
  // view, lit by the tunnel, its engines burning), not only a crossing's ride; only a ride holds the
  // tunnel for it (timeline.js's RIDE), so no jump is the longer for its ship
  const carried = riding || (!entry && Boolean(jumpShip()));
  const ship = carried ? shipFor(cross ? cross.look : look, cross ? { from, name: crossing, aspect: () => camera.aspect } : null) : null;
  // (a crossing’s in a scene of its own, through the chase view’s lens, drawn over the rest;
  // held where that view has it as the gate’s crossing drops out of hyperspace onto the page’s own)
  if (ship && !ship.scene) scene.add(ship.holder, ...ship.lights);
  if (ship?.fly && cross) ship.fly(cross.shipAt);
  // (the fire through a crossing aims where the ride has the ship: crossingScene.js)
  if (ship?.screen && cross) cross.aim(ship.screen, ship); // (and the ship answers it: rideShip.js’s react)
  // in the one picture (./ridePicture.js): the tunnel's heart its key and its walls the light round
  // the ship, or through a portal the map's star and the portal's light; nothing lit, nothing joined
  const sun = cross?.key ?? ship?.key ?? null;
  const picture = sun ? ridePicture({ renderer, scene, sun, crossing, rim: cross?.rim, span: cross ? null : (ship?.span ?? 2) }) : null;
  picture?.cast(scene);
  const focus = new THREE.Vector3();

  const fit = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    gl.setSize(w, h);
    renderer.getDrawingBufferSize(view);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (ship?.camera) {
      ship.camera.aspect = w / h;
      ship.camera.updateProjectionMatrix();
    }
    starU.uPx.value = gl.ratio;
    // the field's cross-section fills the view at its far end (and the corners)
    const r = (NEAR + DEPTH) * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * 1.2;
    starU.uSpread.value.set(r * camera.aspect, r);
  };
  fit();
  window.addEventListener('resize', fit);
  renderer.setClearColor(new THREE.Color().setRGB(...SPACE, THREE.SRGBColorSpace), 0);
  // where shaders are checked (development: lib/three/renderer's quiet),
  // draw one empty frame now, which shows up a shader that won't build, in
  // which case the 2D version takes over. The built site checks nothing, so
  // there that frame only linked the four shaders on the spot, stopping the
  // page for a tenth of a second or so as each jump began: precompile (below)
  // links them in the background before the first frame
  let broken = false;
  renderer.debug.onShaderError = (glc, program, vs, fs) => {
    broken = true;
    if (import.meta.env.DEV) console.error('[hyperspace] shader failed', glc.getShaderInfoLog(vs), glc.getShaderInfoLog(fs), glc.getProgramInfoLog(program));
  };
  starU.uFade.value = 0;
  if (renderer.debug.checkShaderErrors) renderer.render(scene, camera);
  if (broken) {
    unexpect(); // (the 2D jump plays instead: the page waits on nothing)
    own?.dispose();
    picture?.dispose();
    ship?.dispose(); // (its geometries and pictures wrap the map’s: not freed with the rest)
    cross?.dispose();
    clearStage(stage);
    window.removeEventListener('resize', fit);
    keep.give(stage, false); // (for good: its shaders won’t build)
    throw new Error('hyperspace shaders failed');
  }

  let raf = 0;
  let start = 0;
  let last = 0;
  let hitch = null; // (the clock riding through a hitch: timeline.js’s ride)
  let swirl = 0;
  let travel = 0;
  let clock = 0; // the tunnel's own time: it goes on flowing while a jump is held in it
  let flashedAt = null; // (the tunnel's own time as the flash went over: the streaks give way to the tunnel after it)
  let hyperSunSet = false;
  let peaked = false;
  let exited = false;
  let done = false;
  let covered = entry;
  const cover = {}; // (this jump's say in lib/screenCover.js)
  let letRideGo = null; // (the ride’s own hold on the tunnel, taken as it starts)
  const line = progressLine(lookName);
  const peak = () => {
    if (peaked) return;
    peaked = true;
    onPeak?.();
  };

  // the intro: any click, key, scroll or touch skips to the exit
  let skipped = false;
  const skip = () => {
    if (skipped || !start) return;
    skipped = true;
    if (performance.now() - start < T.tunnel) start = performance.now() - T.tunnel;
  };
  const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
  if (entry) events.forEach((e) => window.addEventListener(e, skip, { passive: true }));

  const frame = (now) => {
    raf = 0;
    if (failed || gl.lost) return;
    // timed from the first frame actually drawn, so a slow start skips
    // nothing (and a page waiting on its dark times its fallback from there)
    if (!start) {
      start = now - (entry ? T.drift : from);
      // (from its first frame, not from the call, so the seconds it holds
      // are the ship’s in the tunnel and not the shaders’ linking)
      if (riding) letRideGo = holdJump(holdFor(RIDE, from));
      jumpStarted();
    }
    // (and a stall moves it on 50 ms only: starved, it waits where it was, timeline.js)
    else start = clampStart(start, last, now);
    // (a hitch under that is eased through, the time it took paid back over the frames after: timeline.js’s ride)
    if (last) {
      const lag = hitch?.lag ?? 0;
      hitch = rideClock(hitch, now - last);
      start += hitch.lag - lag;
    }
    const held = holdStart(now, start, cross?.holding); // (the page loads behind the ride; a Rift volley finishes on its own clock)
    if (held !== start) hitch = { ...hitch, lag: 0 }; // (held, the time behind is the hold’s)
    start = held;
    const t = now - start;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    // (a new sharpness before the draw: resized after it, the cleared buffer would show for a frame)
    const sharper = pace.frame(now);
    if (sharper !== null) {
      gl.setRatio(sharper);
      fit(); // (the screen passes read the drawing buffer’s size)
    }

    // (into the galaxy, the crossing's drop out of hyperspace once the way out begins: reversion.js)
    const rev = cross ? cross.reversion(t) : null;
    const drop = !cross ? dropOutAt(t) : null;
    const v = (rev ? speedAt(T.tunnel - 1) * rev.len : speedAt(t)) * PACE;
    travel += v * dt;
    swirl = swirlOn(swirl, t, dt); // (not while held: timeline.js)
    const join = joinFade(t, entry ? 0 : from); // (joined part way: up from clear)
    const dark = darkAt(t) * join;
    starU.uTravel.value = travel % DEPTH;
    // (snapped back to points: the tunnel’s length, all of it, to none)
    starU.uLen.value = rev ? MAX_LEN * rev.len : Math.min(MAX_LEN, v * exposureAt(t));
    starU.uSwirl.value = swirl * look.swirl;
    // blue-white from the flash (which hides the change) until the exit
    starU.uTunnel.value = t < T.tunnel ? clamp((t - (T.jump - 80)) / 200) : 1 - ease(clamp((t - T.tunnel) / 260));
    const out = clamp((t - T.tunnel) / (T.end - T.tunnel));
    starU.uFade.value = rev ? rev.points : t > T.tunnel ? (1 - ease(out)) * join : join;
    if (flashedAt === null && t >= SETTLE_AT) flashedAt = clock;
    if (!rev && flashedAt !== null) starU.uFade.value *= streaksIn(clock - flashedAt); // (in the tunnel, its walls go by, not lines: timeline.js)
    glowU.uGlow.value = rev
      ? join * rev.cover
      : join * (t > T.jump - 250 && t < T.end - 120 ? (t < T.flash ? clamp((t - (T.jump - 250)) / 400) : t < T.tunnel ? 1 : 1 - ease(clamp((t - T.tunnel) / 140))) : 0);
    // radial heart flash on entry and a brief gentle heart pulse as the tunnel opens on exit (no grey wash)
    const exitFlash = !cross && t >= T.tunnel && t < T.tunnel + 200 ? 0.35 * Math.sin(Math.PI * clamp((t - T.tunnel) / 200)) : 0;
    const flashed = Math.max(flashAt(t), rev ? ((rev.flash ?? 0) * DROP_STOPS) / FLASH_STOPS : exitFlash);
    flashU.uFlash.value = exposureGain(flashed);
    const revFlash = Boolean(rev && rev.flash > 0);
    flashU.uAlpha.value = revFlash ? 1 : 0;
    const flashBlend = revFlash ? additive : expose;
    if (flash.material.blendSrc !== flashBlend.blendSrc) Object.assign(flash.material, flashBlend);
    // the tunnel, in under the flash; and out of it through its far end,
    // which opens to past the view's corners (so the dark under it goes at
    // once there: the tunnel is what's still covering the page)
    clock += dt;
    const rise = cross?.hyper ? 100 : 140;
    const amount = clamp((t - (T.jump - 40)) / rise) * (rev ? rev.cover : 1);
    const hole = !rev && out > 0 ? out ** 1.45 * 3.2 * Math.max(1, camera.aspect / 1.78) : 0;
    // (inside a Star Wars gate: the streaks and the glow only once its mouth has the view)
    if (cross?.hyper) {
      const h = cross.hyperAt(t);
      starU.uFade.value *= h;
      glowU.uGlow.value *= h;
    }
    way.update({ clock, amount, hole });
    setJumpBeat(beatOf(t)); // (the page's word for where the jump is: beats.js)
    // (each full-screen pass drawn only while it shows something: pace.js. A crossing’s own picture
    // in their place keeps them hidden throughout; linked before the first frame all the same)
    if (!cross || cross.hyper) {
      const on = shows({ flash: flashU.uFlash.value, glow: glowU.uGlow.value, streaks: starU.uFade.value, amount: way.uniforms.uAmount?.value ?? amount, hole: way.uniforms.uHole?.value ?? hole, aspect: camera.aspect });
      flash.visible = on.flash;
      glow.visible = on.glow;
      stars.visible = on.streaks;
      tunnel.visible = on.tunnel && !own;
      if (ownPass) ownPass.visible = on.tunnel;
    }
    // (through a portal, its picture covers what it covers: the canvas under it clear)
    ship?.update(t, clock, cross ? cross.shipAmount(t) : amount);
    cross?.update(t, clock); // (after the ship: its fire aims where the ship is this frame)
    // a bolt let through to the shields shakes the view, the ship’s and the rest
    // (and an ordinary exit keeps its braking jolt as it drops out of hyperspace)
    const shook = cross ? cross.shake() : drop ? REVERSION.shake * drop.lurch : 0;
    camera.position.set(shook * 0.035 * Math.sin(clock * 83), shook * 0.03 * Math.sin(clock * 71 + 1), 0);
    ship?.camera?.position.set(shook * 0.012 * Math.sin(clock * 79 + 2), shook * 0.01 * Math.sin(clock * 67), 0);
    line.update(now, !entry && jumpHeld() && t >= HOLD_AT - 1); // (held, t is HOLD_AT give or take a rounding)
    renderer.setClearAlpha(cross || out > 0 ? 0 : entry ? 1 : dark);
    if (picture) {
      if (ship?.holder && !ship.scene) ship.holder.getWorldPosition(focus);
      if (cross?.hyper && t >= T.jump && !hyperSunSet) {
        hyperSunSet = true;
        const tl = way.light(clock, amount);
        picture.set({ sunDir: new THREE.Vector3(...tl.key.dir) });
      }
      picture.follow(focus, { value: 0, now });
      if (cross?.hyper && t >= T.jump) {
        const tl = way.light(clock, amount);
        const base = cross.key?.intensity ?? 1;
        cross.lightBy?.(tl, base);
        ship?.lightBy?.(tl, Math.max(1.8, base * 1.65));
      } else if (!cross && ship?.key) {
        // (the tunnel's light on it, at the level the picture set the key: tunnelStage.js)
        ship.lightBy?.(way.light(clock, 1), ship.key.intensity);
      }
    } else if (cross?.hyper && t >= T.jump) {
      const tl = way.light(clock, amount);
      cross.lightBy?.(tl, 1);
      ship?.lightBy?.(tl, 1.8);
    }
    // (the ship last, over all)
    renderer.render(scene, camera);
    if (ship?.scene) {
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(ship.scene, ship.camera);
    }
    renderer.autoClear = true;
    lastFrame = now; // (keep the destination’s arrival for the reveal on a slow but still drawing ride)
    setScreenCover(cover, cross ? cross.covered(t) : coveredAt(t)); // (the world under it drawn unjudged: lib/screenCover.js)
    // (and whole, the world under it drawn at a slower beat: a jump joined part way, coming up from clear, is not;
    // a crossing while its own picture fills the screen, said off OPAQUE_LEAD before it starts to lift)
    setScreenOpaque(cover, cross ? cross.covered(t) && cross.covered(t + OPAQUE_LEAD) : join >= 1 && opaqueAt(t));
    if (covered) {
      covered = false;
      uncover?.();
    }
    if (atPeak(t)) peak();
    if (t >= T.tunnel && !exited) {
      exited = true;
      onExit?.();
      emerge();
    }

    if (t < (cross ? cross.end : T.end)) raf = requestAnimationFrame(frame);
    else {
      peak();
      done = true;
      onDone?.();
    }
  };
  // the first frame waits for the shaders to link in the background (a few
  // frames), rather than stopping the page to link them, and for the ship’s
  // pictures to be sent to this renderer’s chip a slice at a time
  const pictures = [...(ship?.pictures() ?? []), ...(cross?.pictures() ?? [])];
  const sent = pictures.length ? uploadSlices(renderer, pictures, { alive: () => !failed }).catch(() => {}) : null; // (one that won’t go up goes on its first frame)
  // (not once the jump has stopped: its materials are freed, and a program linked for one now would stay on the kept renderer)
  const shipReady = ship?.prepare ? ship.prepare(renderer).then(() => (failed ? null : precompile(renderer, ship.scene, ship.camera))) : null;
  // and then everything drawn once, out of sight, a picture a frame (lib/three/gpuWork’s warmDraw):
  // a shader linked is not yet one the chip has drawn with, and the first draw of each (its state
  // made, its geometry sent) stopped the crossing a fifth of a second in software GL as the gate’s
  // traffic came on and as hyperspace’s tunnel came in. Here it is
  // paid while the map’s shot still holds, before the overlay’s clock has started
  const warmed = async () => {
    const draws = [[scene, camera], ...(ship?.scene ? [[ship.scene, ship.camera]] : [])];
    for (const [s, c] of draws) {
      if (failed || done) return;
      await warmDraw(renderer, () => renderer.render(s, c), [s]);
    }
  };
  // (`linking` while any of that is in flight: a jump stopped meanwhile frees its own things after it)
  let linking = Promise.all([precompile(renderer, scene, camera), shipReady, sent])
    .then(() => (crossing || ship ? warmed() : null))
    .catch(() => {})
    .then(() => {
      linking = null;
      if (!failed && !done && !raf) raf = requestAnimationFrame(frame);
    });

  // `ok` false (its context lost mid-jump): the stage goes for good
  function stop(ok = true) {
    cancelAnimationFrame(raf);
    raf = 0;
    setScreenCover(cover, false);
    setScreenOpaque(cover, false);
    setJumpBeat(null);
    own?.dispose(); // (its pass is the jump's own, freed with the rest below)
    window.removeEventListener('resize', fit);
    events.forEach((e) => window.removeEventListener(e, skip));
    letRideGo?.();
    unexpect();
    line.dispose();
    picture?.dispose(); // (the kept renderer and scene as they were: no film, no environment, no shadow)
    // what this jump added: out of the kept scene now, and freed once none
    // of it is still linking (freed under a link in flight, the programs
    // that link went on to make would stay on the kept renderer)
    const added = ownOf(stage);
    for (const o of added) scene.remove(o);
    // (and the stages of programs freed undrawn with them: stages.js)
    const free = () =>
      freeWith(renderer, () => {
        ship?.dispose(); // (first: its geometries and pictures wrap the map’s, not freed with the rest)
        cross?.dispose(); // (and its traffic’s, the models’)
        for (const o of added) freeUnder(o);
      });
    if (linking) linking.then(free, free);
    else free();
    keep.give(stage, ok); // (kept for the next jump: no context given back, no program linked again)
  }

  return {
    stop() {
      if (!failed) {
        failed = true; // nothing more after this, not even a late onFail
        stop();
      }
      return done;
    },
  };
}
