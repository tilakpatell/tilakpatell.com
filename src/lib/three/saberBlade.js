// A lightsaber drawn: the owner's own duel game's saber (its hilt, blade,
// glow, trail and light), ported. The hilt is built in code from lathed
// profiles in brushed metal, rubber and brass (29 cm, the grip 13.5 cm from
// its emitter end). The blade is a lathed core whose middle is a white floor
// under the colour (tone mapping clips it to white while the bloom keeps the
// hue) and whose rim is the colour, shimmering a hair along its length; round
// it a glow drawn as the light's own falloff from the blade's segment, on a
// quad turned to the eye; behind it a trail of where the blade truly was over
// the last GLOW.trailSeconds, its rows laid between the blade's real frames
// with its direction turned between them (a stroke's arc, not a fan of
// chords), fading by age; and two lights along it (at GLOW.lightAt of its
// length) in its colour, so it lights the faces, hands and floor round it.
// It flickers a little (seeded sines, the same every run), flares on a
// clash, and comes out and goes back over its ignite and retract times.
//
// A blade is posed each frame from where its hilt is gripped (./saberGrip.js):
// `pose(at, dir)` with the grip's middle and the way the blade points.
//
//   BLADE: the game's numbers (m, s, the shaders' gains)
//   COLORS: the game's blade colours (linear RGB)
//   TRAIL_ROWS: { low, mid, high, ultra } the trail's rows at each level
//   igniteShare(ext, out) → 0…1 how far out a blade is drawn at ext of its way (out: igniting, else retracting)
//   flickerAt(t, seed) → about 1 the blade's brightness at time t: within 1 ± 1.15 × BLADE.flicker
//   trailRows(history, now, rows, out) → n rows written   pure: the trail laid between the blade's frames
//     history: [{ a, b, t, on }] newest first ([x, y, z] ends); out: Float32Array(rows × 6) positions,
//     and out.ages: Float32Array(rows) each row's age over BLADE.trailSeconds
//   createSaberBlade(scene, { color, level, seed, scale }) → blade
//     blade: { root, hilt, pose(at, dir), update(dt, t), ignite(), retract(), clash(k), seg: { a, b }, prev,
//       tipSpeed, on, length, full (its length all the way out), color (linear), lights, dispose() }

import * as T from 'three';

export const BLADE = Object.freeze({
  length: 0.92, radius: 0.0115, tipTaper: 0.035, coreGain: 13, edgeGain: 5, glowRadius: 0.085, glowGain: 3,
  lightIntensity: 1.6, lightDecay: 1, lightDistance: 8, lightAt: Object.freeze([0.26, 0.74]),
  flicker: 0.045, shimmer: 0.0011, igniteTime: 0.26, retractTime: 0.36, trailSeconds: 0.07, trailGain: 0.8,
  gripOffset: 0.135,
});
export const COLORS = Object.freeze({
  azure: [0.1, 0.42, 1], emerald: [0.08, 1, 0.22], crimson: [1, 0.06, 0.04], violet: [0.55, 0.12, 1], amber: [1, 0.52, 0.06], frost: [0.62, 0.8, 1],
});
export const TRAIL_ROWS = Object.freeze({ low: 20, mid: 28, high: 40, ultra: 56 });
const MAX_ROWS = 64;

export const igniteShare = (ext, out) => (out ? 1 - Math.pow(1 - ext, 2.2) : ext * ext);

// (seeded: three sines out of step and a hashed jitter, so a run's flicker is the same every time)
const hash = (x) => {
  const s = Math.sin(x * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};
export const flickerAt = (t, seed = 0) => 1 + BLADE.flicker * (0.55 * Math.sin(t * 61 + seed) + 0.3 * Math.sin(t * 97.3 + 1.3 + seed * 2.1) + 0.3 * (hash(Math.floor(t * 120) + seed * 7.13) - 0.5));

export function trailRows(history, now, rows, out) {
  const ages = out.ages;
  const per = Math.max(1, Math.floor((rows - 1) / Math.max(history.length - 1, 1)));
  let n = 0;
  const row = (a, b, age) => {
    out.set([a[0], a[1], a[2], b[0], b[1], b[2]], n * 6);
    ages[n] = age;
    n++;
  };
  for (let f = 0; f < history.length - 1 && n < rows; f++) {
    const g = history[f];
    const x = history[f + 1];
    if (!g.on || !x.on) break;
    const lg = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1], g.b[2] - g.a[2]) || 1e-6;
    const lx = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1], x.b[2] - x.a[2]) || 1e-6;
    for (let s = 0; s < per && n < rows; s++) {
      const k = s / per;
      // the base between the two frames, the direction turned between them, the length between theirs
      const base = [0, 1, 2].map((i) => g.a[i] + (x.a[i] - g.a[i]) * k);
      const d = [0, 1, 2].map((i) => ((g.b[i] - g.a[i]) / lg) * (1 - k) + ((x.b[i] - x.a[i]) / lx) * k);
      const dl = Math.hypot(d[0], d[1], d[2]) || 1;
      const len = lg + (lx - lg) * k;
      row(base, [0, 1, 2].map((i) => base[i] + (d[i] / dl) * len), (now - (g.t + (x.t - g.t) * k)) / BLADE.trailSeconds);
    }
    if (f === history.length - 2 && n < rows) row(x.a, x.b, (now - x.t) / BLADE.trailSeconds);
  }
  return n;
}

// the shaders, the game's own
const CORE_V = `
uniform float uTime, uLen, uShimmer;
varying vec3 vN, vView;
void main(){
  vec3 p = position;
  float y = p.y * uLen;
  float wob = 0.5 * sin(y * 90.0 - uTime * 43.0) + 0.5 * sin(y * 37.0 + uTime * 71.0);
  p.xz *= 1.0 + wob * uShimmer;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vView = -mv.xyz;
  vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}`;
const CORE_F = `
uniform vec3 uColor; uniform float uCoreGain, uEdgeGain, uFlicker;
varying vec3 vN, vView;
void main(){
  float ndv = clamp(dot(normalize(vN), normalize(vView)), 0.0, 1.0);
  // a white floor under the colour: tone mapping clips the middle to white while the bloom still carries the hue
  vec3 hot = uColor * uCoreGain + vec3(2.8);
  vec3 col = mix(uColor * uEdgeGain + vec3(0.2), hot, pow(ndv, 1.2));
  gl_FragColor = vec4(col * uFlicker, 1.0);
}`;
const GLOW_V = `
uniform vec3 uA, uB; uniform float uR;
varying vec2 vQ; varying float vLen;
void main(){
  vec3 axis = uB - uA; float len = max(length(axis), 1e-4); vec3 d = axis / len;
  float along = (position.y + 0.5) * (len + 2.0 * uR) - uR;
  vec3 c = uA + d * along;
  vec3 side = cross(d, normalize(cameraPosition - c));
  float sl = length(side); side = sl > 1e-3 ? side / sl : vec3(1.0, 0.0, 0.0);
  vec3 p = c + side * position.x * 2.0 * uR;
  vQ = vec2(position.x * 2.0 * uR, along); vLen = len;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const GLOW_F = `
uniform vec3 uColor; uniform float uR, uGain, uFlicker;
varying vec2 vQ; varying float vLen;
void main(){
  float x = length(vec2(vQ.x, vQ.y - clamp(vQ.y, 0.0, vLen))) / uR;
  float g = exp(-x * 8.0) + 0.3 * exp(-x * 3.0);
  g *= 1.0 - smoothstep(0.5, 1.0, x);
  gl_FragColor = vec4(uColor * g * uGain * uFlicker, 1.0);
}`;
const TRAIL_V = `
attribute float aAge, aV; varying float vAge, vV;
void main(){ vAge = aAge; vV = aV; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const TRAIL_F = `
uniform vec3 uColor; uniform float uGain; varying float vAge, vV;
void main(){
  float k = clamp(1.0 - vAge, 0.0, 1.0);
  float a = k * k * k * smoothstep(0.0, 0.3, vV) * (1.0 - smoothstep(0.9, 1.0, vV)) * (0.35 + 0.65 * vV);
  vec3 col = mix(uColor, vec3(1.0), 0.45 * k * k * k * k);
  gl_FragColor = vec4(col * a * uGain, 1.0);
}`;

// the brushed metal's grain: streaks along the hilt (seeded, the same every time)
function brushed(seed) {
  let s = seed * 9301 + 49297;
  const rand = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const w = 64;
  const h = 512;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = 150 + rand() * 70 + (rand() < 0.05 ? 30 : 0);
    for (let x = 0; x < w; x++) data.set([v, v, v, 255], (y * w + x) * 4);
  }
  for (let n = 0; n < 260; n++) {
    const v = 120 + rand() * 120;
    const y = Math.floor(rand() * h);
    const x0 = Math.floor(rand() * w);
    const len = 6 + Math.floor(rand() * 30);
    for (let x = x0; x < Math.min(w, x0 + len); x++) {
      const i = (y * w + x) * 4;
      const m = data[i] * 0.65 + v * 0.35;
      data[i] = data[i + 1] = data[i + 2] = m;
    }
  }
  const t = new T.DataTexture(data, w, h, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

function lathed(points, material, segments = 56) {
  const m = new T.Mesh(new T.LatheGeometry(points.map(([r, y]) => new T.Vector2(r, y)), segments), material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// the hilt, the game's: pommel, ribbed grip, body with its brass ring, a neck, three fins, the shroud and the emitter
function buildHilt(emitter, seed) {
  const g = new T.Group();
  const grain = brushed(seed);
  const steel = new T.MeshStandardMaterial({ color: 0xc4c8ce, metalness: 1, roughness: 0.5, roughnessMap: grain, bumpMap: grain, bumpScale: 0.4, side: T.DoubleSide });
  const dark = new T.MeshStandardMaterial({ color: 0x252a2b, metalness: 1, roughness: 0.62, roughnessMap: grain, side: T.DoubleSide });
  const rubber = new T.MeshStandardMaterial({ color: 0x0b0b0c, metalness: 0, roughness: 0.86, side: T.DoubleSide });
  const brass = new T.MeshStandardMaterial({ color: 0xb48a3a, metalness: 1, roughness: 0.34, roughnessMap: grain, side: T.DoubleSide });
  g.add(lathed([[0, -0.29], [0.014, -0.29], [0.019, -0.285], [0.021, -0.276], [0.021, -0.263], [0.0178, -0.257], [0.0178, -0.25]], dark));
  const ribs = [];
  for (let h = 0; h < 9; h++) {
    const y = -0.25 + h * 0.01467;
    ribs.push([0.0162, y], [0.0162, y + 0.004], [0.0186, y + 0.0055], [0.0186, y + 0.0125], [0.0162, y + 0.014]);
  }
  ribs.push([0.0162, -0.118]);
  g.add(lathed(ribs, rubber));
  g.add(lathed([[0.0165, -0.118], [0.0195, -0.115], [0.0195, -0.097], [0.0195, -0.079], [0.0195, -0.062], [0.0183, -0.06], [0.0183, -0.052], [0.0195, -0.05], [0.0195, -0.04], [0.015, -0.036], [0.0135, -0.036]], steel));
  g.add(lathed([[0.0196, -0.095], [0.0213, -0.093], [0.0213, -0.083], [0.0196, -0.081]], brass));
  g.add(lathed([[0.0135, -0.036], [0.0135, -0.014]], dark));
  for (const y of [-0.031, -0.025, -0.019]) g.add(lathed([[0.0135, y - 0.0012], [0.0186, y - 0.0012], [0.0186, y + 0.0012], [0.0135, y + 0.0012]], steel));
  g.add(lathed([[0.0135, -0.014], [0.0205, -0.01], [0.0216, 0.004], [0.0198, 0.0062], [0.0152, 0.0062], [0.0136, -0.004], [0, -0.004]], steel));
  const box = new T.Mesh(new T.BoxGeometry(0.011, 0.036, 0.015), dark);
  box.position.set(0.0215, -0.066, 0);
  box.castShadow = true;
  g.add(box);
  const button = new T.Mesh(new T.CylinderGeometry(0.0034, 0.0034, 0.003, 20), new T.MeshStandardMaterial({ color: 0x7a0c0c, metalness: 0.2, roughness: 0.4, emissive: 0xff1810, emissiveIntensity: 0.5 }));
  button.rotation.z = Math.PI / 2;
  button.position.set(0.0282, -0.058, 0);
  g.add(button);
  const lamp = new T.Mesh(new T.CylinderGeometry(0.0016, 0.0016, 0.002, 12), emitter);
  lamp.rotation.z = Math.PI / 2;
  lamp.position.set(0.0275, -0.076, 0);
  g.add(lamp);
  const mouth = new T.Mesh(new T.CircleGeometry(0.0134, 32), emitter);
  mouth.rotation.x = -Math.PI / 2;
  mouth.position.y = -0.0036;
  g.add(mouth);
  return { group: g, owned: [grain, steel, dark, rubber, brass, button.material] };
}

const UP = new T.Vector3(0, 1, 0);

export function createSaberBlade(scene, { color = 'azure', level = 'high', seed = 0, scale = 1 } = {}) {
  const rgb = COLORS[color] ?? COLORS.azure;
  const tint = new T.Color(rgb[0], rgb[1], rgb[2]);
  const root = new T.Group();
  root.name = `saber-${color}`;
  scene.add(root);
  const emitter = new T.MeshBasicMaterial({ color: new T.Color(rgb[0] * 3 + 0.4, rgb[1] * 3 + 0.4, rgb[2] * 3 + 0.4), toneMapped: false });
  const hilt = buildHilt(emitter, seed + 1);
  hilt.group.scale.setScalar(scale);
  root.add(hilt.group);

  // the core: a lathe of unit length, its tip rounded over the last tipTaper
  const r = BLADE.radius;
  const profile = [new T.Vector2(r, 0)];
  for (let c = 0; c <= 10; c++) {
    const u = (c / 10) * (Math.PI / 2);
    profile.push(new T.Vector2(r * Math.cos(u) + 1e-5, 1 - BLADE.tipTaper + BLADE.tipTaper * Math.sin(u)));
  }
  const uCore = { uColor: { value: tint }, uCoreGain: { value: BLADE.coreGain }, uEdgeGain: { value: BLADE.edgeGain }, uFlicker: { value: 1 }, uTime: { value: 0 }, uLen: { value: BLADE.length }, uShimmer: { value: BLADE.shimmer / r } };
  const core = new T.Mesh(new T.LatheGeometry(profile, 24), new T.ShaderMaterial({ uniforms: uCore, vertexShader: CORE_V, fragmentShader: CORE_F, side: T.DoubleSide }));
  core.frustumCulled = false;
  root.add(core);

  const seg = { a: new T.Vector3(), b: new T.Vector3() };
  const prev = { a: new T.Vector3(), b: new T.Vector3() };
  const added = { transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide };
  const uGlow = { uA: { value: seg.a }, uB: { value: seg.b }, uR: { value: BLADE.glowRadius }, uColor: { value: tint }, uGain: { value: BLADE.glowGain }, uFlicker: { value: 1 } };
  const glow = new T.Mesh(new T.PlaneGeometry(1, 1, 1, 1), new T.ShaderMaterial({ uniforms: uGlow, vertexShader: GLOW_V, fragmentShader: GLOW_F, ...added }));
  glow.frustumCulled = false;
  glow.renderOrder = 3;
  scene.add(glow);

  // the trail: MAX_ROWS rows of two vertices, the base (aV 0) and the tip (aV 1)
  const tPos = new Float32Array(MAX_ROWS * 6);
  tPos.ages = new Float32Array(MAX_ROWS);
  const posAttr = new T.BufferAttribute(tPos, 3).setUsage(T.DynamicDrawUsage);
  const ageAttr = new T.BufferAttribute(new Float32Array(MAX_ROWS * 2), 1).setUsage(T.DynamicDrawUsage);
  const v = new Float32Array(MAX_ROWS * 2);
  const index = [];
  for (let i = 0; i < MAX_ROWS; i++) v[i * 2 + 1] = 1;
  for (let i = 0; i < MAX_ROWS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  const trailGeo = new T.BufferGeometry();
  trailGeo.setAttribute('position', posAttr);
  trailGeo.setAttribute('aAge', ageAttr);
  trailGeo.setAttribute('aV', new T.BufferAttribute(v, 1));
  trailGeo.setIndex(index);
  trailGeo.setDrawRange(0, 0);
  const uTrail = { uColor: { value: tint }, uGain: { value: BLADE.trailGain } };
  const trail = new T.Mesh(trailGeo, new T.ShaderMaterial({ uniforms: uTrail, vertexShader: TRAIL_V, fragmentShader: TRAIL_F, ...added }));
  trail.frustumCulled = false;
  trail.renderOrder = 2;
  scene.add(trail);
  const rows = Math.min(TRAIL_ROWS[level] ?? TRAIL_ROWS.high, MAX_ROWS);
  const history = [];

  // its light: two lights along it, a touch whiter than the blade
  const lightColor = tint.clone().lerp(new T.Color(1, 1, 1), 0.06);
  const lights = BLADE.lightAt.map(() => {
    const l = new T.PointLight(lightColor, 0, BLADE.lightDistance, BLADE.lightDecay);
    l.castShadow = false;
    scene.add(l);
    return l;
  });

  const dir = new T.Vector3(0, 1, 0);
  let ext = 1;
  let target = 1;
  let flash = 0;
  let first = true;
  const blade = {
    root, hilt: hilt.group, seg, prev, lights, tipSpeed: 0, on: true, length: BLADE.length, full: BLADE.length, color: tint,
    pose(at, way) {
      dir.copy(way).normalize();
      root.position.copy(at).addScaledVector(dir, BLADE.gripOffset * scale);
      root.quaternion.setFromUnitVectors(UP, dir);
    },
    ignite() { if (target !== 1) { target = 1; flash = 1; } },
    retract() { target = 0; },
    // a clash's flare on the blade: k 0…1
    clash(k = 1) { flash = Math.max(flash, k); },
    update(dt, t) {
      const rate = target > ext ? 1 / BLADE.igniteTime : 1 / BLADE.retractTime;
      ext = T.MathUtils.clamp(ext + Math.sign(target - ext) * rate * dt, 0, 1);
      const share = igniteShare(ext, target === 1);
      blade.length = BLADE.length * share;
      blade.on = blade.length > 0.02;
      flash = Math.max(0, flash - dt * 4);
      const flicker = flickerAt(t, seed);
      // (a still frame, dt 0, keeps the last frame's blade as where it came from)
      if (dt > 0) {
        prev.a.copy(seg.a);
        prev.b.copy(seg.b);
      }
      root.updateMatrixWorld(true);
      seg.a.copy(root.position).addScaledVector(dir, 0.002);
      seg.b.copy(seg.a).addScaledVector(dir, Math.max(blade.length, 1e-4));
      if (first) {
        prev.a.copy(seg.a);
        prev.b.copy(seg.b);
        first = false;
      }
      if (dt > 0) blade.tipSpeed = prev.b.distanceTo(seg.b) / dt;
      core.visible = glow.visible = blade.on;
      core.scale.set(1, Math.max(blade.length, 1e-4), 1);
      uCore.uTime.value = t;
      uCore.uLen.value = blade.length;
      uCore.uFlicker.value = flicker * (1 + flash * 0.6);
      uGlow.uFlicker.value = flicker * share * (1 + flash * 1.5);
      const lit = share * flicker * (1 + flash * 0.8);
      lights.forEach((l, i) => {
        l.intensity = BLADE.lightIntensity * lit;
        l.position.copy(seg.a).addScaledVector(dir, blade.length * BLADE.lightAt[i]);
      });
      emitter.color.setRGB(rgb[0] * 3 * share + 0.02, rgb[1] * 3 * share + 0.02, rgb[2] * 3 * share + 0.02);
      // the trail: this frame kept (one within 4 ms of the last replaces it), the old let go past 1.5 trails
      if (dt > 0 || !history.length) {
        const frame = { a: seg.a.toArray(), b: seg.b.toArray(), t, on: blade.on };
        if (history.length > 1 && t - history[1].t < 0.004) history[0] = frame;
        else history.unshift(frame);
        while (history.length > 2 && t - history[history.length - 1].t > BLADE.trailSeconds * 1.5) history.pop();
      }
      const n = trailRows(history, t, rows, tPos);
      for (let i = 0; i < n; i++) ageAttr.array[i * 2] = ageAttr.array[i * 2 + 1] = tPos.ages[i];
      posAttr.needsUpdate = ageAttr.needsUpdate = true;
      trailGeo.setDrawRange(0, Math.max(0, (n - 1) * 6));
    },
    dispose() {
      root.removeFromParent();
      glow.removeFromParent();
      trail.removeFromParent();
      lights.forEach((l) => l.removeFromParent());
      for (const m of [core, glow, trail]) {
        m.geometry.dispose();
        m.material.dispose();
      }
      emitter.dispose();
      hilt.owned.forEach((o) => o.dispose());
      hilt.group.traverse((o) => o.geometry?.dispose());
    },
  };
  return blade;
}
