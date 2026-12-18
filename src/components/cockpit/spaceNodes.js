// space.js on the node renderer: the same sky, planet and jump, the same
// exports and calls. Each of the five shaders is ported line for line into
// TSL, its uniforms under the GLSL’s names on `material.uniforms` (nodes,
// so the frame code’s `.value` writes reach them), every flag as the
// original had it; a ShaderMaterial took no fog and no tone mapping, so
// the twins take neither. What differs on the node renderer, and why:
//
// - The stars: the node renderer draws a point one pixel wide, so each star
//   is a sprite instanced once a star (three’s PointsNodeMaterial on a
//   Sprite, its geometry the Sprite’s quad with each star’s `aAt`, `aSize`
//   and `aColor` stepped once an instance), its sizeNode the GLSL’s
//   gl_PointSize. A star whose centre is off the picture is clipped, where
//   WebGL dropped the whole point.
// - The streaks: the GLSL’s vertex shader is the material’s vertexNode (it
//   writes the clip position itself); GLSL’s `mod` is floored, written out.
//
// Space outside the Falcon’s and the X-wing’s glass: a sky of stars and a
// faint nebula, a planet with its atmosphere lit from one side by a far sun,
// and the jump to lightspeed. The jump is drawn in the world, beyond the
// glass, so the canopy’s frame stays in front of it: stars a little way
// ahead stretch into lines as the ship speeds up, curl in the tunnel of blue
// light, and the white flash on the way out. All of it is drawn in the
// outside pass (scene.js), before the cockpit.

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import {
  Fn, abs, attribute, cameraProjectionMatrix, clamp, cos, dot, exp, float, floor, fract, length, max, min, mix, modelViewMatrix,
  modelWorldMatrix, normalLocal, normalize, positionLocal, positionView, pow, screenDPR, select, sin, smoothstep, step,
  transformNormalToView, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { glowSprite, rng } from './kitNodes';
import { starField, stirOf } from './starField';
import { loadTunnelVolume } from '../hyperspace3d/tunnelVolume';
import { tunnelMaterial, tunnelUniformsNodes } from './tunnelVolumeNodes';

// (GLSL’s mod: floored)
const fmod = (x, y) => x.sub(y.mul(floor(x.div(y))));
// (what a ShaderMaterial was: no fog, no tone mapping)
const shaded = (Kind, opts) => new Kind({ fog: false, toneMapped: false, ...opts });

// A sky: a sphere of stars (points, varied in size and colour) and the
// nebula behind them (domain-warped noise on the view direction, so it has
// no seams).
const nebHash = Fn(([q]) => {
  const p = fract(q.mul(0.3183099).add(0.1)).mul(17).toVar();
  return fract(p.x.mul(p.y).mul(p.z).mul(p.x.add(p.y).add(p.z)));
}).setLayout({ name: 'cockpitNebulaHash', type: 'float', inputs: [{ name: 'q', type: 'vec3' }] });
const nebNoise = Fn(([x]) => {
  const i = floor(x).toVar();
  const g = fract(x);
  const f = g.mul(g).mul(vec3(3).sub(g.mul(2))).toVar();
  const h = (a, b, c) => nebHash(i.add(vec3(a, b, c)));
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), f.x), mix(h(0, 1, 0), h(1, 1, 0), f.x), f.y), mix(mix(h(0, 0, 1), h(1, 0, 1), f.x), mix(h(0, 1, 1), h(1, 1, 1), f.x), f.y), f.z);
}).setLayout({ name: 'cockpitNebulaNoise', type: 'float', inputs: [{ name: 'x', type: 'vec3' }] });
const nebFbm = Fn(([q]) => {
  const p = q.toVar();
  const v = float(0).toVar();
  let a = 0.5;
  for (let i = 0; i < 5; i++) {
    v.addAssign(nebNoise(p).mul(a));
    p.mulAssign(2.03);
    a *= 0.5;
  }
  return v;
}).setLayout({ name: 'cockpitNebulaFbm', type: 'float', inputs: [{ name: 'p', type: 'vec3' }] });

function nebulaMaterial(u) {
  const mat = shaded(MeshBasicNodeMaterial, { side: THREE.BackSide, depthWrite: false });
  const vDir = normalize(positionLocal).toVarying('vDir');
  mat.colorNode = Fn(() => {
    const d = normalize(vDir).toVar();
    const q = vec3(nebFbm(d.mul(2.2)), nebFbm(d.mul(2.2).add(5.2)), nebFbm(d.mul(2.2).add(9.7))).toVar();
    const n = nebFbm(d.mul(3).add(q.mul(2.4)));
    // a band across the sky, where the nebula gathers (a galaxy’s plane)
    // (pow(x, 2.0) as x × x: the same where GLSL’s pow is defined, and on
    // the side where x < 0, where WGSL’s is not)
    const b = dot(d, normalize(u.uBand)).mul(3.2);
    const band = exp(b.mul(b).negate()).toVar();
    const cloud = smoothstep(0.42, 0.95, n).mul(band.mul(0.65).add(0.35));
    const col = u.uDeep.add(mix(u.uA, u.uB, smoothstep(0.3, 0.8, q.x)).mul(cloud)).toVar();
    // dark lanes of dust through the band
    col.mulAssign(float(1).sub(smoothstep(0.55, 0.75, nebFbm(d.mul(7).add(3))).mul(0.55).mul(band)));
    return col.mul(u.uFade);
  })();
  mat.uniforms = u;
  return mat;
}

function starMaterial(u) {
  const mat = shaded(PointsNodeMaterial, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false });
  mat.positionNode = attribute('aAt', 'vec3');
  const vColor = attribute('aColor', 'vec3').mul(u.uFade).toVarying('vColor');
  // gl_PointSize, in the drawing buffer’s pixels (three’s sprite multiplies by the DPR again)
  mat.sizeNode = attribute('aSize', 'float').mul(u.uPx).div(screenDPR);
  const d = length(uv().sub(0.5)).mul(2);
  // a sharp core a pixel or so across (its fall in pixels, so a star two
  // pixels wide still lights its four) and a faint halo round the bright
  // ones: a pinprick, not a blob
  const rp = d.mul(0.5).mul(attribute('aSize', 'float').mul(u.uPx));
  const a = exp(rp.mul(rp).mul(-1.4)).add(pow(max(float(1).sub(d), 0), 3).mul(0.18));
  mat.colorNode = vColor.mul(a);
  mat.opacityNode = a;
  mat.uniforms = u;
  return mat;
}

export function sky({ seed = 4, count = 5200, radius = 1800, nebula = ['#2a3f7a', '#6a2f6e'], deep = '#020309', band = [0.3, 1, 0.25] } = {}) {
  const group = new THREE.Group();
  const nebU = {
    uA: uniform(new THREE.Color(nebula[0])),
    uB: uniform(new THREE.Color(nebula[1])),
    uDeep: uniform(new THREE.Color(deep)),
    uFade: uniform(1),
    uBand: uniform(new THREE.Vector3(...band)),
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), nebulaMaterial(nebU));
  dome.renderOrder = -10;
  group.add(dome);

  // (where each is, its size and its light: ./starField.js, by magnitude)
  const { pos, size, col } = starField(rng(seed), { count, radius, band });
  // (a star a sprite, instanced: the quad three’s Sprite has, each star’s
  // own attributes stepped once a sprite)
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 1));
  geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(col, 3));
  geo.instanceCount = count;
  const starU = { uPx: uniform(1), uFade: uniform(1) };
  const stars = new THREE.Sprite(starMaterial(starU));
  stars.geometry = geo;
  stars.count = count;
  stars.renderOrder = -9;
  stars.frustumCulled = false;
  group.add(stars);
  return {
    group,
    // px: the renderer’s pixel ratio; fade: 1 shown … 0 gone (in the jump)
    set({ px, fade }) {
      if (px != null) starU.uPx.value = px;
      if (fade != null) {
        starU.uFade.value = fade;
        nebU.uFade.value = fade;
      }
    },
  };
}

// A planet: its map wrapped round a sphere, lit from `sun` (a direction),
// with a thin atmosphere that glows on its lit limb and a softer one in the
// dark. `night` lights the dark side (city lights or lava), optional.
function atmosphereMaterial(u) {
  const mat = shaded(MeshBasicNodeMaterial, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide });
  const vN = transformNormalToView(normalLocal).toVarying('vN');
  const vV = positionView.negate().toVarying('vV');
  const vW = normalize(modelWorldMatrix.mul(vec4(normalLocal, 0)).xyz).toVarying('vW');
  const rim = float(1).sub(abs(dot(normalize(vN), normalize(vV))));
  const lit = smoothstep(-0.25, 0.6, dot(normalize(vW), normalize(u.uSun)));
  const a = pow(rim, 2.4).mul(lit.mul(0.85).add(0.15)).mul(u.uStrength);
  mat.colorNode = u.uColor.mul(a);
  mat.opacityNode = a;
  mat.uniforms = u;
  return mat;
}

export function planet({ map, radius = 100, sun = [1, 0.3, 0.4], atmosphere = '#9fc2ff', strength = 1.2, tint = 0xffffff, ambient = 0.03 } = {}) {
  const group = new THREE.Group();
  const sunDir = new THREE.Vector3(...sun).normalize();
  const mat = new MeshStandardNodeMaterial({ map: map ?? null, color: tint, roughness: 0.95, metalness: 0 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), mat);
  group.add(body);
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.035, 96, 64), atmosphereMaterial({ uColor: uniform(new THREE.Color(atmosphere)), uSun: uniform(sunDir), uStrength: uniform(strength) }));
  group.add(atmo);
  // its own light, so the rest of the scene can be lit differently
  const light = new THREE.DirectionalLight(0xfff4e6, 2.6);
  light.position.copy(sunDir).multiplyScalar(radius * 10);
  light.target = body;
  group.add(light, light.target);
  const amb = new THREE.AmbientLight(0x8090b0, ambient);
  group.add(amb);
  return { group, body, spin: (dt) => (body.rotation.y += dt * 0.004) };
}

// The jump to lightspeed, in the world ahead of the ship (which flies down
// −z): stars on a long cylinder round the way ahead come at you faster and
// faster, each a streak as long as the distance it covers while the eye
// holds its light; at the jump they curl round the vanishing point and the
// mottled blue tunnel opens; a flash on the way out. update() takes the
// throttle (0…1) and the tunnel (0…1).
const STREAK_SEG = 8;
const smooth01 = (x) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

function streakMaterial(u) {
  const mat = shaded(MeshBasicNodeMaterial, { side: THREE.DoubleSide, ...additive });
  const aRow = attribute('aRow', 'vec2'); // x: 0 head .. 1 tail; y: side (-1..1)
  const aStar = attribute('aStar', 'vec4'); // x: angle, y: radius, z: depth phase, w: size
  const aLook = attribute('aLook', 'vec2'); // x: tint, y: brightness
  // the swirl turns the far end more, so long streaks curve
  const at = (z) => {
    const a = aStar.x.add(u.uSwirl.mul(clamp(z.negate().div(u.uDepth), 0, 1)).mul(aLook.x.mul(0.6).add(0.4)));
    return vec3(cos(a).mul(aStar.y), sin(a).mul(aStar.y), z);
  };
  const px = (c) => c.xy.div(c.w).mul(0.5).mul(u.uView);
  const zh = fmod(aStar.z.mul(u.uDepth).sub(u.uTravel), u.uDepth).negate().sub(0.5);
  const near = clamp(zh.div(u.uDepth).add(1), 0, 1);
  const hvz = modelViewMatrix.mul(vec4(at(zh), 1)).z;
  // nothing behind the eye
  const hide = step(-0.2, hvz);
  mat.vertexNode = Fn(() => {
    const zt = zh.sub(u.uLen);
    const f = aRow.x;
    const z = mix(zh, zt, f);
    const zA = mix(zh, zt, max(0, f.sub(0.06)));
    const zB = mix(zh, zt, min(1, f.add(0.06)));
    const pv = modelViewMatrix.mul(vec4(at(z), 1)).toVar();
    const av = modelViewMatrix.mul(vec4(at(zA), 1)).toVar();
    const bv = modelViewMatrix.mul(vec4(at(zB), 1)).toVar();
    pv.z.assign(min(pv.z, -0.2));
    av.z.assign(min(av.z, -0.2));
    bv.z.assign(min(bv.z, -0.2));
    const pc = cameraProjectionMatrix.mul(pv).toVar();
    const pp = px(pc).toVar();
    const pa = px(cameraProjectionMatrix.mul(av));
    const pb = px(cameraProjectionMatrix.mul(bv));
    const dir0 = pb.sub(pa);
    const len = length(dir0);
    const dir = select(len.greaterThan(0.001), dir0.div(len), vec2(1, 0)).toVar();
    const side = vec2(dir.y.negate(), dir.x);
    const w = near.mul(near).mul(1.6).add(0.55).mul(aStar.w).mul(u.uPx).toVar();
    const cap = select(f.lessThan(0.01), w.negate(), select(f.greaterThan(0.99), w, float(0)));
    const p = pp.add(dir.mul(cap)).add(side.mul(aRow.y).mul(w.add(u.uPx)));
    return vec4(p.div(u.uView.mul(0.5)).mul(pc.w), pc.z, pc.w);
  })();
  const vAcross = aRow.y.toVarying('vAcross');
  const vF = aRow.x.toVarying('vF');
  // fade in out of the far dark, so nothing pops
  const arrive = float(1).sub(smoothstep(u.uDepth.mul(0.7), u.uDepth, zh.negate()));
  const vGlow = aLook.y.mul(arrive).mul(u.uFade).mul(float(1).sub(hide)).mul(near.mul(0.45).add(0.55)).toVarying('vGlow');
  // real stellar temperature colours (warm gold / white / blue-white) shifting to tunnel blue
  const warm = vec3(1.0, 0.82, 0.58);
  const neutral = vec3(1.0, 0.97, 0.94);
  const cool = vec3(0.74, 0.88, 1.0);
  const stellar = mix(mix(warm, neutral, smoothstep(0, 0.45, aLook.x)), cool, smoothstep(0.45, 1, aLook.x));
  const tunnelBlue = mix(vec3(0.48, 0.72, 1.0), vec3(0.72, 0.88, 1.0), aLook.x);
  const vColor = mix(stellar, tunnelBlue, smoothstep(0, 0.85, u.uTunnel)).toVarying('vColor');
  const a = float(1).sub(smoothstep(0.35, 1, abs(vAcross))).mul(vGlow).mul(mix(1, 0.15, vF.mul(vF)));
  mat.colorNode = vColor.mul(a).mul(1.6);
  mat.opacityNode = a;
  mat.uniforms = u;
  return mat;
}

const additive = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, toneMapped: false };

export function hyperspace({ count = 1800, depth = 260, inner = 2.5, outer = 60, seed = 21, level, srgb = false } = {}) {
  const r = rng(seed);
  const group = new THREE.Group();
  const row = new Float32Array((STREAK_SEG + 1) * 4);
  const idx = [];
  for (let s = 0; s <= STREAK_SEG; s++) {
    const f = s / STREAK_SEG;
    row.set([f, -1, f, 1], s * 4);
    if (s < STREAK_SEG) {
      const v0 = s * 2;
      idx.push(v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2);
    }
  }
  const star = new Float32Array(count * 4);
  const look = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const rad = inner + Math.pow(r(), 0.75) * (outer - inner);
    star.set([r() * Math.PI * 2, rad, r(), 0.6 + r() * 0.8], i * 4);
    look.set([r(), 0.35 + Math.pow(r(), 0.6) * 0.65], i * 2);
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('aRow', new THREE.Float32BufferAttribute(row, 2));
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((STREAK_SEG + 1) * 6), 3));
  geo.setIndex(idx);
  geo.setAttribute('aStar', new THREE.InstancedBufferAttribute(star, 4));
  geo.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 2));
  geo.instanceCount = count;
  const u = {
    uTravel: uniform(0),
    uLen: uniform(0),
    uDepth: uniform(depth),
    uSwirl: uniform(0),
    uTunnel: uniform(0),
    uFade: uniform(0),
    uView: uniform(new THREE.Vector2(1, 1)),
    uPx: uniform(1),
  };
  const streaks = new THREE.Mesh(geo, streakMaterial(u));
  streaks.frustumCulled = false;
  streaks.renderOrder = 2;
  group.add(streaks);

  // the tunnel: a view-centered dome enclosing the cockpit in Houdini Pyro walls
  const domeGeo = new THREE.SphereGeometry(200, 32, 16);
  const tu = tunnelUniformsNodes({ srgb });
  const vol = loadTunnelVolume(tu, level ? { level } : undefined);
  const tunnel = new THREE.Mesh(domeGeo, tunnelMaterial(tu));
  tunnel.frustumCulled = false;
  tunnel.renderOrder = 1;
  tunnel.visible = false;
  group.add(tunnel);

  // subtle halo round the vanishing point's heart
  const core = glowSprite('#bcd8ff', 22, 0);
  core.position.set(0, 0, -depth * 0.9);
  core.renderOrder = 3;
  group.add(core);

  let travel = 0;
  let swirl = 0;
  return {
    group,
    // the canvas’s size in drawing-buffer pixels and its pixel ratio
    resize(w, h, px) {
      u.uView.value.set(w, h);
      u.uPx.value = px;
    },
    // throttle 0…1 (the ship’s speed), tunnel 0…1 (inside the jump), shown 0…1
    update(dt, t, { throttle, tunnel: inTunnel, shown = 1 }) {
      // world units a second: a slow drift at rest, a wall of light at the top
      const v = 4 + 900 * Math.pow(throttle, 2.2);
      travel += v * dt;
      u.uTravel.value = travel % depth;
      // the eye’s exposure: a dot at rest, long lines when going fast
      u.uLen.value = Math.min(depth * 0.8, v * (0.012 + 0.07 * Math.pow(throttle, 1.5)));
      if (inTunnel > 0 && inTunnel < 1) swirl = Math.min(1.6, swirl + dt * 0.9 * inTunnel);
      else if (throttle <= 0 && inTunnel <= 0) swirl = 0;
      u.uSwirl.value = swirl;
      u.uTunnel.value = inTunnel;
      // settle streaks smoothly to 0 once inside the tunnel so zero white streaks clutter Pyro clouds
      const settle = 1 - smooth01((inTunnel - 0.35) / 0.65);
      u.uFade.value = shown * stirOf(throttle) * settle;
      tunnel.visible = inTunnel > 0.01;
      tu.uTime.value = t;
      tu.uOn.value = inTunnel * shown;
      core.material.opacity = Math.max(inTunnel * 0.35, Math.max(0, throttle - 0.5) * 0.55) * shown;
    },
    // the light the jump throws on the cockpit: its colour and how strong
    light(target, { throttle, tunnel: inTunnel }) {
      const k = Math.max(0, throttle - 0.3) * 0.8 + inTunnel * 1.6;
      target.setRGB(0.55 * k, 0.75 * k, 1.25 * k);
      return k;
    },
    dispose() {
      vol.dispose();
    },
  };
}
