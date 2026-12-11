// The sparks out of a ship's exhaust, themed by whose it is
// (exhaustSparkRules.js): a fire's embers, a Star Wars drive's flare, portal
// fluid's green sparks and swirls. One draw for all of them: each is a quad
// laid by the CPU (a spark stretched by its own jet of gas, an ember
// or a flare facing the camera, a swirl square to the flame, an arc from the
// nozzle's rim), its look picked in the shader by its kind. What's shed lives
// in the space the ship flies through, not on the ship: carried on with the
// ship's motion as it is now and the exhaust's push on top, so a turn leaves
// it fanning off behind, and a change of speed neither flings it off behind
// nor throws it out past the nose (carried at the speed it was shed with, it
// did both: the owner, 2026-12-11, “because of the acceleration and
// decelerate effect the effects of the exhaust flame unique to the ships
// are messed up”). A flare is held at its nozzle
// instead, laid afresh each frame it burns. The quads are written round the
// camera, as engines.js's are (far out on the map a float32 is wider than a
// spark).
//
// createExhaustSparks({ parent, max, density }) → { mesh, bank(list,
//   themes), paint(bank, colours), shed(bank, dt, burn), update(dt, t,
//   camera, viewport), clear(), count, census(), dispose() }
//   list: a bank's nozzles (engines.js's { at, r, heightRatio, aft }), in the
//   ship's pivot; themes: each nozzle's theme; colours: each one's engine
//   colour (a THREE.Color, for a flare's own colours);
//   burn: { local (the pivot in the parent's space), throttle, boost, power,
//   lengths (each nozzle's flame length in the parent's units, from
//   engines.js's handle), velocity (the ship's, in the parent's units a
//   second), shipLength (in the parent's units), rings (whether its portal
//   fluid blows rings: the main engines only) }
//   density: a share of every rate (a weak device's half; a flare is one a
//   nozzle, whatever the device)

import * as THREE from 'three';
import { RING_BOOST, SPARK_KINDS, SPARK_PEAK, SPARK_POOL, SPARK_THEMES, bankUnits, flareFacing, flareFlicker, flareLight, rampAt, ringEvery, sparkFade, sparkRate } from './exhaustSparkRules';

const AFT = [0, 0, 1]; // (a hero ship's stern, in its pivot: shipExhaust.js's)
// (where down its flame each kind is born, as shares of its length: sparks out of the flame's body, not its lip)
const BORN = { spark: [0.02, 0.4], mote: [0.1, 0.6], ring: [0.03, 0.06], arc: [0, 0] };
// the smallest a nozzle's sparks are drawn, as a share of its ship (the Falcon's band sections are a thread wide)
const LEAST = 0.03;
// (no spark thinner on the screen, nor a glint or a flare smaller, its light in the middle third of its quad: a smaller one is widened and dimmed to match)
const MIN_PX = 1.4;
const MIN_GLINT_PX = 3.5;
const MIN_FLARE_PX = 7;
const KINDS = ['spark', 'mote', 'arc'];
// room for a flare at each nozzle a ship burns, over its pool (the Falcon's band is thirteen, a booster bank a few more)
const FLARE_ROOM = 32;
// (a flare sits a little out of its nozzle's mouth, in nozzle radii: in front of the hull it's set in)
const FLARE_OUT = 0.3;

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec3 iU;
attribute vec3 iV;
attribute vec3 iCol;
attribute vec4 iData;
uniform float uHalfH;
varying vec2 vUv;
varying vec3 vCol;
varying vec4 vData;
void main() {
  vUv = position.xy;
  vData = iData;
  vec4 c = modelViewMatrix * vec4(iPos, 1.0);
  vec3 U = mat3(modelViewMatrix) * iU;
  vec3 V = mat3(modelViewMatrix) * iV;
  // a spark, a glint or a flare smaller than the floor is widened to it and dimmed by as much
  float dim = 1.0;
  if (iData.x < 2.5) {
    float px = length(V) * projectionMatrix[1][1] * uHalfH / max(-c.z, 1e-4);
    float least = iData.x > 1.5 ? ${MIN_FLARE_PX.toFixed(2)} : iData.x > 0.5 ? ${MIN_GLINT_PX.toFixed(2)} : ${MIN_PX.toFixed(2)};
    float lift = max(1.0, least / max(px, 1e-6));
    V *= lift;
    if (iData.x > 0.5) U *= lift;
    dim = iData.x > 0.5 ? 1.0 / (lift * lift) : 1.0 / lift;
  }
  vCol = iCol * dim;
  c.xyz += U * position.x + V * position.y;
  gl_Position = projectionMatrix * c;
}`;

const FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec3 vCol;
varying vec4 vData; // kind, age (0 fresh to 1 spent), seed, a flare's width over its height
void main() {
  float kind = vData.x;
  float age = vData.y;
  float seed = vData.z;
  vec2 uv = vUv;
  float level = max(vCol.r, max(vCol.g, vCol.b));
  vec3 white = vec3(level);
  vec3 c = vec3(0.0);
  if (kind < 0.5) {
    // a spark: a white-hot head at its leading end, smeared back along its
    // motion into a tail in its colour
    float across = exp(-uv.y * uv.y * 5.0);
    float along = smoothstep(-1.0, 0.6, uv.x) * (1.0 - smoothstep(0.88, 1.0, uv.x));
    float hx = uv.x - 0.7;
    float head = exp(-(hx * hx * 16.0 + uv.y * uv.y * 7.0));
    c = vCol * across * along * 0.7 + mix(vCol, white, 0.65) * head;
  } else if (kind < 1.5) {
    // an ember: a soft point, twinkling
    float d2 = dot(uv, uv);
    float g = exp(-d2 * 9.0);
    float twinkle = 0.65 + 0.35 * sin(uTime * 19.0 + seed * 40.0);
    c = (vCol * g + mix(vCol, white, 0.5) * exp(-d2 * 40.0) * 0.6) * twinkle;
  } else if (kind < 2.5) {
    // a sublight flare, as a film camera saw an engine: a white-hot core, a
    // halo in the engine's colour round it and a thin anamorphic streak
    // across the frame, fading to its ends (its quad is wide: the core and
    // the halo are kept round)
    vec2 p = vec2(uv.x * vData.w, uv.y);
    float d2 = dot(p, p);
    float core = exp(-d2 * 26.0);
    float halo = exp(-d2 * 6.0) * 0.55;
    float ax = 1.0 - abs(uv.x);
    float streak = exp(-uv.y * uv.y * 160.0) * ax * ax * 0.75;
    c = mix(vCol, white, 0.75) * core + vCol * (halo + streak);
  } else if (kind < 3.5) {
    // a portal ring: a swirling band and a faint spiral turning inside it
    float r = length(uv);
    float a = atan(uv.y, uv.x);
    float bx = (r - 0.84) / 0.09; // (squared by a product: GLSL's pow of a negative is undefined)
    float band = exp(-bx * bx);
    float swirl = 0.55 + 0.45 * sin(a * 2.0 + (1.0 - r) * 9.0 - uTime * 9.0 + seed * 6.0);
    float spiral = (1.0 - smoothstep(0.15, 0.86, r)) * (0.5 + 0.5 * sin(a + r * 14.0 - uTime * 7.0 + seed * 4.0)) * 0.3;
    c = vCol * (band * swirl * 1.15 + spiral) + white * band * swirl * 0.3;
  } else {
    // ion discharge: a jagged bolt from the rim, flickering to a new path
    // thirty times a second, pinned at both ends
    float x = uv.x;
    float k = floor(uTime * 30.0);
    float y0 = (sin(x * 7.1 + seed * 13.0 + k * 1.7) * 0.5 + sin(x * 15.3 + seed * 7.0 + k * 2.9) * 0.3 + sin(x * 31.0 + seed * 3.0 + k * 5.1) * 0.2) * 0.42 * (1.0 - x * x);
    float dy = uv.y - y0;
    float core = exp(-dy * dy / 0.0035);
    float glow = exp(-dy * dy / 0.06) * 0.45;
    float taper = 1.0 - pow(abs(x), 8.0);
    c = (white * core * 0.9 + vCol * (core * 0.6 + glow)) * taper;
  }
  gl_FragColor = vec4(c, 1.0);
}`;

// a theme's colour stop as linear rgb: a colour, or a word for the engine's own
function stop(word, engine) {
  const lit = new THREE.Color(engine ?? '#ffffff');
  const most = Math.max(lit.r, lit.g, lit.b, 1e-4);
  const tint = [lit.r / most, lit.g / most, lit.b / most];
  if (word === 'engine') return tint;
  if (word === 'pale') return tint.map((v) => v + (1 - v) * 0.55);
  if (word === 'deep') return tint.map((v) => v * v * 0.7);
  const c = new THREE.Color(word);
  return [c.r, c.g, c.b];
}

const lerp = (a, b, f) => a + (b - a) * f;
const pick = (range, f) => (Array.isArray(range) ? lerp(range[0], range[1], f) : range);

export function createExhaustSparks({ parent, max = SPARK_POOL, density = 1 } = {}) {
  const plane = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = plane.index;
  geo.setAttribute('position', plane.attributes.position);
  const room = max + FLARE_ROOM;
  const attr = (n) => new THREE.InstancedBufferAttribute(new Float32Array(room * n), n).setUsage(THREE.DynamicDrawUsage);
  const iPos = attr(3);
  const iU = attr(3);
  const iV = attr(3);
  const iCol = attr(3);
  const iData = attr(4);
  geo.setAttribute('iPos', iPos);
  geo.setAttribute('iU', iU);
  geo.setAttribute('iV', iV);
  geo.setAttribute('iCol', iCol);
  geo.setAttribute('iData', iData);
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uTime: { value: 0 }, uHalfH: { value: 360 } },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5; // (over the flames, engines.js's 4: a spark crosses in front of its own fire)
  mesh.name = 'exhaust-sparks';
  mesh.visible = false;
  parent?.add(mesh);

  // the pool: made once, used again (nothing made a frame)
  const pool = Array.from({ length: max }, () => ({
    live: false,
    kind: 0,
    age: 0,
    life: 1,
    seed: 0,
    at: new THREE.Vector3(), // its carrier, in the parent's space
    mouth: null, // the current nozzle this particle came from
    reach: 0,
    rel: new THREE.Vector3(), // the exhaust's push, which drags away
    u: new THREE.Vector3(),
    v: new THREE.Vector3(),
    ext: new THREE.Vector3(), // (an arc: from its root to its tip)
    rho: 0,
    rhoVel: 0,
    phase: 0,
    swirl: 0,
    drag: 0,
    size: 0,
    grow: 0,
    streak: 0,
    peak: 1,
    ramp: null,
  }));
  let next = 0;
  let alive = 0;
  // the flares held this frame: laid by shed, drawn by update, then let go
  const flares = Array.from({ length: FLARE_ROOM }, () => ({ at: new THREE.Vector3(), aft: new THREE.Vector3(), size: 0, aspect: 1, light: 0, seed: 0, colour: null }));
  let held = 0;
  let drawn = 0;
  const nozzle = new THREE.Vector3();
  const aft = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  const vel = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const U = new THREE.Vector3();
  const V = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const inv = new THREE.Matrix4();
  const carry = new THREE.Vector3(); // the ship's motion now (the last shed's), which carries all it has shed

  function slot() {
    const p = pool[next];
    next = (next + 1) % max;
    if (!p.live) alive++;
    return p;
  }

  // one particle of `kind` off nozzle `i` of a bank's group
  function spawn(bank, group, kind, i, burn) {
    const e = bank.list[i];
    const look = SPARK_THEMES[group.theme][kind];
    const { local } = burn;
    const scale = side.setFromMatrixColumn(local, 0).length();
    nozzle.copy(bank.mouths[i]);
    aft.fromArray(e.aft ?? AFT).transformDirection(local);
    // (across the nozzle: the ship's own sideways and up, square to its stern)
    side.setFromMatrixColumn(local, 0).normalize();
    side.addScaledVector(aft, -side.dot(aft)).normalize();
    up.crossVectors(aft, side).normalize();
    const r = e.r * scale;
    const rh = r * (e.heightRatio ?? 1);
    const ref = Math.max(r, LEAST * (burn.shipLength ?? 0));
    const L = burn.lengths?.[i] || r * 13;
    const p = slot();
    p.live = true;
    p.kind = SPARK_KINDS[kind];
    p.age = 0;
    p.life = pick(look.life, Math.random());
    p.seed = Math.random();
    p.ramp = group.ramps[i][kind];
    p.peak = Math.min(look.peak, SPARK_PEAK);
    p.drag = look.drag;
    p.streak = look.streak;
    p.swirl = look.swirl * (Math.random() < 0.5 ? 1 : 1.25);
    p.mouth = bank.mouths[i];
    p.reach = Math.max(2 * L, burn.shipLength ?? 0);
    p.u.copy(side);
    p.v.copy(up);
    p.rho = 0;
    p.rhoVel = 0;
    p.phase = Math.random() * Math.PI * 2;
    p.ext.set(0, 0, 0);
    const [z0, z1] = BORN[kind];
    const ox = (Math.random() * 2 - 1) * r * 0.6;
    const oy = (Math.random() * 2 - 1) * rh * 0.6;
    p.at.copy(nozzle).addScaledVector(aft, L * lerp(z0, z1, Math.random()));
    if (kind === 'arc') {
      // from a point on the rim, out and aft: ion discharge jumping off the nozzle
      const a = Math.random() * Math.PI * 2;
      p.at.copy(nozzle).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * rh);
      const reach = pick(look.length, Math.random()) * ref;
      dir.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)).multiplyScalar(lerp(0.9, 1.4, Math.random())).addScaledVector(aft, lerp(0.15, 0.6, Math.random()));
      p.ext.copy(dir.normalize()).multiplyScalar(reach);
      p.rel.set(0, 0, 0);
      p.size = look.size * ref;
      return;
    }
    if (kind === 'ring') {
      p.rel.copy(aft).multiplyScalar(L * pick(look.speed, Math.random()));
      p.size = look.size[0] * ref;
      p.grow = look.size[1] * ref;
      return;
    }
    // off the axis by up to its cone (a share flung wider), at its speed in its flame's lengths a second
    const wide = Math.random() < look.wide ? 3 : 1;
    const theta = look.cone * wide * Math.sqrt(Math.random());
    const phi = Math.random() * Math.PI * 2;
    const speed = L * pick(look.speed, Math.random());
    const along = Math.cos(theta) * speed;
    const out = Math.sin(theta) * speed;
    p.size = pick(look.size, Math.random()) * ref;
    p.grow = 0;
    if (look.swirl) {
      // winding round the flame: its offset from the axis turns, and widens as it's flung out
      p.rho = Math.hypot(ox, oy);
      p.phase = Math.atan2(oy, ox);
      p.rhoVel = out;
      p.rel.copy(aft).multiplyScalar(along);
    } else {
      p.at.addScaledVector(side, ox).addScaledVector(up, oy);
      dir.copy(aft).multiplyScalar(Math.cos(theta)).addScaledVector(side, Math.sin(theta) * Math.cos(phi)).addScaledVector(up, Math.sin(theta) * Math.sin(phi));
      p.rel.copy(dir).multiplyScalar(speed);
    }
  }

  // Where a particle is drawn, and how it moves through the exhaust. The ship's
  // carried velocity moves its position but must not stretch the spark across the view.
  function placed(p, out, moving) {
    out.copy(p.at);
    moving.copy(p.rel);
    if (p.rho > 0 || p.rhoVel > 0) {
      const c = Math.cos(p.phase);
      const s = Math.sin(p.phase);
      out.addScaledVector(p.u, p.rho * c).addScaledVector(p.v, p.rho * s);
      moving.addScaledVector(p.u, p.rhoVel * c - p.rho * p.swirl * s).addScaledVector(p.v, p.rhoVel * s + p.rho * p.swirl * c);
    }
  }

  // a sublight flare at each of a group's nozzles, for this frame (a band of many as four engines' worth of light)
  function hold(bank, group, look, burn) {
    const { local } = burn;
    const scale = side.setFromMatrixColumn(local, 0).length();
    const share = (bankUnits(group.nozzles.length) / group.nozzles.length) * burn.power * flareLight(burn.throttle, burn.boost);
    for (const i of group.nozzles) {
      if (held >= FLARE_ROOM) return;
      const e = bank.list[i];
      const f = flares[held++];
      const r = e.r * scale;
      f.aft.fromArray(e.aft ?? AFT).transformDirection(local);
      f.at.fromArray(e.at).applyMatrix4(local).addScaledVector(f.aft, r * FLARE_OUT);
      f.size = look.size * Math.max(r * Math.max(1, e.heightRatio ?? 1), LEAST * (burn.shipLength ?? 0));
      f.aspect = look.aspect;
      f.light = Math.min(look.peak, SPARK_PEAK) * share;
      f.seed = i * 0.37 + group.nozzles.length;
      f.colour = group.ramps[i].flare[1];
    }
  }

  // each nozzle's colour stops, for its engine's colour (a flare's are the engine's own)
  function paint(bank, colours) {
    if (!bank) return;
    for (const g of bank.groups) {
      const looks = SPARK_THEMES[g.theme];
      for (const i of g.nozzles) {
        g.ramps[i] = {};
        for (const kind of Object.keys(looks)) g.ramps[i][kind] = looks[kind].ramp.map((w) => stop(w, colours[i] ?? bank.list[i].colour));
      }
    }
  }

  return {
    mesh,
    get count() {
      return alive;
    },
    // how many of each kind are alive (for the tests and the preview)
    census() {
      const out = Object.fromEntries(Object.keys(SPARK_KINDS).map((k) => [k, 0]));
      const names = Object.keys(SPARK_KINDS);
      for (const p of pool) if (p.live) out[names[p.kind]]++;
      out.flare = drawn;
      return out;
    },
    // a bank of nozzles, each with its theme, grouped by theme
    bank(list, themes) {
      const groups = [];
      list.forEach((e, i) => {
        const theme = themes[i];
        if (!theme || !SPARK_THEMES[theme]) return;
        let g = groups.find((x) => x.theme === theme);
        if (!g) groups.push((g = { theme, nozzles: [], owed: { spark: 0, mote: 0, arc: 0 }, ringIn: 0, ramps: [] }));
        g.nozzles.push(i);
      });
      const bank = { list, groups, mouths: list.map(() => new THREE.Vector3()) };
      paint(bank, []);
      return bank;
    },
    paint,
    // what a bank sheds this frame, by how hard it burns
    shed(bank, dt, burn) {
      if (!bank) return;
      for (let i = 0; i < bank.list.length; i++) bank.mouths[i].fromArray(bank.list[i].at).applyMatrix4(burn.local);
      if (burn.velocity) carry.copy(burn.velocity);
      else carry.set(0, 0, 0);
      if (!(dt > 0) || !(burn.power > 0)) return;
      const share = density * burn.power;
      for (const g of bank.groups) {
        const looks = SPARK_THEMES[g.theme];
        const units = bankUnits(g.nozzles.length);
        if (looks.flare) hold(bank, g, looks.flare, burn);
        for (const kind of KINDS) {
          const look = looks[kind];
          if (!look) continue;
          g.owed[kind] += sparkRate(look, burn.throttle, burn.boost) * units * share * dt;
          // (a hitch's worth at most: a frame long after the last isn't a burst)
          g.owed[kind] = Math.min(g.owed[kind], 24);
          while (g.owed[kind] >= 1) {
            g.owed[kind] -= 1;
            spawn(bank, g, kind, g.nozzles[Math.floor(Math.random() * g.nozzles.length)], burn);
          }
        }
        // portal fluid blown off the main nozzles in rings, as it boosts
        if (looks.ring && burn.rings && burn.boost >= RING_BOOST && g.nozzles.length <= 4) {
          g.ringIn -= dt;
          if (g.ringIn <= 0) {
            g.ringIn = ringEvery(burn.boost);
            for (const i of g.nozzles) spawn(bank, g, 'ring', i, burn);
          }
        } else g.ringIn = 0;
      }
    },
    update(dt, t, camera, viewport = 720) {
      mat.uniforms.uTime.value = t;
      mat.uniforms.uHalfH.value = viewport / 2;
      const step = Math.max(0, Math.min(dt || 0, 0.25));
      if (!alive && !held) {
        mesh.visible = false;
        geo.instanceCount = 0;
        drawn = 0;
        return;
      }
      // the camera, in the parent's space: the quads are written round it
      inv.copy(mesh.parent?.matrixWorld ?? inv.identity()).invert();
      eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv);
      camRight.setFromMatrixColumn(camera.matrixWorld, 0).transformDirection(inv);
      camUp.setFromMatrixColumn(camera.matrixWorld, 1).transformDirection(inv);
      mesh.position.copy(eye);
      let n = 0;
      for (const p of pool) {
        if (!p.live) continue;
        // The birth position is on this frame’s nozzle, already at the end of the ship’s step.
        const carried = p.age > 0 ? step : 0;
        p.age += step;
        if (p.age >= p.life) {
          p.live = false;
          alive--;
          continue;
        }
        // the exhaust's push dies away; the ship's motion, as it is now, carries it on
        const keep = Math.exp(-p.drag * step);
        p.at.addScaledVector(carry, carried).addScaledVector(p.rel, step);
        p.rel.multiplyScalar(keep);
        p.rho += p.rhoVel * step;
        p.rhoVel *= keep;
        p.phase += p.swirl * step;
        const k = p.age / p.life;
        placed(p, pos, vel);
        // (a hitch, or a turn hard about, can still leave gas off its exhaust:
        // it goes dark past its reach instead of drawing a second, distant trail)
        const distance = pos.distanceTo(p.mouth);
        if (distance >= p.reach) {
          p.live = false;
          alive--;
          continue;
        }
        const inPlume = 1 - THREE.MathUtils.smoothstep(distance, 0.75 * p.reach, p.reach);
        toCam.copy(eye).sub(pos).normalize();
        if (p.kind === SPARK_KINDS.spark) {
          // smeared along its motion across the screen, its head where it is
          vel.addScaledVector(toCam, -vel.dot(toCam));
          const smear = vel.length() * p.streak;
          const half = Math.max(smear / 2, p.size);
          if (vel.lengthSq() > 1e-20) U.copy(vel).normalize();
          else U.copy(camRight);
          V.crossVectors(U, toCam).normalize().multiplyScalar(p.size);
          pos.addScaledVector(U, -(half - p.size));
          U.multiplyScalar(half);
        } else if (p.kind === SPARK_KINDS.ring) {
          const r = lerp(p.size, p.grow, 1 - (1 - k) * (1 - k));
          U.copy(p.u).multiplyScalar(r);
          V.copy(p.v).multiplyScalar(r);
        } else if (p.kind === SPARK_KINDS.arc) {
          // from its root to its tip, as wide as its bolt wanders
          U.copy(p.ext).multiplyScalar(0.5);
          pos.addScaledVector(p.ext, 0.5);
          V.crossVectors(p.ext, toCam).normalize().multiplyScalar(Math.max(0.3 * p.ext.length(), p.size));
        } else {
          const s = p.size * (1 + p.grow * k);
          U.copy(camRight).multiplyScalar(s);
          V.copy(camUp).multiplyScalar(s);
        }
        const [r, g, b] = rampAt(p.ramp, k);
        // (an arc is all flash: no rise, gone as it ends; a spark flickers as it burns)
        const fade = p.kind === SPARK_KINDS.arc ? 1 - k * k : sparkFade(k);
        const flick = p.kind === SPARK_KINDS.spark ? 0.78 + 0.22 * Math.sin(t * 41 + p.seed * 60) : 1;
        const light = p.peak * fade * flick * inPlume;
        iPos.setXYZ(n, pos.x - eye.x, pos.y - eye.y, pos.z - eye.z);
        iU.setXYZ(n, U.x, U.y, U.z);
        iV.setXYZ(n, V.x, V.y, V.z);
        iCol.setXYZ(n, r * light, g * light, b * light);
        iData.setXYZW(n, p.kind, k, p.seed, 0);
        n++;
      }
      // the flares, facing the camera, seen as far as you look into their engines
      drawn = 0;
      for (let j = 0; j < held; j++) {
        const f = flares[j];
        toCam.copy(eye).sub(f.at).normalize();
        const light = f.light * flareFacing(f.aft.dot(toCam)) * flareFlicker(t, f.seed);
        if (!(light > 0)) continue;
        V.copy(camUp).multiplyScalar(f.size);
        U.copy(camRight).multiplyScalar(f.size * f.aspect);
        const [r, g, b] = f.colour;
        iPos.setXYZ(n, f.at.x - eye.x, f.at.y - eye.y, f.at.z - eye.z);
        iU.setXYZ(n, U.x, U.y, U.z);
        iV.setXYZ(n, V.x, V.y, V.z);
        iCol.setXYZ(n, r * light, g * light, b * light);
        iData.setXYZW(n, SPARK_KINDS.flare, 0, f.seed, f.aspect);
        n++;
        drawn++;
      }
      held = 0;
      geo.instanceCount = n;
      for (const a of [iPos, iU, iV, iCol, iData]) {
        a.clearUpdateRanges?.();
        a.needsUpdate = true;
      }
      mesh.visible = n > 0;
    },
    clear() {
      for (const p of pool) p.live = false;
      alive = 0;
      carry.set(0, 0, 0);
      held = 0;
      drawn = 0;
      geo.instanceCount = 0;
      mesh.visible = false;
    },
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      plane.dispose();
      mat.dispose();
    },
  };
}
