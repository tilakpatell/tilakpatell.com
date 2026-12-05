// Stars and dust streaming past at speed (moved from the universe map's
// scene, which drew them first, so the galaxy draws the same ones): the
// caller adds `lines` to its camera and says each frame how fast they go and
// how many show (lib/flight/speedFeel.js's look.streaks); nothing here knows
// what's flying. Additive, no textures, one draw.
//
// createSpeedStreaks({ rand, count }) → { lines (the camera's child), setTint(colour), update(dt, speed, amount), busy, dispose() }
// createWarpLines({ small }) → { group, set({ stretch, speed }), busy, update(dt), dispose() }: super speed's
//   long lines, the stars ahead drawn out (what ./speedLines.js drew as hairlines, with its numbers)
// createStreakField({ count, rand, depth, near, radius: [least, most], width: [px, most px], squash, tail })
//   → { mesh, material, travel(by) }: the field both the boost's streaks and
//   super speed's long lines are drawn as. Its uniforms:
//   uTravel (how far the field has run), uLen (a streak's length, in the
//   field's units), uAmount (0…1: how many show and how bright), uColor,
//   uHalfH (half the drawing's height in its pixels, for the widths).

import * as THREE from 'three';

const STREAKS = 210;

// What's flown through, not lines drawn on the glass: each streak is a mote
// with a place of its own in a deep field round the camera's line of sight
// (none down the middle, where the ship is), and what's drawn is the smear
// the lens makes of it as it goes by: a soft-edged sliver from where it was
// to where it is, laid on the screen between those two places as the lens
// sees them. So one far ahead is a point of light barely moving out of the
// vanishing point, and one going past the shoulder is long, wide, soft and
// faint (the same light spread over more of the picture), the way a camera's
// shutter draws speed. Each has a width in pixels that grows as it nears,
// a round head, a tail that dies away, and a warmth of its own, so the field
// isn't one colour. It all moves on the GPU: one draw, no per-frame upload.
const fieldVert = ({ depth, near, width, tail }) => /* glsl */ `
attribute vec4 aStreak; // across the line of sight (x, y), where along the run, a random
attribute vec2 aCorner; // across (−1, 1), along (0 the tail, 1 the head)
uniform float uTravel;
uniform float uLen;
uniform float uAmount;
uniform float uHalfH;
varying float vHead;
varying float vSide;
varying float vFade;
varying float vWarm;
void main() {
  float run = fract(aStreak.z + uTravel * (0.75 + 0.5 * aStreak.w) / ${depth.toFixed(1)}); // 0 far ahead … 1 at the camera
  float zHead = -${near.toFixed(2)} - ${depth.toFixed(1)} * (1.0 - run);
  float len = uLen * (0.5 + aStreak.w) * ${tail.toFixed(2)};
  vec4 head = projectionMatrix * modelViewMatrix * vec4(aStreak.xy, zHead, 1.0);
  vec4 tail = projectionMatrix * modelViewMatrix * vec4(aStreak.xy, zHead - len, 1.0);
  float aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
  // the smear's own direction on the screen, and across it
  vec2 along = (head.xy / head.w - tail.xy / tail.w) * vec2(aspect, 1.0);
  float smear = length(along);
  along = smear > 1e-5 ? along / smear : vec2(0.0, 1.0);
  // as wide as it is near: a pixel or so far off, several going past
  float px = clamp(${width[0].toFixed(2)} * ${(depth * 0.25).toFixed(2)} / max(head.w, 1e-3), 0.8, ${width[1].toFixed(2)});
  vec4 at = mix(tail, head, aCorner.y);
  at.xy += vec2(-along.y / aspect, along.x) * aCorner.x * (px / uHalfH) * at.w;
  vHead = aCorner.y;
  vSide = aCorner.x;
  vWarm = fract(aStreak.w * 7.31);
  // in from the dark ahead, out before the lens; only some show at a low
  // boost; and the same light whatever it's smeared over (a long, wide one
  // going past is fainter than a point far off)
  float shown = smoothstep(aStreak.w * 0.75, aStreak.w * 0.75 + 0.2, uAmount);
  float spread = 1.0 / (1.0 + 0.9 * (px - 0.8) + smear * 5.0);
  vFade = smoothstep(0.08, 0.45, run) * (1.0 - smoothstep(0.86, 0.99, run)) * shown * spread * (0.45 + 0.55 * aStreak.w);
  gl_Position = at;
}`;
const FIELD_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAmount;
varying float vHead;
varying float vSide;
varying float vFade;
varying float vWarm;
void main() {
  // soft across (no edge to alias), a round head, a tail that dies away
  float across = exp(-vSide * vSide * 3.2);
  float along = pow(clamp(vHead, 0.0, 1.0), 1.6) * smoothstep(1.0, 0.9, vHead);
  // a warmth of its own: most the caller's colour, some bluer, a few gold
  vec3 warmth = vWarm < 0.55 ? vec3(1.0) : vWarm < 0.85 ? vec3(0.62, 0.8, 1.25) : vec3(1.25, 0.95, 0.6);
  gl_FragColor = vec4(uColor * warmth * across * along * vFade * (0.42 + 0.62 * uAmount), 1.0);
}`;

export function createStreakField({ count = STREAKS, rand = Math.random, depth = 60, near = 0.4, radius = [0.7, 9], width = [1.3, 5], squash = 0.72, tail = 1 } = {}) {
  const info = new Float32Array(count * 4 * 4);
  const corner = new Float32Array(count * 4 * 2);
  const index = [];
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const r = radius[0] + rand() ** 0.7 * (radius[1] - radius[0]);
    const along = rand();
    const weight = rand();
    for (let c = 0; c < 4; c++) {
      info.set([Math.cos(a) * r, Math.sin(a) * r * squash, along, weight], (i * 4 + c) * 4);
      corner.set([c % 2 ? 1 : -1, c < 2 ? 0 : 1], (i * 4 + c) * 2);
    }
    const o = i * 4;
    index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 4 * 3), 3));
  g.setAttribute('aStreak', new THREE.BufferAttribute(info, 4));
  g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
  g.setIndex(index);
  const material = new THREE.ShaderMaterial({
    vertexShader: fieldVert({ depth, near, width, tail }),
    fragmentShader: FIELD_FRAG,
    uniforms: { uTravel: { value: 0 }, uLen: { value: 1 }, uAmount: { value: 0 }, uHalfH: { value: 360 }, uColor: { value: new THREE.Color('#dfe9ff') } },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  // (the drawing's own height, whoever draws it: no caller has to say)
  const size = new THREE.Vector2();
  mesh.onBeforeRender = (renderer) => {
    material.uniforms.uHalfH.value = renderer.getDrawingBufferSize(size).y / 2;
  };
  return {
    mesh,
    material,
    // (kept to one depth of the field, which the shader's fract can't tell
    // from the whole of it, so a long run never wears the float down)
    travel(by) {
      material.uniforms.uTravel.value = (material.uniforms.uTravel.value + by) % (depth * 64);
    },
    dispose() {
      g.dispose();
      material.dispose();
    },
  };
}

export function createSpeedStreaks({ rand = Math.random, count = STREAKS } = {}) {
  const field = createStreakField({ rand, count });
  const lines = field.mesh;
  const mat = field.material;
  lines.renderOrder = 2;
  const tint = new THREE.Color();
  return {
    lines,
    // white, with a touch of the ship's colour (brighter than white at the
    // head, so the nearest catch the bloom)
    setTint(color) {
      tint.set(color);
      mat.uniforms.uColor.value.set('#ffffff').lerp(tint, 0.35).multiplyScalar(1.6);
    },
    // speed: how fast they rush past (the field's units a second); amount 0…1: how many show, how long and bright
    update(dt, speed, amount) {
      lines.visible = amount > 0.01;
      if (!lines.visible) return;
      const u = mat.uniforms;
      u.uAmount.value = amount;
      field.travel(speed * dt * 3.4);
      u.uLen.value = (0.5 + speed * 0.3) * (0.35 + 0.85 * amount);
    },
    get busy() {
      return lines.visible;
    },
    dispose() {
      field.dispose();
    },
  };
}

// Super speed's lines: the stars far ahead drawn out, in a field deep enough
// for stars (./speedLines.js's depth, count and lengths, so the two agree on
// how fast the same look goes by).
export function createWarpLines({ small = false } = {}) {
  const group = new THREE.Group();
  const field = createStreakField({ count: small ? 260 : 520, depth: 420, near: 3, radius: [1.2, 27], width: [1.1, 3.2], squash: 1 });
  const lines = field.mesh;
  field.material.uniforms.uColor.value.setRGB(1.5, 1.75, 2.4);
  lines.renderOrder = 50;
  group.add(lines);
  const now = { stretch: 0, speed: 0 };
  return {
    group,
    // stretch 0…1: the stars drawn out into lines; speed: how fast they rush past
    set(o) {
      Object.assign(now, o);
    },
    get busy() {
      return now.stretch > 0.001;
    },
    update(dt) {
      field.travel(dt * (40 + now.speed));
      const u = field.material.uniforms;
      lines.visible = now.stretch > 0.001;
      u.uAmount.value = Math.min(1, now.stretch * 1.4);
      u.uLen.value = 0.4 + now.stretch ** 2 * 260;
    },
    dispose() {
      field.dispose();
    },
  };
}
