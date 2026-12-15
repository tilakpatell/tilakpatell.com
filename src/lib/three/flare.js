// A star in the lens: Astra's core and three glare falloffs about it, set by
// the star's apparent radius (a landing's sun, which gives none, takes
// POINT). That is the whole of it. The painted lens (a halo, a six-point
// burst, a streak and four hexagonal ghosts) is a drawing of a camera, not
// of a star, and is off unless a scene asks (`lens: true`).
//
// flareWeight({ ndc, occluded, size }) → 0…1: how strong, from where the star
//   is on the canvas (normalised device coordinates, −1…1 across and up):
//   full well inside the frame, gone 0.15 past its edge; times what isn't
//   hidden; times pointLike(size)
// pointLike(size) → 0…1: how much of a point the star is, by its disc's size
//   (half-heights). A lens's spikes, streak and ghosts are a point's picture;
//   a disc is that picture summed over every point of it, which smears them
//   into the even glow the bloom already draws. Whole to 0.06 (a star a few
//   degrees across), a quarter from 3.8 of a sun's radii, a tenth from 2.6
// PARTS: the flare's parts (the test holds them to a trace)
// occluded({ from, to, solids, soften }) → 0…1: how hidden the star at `to`
//   is from `from` by `solids` ([{ at: [x, y, z], r }]): 1 when the line
//   passes within a solid's radius, easing to 0 over the last `soften` of it
//   outside (a limb, not a hard cut-off); only what's between the two counts
// createFlare({ colour, strength, small, lens }) → { group, set({ ndc, weight, colour, camera, size? }), dispose }:
//   the glare, in a group the camera carries (it's in the scene, so the
//   bloom takes it too), sized in the frame's own units so it looks the
//   same on every screen: `set` places it each frame. `lens` (off): the
//   painted sprites for a star with no size given
// POINT: the radius (the tangent of its angle) a star with no size is given: a sun from a world's ground

import * as THREE from 'three';

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function flareWeight({ ndc, occluded: hidden = 0, size = 0.05 } = {}) {
  const edge = Math.max(Math.abs(ndc[0]), Math.abs(ndc[1]));
  // (a big disc starts going a little sooner: its glare reaches the edge first)
  const k = 1 - smooth(0.85 - Math.min(size, 0.3), 1.15, edge);
  return Math.max(0, Math.min(1, k * (1 - hidden) * pointLike(size)));
}

export function pointLike(size = 0) {
  const over = Math.max(0, size - 0.06) / 0.22;
  return 1 / (1 + over * over);
}

export function occluded({ from, to, solids = [], soften = 0.1 } = {}) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const len = Math.hypot(...d);
  if (len < 1e-9) return 0;
  const u = d.map((v) => v / len);
  let most = 0;
  for (const s of solids) {
    const w = [s.at[0] - from[0], s.at[1] - from[1], s.at[2] - from[2]];
    const t = w[0] * u[0] + w[1] * u[1] + w[2] * u[2];
    if (t <= 0 || t >= len) continue; // behind the eye, or beyond the star
    const off = Math.hypot(w[0] - u[0] * t, w[1] - u[1] * t, w[2] - u[2] * t);
    const k = off <= s.r ? 1 : 1 - (off - s.r) / (soften * s.r);
    if (k > most) most = k;
    if (most >= 1) return 1;
  }
  return Math.max(0, most);
}

// ── the drawing ──

// each painted once, white on black, on a canvas of `n` (the sprite's colour tints it)
function paint(n, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  draw(g, n);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const halo = (n) =>
  paint(n, (g) => {
    const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.18, 'rgba(255,255,255,0.45)');
    r.addColorStop(0.55, 'rgba(255,255,255,0.08)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, n, n);
  });
const ghost = (n) =>
  paint(n, (g) => {
    // a soft hexagon, as the aperture's blades make it, brighter at its rim
    const hex = (rad) => {
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        g[i ? 'lineTo' : 'moveTo'](n / 2 + Math.cos(a) * rad, n / 2 + Math.sin(a) * rad);
      }
      g.closePath();
    };
    g.filter = `blur(${n * 0.02}px)`;
    g.fillStyle = 'rgba(255,255,255,0.35)';
    hex(n * 0.42);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = n * 0.02;
    hex(n * 0.42);
    g.stroke();
  });
const streak = (n) =>
  paint(n, (g) => {
    const x = g.createLinearGradient(0, 0, n, 0);
    x.addColorStop(0, 'rgba(255,255,255,0)');
    x.addColorStop(0.5, 'rgba(255,255,255,1)');
    x.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = x;
    const y = g.createLinearGradient(0, 0, 0, n);
    g.fillRect(0, n * 0.46, n, n * 0.08);
    y.addColorStop(0, 'rgba(0,0,0,1)');
    y.addColorStop(0.5, 'rgba(0,0,0,0)');
    y.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = y;
    g.fillRect(0, 0, n, n);
  });
const burst = (n) =>
  paint(n, (g) => {
    g.translate(n / 2, n / 2);
    for (let i = 0; i < 6; i++) {
      g.rotate(Math.PI / 3);
      const x = g.createLinearGradient(0, 0, n / 2, 0);
      x.addColorStop(0, 'rgba(255,255,255,0.9)');
      x.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = x;
      g.beginPath();
      g.moveTo(0, -n * 0.012);
      g.lineTo(n / 2, 0);
      g.lineTo(0, n * 0.012);
      g.fill();
    }
  });

// [texture, where along the line from the star (1) through the middle (0), size (half-heights), [w, h] stretch, strength]
// (a trace, as a coated lens leaves: the glow round the star is the bloom's,
// worked out from the star's own light, so the painted halo is a little over
// it and not a second sun; the streak is a short glint, not a bar across the
// frame; the ghosts are barely there. It was 0.9, 0.55 and 0.7 with a streak
// 1.2 across, which read as a filter laid over the picture)
export const PARTS = [
  ['halo', 1, 0.3, [1, 1], 0.4],
  ['burst', 1, 0.36, [1, 1], 0.26],
  ['streak', 1, 0.5, [1, 0.02], 0.2],
  ['ghost', 0.7, 0.05, [1, 1], 0.07],
  ['ghost', 0.3, 0.08, [1, 1], 0.05],
  ['ghost', -0.15, 0.04, [1, 1], 0.08],
  ['ghost', -0.4, 0.13, [1, 1], 0.04],
];

export const POINT = 0.016;
// the radius (the tangent of its angle) over which a star's two wide skirts go: all of them to `from` (a sun from a
// world's ground keeps them), none from `to` (a sun that is a disc on the map)
export const WIDE = Object.freeze({ from: 0.02, to: 0.05 });

// Astra shader.js measures the angle between view and source rays by
// their chord. A resolved disc already has a hot photosphere, so fade
// the extra core out as it grows. Keep the broad halo outside its rim.
function stellarGlare() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSource: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color() },
      uSunSize: { value: 0 }, uStrength: { value: 0 },
    },
    transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec3 vRay;
      void main() {
        vRay = position;
        gl_Position = projectionMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vRay;
      uniform vec3 uSource, uTint;
      uniform float uSunSize, uStrength;
      void main() {
        float d = length(normalize(vRay) - uSource);
        float z = d / max(.001, uSunSize);
        float fade = 1. - smoothstep(max(.14, 1.4*uSunSize), max(.51, 3.1*uSunSize), d);
        fade *= 1. - smoothstep(85., 128., z);
        float rim = smoothstep(.84, 1.09, z);
        float resolved = smoothstep(.002, .018, uSunSize);
        float core = 8. * (1. - rim) * (1. - resolved);
        // The two wide skirts are a point's: Astra draws them for a sun a degree or two across. Their reach is counted
        // in the disc's own radii, so round a disc filling a fifth of the frame they stood as an even grey veil a
        // third of the picture wide (the home sun over the map, 29 of 255 where the sky is 8). They go as the disc
        // grows from WIDE.from to WIDE.to; the fall that hugs the limb stays at every size.
        float wide = 1. - smoothstep(${WIDE.from.toFixed(3)}, ${WIDE.to.toFixed(3)}, uSunSize);
        float halo = .46*exp(-z*.84) + wide * (.073*exp(-z*.077) + .008*exp(-z*.013));
        gl_FragColor = vec4(uTint * uStrength * fade * (core + halo*mix(1., rim, resolved)), 1.);
        #include <colorspace_fragment>
      }`,
  });
}

export function createFlare({ colour = '#ffd6a8', strength = 1, small = false, lens = false } = {}) {
  // the four pictures, painted once into one atlas (2 × 2), and the seven
  // parts as quads of one mesh: one draw for the whole flare
  const n = small ? 128 : 256;
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = n * 2;
  const g = atlas.getContext('2d');
  const TILE = { halo: [0, 0], ghost: [1, 0], streak: [0, 1], burst: [1, 1] };
  for (const [name, make] of Object.entries({ halo, ghost, streak, burst })) {
    const t = make(n);
    const [tx, ty] = TILE[name];
    g.drawImage(t.image, tx * n, ty * n);
    t.dispose();
  }
  const tex = new THREE.CanvasTexture(atlas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const count = PARTS.length;
  const pos = new Float32Array(count * 4 * 3);
  const uv = new Float32Array(count * 4 * 2);
  const col = new Float32Array(count * 4 * 3);
  const index = [];
  PARTS.forEach(([which], i) => {
    const [tx, ty] = TILE[which];
    // (the atlas's rows from the top; uv's v from the bottom)
    const u0 = tx / 2;
    const v0 = 1 - (ty + 1) / 2;
    uv.set([u0, v0, u0 + 0.5, v0, u0 + 0.5, v0 + 0.5, u0, v0 + 0.5], i * 8);
    const b = i * 4;
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(index);
  const mat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false });
  const glare = stellarGlare();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 20;
  mesh.frustumCulled = false;
  const group = new THREE.Group();
  group.name = 'flare';
  group.add(mesh);
  group.visible = false;
  const tint = new THREE.Color(colour);
  // where each part's middle is, in the camera's space (the test reads these)
  const centres = PARTS.map(() => new THREE.Vector3());
  return {
    group,
    centres,
    // ndc: where the star is on the canvas; weight: flareWeight's; camera:
    // the one carrying the group (its lens and its near plane place them)
    set({ ndc, weight, colour: c = null, camera, size = 0 }) {
      group.visible = weight > 0.002;
      if (!group.visible) return;
      if (c) tint.set(c);
      // just past the near plane, in front of everything; placed through the
      // camera's own projection, which can be shifted (a view offset, leaving
      // room for a panel): a point straight ahead lands at (−P8, −P9) in the
      // frame, and a point at `ndc` is (ndc + P8) d / P0 across at depth d
      const d = camera.near * 1.5;
      const P = camera.projectionMatrix.elements;
      const halfX = d / P[0];
      const half = d / P[5];
      const [cx, cy] = [-P[8], -P[9]];
      if (size > 0 || !lens) {
        mesh.material = glare;
        geo.setDrawRange(0, 6);
        const u = glare.uniforms;
        const centre = centres[0].set((ndc[0] - cx) * halfX, (ndc[1] - cy) * half, -d);
        const ray = u.uSource.value.copy(centre).normalize();
        const radius = size > 0 ? size / P[5] : POINT;
        u.uSunSize.value = radius;
        u.uStrength.value = weight * strength;
        // The source's authored colour is in linear space. Astra uses
        // partially adapted black-body RGB for the glare.
        u.uTint.value.setRGB(.45 + .55 * Math.sqrt(tint.r), .45 + .55 * Math.sqrt(tint.g), .45 + .55 * Math.sqrt(tint.b));
        // Bound the cone per axis, so a faint star doesn't shade the full
        // screen. A cone extending behind the camera uses the frame bounds.
        const chord = Math.min(Math.max(.51, 3.1 * radius), 128 * Math.max(.001, radius));
        const sin2 = chord * chord * (1 - .25 * chord * chord);
        const den = ray.z * ray.z - sin2;
        let left = (-1 - cx) * halfX, right = (1 - cx) * halfX;
        let bottom = (-1 - cy) * half, top = (1 - cy) * half;
        if (den > 1e-6 && chord < Math.SQRT2) {
          const w = Math.sqrt(sin2 * (den + ray.x * ray.x));
          const h = Math.sqrt(sin2 * (den + ray.y * ray.y));
          left = d * (-ray.z * ray.x - w) / den;
          right = d * (-ray.z * ray.x + w) / den;
          bottom = d * (-ray.z * ray.y - h) / den;
          top = d * (-ray.z * ray.y + h) / den;
        }
        pos.set([left, bottom, -d, right, bottom, -d, right, top, -d, left, top, -d]);
        geo.attributes.position.needsUpdate = true;
        return;
      }
      mesh.material = mat;
      geo.setDrawRange(0, index.length);
      PARTS.forEach(([, along, size, [sw, sh], k], i) => {
        // (along the line from the star through the frame's middle)
        const nx = cx + (ndc[0] - cx) * along;
        const ny = cy + (ndc[1] - cy) * along;
        const x = (nx + P[8]) * halfX;
        const y = (ny + P[9]) * half;
        centres[i].set(x, y, -d);
        const w = size * half * sw;
        const h = size * half * sh;
        pos.set([x - w, y - h, -d, x + w, y - h, -d, x + w, y + h, -d, x - w, y + h, -d], i * 12);
        const a = weight * strength * k;
        for (let v = 0; v < 4; v++) col.set([tint.r * a, tint.g * a, tint.b * a], (i * 4 + v) * 3);
      });
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      glare.dispose();
      tex.dispose();
      group.removeFromParent();
    },
  };
}
