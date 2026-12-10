// The ship that rides the tunnel (a jump with a `ride`, jumps/styles.js): a
// copy of the one the universe map flies (lib/jumpShip.js), seen ahead of
// the camera, low and to the left as a chase camera has it, banking gently,
// lit by the tunnel round it and its engines alight. As the way out opens
// it flies on into the opening and is gone before the place beyond shows.
//
// A copy, not the model: the map frees its ship as the page changes under
// the flash, and the overlay draws on in a WebGL context of its own. So the
// copy’s materials are its own, classic ones (the map’s are node materials,
// which this renderer can’t draw), and so are its geometries and pictures as
// three sees them: wrappers round the map’s own data, which they share and
// never copy. The map freeing its ship takes nothing from the copy, and the
// copy freed takes nothing from the map, nor leaves this renderer listening
// on the map’s things once it has gone.
//
// Through a great portal (a crossing, crossing.js) it is lit as the map
// lights it, not by the tunnel: the map’s warm key from up on the left, its
// blue fill and its ambient, the same colours and strengths
// (universe/scene.js), tone-mapped as the map’s are (scene.js turns the
// renderer’s on for a crossing), its metal kept as the map’s environment
// keeps it, and only a rim in the portal’s colour from ahead. So it’s the
// ship you were flying, seamlessly: caught up with from a spark in the eye
// where the map left it (crossing.js’s chaseAt), and on into the way out.
//
// copyShip(object, { metal }) → { root, length, width, centre, materials, pictures, dispose() } | null
// rideShip(ship, look, { crossing }) → { holder, lights, pictures(), update(t, clock, amount), dispose() } | null
//   (`ship` lib/jumpShip.js’s { object, engines }; `look` the tunnel’s, scene.js;
//   `crossing` { from, name, aspect() }: the crossing’s join, which it is
//   and the camera’s aspect now; or null for the tunnel)

import * as THREE from 'three';
import { T, clamp, ease } from './timeline';
import { EYE_TAN, SHIP_NEAR, chaseAt, outAt, shipFrom } from './crossing';

// Where it rides: low and left of the tunnel’s middle, clear of the far
// end’s light (tuned by eye). Its length is 1, or as much more as brings a
// narrow ship (the RV, seen from behind) up to SPAN across, about a fifth
// of a 16:9 view, but never past MOST, so its tail stays off the lens.
const PLACE = { x: -0.36, y: -0.4, z: -SHIP_NEAR };
const SPAN = 0.8;
const MOST = 1.8;
// how far on it has flown by the time the way out has opened, and by when
// (a share of the way out) it has faded: gone before the place beyond shows
const AWAY = -13;
const GONE_BY = 0.6;
// a model’s metal looks black with nothing round it to reflect, and here
// there is none (no environment map): kept to where it still takes the light
// (in a tunnel: a crossing’s, under the map’s lights, a little more)
const METAL = 0.45;
const CROSS_METAL = 0.6;
// the engines’ glow, across, as a share of the ship’s length
const GLOW = 0.12;
const BANK = 0.08; // rad, the gentle roll either way

// the classic twin of each kind of material a ship is made of (a physical
// one drawn as standard: clear coat and sheen are lost in a tunnel)
const CLASSIC = {
  MeshStandardMaterial: THREE.MeshStandardMaterial,
  MeshPhysicalMaterial: THREE.MeshStandardMaterial,
  MeshLambertMaterial: THREE.MeshLambertMaterial,
  MeshPhongMaterial: THREE.MeshPhongMaterial,
  MeshToonMaterial: THREE.MeshToonMaterial,
  MeshMatcapMaterial: THREE.MeshMatcapMaterial,
  MeshBasicMaterial: THREE.MeshBasicMaterial,
};
// (what makes a material itself, its program’s and its owner’s, not its look;
// the environment map is the map’s renderer’s, made on its own chip)
const SKIP = new Set(['uuid', 'name', 'type', 'userData', 'version', 'defines', 'uniforms', 'envMap', 'transmission']);

// A node material that moves its points in its shader (the line round a
// part, an inverted hull pushed out: lib/three/inkNodes.js) can’t be drawn
// without it: as a classic one it would sit on its hull, flickering.
const shaped = (m) => Boolean(m.positionNode || m.vertexNode || Object.hasOwn(m, 'setupPosition') || Object.hasOwn(m, 'setupPositionView'));

function classicOf(m) {
  if (!m?.isMaterial) return null;
  if (m.isNodeMaterial && shaped(m)) return null;
  return CLASSIC[m.isNodeMaterial ? m.type.replace(/NodeMaterial$/, 'Material') : m.type] ?? null;
}

// a picture of the map’s, as this renderer’s own (the same image, once)
function pictureOf(t, pictures) {
  if (!t?.isTexture || t.isRenderTargetTexture) return null;
  if (!pictures.has(t)) pictures.set(t, t.clone());
  return pictures.get(t);
}

// `m` as a classic material of the copy’s own: its colours, numbers and
// pictures, drawn see-through from the start so it can fade without a new
// shader mid-jump (whether a material is see-through is part of its
// program), and still writing depth so the hull hides its own far side.
export function ownMaterial(m, pictures = new Map(), metal = METAL) {
  const Kind = classicOf(m);
  if (!Kind) return null;
  const out = new Kind();
  for (const key of Object.keys(out)) {
    if (SKIP.has(key) || key.startsWith('is') || key.startsWith('_')) continue;
    const v = m[key];
    const mine = out[key];
    if (v === undefined || typeof v === 'function') continue;
    if (v?.isTexture) out[key] = pictureOf(v, pictures);
    else if (mine && typeof mine === 'object' && typeof mine.copy === 'function' && v && v.constructor === mine.constructor) mine.copy(v);
    else if (v === null || typeof v !== 'object') out[key] = v;
  }
  out.alphaTest = m.alphaTest ?? 0;
  if ('metalness' in out) out.metalness = Math.min(out.metalness, metal);
  out.fog = false;
  out.transparent = true;
  out.depthTest = true;
  // (a part of light added to it, an engine’s glow, keeps its own)
  if (out.blending === THREE.NormalBlending) out.depthWrite = true;
  return out;
}

// a geometry of the copy’s own round the map’s data (its attributes, shared)
function shellOf(g) {
  const out = g.isInstancedBufferGeometry ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
  if (g.isInstancedBufferGeometry) out.instanceCount = g.instanceCount;
  for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, a);
  for (const [name, list] of Object.entries(g.morphAttributes)) out.morphAttributes[name] = list;
  out.morphTargetsRelative = g.morphTargetsRelative;
  out.setIndex(g.index);
  for (const { start, count, materialIndex } of g.groups) out.addGroup(start, count, materialIndex);
  out.setDrawRange(g.drawRange.start, g.drawRange.count);
  out.boundingBox = g.boundingBox?.clone() ?? null;
  out.boundingSphere = g.boundingSphere?.clone() ?? null;
  return out;
}

// The copy: `object`’s tree with what it shows alone (no hidden parts, no
// lights or points or lines of its own), at rest (no bank, no place), its
// materials, geometries and pictures its own. `length` is how long it is
// along its nose, in its own units; `materials` its own, each with the
// opacity it was made with. Null for nothing to show.
export function copyShip(object, { metal = METAL } = {}) {
  if (!object?.isObject3D) return null;
  const root = object.clone(true);
  const drop = [];
  root.traverse((o) => {
    if (o === root) return;
    if (o.visible === false || o.isLight || o.isCamera || o.isPoints || o.isLine || o.isSprite || o.userData?.ink) drop.push(o);
  });
  for (const o of drop) o.removeFromParent();

  const made = new Map(); // (a material the map shares between parts, copied once)
  const pictures = new Map();
  const geometries = [];
  const gone = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const own = (m) => {
      if (!made.has(m)) made.set(m, ownMaterial(m, pictures, metal));
      return made.get(m);
    };
    const mats = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
    if (Array.isArray(mats) ? mats.some((m) => !m) : !mats) {
      gone.push(o);
      return;
    }
    o.material = mats;
    o.geometry = shellOf(o.geometry);
    geometries.push(o.geometry);
    // (the map’s may be shadowed, culled or ordered for its own scene)
    o.castShadow = false;
    o.receiveShadow = false;
    o.frustumCulled = false;
  });
  for (const o of gone) o.removeFromParent();
  const materials = [...made.values()].filter(Boolean).map((m) => [m, m.opacity]);
  if (!geometries.length) {
    for (const [m] of materials) m.dispose();
    for (const t of pictures.values()) t.dispose();
    return null;
  }

  root.position.set(0, 0, 0);
  root.quaternion.identity();
  root.scale.set(1, 1, 1);
  root.visible = true;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const length = size.z > 1e-6 ? size.z : Math.max(size.x, size.y, 1e-6);
  return {
    root,
    length,
    width: size.x,
    centre: box.getCenter(new THREE.Vector3()),
    materials,
    pictures: [...pictures.values()],
    dispose() {
      root.removeFromParent();
      for (const [m] of materials) m.dispose();
      for (const g of geometries) g.dispose();
      for (const t of pictures.values()) t.dispose();
    },
  };
}

// The engines’ glow: a soft round light, white, tinted by its sprite’s colour.
function glowPicture() {
  const n = 32;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const r = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
      const a = Math.max(0, 1 - r) ** 2.2;
      data.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4);
    }
  }
  const t = new THREE.DataTexture(data, n, n);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// light added to the tunnel’s, as much as the glow’s alpha (a sprite’s
// shader leaves its colour unmultiplied), the canvas’s alpha never past 1
const added = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

const rgb = (c) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);

function tunnelLights(look, holder) {
  const sky = new THREE.HemisphereLight(rgb(look.pale), rgb(look.deep), 1.6);
  const key = new THREE.DirectionalLight(rgb([0.86, 0.92, 1]), 1.2);
  key.position.set(2.4, 3.2, 2);
  key.target = holder;
  const rim = new THREE.DirectionalLight(rgb(look.pale), 2.5);
  rim.position.set(0.5, 1.1, -14);
  rim.target = holder;
  return { lights: [sky, key, rim], rim, strength: 2.5 };
}

// The map’s lights (universe/scene.js: its key '#fff8f0' 2.35 from up on
// the left and toward the eye, post.js’s LIGHT; its fill '#8497e6' 0.36 from
// down on the right and ahead, FILL; its ambient '#a9b6ea' 0.31), as the
// camera sees them, and a rim from ahead in the portal’s colour. Each a
// direction, aimed at the middle. The crossing’s scene has them (scene.js):
// the traffic coming out through the portal is lit by them too.
export function mapLights(rim) {
  const key = new THREE.DirectionalLight('#fff8f0', 2.35);
  key.position.set(-0.6, 0.62, 0.48);
  const fill = new THREE.DirectionalLight('#8497e6', 0.36);
  fill.position.set(0.7, -0.4, -0.3);
  const ambient = new THREE.AmbientLight('#a9b6ea', 0.31);
  const from = new THREE.DirectionalLight(rgb(rim), 1.1);
  from.position.set(0.3, 0.6, -1);
  return [key, fill, ambient, from];
}

export function rideShip(ship, look, { crossing = null } = {}) {
  const copy = copyShip(ship?.object, crossing ? { metal: CROSS_METAL } : {});
  if (!copy) return null;
  const { root, length, width, centre } = copy;
  // its size (PLACE), its middle where the holder is
  const k = Math.min(Math.max(1, (SPAN * length) / Math.max(width, 1e-6)), MOST) / length;
  root.scale.setScalar(k);
  root.position.copy(centre).multiplyScalar(-k);
  // (after the stars, under the flash: scene.js’s order. A group sets the
  // order of all under it, so the ship’s groups keep the scene’s)
  root.traverse((o) => {
    o.renderOrder = o.isGroup ? 0 : 1.5;
  });

  const glowMat = new THREE.SpriteMaterial({ map: glowPicture(), color: rgb(look.engine), transparent: true, depthWrite: false, depthTest: true, toneMapped: false, fog: false, ...added });
  const glowSize = GLOW * length;
  for (const at of Array.isArray(ship.engines) ? ship.engines : []) {
    if (!Array.isArray(at) || at.length < 3 || !at.every(Number.isFinite)) continue;
    const s = new THREE.Sprite(glowMat);
    // (half its size behind the nozzle, toward the eye: in its plane, the
    // hull’s back and the glow fought over every pixel)
    s.position.set(at[0], at[1], at[2] + glowSize / 2);
    s.scale.setScalar(glowSize);
    s.renderOrder = 1.6; // (over its own hull)
    s.frustumCulled = false;
    root.add(s);
  }

  const holder = new THREE.Object3D(); // (not a group: its order is its parts’)
  holder.add(root);
  holder.position.set(PLACE.x, PLACE.y, PLACE.z);

  // Lit by the tunnel: the sky its colours round it, a key from behind the
  // camera, up and to the right, and a rim from the far end, so its outline
  // catches the light it’s flying into (a crossing’s: the map’s, above).
  // Never switched off (a light more or less is another shader): it fades by
  // its materials instead.
  const { lights, rim, strength } = crossing ? { lights: [], rim: null, strength: 0 } : tunnelLights(look, holder);
  const fading = [...copy.materials, [glowMat, 1]];
  // unseen till its first update says how much of it shows: a frame drawn
  // before then (the check of the shaders in development) would show it
  // whole over the page it's leaving. Faded, not hidden, so its shaders
  // still link with the rest (a compile passes over what's hidden).
  for (const [m] of fading) m.opacity = 0;
  let shown = -1;

  return {
    holder,
    lights,
    // every picture it draws, for the renderer to send ahead of its first frame
    pictures: () => [...copy.pictures, glowMat.map],
    // `t` ms along the jump, `clock` the tunnel’s own seconds, `amount` how
    // much of the tunnel is there (it comes in with it, under the flash)
    update(t, clock, amount) {
      const out = crossing ? outAt(t) : t > T.tunnel ? clamp((t - T.tunnel) / (T.end - T.tunnel)) : 0;
      const on = ease(out);
      const fade = amount * (1 - ease(clamp(out / GONE_BY)));
      const roll = BANK * Math.sin(clock * 0.7);
      // caught up with through a crossing: its place on the screen, as far off as it is (crossing.js)
      const { side, depth } = crossing ? chaseAt(t, crossing.from, crossing.name) : { side: 1, depth: SHIP_NEAR };
      const far = depth / SHIP_NEAR;
      // (a spark in the mouth’s eye where the map’s shot has it, or where a page’s chase view has its ship: crossing.js’s shipFrom)
      const [ex, ey] = crossing ? shipFrom(t, crossing.name, crossing.aspect?.(), crossing.from) : [0, 0];
      const lead = depth * EYE_TAN * (1 - side);
      // banking into a slow drift either way, and on into the way out
      holder.position.set(
        ((PLACE.x - 0.25 * roll) * side * far + ex * lead) * (1 - on),
        ((PLACE.y + 0.012 * Math.sin(clock * 1.3)) * side * far + ey * lead) * (1 - on),
        -depth + (AWAY + depth) * on,
      );
      holder.rotation.set(-0.04 + 0.01 * Math.sin(clock * 1.3 + 1), 0.35 * roll, roll);
      if (rim) rim.intensity = strength * (0.85 + 0.15 * Math.sin(clock * 11) * Math.sin(clock * 6.3 + 1));
      if (Math.abs(fade - shown) > 1e-3) {
        shown = fade;
        for (const [m, base] of fading) m.opacity = base * fade;
        holder.visible = fade > 1e-3;
      }
    },
    dispose() {
      holder.removeFromParent();
      for (const l of lights) {
        l.removeFromParent();
        l.dispose();
      }
      copy.dispose();
      glowMat.map.dispose();
      glowMat.dispose();
    },
  };
}
