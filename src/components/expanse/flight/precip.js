// What falls round the camera, drawn as a camera sees it: each drop, flake,
// stone or grain a streak along its motion relative to the lens over the
// shutter (precipRules.js's SHUTTER), as wide as it is, never narrower than
// a pixel (and then as faint as the share of the pixel it covers), lit by
// the scene's own sun and sky. A raindrop is a lens: it shows the sky,
// glints toward the sun, and at 40.6–42.4° from the point opposite the sun
// it splits sunlight into the primary bow (Descartes's angle, red outermost).
// Snow, hail and ash scatter as the grains they are; dust forward-scatters
// as mineral aerosol does (Henyey–Greenstein g ≈ 0.7). Particles ride in a
// box that follows the camera and wrap inside it, so none is ever made
// again; beyond the box the rain is the air's own veil (the fog's reach,
// from the forecast's visibility). GLSL: the flight's module draws GLSL.
//
//   createPrecip(root, { level, density, gravity }) → { update(mix, frame), stats(), dispose() }
//   frame: { dt, camera, origin, wind: [east, north] m/s, sun (DirectionalLight), hemi, flash 0..1 }

import * as THREE from 'three';
import { FALLS, countFor, fallSpeed, SHUTTER } from './precipRules';

const KINDS = Object.keys(FALLS);
const WRAP = 4; // the shift wraps at 4 boxes: a quarter-step speed class lands on a whole box

const VERT = /* glsl */ `
attribute vec4 aSeed;
uniform vec3 uBox, uShift, uCam, uVel, uWind;
uniform vec2 uRes;
uniform float uFall, uSize0, uSize1, uPixel, uWidth, uFlutter, uTime, uLow;
varying vec2 vUv;
varying float vAlpha;
varying vec3 vView;
varying float vRound;
void main() {
  // a quarter-step speed class (0.75, 1, 1.25): shifts that wrap at WRAP boxes stay whole
  float speed = 0.75 + 0.25 * floor(aSeed.w * 2.999);
  float size = mix(uSize0, uSize1, fract(aSeed.w * 7.31));
  vec3 flutter = uFlutter * vec3(sin(uTime * (1.3 + aSeed.x) + aSeed.z * 40.0), 0.0, cos(uTime * (1.1 + aSeed.z) + aSeed.x * 40.0));
  vec3 p = aSeed.xyz * uBox + uShift * speed + flutter;
  p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
  if (uLow > 0.5) p.y = uCam.y + (aSeed.y - 0.5) * uBox.y;
  vec3 vel = uWind + vec3(0.0, -uFall * speed, 0.0) - uVel;
  vec3 head = (viewMatrix * vec4(p, 1.0)).xyz;
  vec3 tail = (viewMatrix * vec4(p - vel * ${SHUTTER.toFixed(6)}, 1.0)).xyz;
  float len = length(tail - head);
  float seen = max(len, size);
  // the streak on the screen, in pixels: from the head along its motion over the shutter, at least
  // the grain's own size; as wide as the grain; never under a pixel either way (a quad under a pixel
  // covers no pixel's centre and draws nothing), and then fainter by the share it covers
  tail.z = min(tail.z, -0.05);
  vec4 ch = projectionMatrix * vec4(head, 1.0);
  vec4 ct = projectionMatrix * vec4(tail, 1.0);
  vec2 sh = ch.xy / ch.w * uRes * 0.5;
  vec2 st = ct.xy / ct.w * uRes * 0.5;
  vec2 d = st - sh;
  float lenPx = length(d);
  vec2 dir = lenPx > 1e-3 ? d / lenPx : vec2(0.0, -1.0);
  float perPx = max(1e-4, -head.z) * uPixel; // metres a pixel at the grain
  float sizePx = size / perPx;
  float seenPx = max(lenPx, sizePx);
  float along = max(seenPx, 1.0);
  float width = max(sizePx * uWidth, 1.0);
  vec2 corner = sh + dir * along * position.y + vec2(-dir.y, dir.x) * width * 0.5 * position.x;
  gl_Position = vec4(corner / (uRes * 0.5) * ch.w, ch.z, ch.w);
  vUv = vec2(position.x, position.y);
  vRound = along / max(width, 1e-6);
  // a moving grain lights each pixel of its streak for its share of the exposure
  vAlpha = (sizePx * uWidth / width) * (seenPx / along) * clamp(6.0 * size / seen, 0.0, 1.0);
  vec3 e = abs(p - uCam) / (uBox * 0.5);
  vAlpha *= 1.0 - smoothstep(0.72, 1.0, max(max(e.x, e.y), e.z));
  vAlpha *= smoothstep(0.15, 0.6, -head.z) * step(0.0, -head.z);
  vView = normalize(p - cameraPosition);
}`;

const FRAG = /* glsl */ `
uniform vec3 uAlbedo, uSunDir, uSun, uSky, uLowSky;
uniform float uAlpha, uLens, uG, uFlash, uOpacity;
varying vec2 vUv;
varying float vAlpha;
varying vec3 vView;
varying float vRound;
float hg(float c, float g) { float k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (12.566 * pow(max(k, 1e-4), 1.5)); }
void main() {
  // a capsule in half-widths: round ends, a soft edge
  float L = 2.0 * vRound;
  float sAlong = vUv.y * L;
  float d = length(vec2(vUv.x, sAlong - clamp(sAlong, min(1.0, L * 0.5), max(L * 0.5, L - 1.0))));
  float edge = 1.0 - smoothstep(0.55, 1.0, d);
  float c = dot(uSunDir, vView);
  vec3 sky = mix(uLowSky, uSky, 0.5) + vec3(uFlash * 6.0);
  vec3 light;
  if (uLens > 0.5) {
    // a drop shows the sky round it, glints forward, and bends sunlight into the bow
    float anti = degrees(acos(clamp(-c, -1.0, 1.0)));
    vec3 bow = vec3(exp(-pow((anti - 42.2) / 0.5, 2.0)), exp(-pow((anti - 41.5) / 0.5, 2.0)), exp(-pow((anti - 40.8) / 0.5, 2.0)));
    light = sky * 0.85 + uSun * (0.12 * hg(c, 0.85) * 12.566 + 0.6 * bow);
  } else {
    light = uAlbedo * (uSun * hg(c, uG) * 3.14159 + sky * 0.9);
  }
  float a = clamp(vAlpha * edge * uAlpha * uOpacity, 0.0, 1.0);
  if (a < 0.002) discard;
  gl_FragColor = vec4(light * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function seeds(n, salt) {
  const a = new Float32Array(n * 4);
  let s = (salt * 2654435761) >>> 0;
  for (let i = 0; i < a.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    a[i] = s / 4294967296;
  }
  return a;
}

function quad() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

const SCATTER = { rain: { lens: 1, g: 0.85 }, snow: { lens: 0, g: 0.3 }, hail: { lens: 0, g: 0.5 }, dust: { lens: 0, g: 0.7 }, ash: { lens: 0, g: 0.2 } };
const FLUTTER = { rain: 0.02, snow: 0.35, hail: 0, dust: 0.6, ash: 0.25 };

export function createPrecip(root, { level = 'high', density = 1.225, gravity = 9.81 } = {}) {
  const group = new THREE.Group();
  group.name = 'precipitation';
  root.add(group);
  const layers = KINDS.map((kind, i) => {
    const f = FALLS[kind];
    const { capacity, alpha, width } = countFor(kind, 1, level);
    const geometry = quad();
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds(capacity, 977 + i * 131), 4));
    geometry.instanceCount = 0;
    const mid = (f.size[0] + f.size[1]) / 2;
    const uniforms = {
      uBox: { value: new THREE.Vector3(...f.box) }, uShift: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() },
      uVel: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector3() }, uFall: { value: fallSpeed(kind, mid, density, gravity) },
      uSize0: { value: f.size[0] }, uSize1: { value: f.size[1] }, uPixel: { value: 0.001 }, uRes: { value: new THREE.Vector2(1280, 720) }, uWidth: { value: width },
      uFlutter: { value: FLUTTER[kind] }, uTime: { value: 0 }, uLow: { value: kind === 'dust' ? 1 : 0 },
      uAlbedo: { value: new THREE.Vector3(...f.albedo) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSun: { value: new THREE.Vector3() }, uSky: { value: new THREE.Vector3() }, uLowSky: { value: new THREE.Vector3() },
      uAlpha: { value: alpha }, uLens: { value: SCATTER[kind].lens }, uG: { value: SCATTER[kind].g }, uFlash: { value: 0 }, uOpacity: { value: 1 },
    };
    const material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, // (a streak's winding turns with its way across the screen)
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    mesh.visible = false;
    group.add(mesh);
    return { kind, mesh, uniforms, f, capacity, shift: new THREE.Vector3() };
  });
  const last = new THREE.Vector3();
  let primed = false,
    time = 0;
  const cam = new THREE.Vector3(),
    vel = new THREE.Vector3(),
    moved = new THREE.Vector3(),
    sunDir = new THREE.Vector3();
  let drawn = 0;
  return {
    group,
    update(mix, { dt = 0, camera, origin = [0, 0, 0], wind = [0, 0], sun, hemi, sky, flash = 0, viewportH = 800 }) {
      time += dt;
      cam.copy(camera.position).add({ x: origin[0], y: origin[1], z: origin[2] });
      // the lens's own motion, eased; a jump (a teleport, the floating origin moved) is no motion
      if (primed && dt > 0) {
        const step = cam.distanceTo(last);
        if (step < 60 * Math.max(dt, 0.05)) {
          const k = 1 - Math.exp(-dt / 0.15);
          vel.lerp(moved.subVectors(cam, last).divideScalar(dt), k);
        }
      }
      last.copy(cam);
      primed = true;
      if (sun) sunDir.copy(sun.position).sub(sun.target?.position ?? { x: 0, y: 0, z: 0 }).normalize();
      const sunRgb = sun ? [sun.color.r * sun.intensity, sun.color.g * sun.intensity, sun.color.b * sun.intensity] : [1, 1, 1];
      const skyRgb = hemi ? [hemi.color.r * hemi.intensity, hemi.color.g * hemi.intensity, hemi.color.b * hemi.intensity] : sky ?? [0.4, 0.45, 0.5];
      const lowRgb = hemi ? [hemi.groundColor.r * hemi.intensity, hemi.groundColor.g * hemi.intensity, hemi.groundColor.b * hemi.intensity] : skyRgb;
      const pixel = (2 * Math.tan(((camera.fov ?? 60) * Math.PI) / 360)) / viewportH;
      drawn = 0;
      for (const l of layers) {
        const amount = mix?.[l.kind] ?? 0;
        const { count } = countFor(l.kind, amount, level);
        const n = Math.min(count, l.capacity);
        l.mesh.visible = n > 0;
        l.mesh.geometry.instanceCount = n;
        if (!n) continue;
        drawn += n;
        const u = l.uniforms;
        // (the frame: x east, y up, z south, as the flight's chart)
        u.uWind.value.set(wind[0], 0, -wind[1]);
        l.shift.addScaledVector(u.uWind.value, dt);
        l.shift.y -= u.uFall.value * dt;
        const box = u.uBox.value;
        for (const k of ['x', 'y', 'z']) l.shift[k] %= WRAP * box[k];
        u.uShift.value.copy(l.shift).sub({ x: origin[0], y: origin[1], z: origin[2] });
        // (positions are in the scene's frame, the camera's relative to the origin)
        u.uCam.value.copy(camera.position);
        u.uVel.value.copy(vel);
        u.uTime.value = time % 1000;
        u.uPixel.value = pixel;
        u.uRes.value.set(viewportH * (camera.aspect ?? 16 / 9), viewportH);
        u.uSunDir.value.copy(sunDir);
        u.uSun.value.fromArray(sunRgb);
        u.uSky.value.fromArray(skyRgb);
        u.uLowSky.value.fromArray(lowRgb);
        u.uFlash.value = flash;
        u.uOpacity.value = Math.min(1, 0.35 + amount);
      }
    },
    stats: () => ({ drawn, kinds: layers.filter((l) => l.mesh.visible).map((l) => l.kind) }),
    dispose() {
      for (const l of layers) {
        l.mesh.geometry.dispose();
        l.mesh.material.dispose();
      }
      group.removeFromParent();
    },
  };
}
