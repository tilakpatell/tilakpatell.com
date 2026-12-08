// The heavy rounds as what each crew's rack fires (shotLooks.js says which),
// for rounds.js and the powers (powers.js: Artoo's salvo, Walt's crystal):
// - a proton torpedo: a white-hot ball in a star of light, its spikes
//   turning, and a tail of fire;
// - a concussion missile: a gunmetal body with a nose, a band and four fins,
//   a flame at its tail that flickers and a long faint trail;
// - a portal grenade: Rick's canister turning end over end, a band of green
//   light round its middle and a lamp at its end, in a swirl of portal and a
//   trail of goo;
// - a crystal of fulminated mercury: a cut crystal tumbling, glinting, in a
//   pale halo with sparkle behind it.
// The lit parts are plain standard materials (the house look takes them as it
// takes the ships), the glows plain additive ones, the halos sprites whose
// pictures are worked out here, not drawn on a canvas; so no shader of its
// own and nothing it needs from a page. A body points along −z, its middle
// where the round is; `size` scales it whole.
//
// createOrdnance() → { body(look) → Object3D, animate(body, dt), step(dt),
//   spares() → one hidden body of each form (for a scene's warm-up), dispose() }
// look: shotLooks.js's ({ form, colour, size }); a body is made for one round
// and kept by whoever holds it (each its own spin and flicker: animate).
// ORDNANCE_FORMS: the forms it makes

import * as THREE from 'three';

export const ORDNANCE_FORMS = Object.freeze(['torpedo', 'missile', 'grenade', 'crystal']);

const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false };
const WHITE = new THREE.Color(1, 1, 1);

// ── the pictures: a mask in the alpha, white in the colour (a sprite's colour tints it) ──
const SIDE = 64;
function mask(f) {
  const data = new Uint8Array(SIDE * SIDE * 4);
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++) {
      const u = ((x + 0.5) / SIDE) * 2 - 1;
      const v = ((y + 0.5) / SIDE) * 2 - 1;
      const o = (y * SIDE + x) * 4;
      data[o] = data[o + 1] = data[o + 2] = 255;
      data[o + 3] = Math.round(255 * Math.min(1, Math.max(0, f(u, v, Math.hypot(u, v), Math.atan2(v, u)))));
    }
  const t = new THREE.DataTexture(data, SIDE, SIDE, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const soft = (r) => Math.max(0, 1 - r) ** 2.2;
// a spike of light along u: thin, fading out to its end
const spike = (u, v, w) => Math.exp(-((v / w) ** 2)) * Math.max(0, 1 - Math.abs(u)) ** 1.6;
const PICTURES = {
  glow: (u, v, r) => soft(r),
  // (the torpedo's star: a core, four long spikes and four short)
  flare: (u, v, r) => {
    const d = (u + v) * Math.SQRT1_2;
    const e = (u - v) * Math.SQRT1_2;
    return Math.max(soft(r * 1.7), spike(u, v, 0.035), spike(v, u, 0.035), 0.6 * spike(d * 1.6, e, 0.03), 0.6 * spike(e * 1.6, d, 0.03));
  },
  // (the portal's swirl: three arms wound in to a bright eye)
  swirl: (u, v, r, a) => {
    const arms = 0.5 + 0.5 * Math.sin(3 * a + 11 * r);
    const ring = Math.min(1, r / 0.18) * Math.max(0, 1 - r) ** 1.2;
    return Math.max(soft(r * 2.4), arms ** 2 * ring * 1.1);
  },
  // (the crystal's glint: a sharp four-point star)
  glint: (u, v, r) => Math.max(soft(r * 3), spike(u, v, 0.018), spike(v, u, 0.018)),
};

// a cone of light behind (+z) from `at`, `r` across at its root, fading to nothing at its end
function trail(r, l, light, at = 0, colour = null) {
  // (its top, r across, turned to the front: rotateX(−π/2) takes +y to −z)
  const g = new THREE.CylinderGeometry(r, 0, l, 12, 4, true)
    .rotateX(-Math.PI / 2)
    .translate(0, 0, at + l / 2);
  const pos = g.attributes.position;
  const c = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    // (clamped: a tip a hair past its end raised to a power is NaN, and the bloom spreads a NaN over the picture)
    const k = light * Math.min(1, Math.max(0, 1 - (pos.getZ(i) - at) / l)) ** 1.5;
    c[i * 3] = (colour?.r ?? 1) * k;
    c[i * 3 + 1] = (colour?.g ?? 1) * k;
    c[i * 3 + 2] = (colour?.b ?? 1) * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
// (parts of one draw: un-indexed, their normals and colours kept, white where they had none)
const merge = (made) => {
  const parts = made.map((p) => (p.index ? p.toNonIndexed() : p));
  const g = new THREE.BufferGeometry();
  const n = parts.reduce((s, p) => s + p.attributes.position.count, 0);
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    pos.set(p.attributes.position.array, o * 3);
    if (p.attributes.normal) nor.set(p.attributes.normal.array, o * 3);
    if (p.attributes.color) col.set(p.attributes.color.array, o * 3);
    else col.fill(1, o * 3, (o + p.attributes.position.count) * 3);
    o += p.attributes.position.count;
  }
  for (const p of new Set([...made, ...parts])) p.dispose();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
};
const painted = (g, hex) => {
  const c = new THREE.Color(hex);
  const a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};

// ── the shapes, made once ──
function shapes() {
  // the missile: a body, its nose, a band behind the nose, a nozzle and four fins
  const fins = [0, 1, 2, 3].map((k) =>
    painted(
      new THREE.BoxGeometry(0.0024, 0.034, 0.036)
        .translate(0, 0.021, 0.057)
        .rotateZ((k * Math.PI) / 2 + Math.PI / 4),
      '#5c626b',
    ),
  );
  const missile = merge([
    painted(new THREE.CylinderGeometry(0.0125, 0.0125, 0.13, 16).rotateX(Math.PI / 2), '#9aa1aa'),
    painted(new THREE.ConeGeometry(0.0125, 0.045, 16).rotateX(-Math.PI / 2).translate(0, 0, -0.0875), '#c9ced4'),
    painted(new THREE.CylinderGeometry(0.0129, 0.0129, 0.016, 16).rotateX(Math.PI / 2).translate(0, 0, -0.047), '#b8452f'),
    painted(new THREE.CylinderGeometry(0.0085, 0.011, 0.013, 16).rotateX(Math.PI / 2).translate(0, 0, 0.071), '#2a2d33'),
    ...fins,
  ]);
  // the grenade: a canister, round at both ends, ridged where it's held
  const cap = (z, flip) => painted(new THREE.SphereGeometry(0.014, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(flip ? -Math.PI / 2 : Math.PI / 2).translate(0, 0, z), '#4a5058');
  const grenade = merge([
    painted(new THREE.CylinderGeometry(0.014, 0.014, 0.034, 16).rotateX(Math.PI / 2), '#3a3f47'),
    cap(-0.017, false),
    cap(0.017, true),
    ...[-0.011, 0.011].map((z) => painted(new THREE.TorusGeometry(0.0142, 0.0016, 8, 24).translate(0, 0, z), '#262a30')),
  ]);
  // its light: the band round its middle and the lamp at its end
  const lamp = merge([new THREE.TorusGeometry(0.0146, 0.0032, 8, 24), new THREE.SphereGeometry(0.0055, 16, 12).translate(0, 0, -0.03)]);
  // the crystal: a hexagonal prism drawn to a point at both ends, one longer
  // faceted: a cut crystal's planes
  const crystal = new THREE.LatheGeometry([new THREE.Vector2(0, -0.06), new THREE.Vector2(0.021, -0.02), new THREE.Vector2(0.021, 0.015), new THREE.Vector2(0, 0.042)], 6).rotateX(Math.PI / 2).toNonIndexed();
  crystal.computeVertexNormals();
  return {
    ball: new THREE.SphereGeometry(1, 16, 12),
    missile,
    grenade,
    lamp,
    crystal,
    torpTail: merge([trail(0.032, 0.55, 0.5, 0.02), trail(0.012, 0.32, 1.2, 0.01)]),
    gooTail: trail(0.016, 0.36, 0.9, 0.025),
    sparkTail: trail(0.011, 0.3, 0.8, 0.03),
  };
}

export function createOrdnance() {
  const geo = shapes();
  const tex = Object.fromEntries(Object.entries(PICTURES).map(([k, f]) => [k, mask(f)]));
  const owned = [];
  const keep = (m) => (owned.push(m), m);
  const cache = new Map();
  const once = (key, make) => {
    if (!cache.has(key)) cache.set(key, make());
    return cache.get(key);
  };
  const c = new THREE.Color();
  const hot = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
  // (a colour drawn to white, for what's hottest)
  const whiteHot = (hex, k) => new THREE.Color(hex).lerp(WHITE, 0.65).multiplyScalar(k);
  const glowMat = (hex, k) => once(`glow|${hex}|${k}`, () => keep(new THREE.MeshBasicMaterial({ color: hot(hex, k), vertexColors: true, ...ADD })));
  const flatMat = (hex, k) => once(`flat|${hex}|${k}`, () => keep(new THREE.MeshBasicMaterial({ color: whiteHot(hex, k), toneMapped: false })));
  const sprite = (pic, hex, k) => once(`sprite|${pic}|${hex}|${k}`, () => keep(new THREE.SpriteMaterial({ map: tex[pic], color: hot(hex, k), ...ADD })));
  const metal = once('metal', () => keep(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.38, emissive: new THREE.Color('#1a1d22') })));
  const gem = (hex) => once(`gem|${hex}`, () => keep(new THREE.MeshStandardMaterial({ color: new THREE.Color(hex).lerp(new THREE.Color('#9fd8ff'), 0.35), metalness: 0.1, roughness: 0.12, emissive: new THREE.Color(hex).lerp(new THREE.Color('#5cb8ff'), 0.5), emissiveIntensity: 1.6 })));
  const flame = (hex) => once(`flame|${hex}`, () => merge([trail(0.011, 0.12, 2.2, 0.076, c.set(hex).lerp(WHITE, 0.6).clone()), trail(0.017, 0.19, 1.2, 0.076, c.set(hex).clone()), trail(0.009, 0.75, 0.35, 0.078, c.set(hex).clone())]));

  const mesh = (g, m, name) => {
    const o = new THREE.Mesh(g, m);
    o.name = name;
    return o;
  };
  const spr = (m, s, name, at = null) => {
    const o = new THREE.Sprite(m);
    o.scale.setScalar(s);
    o.name = name;
    o.userData.base = s;
    if (at) o.position.set(...at);
    return o;
  };
  const MAKE = {
    torpedo: (hex) => {
      const core = mesh(geo.ball, flatMat(hex, 4), 'core');
      core.scale.setScalar(0.026);
      return [core, spr(sprite('glow', hex, 2.2), 0.42, 'halo'), spr(sprite('flare', hex, 2.6), 0.62, 'flare'), mesh(geo.torpTail, glowMat(hex, 2), 'tail')];
    },
    missile: (hex) => [mesh(geo.missile, metal, 'body'), mesh(flame(hex), glowMat('#ffffff', 2.4), 'flame'), spr(sprite('glow', hex, 2.4), 0.26, 'halo', [0, 0, 0.08])],
    grenade: (hex) => {
      const spin = new THREE.Group();
      spin.name = 'spin';
      spin.add(mesh(geo.grenade, metal, 'body'), mesh(geo.lamp, flatMat(hex, 3.2), 'lamp'));
      return [spin, spr(sprite('swirl', hex, 1.7), 0.26, 'swirl'), mesh(geo.gooTail, glowMat(hex, 1.6), 'tail')];
    },
    crystal: (hex) => {
      const spin = new THREE.Group();
      spin.name = 'spin';
      spin.add(mesh(geo.crystal, gem(hex), 'gem'));
      return [spin, spr(sprite('glint', hex, 3), 0.3, 'glint'), spr(sprite('glow', hex, 0.9), 0.34, 'halo'), mesh(geo.sparkTail, glowMat(hex, 1.3), 'tail')];
    },
  };
  let clock = 0;
  return {
    body(look) {
      const form = ORDNANCE_FORMS.includes(look?.form) ? look.form : 'torpedo';
      const root = new THREE.Group();
      root.name = `round:${form}`;
      for (const p of MAKE[form](look?.colour ?? '#ffb347')) root.add(p);
      // (a big one is its solid parts at its size; its light, the halos and the
      // trail, only as the square root of it, or a crystal four times the size
      // is a star over half the picture)
      const size = look?.size ?? 1;
      root.scale.setScalar(size);
      if (size > 1)
        for (const p of root.children)
          if (p.isSprite || p.name === 'tail') {
            p.scale.multiplyScalar(1 / Math.sqrt(size));
            if (p.isSprite) p.userData.base = p.scale.x;
          }
      root.userData = { form, phase: Math.random() * 10 };
      return root;
    },
    // a body's own motion this frame: its spin, its flicker
    animate(body, dt) {
      const { form, phase } = body.userData;
      const t = clock + phase;
      const by = (name) => body.getObjectByName(name);
      if (form === 'torpedo') {
        by('flare').material.rotation = t * 1.7;
        by('tail').scale.set(1, 1, 1 + 0.12 * Math.sin(t * 47));
      } else if (form === 'missile') {
        by('flame').scale.set(1, 1, 0.85 + 0.3 * Math.abs(Math.sin(t * 53) * Math.sin(t * 31)));
      } else if (form === 'grenade') {
        by('spin').rotation.x += dt * 9;
        by('swirl').material.rotation = -t * 6;
      } else if (form === 'crystal') {
        const s = by('spin');
        s.rotation.x += dt * 5.3;
        s.rotation.y += dt * 3.1;
        const g = by('glint');
        g.scale.setScalar(g.userData.base * (0.75 + 0.5 * Math.abs(Math.sin(t * 9))));
      }
    },
    step(dt) {
      clock += dt;
    },
    // one hidden body of each form, for a scene's warm-up to compile (its
    // shaders link before the first round goes, not as it does)
    spares() {
      const g = new THREE.Group();
      g.name = 'round:spares';
      for (const form of ORDNANCE_FORMS) g.add(this.body({ form, colour: '#ffffff' }));
      g.visible = false;
      return g;
    },
    dispose() {
      for (const g of Object.values(geo)) g.dispose();
      for (const g of cache.values()) if (g.isBufferGeometry) g.dispose();
      for (const t of Object.values(tex)) t.dispose();
      for (const m of owned) m.dispose();
      cache.clear();
    },
  };
}
