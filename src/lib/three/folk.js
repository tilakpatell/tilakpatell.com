// People for any world in the universe: the site's own Meshy figures
// (scripts/meshy-people.mjs makes them into public/models/people/), on
// Meshy's skeleton, so the clip library walks and dances them
// (clipLibrary.js, animator.js) as it does the hero. Some are dressed for a
// place (the birthday party's flag dancer, dhol drummer, aunty in her silk
// saree, groomsman in his sherwani, and the hired showman for the gag on the
// dais); two are plain, a man and a woman in pure white clothes, and their
// clothes take any colour: a shirt above the waist and trousers below it,
// each a colour of its own, while skin, hair, the head and the shoes keep
// theirs.
//
// The cloth is told by its colour (white or pale grey: bright, and with
// almost no colour in it) and by where it is on the body as it was made
// (between the ankles and the neck, the waist dividing shirt from trousers),
// the dye laid on at the texel's own brightness so its folds stay.
//
//   FOLK[who] → { url, h (metres), plain? }
//   SWATCHES: { id: 0xrrggbb }, the colours a look is made of, SHIRTS and
//     LEGS the ones offered for each (by id, so a look off the wire is
//     never a colour it was told)
//   lookOf(seed) → { shirt, legs }: a look, the same for a seed each time
//   readLook(x) → { body, shirt, legs } | null: a look as it came off the
//     wire, believed only for ids in FOLK and SWATCHES
//   clothWeight([r, g, b]) → 0…1: how much of a texel is cloth to dye (the
//     shader's own test, in numbers)
//   outfit(material, { shirt, legs, band }) → a copy, dyed; band: [ankle,
//     waist, neck] as heights in the mesh's own space
//   createPerson({ who, look, clips, seed, shadow }) → { group, ready: Promise<boolean>,
//     dance(name | null), update(dt, speed), dispose }
//     dance: a clip of the library's ('dance.hiphop', 'wave', …), looped, or
//     null for idle; speed: m/s along the ground, for idle, walk or run;
//     shadow: whether it casts one (a place with one shadow of its own says no)

import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createAnimator } from './animator';
import { faceAhead, forFigure, restOf } from './clipLibrary';
import { loadGltf } from './gltf';

const DIR = '/models/people';
export const FOLK = {
  dancer: { url: `${DIR}/dancer.glb`, h: 1.62 },
  drummer: { url: `${DIR}/drummer.glb`, h: 1.72 },
  aunty: { url: `${DIR}/aunty.glb`, h: 1.6 },
  groomsman: { url: `${DIR}/groomsman.glb`, h: 1.76 },
  showman: { url: `${DIR}/showman.glb`, h: 1.8 },
  man: { url: `${DIR}/man.glb`, h: 1.75, plain: true },
  woman: { url: `${DIR}/woman.glb`, h: 1.64, plain: true },
};
export const PLAIN = Object.keys(FOLK).filter((k) => FOLK[k].plain);

export const SWATCHES = {
  white: 0xf4f2ee,
  black: 0x1d1d22,
  charcoal: 0x3b3f46,
  navy: 0x1f2f5c,
  denim: 0x3e5f8a,
  sky: 0x7fb6e6,
  teal: 0x1b8a8a,
  green: 0x2f8a4a,
  olive: 0x6b6b3a,
  mustard: 0xd9a441,
  orange: 0xe8742a,
  red: 0xc8102e,
  maroon: 0x7a1428,
  pink: 0xff6fa8,
  purple: 0x6a2c8a,
  khaki: 0xc8b48a,
  cream: 0xeadcbc,
  brown: 0x6b4a2e,
};
export const SHIRTS = ['white', 'black', 'navy', 'sky', 'teal', 'green', 'mustard', 'orange', 'red', 'maroon', 'pink', 'purple', 'cream'];
export const LEGS = ['black', 'charcoal', 'navy', 'denim', 'khaki', 'cream', 'brown', 'olive'];

// (a seeded number in [0, 1), the same each time)
const hash = (n) => {
  const s = Math.sin(n * 91.7 + 47.3) * 43758.5453;
  return s - Math.floor(s);
};
export const lookOf = (seed) => ({ shirt: SHIRTS[Math.floor(hash(seed) * SHIRTS.length)], legs: LEGS[Math.floor(hash(seed + 0.37) * LEGS.length)] });

export function readLook(x) {
  if (!x || typeof x !== 'object' || typeof x.body !== 'string' || !Object.hasOwn(FOLK, x.body)) return null;
  const pick = (id, fallback) => (typeof id === 'string' && Object.hasOwn(SWATCHES, id) ? id : fallback);
  return { body: x.body, shirt: pick(x.shirt, 'white'), legs: pick(x.legs, 'navy') };
}

// the cloth's test: bright (its brightest channel past BRIGHT) and grey (its
// saturation under GREY); each edge eased over a little, so a fold's shadow
// or a seam doesn't flicker in and out
const BRIGHT = [0.42, 0.58];
const GREY = [0.1, 0.2];
const ease = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export function clothWeight([r, g, b]) {
  const mx = Math.max(r, g, b);
  const sat = (mx - Math.min(r, g, b)) / Math.max(mx, 1e-3);
  return ease(BRIGHT[0], BRIGHT[1], mx) * (1 - ease(GREY[0], GREY[1], sat));
}
const f = (n) => n.toFixed(3);

const VERT_PARS = 'varying float vFolkY;\n';
const VERT = 'vFolkY = position.y;\n';
const FRAG_PARS = 'varying float vFolkY;\nuniform vec3 uFolkShirt;\nuniform vec3 uFolkLegs;\nuniform vec3 uFolkBand;\n';
const FRAG = `
{
  vec3 own = diffuseColor.rgb;
  float mx = max(own.r, max(own.g, own.b));
  float sat = (mx - min(own.r, min(own.g, own.b))) / max(mx, 1e-3);
  float cloth = smoothstep(${f(BRIGHT[0])}, ${f(BRIGHT[1])}, mx) * (1.0 - smoothstep(${f(GREY[0])}, ${f(GREY[1])}, sat));
  float span = uFolkBand.z - uFolkBand.x;
  cloth *= smoothstep(uFolkBand.x, uFolkBand.x + span * 0.02, vFolkY) * (1.0 - smoothstep(uFolkBand.z - span * 0.02, uFolkBand.z, vFolkY));
  vec3 dye = mix(uFolkLegs, uFolkShirt, smoothstep(uFolkBand.y - span * 0.01, uFolkBand.y + span * 0.01, vFolkY));
  float lum = dot(own, vec3(0.299, 0.587, 0.114));
  diffuseColor.rgb = mix(own, dye * clamp(lum * 1.15, 0.0, 1.25), cloth);
}`;

// the shaders' text with the outfit laid in (pure, for the tests)
export function outfitShader({ vertexShader, fragmentShader }) {
  return {
    vertexShader: VERT_PARS + vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT}`),
    fragmentShader: FRAG_PARS + fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>${FRAG}`),
  };
}

const colour = (c) => new THREE.Color(typeof c === 'string' ? (SWATCHES[c] ?? 0xffffff) : c);

export function outfit(material, { shirt = 'white', legs = 'navy', band = [0, 0.5, 1] } = {}) {
  const m = material.clone();
  const u = { uFolkShirt: { value: colour(shirt) }, uFolkLegs: { value: colour(legs) }, uFolkBand: { value: new THREE.Vector3(...band) } };
  m.userData.folk = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    Object.assign(s, outfitShader(s));
  };
  m.customProgramCacheKey = () => 'folk-outfit';
  return m;
}

// where a body's ankles, waist and neck are, as fractions of its height (an A-pose)
export const BAND = [0.045, 0.555, 0.865];

// (the Universal Animation Library's calm idle, plain walk and jog, every one
// made on a person's build: Rick's walk and run, the library's first, are a
// cartoon's)
const CLIPS = { idle: 'idle.calm', walk: 'walk.ual', run: 'jog' };

export function createPerson({ who = 'man', look = null, clips = CLIPS, seed = 0, shadow = true } = {}) {
  const spec = Object.hasOwn(FOLK, who) ? FOLK[who] : FOLK.man;
  const group = new THREE.Group();
  group.name = `folk-${who}`;
  group.visible = false;
  const own = [];
  let st = null;
  let gone = false;

  const ready = (async () => {
    const got = await loadGltf(spec.url);
    if (gone || !got) return false;
    const model = cloneSkinned(got.scene);
    const hips = model.getObjectByName('Hips');
    if (!hips) return false;
    model.updateMatrixWorld(true);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    const hipsY = hips.position.y;
    const rest = restOf(model);
    const key = `folk:${who}`;
    const names = Object.keys(clips);
    const loaded = await Promise.all(names.map((c) => forFigure(clips[c], { hipsY, up, key, rest }).catch(() => null)));
    if (gone) return false;
    const set = {};
    names.forEach((c, i) => loaded[i] && (set[c] = loaded[i]));
    if (!set.idle) return false;
    faceAhead(set, up);
    // stood on the ground at its height
    const box = new THREE.Box3().setFromObject(model);
    const k = spec.h / Math.max(box.max.y - box.min.y, 1e-3);
    model.scale.setScalar(k);
    model.position.y = -box.min.y * k;
    const wear = spec.plain ? { ...lookOf(seed), ...(look ?? {}) } : null;
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = shadow;
      o.frustumCulled = false;
      let m = o.material.clone();
      own.push(m);
      // (Meshy's colours carry their own shading: matte)
      if ('roughness' in m) m.roughness = 0.85;
      if ('metalness' in m) m.metalness = 0;
      if (wear) {
        o.geometry.computeBoundingBox();
        const { min, max } = o.geometry.boundingBox;
        const at = (t) => min.y + (max.y - min.y) * t;
        const dyed = outfit(m, { shirt: wear.shirt, legs: wear.legs, band: BAND.map(at) });
        m.dispose();
        own[own.length - 1] = dyed;
        m = dyed;
      }
      o.material = m;
    });
    group.add(model);
    const anim = createAnimator(model, { clips: set, hipsY, up, rest, key: `${key}:${k.toFixed(2)}`, seed, unit: k });
    anim.update(0);
    st = { model, anim, dance: null };
    group.visible = true;
    return true;
  })().catch(() => false);

  return {
    group,
    ready,
    who,
    dance(name) {
      if (!st || name === st.dance) return;
      st.dance = name;
      if (name) st.anim.play(name, { loop: true, fade: 0.35 });
      else st.anim.stop('full', 0.35);
    },
    update(dt, speed = 0) {
      if (!st) return;
      const s = st.dance ? 0 : speed;
      st.anim.locomote({ move: s > 0.05 ? Math.min(1, s / 1.4) * 0.5 : 0, speed: s, side: 0, turn: 0, down: 0, air: 0 });
      st.anim.update(dt);
    },
    dispose() {
      gone = true;
      st?.anim.dispose();
      st?.model.removeFromParent();
      for (const m of own) m.dispose();
      st = null;
    },
  };
}
