// What a saber leaves when it meets something: sparks, a flash of light and
// scorch on the floor. Ported from the owner's own duel game.
//
// Sparks are molten specks thrown from the contact: each falls under gravity,
// slows in the air (BURST.drag), bounces once off the floor (losing most of
// its speed and some of its life) and cools from white through orange to a
// dull red as it dies. Each is drawn as a streak along its own velocity,
// never thinner than about a pixel. A spark that lands still hot may leave
// a scorch where it lands.
//
// Flashes are a few point lights made at the start (so nothing recompiles
// when they fire), lent out to the newest flash: each falls off as the square
// of its life. A clash's starburst sprite carries a second one beside it, a
// thin horizontal streak (an anamorphic lens's flare: streakTexture) as wide
// as STREAK.wide of the starburst and STREAK.tall of it high, always level on
// the screen, narrowing faster than the starburst fades.
//
// Scorch marks are decals on the floor: a ragged dark ring, white-hot where
// it is new, cooling to embers and then to soot over CHAR.life seconds.
//
//   BURST: the sparks' gravity (m/s²), drag (1/s), streak (s of velocity drawn), size (m), gain
//   SPARKS: { low, mid, high, ultra } how many sparks at most at each level
//   stepSpark(s, dt, rng) → 'live' | 'bounced' | 'dead'   one spark a step, pure: s { p:[x,y,z], v, life, span, bounced }
//   streakTexture(w, h) → DataTexture   the streak: white-hot along its middle row, falling off across and toward its ends
//   createSaberSparks(scene, { level, seed }) → fx
//     fx: { emit(at, dir, n, speed, spread, life), fire(at, color, peak, span),
//       clashFlash(at, color, size, span), burn(x, z, r, heat),
//       update(dt, camera, height), live(), dispose() }

import * as T from 'three';
import { seeded } from '../seeded';

export const BURST = Object.freeze({ gravity: 9.81, drag: 0.9, streak: 0.023, size: 0.0022, gain: 8.8 });
export const SPARKS = Object.freeze({ low: 500, mid: 900, high: 1500, ultra: 2400 });
// the clash's streak against its starburst's size: how wide and how tall
export const STREAK = Object.freeze({ wide: 3.6, tall: 0.14 });
const WHITE = new T.Color(1, 1, 1);
export const CHAR = Object.freeze({ count: 120, life: 40 });
const FLOOR = 0.004;

// procedural radial plasma clash starburst (DataTexture on built-in SpriteMaterial: zero GLSL sites)
function clashTexture(size = 96) {
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.hypot(dx, dy);
      const core = Math.exp(-r * r * 14);
      const halo = 0.55 * Math.exp(-r * 3.8);
      const ax = Math.exp(-Math.abs(dy) * 16) * Math.exp(-Math.abs(dx) * 2.2);
      const ay = Math.exp(-Math.abs(dx) * 16) * Math.exp(-Math.abs(dy) * 2.2);
      const diag = 0.45 * (Math.exp(-Math.abs(dx - dy) * 18) * Math.exp(-r * 3.2) + Math.exp(-Math.abs(dx + dy) * 18) * Math.exp(-r * 3.2));
      const v = Math.min(1, (core + halo + 0.6 * (ax + ay) + diag) * Math.max(0, 1 - r));
      const i = (y * size + x) * 4;
      data[i] = Math.round(255 * Math.min(1, v * 1.15));
      data[i + 1] = Math.round(255 * Math.min(1, v * 1.04));
      data[i + 2] = Math.round(255 * Math.min(1, v * 0.92));
      data[i + 3] = Math.round(255 * v);
    }
  }
  const tex = new T.DataTexture(data, size, size, T.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

// The anamorphic streak: a hairline along the middle row, a soft sheath round it, both falling off toward the
// ends as a lens's flare does; a touch of blue at its ends as a coated lens gives it
export function streakTexture(w = 256, h = 16) {
  const data = new Uint8Array(w * h * 4);
  const midX = (w - 1) / 2;
  const midY = (h - 1) / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = Math.abs(x - midX) / midX;
      const v = Math.abs(y - midY) / midY;
      const along = Math.exp(-u * 3.1) * (1 - u * u);
      const line = Math.exp(-v * v * 38) + 0.35 * Math.exp(-v * 5.5);
      const k = Math.max(0, Math.min(1, along * line * (1 - v)));
      const i = (y * w + x) * 4;
      data[i] = Math.round(255 * Math.min(1, k * (1.02 - 0.22 * u)));
      data[i + 1] = Math.round(255 * Math.min(1, k * (1.0 - 0.08 * u)));
      data[i + 2] = Math.round(255 * Math.min(1, k * (0.96 + 0.2 * u)));
      data[i + 3] = Math.round(255 * k);
    }
  }
  const tex = new T.DataTexture(data, w, h, T.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

export function stepSpark(s, dt, rng) {
  s.life -= dt / s.span;
  if (s.life <= 0) return 'dead';
  const k = Math.exp(-BURST.drag * dt);
  s.v[1] -= BURST.gravity * dt;
  s.v[0] *= k;
  s.v[1] *= k;
  s.v[2] *= k;
  s.p[0] += s.v[0] * dt;
  s.p[1] += s.v[1] * dt;
  s.p[2] += s.v[2] * dt;
  if (s.p[1] < FLOOR && s.v[1] < 0) {
    s.p[1] = FLOOR;
    const first = !s.bounced;
    s.bounced = true;
    s.v[1] *= -(0.2 + 0.25 * rng());
    s.v[0] = s.v[0] * 0.6 + (rng() - 0.5) * 0.5;
    s.v[2] = s.v[2] * 0.6 + (rng() - 0.5) * 0.5;
    s.life *= 0.8;
    return first ? 'bounced' : 'live';
  }
  return 'live';
}

const SPARK_V = `
attribute vec3 iPos, iVel; attribute vec2 iData;
uniform float uStreak, uSize, uPixel;
varying float vLife, vAcross;
void main(){
  vec4 v0 = viewMatrix * vec4(iPos, 1.0);
  vec4 v1 = viewMatrix * vec4(iPos - iVel * uStreak, 1.0);
  vec2 d = v0.xy - v1.xy; float dl = length(d); d = dl > 1e-6 ? d / dl : vec2(1.0, 0.0);
  vec4 v = mix(v1, v0, position.x);
  float s = max(uSize * iData.y, uPixel * -v.z);
  v.xy += vec2(-d.y, d.x) * position.y * s + d * (position.x * 2.0 - 1.0) * s;
  vLife = iData.x; vAcross = position.y;
  gl_Position = projectionMatrix * v;
}`;
const SPARK_F = `
uniform float uGain; varying float vLife, vAcross;
void main(){
  float a = 1.0 - vAcross * vAcross;
  float t = clamp(vLife, 0.0, 1.0);
  vec3 c = mix(vec3(1.0, 0.16, 0.02), mix(vec3(1.0, 0.55, 0.14), vec3(1.0, 0.92, 0.72), smoothstep(0.5, 1.0, t)), smoothstep(0.0, 0.5, t));
  gl_FragColor = vec4(c * a * uGain * (0.15 + 0.85 * t * t), 1.0);
}`;
const CHAR_V = `
attribute vec4 aPosSize, aRotBirth; uniform float uTime; varying vec2 vUv; varying float vAge, vSeed, vHeat;
void main(){ vUv = uv - 0.5; vAge = uTime - aRotBirth.y; vSeed = aRotBirth.z; vHeat = aRotBirth.w; float c = cos(aRotBirth.x), s = sin(aRotBirth.x);
  vec3 p = position * vec3(aPosSize.w * aRotBirth.z, 1.0, aPosSize.w); p.xz = mat2(c, -s, s, c) * p.xz;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + vec3(aPosSize.x, 0.004, aPosSize.y), 1.0); }`;
const CHAR_F = `
uniform float uLife; varying vec2 vUv; varying float vAge, vSeed, vHeat;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){ if (vAge < 0.0 || vAge > uLife) discard;
  float r = length(vUv) * 2.0 + (n(vUv * 9.0 + vSeed * 31.0) - 0.5) * 0.55;
  float core = (1.0 - smoothstep(0.15, 1.0, r)), fade = 1.0 - smoothstep(uLife * 0.65, uLife, vAge);
  float cool = exp(-vAge * 1.5), ember = exp(-vAge * 0.45) * (1.0 - smoothstep(0.0, 0.55, r)) * n(vUv * 23.0 + vSeed * 7.0);
  vec3 glow = (vec3(5.0, 1.5, 0.3) * cool * core * core + vec3(1.6, 0.35, 0.05) * ember) * vHeat;
  float a = core * 0.72 * fade * min(1.0, vHeat + 0.35);
  gl_FragColor = vec4(vec3(0.012, 0.01, 0.009) * a + glow * fade, a); }`;

export function createSaberSparks(scene, { level = 'high', seed = 1, flashes = 3 } = {}) {
  const rng = seeded(seed);
  const span = (a, b) => a + (b - a) * rng();
  const max = SPARKS[level] ?? SPARKS.high;
  const live = [];

  // the sparks: one quad instanced per spark
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const iPos = new T.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(T.DynamicDrawUsage);
  const iVel = new T.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(T.DynamicDrawUsage);
  const iData = new T.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('iPos', iPos);
  geo.setAttribute('iVel', iVel);
  geo.setAttribute('iData', iData);
  geo.instanceCount = 0;
  const uniforms = { uStreak: { value: BURST.streak }, uSize: { value: BURST.size }, uGain: { value: BURST.gain }, uPixel: { value: 0.001 } };
  const sparks = new T.Mesh(geo, new T.ShaderMaterial({ uniforms, vertexShader: SPARK_V, fragmentShader: SPARK_F, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
  sparks.frustumCulled = false;
  sparks.renderOrder = 4;
  scene.add(sparks);

  // the flashes: lights made now, lent to the newest
  const lights = Array.from({ length: flashes }, () => {
    const l = new T.PointLight(0xffffff, 0, 10, 1.35);
    scene.add(l);
    return { l, life: 0, span: 1, peak: 0 };
  });

  // incandescent clash starburst sprites pooled at startup (additive, zero extra GLSL sites)
  const flareTex = clashTexture(96);
  const streakTex = streakTexture();
  const flares = Array.from({ length: flashes }, () => {
    const smat = new T.SpriteMaterial({ map: streakTex, color: new T.Color(4, 3.8, 3.6), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
    const streak = new T.Sprite(smat);
    streak.visible = false;
    streak.frustumCulled = false;
    streak.renderOrder = 5;
    scene.add(streak);
    const mat = new T.SpriteMaterial({
      map: flareTex,
      color: new T.Color(4, 3.8, 3.2),
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const sp = new T.Sprite(mat);
    sp.visible = false;
    sp.frustumCulled = false;
    sp.renderOrder = 5;
    scene.add(sp);
    return { sp, mat, streak, smat, life: 0, span: 1, size: 0.4, baseColor: new T.Color(1, 0.96, 0.86) };
  });

  // the scorch: CHAR.count decals, the oldest written over
  const plane = new T.PlaneGeometry(1, 1);
  plane.rotateX(-Math.PI / 2);
  const cgeo = new T.InstancedBufferGeometry();
  cgeo.index = plane.index;
  cgeo.setAttribute('position', plane.getAttribute('position'));
  cgeo.setAttribute('uv', plane.getAttribute('uv'));
  const aPosSize = new T.InstancedBufferAttribute(new Float32Array(CHAR.count * 4), 4).setUsage(T.DynamicDrawUsage);
  const aRotBirth = new T.InstancedBufferAttribute(new Float32Array(CHAR.count * 4).fill(-999), 4).setUsage(T.DynamicDrawUsage);
  cgeo.setAttribute('aPosSize', aPosSize);
  cgeo.setAttribute('aRotBirth', aRotBirth);
  cgeo.instanceCount = CHAR.count;
  const cUniforms = { uTime: { value: 0 }, uLife: { value: CHAR.life } };
  const char = new T.Mesh(cgeo, new T.ShaderMaterial({
    uniforms: cUniforms, vertexShader: CHAR_V, fragmentShader: CHAR_F,
    transparent: true, depthWrite: false, premultipliedAlpha: true,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  char.frustumCulled = false;
  char.renderOrder = -4;
  scene.add(char);
  let nextChar = 0;
  let time = 0;

  const fx = {
    // n sparks from `at` thrown about `dir` (each its own speed about `speed`, its way within `spread`), living about `life` s
    emit(at, dir, n, speed = 3.5, spread = 0.75, life = 1) {
      for (let i = 0; i < n; i++) {
        const v = speed * span(0.25, 1.25) * (rng() < 0.12 ? 1.8 : 1);
        const d = [dir.x + span(-spread, spread), dir.y + span(-spread, spread), dir.z + span(-spread, spread)];
        const l = Math.hypot(d[0], d[1], d[2]) || 1;
        const s = { p: [at.x, at.y, at.z], v: d.map((c) => (c / l) * v), life: 1, span: span(0.25, 1.1) * life * (rng() < 0.08 ? 2.2 : 1), size: span(0.6, 1.5), bounced: false };
        if (live.length >= max) live[Math.floor(rng() * max)] = s;
        else live.push(s);
      }
    },
    fire(at, color, peak = 9, spanS = 0.22) {
      let f = lights[0];
      for (const x of lights) if (x.life < f.life) f = x;
      f.l.position.copy(at);
      f.l.color.copy(color);
      f.life = 1;
      f.span = spanS;
      f.peak = peak;
    },
    // incandescent clash star at blade contact: bursts immediately and decays cleanly
    clashFlash(at, color, size = 0.42, spanS = 0.16) {
      let f = flares[0];
      for (const x of flares) if (x.life < f.life) f = x;
      f.sp.position.copy(at);
      f.baseColor.copy(color);
      f.size = size;
      f.span = spanS;
      f.life = 1;
      f.sp.visible = true;
      f.sp.scale.setScalar(size);
      f.mat.color.copy(f.baseColor).multiplyScalar(4.2);
      f.mat.opacity = 1;
      f.streak.position.copy(at);
      f.streak.visible = true;
      f.streak.scale.set(size * STREAK.wide, size * STREAK.tall, 1);
      f.smat.color.copy(f.baseColor).lerp(WHITE, 0.35).multiplyScalar(3.4);
      f.smat.opacity = 1;
    },
    // sustained crackling Saber Lock / Blade Bind discharge at crossed-blade contact (pooled, zero allocations)
    bindArc(at, dirA = null, dirB = null, intensity = 1) {
      const k = Math.max(0.25, Math.min(1.6, intensity));
      const count = Math.max(2, Math.round(4 * k));
      const vDir = { x: 0, y: 0.75, z: 0 };
      if (dirA && dirB) {
        vDir.x = (dirA.x ?? dirA[0] ?? 0) + (dirB.x ?? dirB[0] ?? 0);
        vDir.y = ((dirA.y ?? dirA[1] ?? 0) + (dirB.y ?? dirB[1] ?? 0)) + 0.9;
        vDir.z = (dirA.z ?? dirA[2] ?? 0) + (dirB.z ?? dirB[2] ?? 0);
        const l = Math.hypot(vDir.x, vDir.y, vDir.z) || 1;
        vDir.x /= l; vDir.y /= l; vDir.z /= l;
      }
      fx.emit(at, vDir, count, 3.8 + 1.8 * k, 1.05, 0.55);
      if (rng() < 0.45 * k) {
        fx.clashFlash(at, WHITE, 0.28 + 0.14 * k, 0.085);
      }
      let f = lights[0];
      for (const x of lights) if (x.life < f.life) f = x;
      f.l.position.copy(at);
      f.l.color.setRGB(1, 0.95, 0.85);
      f.life = Math.max(f.life, 0.75);
      f.span = 0.09;
      f.peak = Math.max(f.peak, 12 * k);
    },
    // a scorch at (x, z): r its radius (m), heat 0…1 how hot it is left
    burn(x, z, r, heat = 1) {
      const i = nextChar;
      nextChar = (nextChar + 1) % CHAR.count;
      aPosSize.setXYZW(i, x, z, 0, r);
      aRotBirth.setXYZW(i, rng() * Math.PI * 2, time, 0.7 + 0.6 * rng(), heat);
      aPosSize.needsUpdate = aRotBirth.needsUpdate = true;
    },
    update(dt, camera, height = 1080) {
      time += dt;
      cUniforms.uTime.value = time;
      for (let i = live.length - 1; i >= 0; i--) {
        const s = live[i];
        const was = s.life;
        const state = stepSpark(s, dt, rng);
        if (state === 'dead') {
          live[i] = live[live.length - 1];
          live.pop();
        } else if (state === 'bounced' && was > 0.45 && rng() < 0.5) {
          fx.burn(s.p[0], s.p[2], 0.01 + 0.014 * s.life, 0.3 * s.life);
        }
      }
      const n = live.length;
      for (let i = 0; i < n; i++) {
        const s = live[i];
        iPos.array.set(s.p, i * 3);
        iVel.array.set(s.v, i * 3);
        iData.array[i * 2] = s.life;
        iData.array[i * 2 + 1] = s.size;
      }
      iPos.needsUpdate = iVel.needsUpdate = iData.needsUpdate = true;
      geo.instanceCount = n;
      if (camera) uniforms.uPixel.value = (0.8 * Math.tan(T.MathUtils.degToRad(camera.fov) / 2)) / Math.max(height, 1);
      for (const f of lights) {
        f.life = Math.max(0, f.life - dt / f.span);
        f.l.intensity = f.peak * f.life * f.life;
      }
      for (const f of flares) {
        if (f.life <= 0) continue;
        f.life = Math.max(0, f.life - dt / f.span);
        const k = f.life;
        f.sp.visible = k > 0.005;
        f.sp.scale.setScalar(f.size * (0.55 + 0.75 * Math.sqrt(k)));
        f.mat.color.copy(f.baseColor).multiplyScalar(4.2 * k * k);
        f.mat.opacity = k;
        // (the streak: as wide as it came while it narrows, and gone a little before the starburst)
        f.streak.visible = f.sp.visible;
        f.streak.scale.set(f.size * STREAK.wide * (0.8 + 0.2 * k), f.size * STREAK.tall * k, 1);
        f.smat.color.copy(f.baseColor).lerp(WHITE, 0.35).multiplyScalar(3.4 * k * k * k);
        f.smat.opacity = k;
      }
    },
    live: () => live.length,
    dispose() {
      for (const m of [sparks, char]) {
        m.removeFromParent();
        m.geometry.dispose();
        m.material.dispose();
      }
      plane.dispose();
      lights.forEach((f) => f.l.removeFromParent());
      flares.forEach((f) => {
        f.sp.removeFromParent();
        f.streak.removeFromParent();
        f.mat.dispose();
        f.smat.dispose();
      });
      flareTex.dispose();
      streakTex.dispose();
    },
  };
  return fx;
}
