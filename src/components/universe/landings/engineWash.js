// What a ship's engines do to the ground as it comes down onto it or lifts
// off it, at true scale (foot.js's METRE) and on every quality level: the
// light of the flame on the ground, the dust and grit the jet blows out
// from under it, and the scorch it leaves where it stood. The drive's colour,
// heat, spool and turbulence are the exhaust spec's (lib/flight/exhaustSpec.js),
// so the ground's light is the flame's.
//
// The physics it keeps:
//   - The flame is a light a little under the nozzles, so the ground under
//     it takes the irradiance of a point source at height d: E(r) = I d /
//     (d² + r²)^(3/2), brightest straight under it, a quarter as bright at
//     r = 1.2 d, gone by about 3.5 d. Brighter as it comes down (I / d²),
//     the ground's own colour reflecting it (it takes the light as its
//     albedo does).
//   - The jet hits the ground and turns out along it as a wall jet, so the
//     dust goes out radially, low and fast, from under the ship, and only
//     when the jet still has the push to lift it: within a few ship lengths
//     of the ground (further in air, where the jet stays together; a rocket
//     furthest). In air the dust slows in it within a second, billows and
//     rises, and hangs; in vacuum nothing slows it or holds it up: it flies
//     out in thin straight sheets low over the ground and falls back, and
//     never billows (Apollo's landings: the grains flew out to the horizon).
//   - The ground under the jet chars by how hot the gas is and how long it
//     stands there: a rocket's blackens, an ion drive's barely marks it. It
//     stays when the ship has gone, for as long as you are on that landing.
//
// washAt({ metres, height, heat, drive, air }) → { light: { reach, peak },
//   dust: { rate, speed, billow, drag, rise }, scorch: { rate, radius } } (pure:
//   metres the ship's true length, height the nozzles' over the ground, in metres)
// DUST_COUNT[level]: how many motes of dust each level draws (none is never one)
// createEngineWash({ level, reduced }) → { group, begin({ n, R, centre, tint, air, kind }),
//   update(dt, { ship, height, heat }), light(level), end(), dispose(), info() }
//   (`group` goes in the planet's space, footScene's root; `n` the landing's up,
//   `centre` the planet's middle in that space, R its radius, map units; `ship`
//   the ship's place there, a vector; `height` its nozzles' over the ground, map units)

import * as THREE from 'three';
import { exhaustOf, flicker, lightOf, rgbOf } from '../../../lib/flight/exhaustSpec';
import { seeded } from '../../../lib/seeded';
import { METRE } from '../foot';

// how far down the jet still lifts the dust, in the ship's lengths, by the drive
// (a rocket's column stays together furthest), and how much it chars the ground a second
const BLOW = { rocket: 6, ion: 3, slot: 3, plasma: 4, cruiser: 4 };
const CHAR = { rocket: 0.7, ion: 0.18, slot: 0.2, plasma: 0.35, cruiser: 0.35 };
// the wall jet's speed out along the ground at full heat, metres a second
// (a fighter's sublight drive, a fraction of its exhaust's)
const SPEED = { rocket: 34, ion: 18, slot: 20, plasma: 24, cruiser: 24 };
// how far out the light reaches, in heights (the irradiance at 2% of its peak)
export const LIGHT_REACH = Math.sqrt(Math.cbrt(50 * 50) - 1);

const clamp01 = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

export function washAt({ metres = 12.5, height = 0, heat = 0, drive = 'ion', air = 1 } = {}) {
  const d = Math.max(0.5, Number.isFinite(height) ? height : 0);
  const h = Math.max(0, heat);
  const a = clamp01(air);
  // the light: as bright on the ground as the flame lights its own hull at
  // half the ship's length off (1), and as 1 / d² past it; a flame this close
  // outshines a dusk's sky on the ground under it, never past three times that
  const near = Math.max(1, metres * 0.5);
  const peak = h * Math.min(3, (near / d) ** 2);
  const reach = LIGHT_REACH * d;
  // the dust: within BLOW lengths in air, two thirds of that in vacuum
  const blow = metres * (BLOW[drive] ?? BLOW.ion) * (0.67 + 0.33 * a);
  const push = clamp01(1 - d / blow) ** 2 * h;
  const scorchReach = metres * 0.6;
  return {
    light: { reach, peak },
    dust: {
      rate: push,
      speed: (SPEED[drive] ?? SPEED.ion) * (0.4 + 0.6 * push),
      billow: a, // (how much it grows and rises: none in vacuum)
      drag: 1.6 * a, // (a second: none in vacuum)
      rise: 0.5 * a, // (metres a second: warm dusty air rising)
    },
    scorch: { rate: h * (CHAR[drive] ?? CHAR.ion) * clamp01(1 - d / scorchReach) ** 2, radius: Math.max(1.5, metres * 0.3) },
  };
}

export const DUST_COUNT = Object.freeze({ low: 64, mid: 128, high: 256, ultra: 512 });

// the ground's light: a disc on the ground, the irradiance's falloff across
// it (baked once: E(r) / E(0) = (1 + r²)^(-3/2), r in heights), added to
// what's there in the ground's own colour (the material's colour, set each frame)
const SIDE = 128;
const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function dataTexture(px, space) {
  const tex = new THREE.DataTexture(px, SIDE, SIDE);
  tex.colorSpace = space;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
function falloffTexture() {
  const px = new Uint8Array(SIDE * SIDE * 4);
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++) {
      const q = Math.hypot(((x + 0.5) / SIDE) * 2 - 1, ((y + 0.5) / SIDE) * 2 - 1); // (0 … 1 across the disc, LIGHT_REACH heights)
      const r = q * LIGHT_REACH;
      const e = Math.max(0, (1 + r * r) ** -1.5 * (1 - smoothstep(0.75, 1, q)));
      const c = Math.round(255 * e ** (1 / 2.2)); // (stored as sRGB: the texture's colour space)
      px.set([c, c, c, 255], 4 * (x + y * SIDE));
    }
  return dataTexture(px, THREE.SRGBColorSpace);
}
// the scorch: darkest in its middle, its edge ragged, as its alpha
function scorchTexture() {
  const px = new Uint8Array(SIDE * SIDE * 4);
  const rag = seeded(11);
  const edges = Array.from({ length: 48 }, () => 0.8 + 0.18 * rag());
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++) {
      const u = ((x + 0.5) / SIDE) * 2 - 1;
      const v = ((y + 0.5) / SIDE) * 2 - 1;
      const i = (Math.atan2(v, u) / (Math.PI * 2) + 0.5) * edges.length;
      const k = i - Math.floor(i);
      const edge = edges[Math.floor(i) % edges.length] * (1 - k) + edges[(Math.floor(i) + 1) % edges.length] * k;
      const c = Math.round(255 * (1 - smoothstep(0.25 * edge, edge, Math.hypot(u, v))));
      px.set([c, c, c, 255], 4 * (x + y * SIDE));
    }
  return dataTexture(px, THREE.NoColorSpace);
}

// a mote of dust: a quad turned to the camera, soft and round, its own size and fade
const DUST_VERT = /* glsl */ `
attribute vec4 aMote; // its place in the wash's frame (x, y, z) and size (w), in metres
attribute vec3 aLook; // how opaque, how lit by the flame, its own seed
varying vec2 vUv;
varying vec3 vLook;
void main() {
  vUv = position.xy;
  vLook = aLook;
  vec4 mv = modelViewMatrix * vec4(aMote.xyz, 1.0);
  // (its size in metres, as its place is: the frame's own scale, METRE, applied by hand in view space)
  mv.xy += position.xy * aMote.w * length(modelViewMatrix[0].xyz);
  gl_Position = projectionMatrix * mv;
}
`;
const DUST_FRAG = /* glsl */ `
uniform vec3 uTint; // the dust's albedo times the light round it (the day's or the dusk's)
uniform vec3 uFlame; // the flame's light on it, close under the jet
varying vec2 vUv;
varying vec3 vLook;
float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wn(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(wh(i), wh(i + vec2(1.0, 0.0)), u.x), mix(wh(i + vec2(0.0, 1.0)), wh(i + vec2(1.0, 1.0)), u.x), u.y);
}
void main() {
  // a wisp, not a ball: a soft edge broken by two octaves of noise, its own a mote
  vec2 p = vUv * 2.0;
  float r = length(p);
  float n = 0.62 * wn(p * 2.3 + vLook.z) + 0.38 * wn(p * 5.1 - vLook.z * 1.7);
  float a = (1.0 - smoothstep(0.0, 1.0, r + 0.55 * (n - 0.5))) * vLook.x;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uTint * (0.75 + 0.5 * n) + uFlame * vLook.y, a);
}
`;

// a disc of radius 1 lying in the frame's x–z plane, facing up
function discGeometry(seg = 48) {
  const g = new THREE.CircleGeometry(1, seg);
  g.rotateX(-Math.PI / 2);
  return g;
}

export function createEngineWash({ level = 'high', reduced = false } = {}) {
  const group = new THREE.Group();
  group.name = 'Engine wash';
  group.visible = false;
  const disc = discGeometry();
  const falloff = falloffTexture();
  const char = scorchTexture();
  const lightMat = new THREE.MeshBasicMaterial({
    map: falloff,
    color: 0x000000,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    toneMapped: true,
    fog: false,
  });
  const light = new THREE.Mesh(disc, lightMat);
  light.name = 'Engine light on the ground';
  light.renderOrder = 2;
  light.frustumCulled = false;
  const scorchMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.045, 0.038, 0.032),
    alphaMap: char,
    opacity: 0,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const scorch = new THREE.Mesh(disc, scorchMat);
  scorch.name = 'Scorch';
  scorch.renderOrder = 1;
  scorch.frustumCulled = false;

  // the dust: one instanced quad, its motes in the wash's own frame (y the ground's up)
  const count = DUST_COUNT[level] ?? DUST_COUNT.high;
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const motes = new Float32Array(count * 4);
  const looks = new Float32Array(count * 3);
  const moteAttr = new THREE.InstancedBufferAttribute(motes, 4).setUsage(THREE.DynamicDrawUsage);
  const lookAttr = new THREE.InstancedBufferAttribute(looks, 3).setUsage(THREE.DynamicDrawUsage);
  quad.setAttribute('aMote', moteAttr);
  quad.setAttribute('aLook', lookAttr);
  quad.instanceCount = count;
  const dustMat = new THREE.ShaderMaterial({
    vertexShader: DUST_VERT,
    fragmentShader: DUST_FRAG,
    uniforms: { uTint: { value: new THREE.Color() }, uFlame: { value: new THREE.Color() } },
    transparent: true,
    depthWrite: false,
  });
  const dust = new THREE.Mesh(quad, dustMat);
  dust.name = 'Engine dust';
  dust.renderOrder = 3;
  dust.frustumCulled = false;
  group.add(scorch, light, dust);

  // each mote: where it is (metres, in the frame), how fast, how old, how big
  const P = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 1, life: 1, size: 0 }));
  const rand = seeded(7);
  let next = 0;
  let owed = 0;
  const S = { peak: 0, ambient: 0.5, on: false, spec: exhaustOf(null), air: 1, metres: 12.5, heat: 0, scorch: 0, t: 0, frame: new THREE.Quaternion(), back: new THREE.Quaternion(), placed: false, ground: new THREE.Vector3(), tint: [0.5, 0.5, 0.5], last: null };
  const up = new THREE.Vector3(0, 1, 0);
  const local = new THREE.Vector3();

  return {
    group,
    // a landing begins: where its ground is and what it's made of, and the ship's drive
    begin({ n, R, centre, tint = [0.5, 0.5, 0.5], air = 1, kind = null, ambient = 0.5 }) {
      S.on = true;
      S.spec = exhaustOf(kind);
      S.metres = S.spec.metres;
      S.air = clamp01(air);
      S.tint = tint;
      S.heat = 0;
      S.scorch = 0;
      S.t = 0;
      S.last = null;
      const nv = new THREE.Vector3(...(Array.isArray(n) ? n : n.toArray())).normalize();
      S.frame.setFromUnitVectors(up, nv);
      S.back.copy(S.frame).invert();
      S.placed = false;
      S.ground.copy(centre).addScaledVector(nv, R + 0.02 * METRE);
      group.position.copy(S.ground);
      group.quaternion.copy(S.frame);
      group.scale.setScalar(METRE); // (its parts in metres)
      S.ambient = ambient;
      dustMat.uniforms.uTint.value.setRGB(tint[0], tint[1], tint[2], THREE.SRGBColorSpace).multiplyScalar(ambient);
      for (const p of P) p.age = p.life = 1;
      group.visible = true;
    },
    // each frame: the ship's place (the planet's space), its nozzles' height over the ground, map units, how hot it burns
    update(dt, { ship = null, height = 0, heat = 0 } = {}) {
      if (!S.on) return;
      const step = Math.min(0.1, Math.max(0, dt));
      S.t += step;
      // the heat at the drive's spool (exhaustSpec's), up quicker than down
      const tau = heat > S.heat ? S.spec.spool.up : S.spec.spool.down;
      S.heat += (heat - S.heat) * (1 - Math.exp((-2 * step) / tau));
      const d = Math.max(0, height) / METRE;
      const w = washAt({ metres: S.metres, height: d, heat: S.heat, drive: S.spec.drive, air: S.air });
      // under the ship, in the frame (metres)
      if (ship) local.copy(ship).sub(S.ground).applyQuaternion(S.back).divideScalar(METRE);
      const ux = ship ? local.x : 0;
      const uz = ship ? local.z : 0;
      // the light: the flame's colour on the ground's, flickering as the drive does
      const lit = lightOf(S.spec.rim, S.heat, S.spec.drive);
      const [tr, tg, tb] = S.tint;
      const flick = reduced ? 1 : flicker(S.t, 3, S.spec.turbulence);
      S.peak = (w.light.peak * lit.strength) / Math.max(S.heat, 1e-6) * flick;
      lightMat.color.setRGB(lit.colour[0] * tr, lit.colour[1] * tg, lit.colour[2] * tb, THREE.SRGBColorSpace).multiplyScalar(S.peak);
      light.scale.setScalar(w.light.reach);
      light.position.set(ux, 0.03, uz);
      light.visible = w.light.peak > 1e-3;
      // the scorch: charred by heat and time, never cleaned while the landing lasts
      S.scorch = Math.min(0.8, S.scorch + w.scorch.rate * step);
      scorchMat.opacity = S.scorch;
      scorch.visible = S.scorch > 1e-3;
      if (scorch.visible && !S.placed) {
        S.placed = true; // (where it first chars, and there it stays)
        scorch.position.set(ux, 0.01, uz);
      }
      scorch.scale.setScalar(w.scorch.radius);
      // the dust: new motes out from under the jet at its rate, the old ones moving on
      const [r, g, b] = rgbOf(S.spec.rim);
      dustMat.uniforms.uFlame.value.setRGB(r * tr, g * tg, b * tb, THREE.SRGBColorSpace).multiplyScalar(lit.strength * 0.8 * flick);
      owed += reduced ? 0 : w.dust.rate * count * 1.4 * step;
      while (owed >= 1) {
        owed -= 1;
        const p = P[next];
        next = (next + 1) % count;
        const a = rand() * Math.PI * 2;
        const v = w.dust.speed * (0.55 + 0.45 * rand());
        const start = d * 0.35 + rand() * Math.max(1, d * 0.4); // (where the jet's turned out along the ground)
        // in air out along the ground and lifting; in vacuum flat sheets a degree or two up
        const lift = S.air > 0.05 ? 0.05 + 0.1 * rand() : 0.02 + 0.03 * rand();
        Object.assign(p, { x: ux + Math.cos(a) * start, y: 0.2, z: uz + Math.sin(a) * start, vx: Math.cos(a) * v, vy: v * lift, vz: Math.sin(a) * v, age: 0, life: S.air > 0.05 ? 2.2 + 1.6 * rand() : 1.2 + 0.6 * rand(), size: 0.5 + 0.7 * rand() });
      }
      const drag = w.dust.drag;
      const fall = S.air > 0.05 ? 0 : 1.62; // (in vacuum grains fall back, at a Moon's pull; in air they're held up)
      for (let i = 0; i < count; i++) {
        const p = P[i];
        if (p.age < p.life) {
          p.age += step;
          const slow = Math.exp(-drag * step);
          p.vx *= slow;
          p.vz *= slow;
          p.vy = p.vy * slow + (w.dust.rise * (1 - slow)) - fall * step;
          p.x += p.vx * step;
          p.y = Math.max(0.05, p.y + p.vy * step);
          p.z += p.vz * step;
        }
        const k = Math.min(1, p.age / p.life);
        const alive = p.age < p.life;
        const grow = 1 + w.dust.billow * 3 * k; // (a cloud billows out as it slows; a sheet in vacuum doesn't)
        motes[i * 4] = p.x;
        motes[i * 4 + 1] = p.y;
        motes[i * 4 + 2] = p.z;
        motes[i * 4 + 3] = alive ? p.size * grow * (S.air > 0.05 ? 1.4 : 0.5) : 0;
        looks[i * 3] = alive ? (S.air > 0.05 ? 0.3 : 0.5) * Math.sin(Math.PI * Math.min(1, k * 1.4)) : 0;
        looks[i * 3 + 1] = alive ? Math.exp(-Math.hypot(p.x - ux, p.z - uz) / Math.max(2, d * 1.5)) : 0; // (lit by the flame, near it)
        looks[i * 3 + 2] = (i * 7.31) % 23;
      }
      moteAttr.needsUpdate = true;
      lookAttr.needsUpdate = true;
    },
    // how much light falls on the dust from round it (0 night … 1 a bright day): the landing's day
    light(level) {
      const k = Number.isFinite(level) ? Math.max(0.02, level) : 0.5;
      dustMat.uniforms.uTint.value.multiplyScalar(k / (S.ambient || 1));
      S.ambient = k;
    },
    // the landing's over: the wash and its scorch go with it
    end() {
      S.on = false;
      group.visible = false;
    },
    info: () => ({ on: S.on, heat: S.heat, scorch: S.scorch, light: S.peak, dust: P.filter((p) => p.age < p.life).length, count }),
    dispose() {
      group.removeFromParent();
      disc.dispose();
      quad.dispose();
      lightMat.dispose();
      scorchMat.dispose();
      falloff.dispose();
      char.dispose();
      dustMat.dispose();
    },
  };
}
