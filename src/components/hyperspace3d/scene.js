// The jump to lightspeed in WebGL, with real depth: a field of stars in front
// of a perspective camera rushes toward it, so near stars sweep across the
// screen while far ones barely move. Each star is drawn as a streak whose
// length is how far it travels while the eye holds its light: a dot while
// drifting, a line snapping long at the jump, a long blue-white stroke
// running down the tunnel (curling round its vanishing point in the Rift’s),
// then a dot again as the ship drops out. Same timeline and callbacks as the
// 2D version.
//
// Behind the streaks, once the flash has gone over: the tunnel itself
// (TUNNEL_FRAG), cloud on its walls with long filaments of light running
// through it toward a bright far end, looked down as a tunnel is (its depth
// is one over how far from the middle a pixel is). And the way
// out is through it: the far end opens from the middle and the place the
// ship has come to rushes out to the edges behind a ring of light, rather
// than the whole picture fading at once.
//
// The tunnel’s look (LOOKS) is the films’: mottled blue-white cloud and long
// thin filaments running straight down it toward the eye, a slow clockwise
// turn and a bright far end. A jump with a `ride` (jumps/styles.js) takes
// the ship through with it (rideShip.js), and holds its tunnel RIDE seconds
// so the ship has its time in hyperspace. A tunnel held long for the galaxy
// shows its loading as a thin line (timeline.js’s heldProgress).
//
// A ride through one of the great portals (crossing.js’s four: into the
// galaxy far, far away and home from it, into the Central Finite Curve and
// home from it) is no tunnel: the portal sucks the ship in and the camera
// after it, and its own picture plays, with ships coming out of it the
// other way (crossingScene.js). Same timeline, same hold and the same
// callbacks; its way out is longer (crossing.js’s END).

import * as THREE from 'three';
import { createRenderer, precompile } from '../../lib/three/renderer';
import { uploadSlices } from '../../lib/three/gpuWork';
import { setScreenCover } from '../../lib/screenCover';
import { jumpShip } from '../../lib/jumpShip';
import { emerge, expectEmerge } from '../../lib/emerge';
import { rideShip } from './rideShip';
import { crossingScene } from './crossingScene';
import { isCrossing } from './crossing';
export { warmCrossing } from './crossingTraffic'; // (load.js’s, for a page to warm its crossing’s ships)
import { HOLD_AT, RIDE, T, atPeak, clamp, clampStart, coveredAt, darkAt, ease, exposureAt, flashAt, heldProgress, holdFor, holdJump, holdStart, joinFade, jumpHeld, jumpStarted, progressShown, speedAt, swirlOn } from './timeline';

const SEG = 10; // segments along a streak, so the swirl can bend it
const DEPTH = 80; // how deep the field is (world units)
const NEAR = 1.2; // a star this close goes round to the back again
const FOV = 60;
const PACE = 40; // world units a second per unit of the 2D speed curve
const MAX_LEN = DEPTH * 0.85;
const SPACE = [3 / 255, 7 / 255, 18 / 255]; // the deep blue-black behind the stars

// The tunnel’s look: colours as they show (nothing tone-maps them, look.js).
// `wind`: how far round its walls wind a unit down it; `turn`: how fast they
// turn, clockwise as the cockpit sees it (rad/s); `flow`: how fast they come
// on toward the eye; `fil`, `filLen`: its filaments’ light, and how short
// they are down it (less is longer); `swirl`: how far the stars’ streaks
// curl, of the 2D version’s; `streak`: the streaks’ colour in the tunnel and
// how much of it (0: their own blue-white).
const LOOKS = {
  // the films’: grey-blue and blue-white, straight and fast, a white far end
  hyper: {
    deep: [0.015, 0.04, 0.13],
    mid: [0.16, 0.34, 0.72],
    grey: [0.42, 0.5, 0.64],
    pale: [0.72, 0.86, 1],
    core: [0.94, 0.98, 1],
    lip: [0.85, 0.95, 1],
    wind: 0.04,
    turn: 0.12,
    flow: 4.2,
    fil: 1.3,
    filLen: 0.12,
    swirl: 0.25,
    streak: [1, 1, 1, 0],
    flash: [235 / 255, 244 / 255, 1],
    glowCore: [180 / 255, 215 / 255, 1],
    glowHalo: [70 / 255, 120 / 255, 230 / 255],
    engine: [0.7, 0.85, 1],
  },
};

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
  float blue = mix(0.15 + aLook.x * 0.25, 0.55 + aLook.x * 0.45, uTunnel);
  vColor = mix(vec3(1.0 - 0.43 * blue, 1.0 - 0.2 * blue, 1.0), uTint.rgb, uTint.a * uTunnel);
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

const TUNNEL_FRAG = /* glsl */ `
uniform vec2 uView;
uniform float uTime;
uniform float uAmount; // 0…1: how much of the tunnel is there
uniform float uHole; // the way out: how wide it's opened, in half-heights of the view (0: shut)
// its look (LOOKS)
uniform float uWind;
uniform float uTurn;
uniform float uFlow;
uniform float uFil;
uniform float uFilLen;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uGrey;
uniform vec3 uPale;
uniform vec3 uCore;
uniform vec3 uLip;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float cloud(vec3 p) {
  float a = 0.5;
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    sum += a * noise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return sum;
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uView) / (0.5 * uView.y);
  float r = length(p) + 1e-4;
  float depth = 0.5 / r;
  // round the tunnel as a point on a circle (so there's no seam), winding
  // as it goes down and turning (clockwise, as the cockpit sees it)
  float turn = atan(p.y, p.x) + depth * uWind + uTime * uTurn;
  vec2 ring = vec2(cos(turn), sin(turn));
  // further down is further on, so what's on the walls comes on toward the eye
  float flow = uTime * uFlow;
  float n = cloud(vec3(ring * 1.6, depth * 0.8 + flow));
  float mottle = cloud(vec3(ring * 4.2 + 7.0, depth * 2.1 + flow * 1.25));
  // the filaments: fine round the tunnel, long down it, the finer quicker
  float long1 = pow(smoothstep(0.55, 0.97, noise(vec3(ring * 22.0, depth * uFilLen + flow * 0.4))), 4.0);
  float long2 = pow(smoothstep(0.62, 1.0, noise(vec3(ring * 47.0 + 4.0, depth * uFilLen * 1.8 + flow * 0.7))), 4.0);
  vec3 c = mix(uDeep, uMid, smoothstep(0.25, 0.7, n));
  c = mix(c, uGrey, smoothstep(0.4, 0.75, mottle) * 0.7);
  c = mix(c, uPale, smoothstep(0.55, 0.85, n * 0.5 + mottle * 0.6) * 0.8);
  // white at their cores
  float fil = (long1 * 1.1 + long2 * 0.8) * uFil * (0.5 + 0.9 * n);
  c += mix(uPale, uCore, clamp(fil, 0.0, 1.0)) * fil;
  // its far end: the walls lost in the distance, and the light it's all heading for
  c *= mix(0.2, 1.0, smoothstep(0.0, 0.55, r));
  c += uCore * (exp(-r * r / 0.012) * 1.5 + exp(-r * r / 0.05) * 0.35) + uMid * exp(-r * r / 0.12) * 0.55;
  c *= 1.0 - 0.35 * smoothstep(1.0, 2.2, r);
  // the way out: open from the middle, a ring of light on its lip
  float open = uHole > 0.0 ? smoothstep(uHole - 0.02, uHole + 0.22, r) : 1.0;
  float lip = uHole > 0.0 ? exp(-pow((r - uHole - 0.06) / 0.1, 2.0)) * (1.0 - smoothstep(1.6, 2.6, uHole)) : 0.0;
  c += uLip * lip * 1.4;
  float a = uAmount * open;
  gl_FragColor = vec4(c * a, a);
}
`;

const FLASH_FRAG = /* glsl */ `
uniform float uFlash;
uniform vec3 uColour;
void main() {
  float a = 0.92 * uFlash;
  gl_FragColor = vec4(uColour * a, a);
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
const over = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

function streakGeometry(count) {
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
  // the stars: a place in the unit disc (kept off the very centre so none
  // flies straight into the lens), a depth, a size, a tint and a brightness
  const star = new Float32Array(count * 4);
  const look = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(0.0025 + Math.random() * 0.9975);
    star.set([Math.cos(a) * r, Math.sin(a) * r, Math.random(), 0.6 + Math.random() * 0.7], i * 4);
    look.set([Math.random(), 0.35 + Math.pow(Math.random(), 0.6) * 0.65], i * 2);
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('aRow', new THREE.Float32BufferAttribute(row, 2));
  // three needs a position attribute to draw; the shader builds its own
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(rows * 2 * 3), 3));
  geo.setIndex(index);
  geo.setAttribute('aStar', new THREE.InstancedBufferAttribute(star, 4));
  geo.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 2));
  geo.instanceCount = count;
  return geo;
}

function screenPass(frag, uniforms, blend, order) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mat = new THREE.ShaderMaterial({ vertexShader: SCREEN_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, transparent: true, ...blend });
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

// Runs the jump on `canvas` (a full-screen fixed canvas), from `from` ms
// along its timeline (Hyperspace.jsx), calling onExit as its tunnel opens
// (after any hold); `ride` ({ look }) takes the ship through with it, a
// crossing’s look through its great portal. Returns { stop }.
// Throws if WebGL can't start; calls onFail if the context is lost mid-jump.
export function run(canvas, { entry = false, from = 0, ride = null, onPeak, onExit, onDone, onFail, uncover }) {
  const riding = !entry && Boolean(ride);
  const crossing = riding && isCrossing(ride.look) ? ride.look : null;
  const lookName = crossing ?? 'hyper';
  const look = LOOKS.hyper;
  let failed = false;
  const fail = () => {
    if (failed) return;
    failed = true;
    stop();
    onFail?.();
  };
  // the intro runs while the page is still loading, so it draws at 1x
  const gl = createRenderer(canvas, { antialias: false, ratio: entry ? 1 : 1.5, onLost: fail });
  const { renderer } = gl;
  const scene = new THREE.Scene();
  // (a crossing’s traffic comes from further off: crossing.js’s FAR)
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, crossing ? 700 : 400);
  const view = new THREE.Vector2(1, 1);

  const W0 = window.innerWidth;
  const H0 = window.innerHeight;
  const count = W0 * H0 > 900000 ? 2600 : 1500;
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
    streakGeometry(count),
    // double-sided: a streak's winding flips with the way it points
    new THREE.ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms: starU, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, ...additive }),
  );
  stars.frustumCulled = false;
  stars.renderOrder = 1;
  const glowU = { uView: { value: view }, uGlow: { value: 0 }, uCore: { value: rgb(look.glowCore) }, uHalo: { value: rgb(look.glowHalo) } };
  const flashU = { uFlash: { value: 0 }, uColour: { value: rgb(look.flash) } };
  const tunnelU = {
    uView: { value: view },
    uTime: { value: 0 },
    uAmount: { value: 0 },
    uHole: { value: 0 },
    uWind: { value: look.wind },
    uTurn: { value: look.turn },
    uFlow: { value: look.flow },
    uFil: { value: look.fil },
    uFilLen: { value: look.filLen },
    uDeep: { value: rgb(look.deep) },
    uMid: { value: rgb(look.mid) },
    uGrey: { value: rgb(look.grey) },
    uPale: { value: rgb(look.pale) },
    uCore: { value: rgb(look.core) },
    uLip: { value: rgb(look.lip) },
  };
  const tunnel = screenPass(TUNNEL_FRAG, tunnelU, over, -1);
  const glow = screenPass(GLOW_FRAG, glowU, over, 0);
  const flash = screenPass(FLASH_FRAG, flashU, over, 2);
  scene.add(tunnel, glow, stars, flash);
  // through a great portal: its own picture, traffic and lights in their
  // place (hidden, they’re neither linked nor drawn), or, through the Star
  // Wars gates, hyperspace’s own tunnel once the gate has swallowed the view
  // (crossingScene.js’s `hyper`). Nothing is tone-mapped: no page a crossing
  // joins maps any (each world’s look.js), and the ship is drawn as its page
  // drew it (rideShip.js)
  const cross = crossing ? crossingScene(crossing, { from, view, aspect: () => camera.aspect, portal: jumpShip()?.portal }) : null;
  if (cross) {
    if (!cross.hyper) for (const o of [tunnel, glow, stars, flash]) o.visible = false;
    scene.add(...cross.objects);
  }
  // the page this crossing opens on plays its end, the ship out of its
  // portal, once the overlay’s way out has begun (lib/emerge.js): told now,
  // before the page changes, and given its word however the overlay ends
  const unexpect = cross ? expectEmerge(crossing) : () => {};
  // the ship that rides it (none, if the map has none to give or it won’t
  // copy: it rides without), added now so its shaders link with the rest
  // before the first frame
  const ship = riding ? shipFor(cross ? cross.look : look, cross ? { from, name: crossing, aspect: () => camera.aspect } : null) : null;
  // (a crossing’s in a scene of its own, through the chase view’s lens, drawn over the rest;
  // held where that view has it while the galaxy is flown over round it)
  if (ship && !ship.scene) scene.add(ship.holder, ...ship.lights);
  if (ship?.fly && cross) ship.fly(cross.shipAt);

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
    ship?.dispose(); // (its geometries and pictures wrap the map’s: not freed with the rest)
    cross?.dispose();
    scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
    window.removeEventListener('resize', fit);
    gl.dispose();
    throw new Error('hyperspace shaders failed');
  }

  let raf = 0;
  let start = 0;
  let last = 0;
  let swirl = 0;
  let travel = 0;
  let clock = 0; // the tunnel's own time: it goes on flowing while a jump is held in it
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
    start = holdStart(now, start); // (held in the tunnel while the galaxy builds its next system: timeline.js)
    const t = now - start;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;

    const v = speedAt(t) * PACE;
    travel += v * dt;
    swirl = swirlOn(swirl, t, dt); // (not while held: timeline.js)
    const join = joinFade(t, entry ? 0 : from); // (joined part way: up from clear)
    const dark = darkAt(t) * join;
    starU.uTravel.value = travel % DEPTH;
    starU.uLen.value = Math.min(MAX_LEN, v * exposureAt(t));
    starU.uSwirl.value = swirl * look.swirl;
    // blue-white from the flash (which hides the change) until the exit
    starU.uTunnel.value = t < T.tunnel ? clamp((t - (T.jump - 80)) / 200) : 1 - ease(clamp((t - T.tunnel) / 260));
    starU.uFade.value = t > T.tunnel ? dark : join;
    glowU.uGlow.value = join * (t > T.jump - 250 && t < T.end - 120 ? (t < T.flash ? clamp((t - (T.jump - 250)) / 400) : t < T.tunnel ? 1 : 1 - clamp((t - T.tunnel) / (T.end - 120 - T.tunnel))) : 0);
    flashU.uFlash.value = Math.max(flashAt(t), cross ? cross.whiteAt(t) : 0); // (and the galaxy’s white, as it’s flown into)
    // the tunnel, in under the flash; and out of it through its far end,
    // which opens to past the view's corners (so the dark under it goes at
    // once there: the tunnel is what's still covering the page)
    clock += dt;
    const out = clamp((t - T.tunnel) / (T.end - T.tunnel));
    tunnelU.uTime.value = clock;
    tunnelU.uAmount.value = clamp((t - (T.jump - 40)) / 140);
    // (inside a Star Wars gate: the streaks and the glow only once its mouth has the view)
    if (cross?.hyper) {
      const h = cross.hyperAt(t);
      starU.uFade.value *= h;
      glowU.uGlow.value *= h;
    }
    tunnelU.uHole.value = out > 0 ? 0.02 + 2.9 * out ** 1.6 * Math.max(1, camera.aspect / 1.78) : 0;
    // (through a portal, its picture covers what it covers: the canvas under it clear)
    cross?.update(t, clock);
    ship?.update(t, clock, cross ? cross.shipAmount(t) : tunnelU.uAmount.value);
    line.update(now, !entry && jumpHeld() && t >= HOLD_AT - 1); // (held, t is HOLD_AT give or take a rounding)
    renderer.setClearAlpha(cross || out > 0 ? 0 : dark);
    // (what the tunnel’s far end opens onto first, the galaxy flown over; the ship last, over all)
    const below = cross?.below(t);
    if (below) renderer.render(below.scene, below.camera);
    renderer.autoClear = !below;
    if (below) renderer.clearDepth();
    renderer.render(scene, camera);
    if (ship?.scene) {
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(ship.scene, ship.camera);
    }
    renderer.autoClear = true;
    setScreenCover(cover, cross ? cross.covered(t) : coveredAt(t)); // (the world under it drawn unjudged: lib/screenCover.js)
    if (covered) {
      covered = false;
      uncover?.();
    }
    if (atPeak(t)) peak();
    if (t >= T.tunnel && !exited) {
      exited = true;
      onExit?.();
      if (!cross?.emergesLate) emerge();
    }
    if (cross?.emergesLate && cross.emerged(t)) emerge();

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
  const shipReady = ship?.prepare ? ship.prepare(renderer).then(() => precompile(renderer, ship.scene, ship.camera)) : null;
  const apart = (cross?.scenes ?? []).map((b) => precompile(renderer, b.scene, b.camera));
  Promise.all([precompile(renderer, scene, camera), shipReady, ...apart, sent]).then(() => {
    if (!failed && !done && !raf) raf = requestAnimationFrame(frame);
  });

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    setScreenCover(cover, false);
    window.removeEventListener('resize', fit);
    events.forEach((e) => window.removeEventListener(e, skip));
    letRideGo?.();
    unexpect();
    line.dispose();
    ship?.dispose(); // (first: its geometries and pictures wrap the map’s, not freed with the rest)
    cross?.dispose(); // (and its traffic’s, the models’)
    scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
    gl.dispose();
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
