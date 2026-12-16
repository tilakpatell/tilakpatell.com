// A ship's broken pieces, drawn: each piece lib/combat/flight/breakup.js
// throws off (its `pieceOf`, issue #2894; a hull's two halves too) is one of
// the six wreckage models (public/models/gen3d/break-*, #2863) turned and
// sized to its collider by ./wreckagePlan.js, flying on its way and
// tumbling by its spin. Its torn edges glow white-orange and cool (the hot
// metal is where the model's own maps are dark: the charred and the torn,
// never the paint), it burns and trails lit smoke through the caller's
// ./hurtSmoke.js, and it stays, cold, a while before it fades. A part a ship
// loses leaves its torn root on the hull (`stub`).
//
// This file draws and moves pieces in a straight line; once lib/physics
// steps them as bodies (the crash design's §2), the caller sets each piece's
// place with `place(id, pos, q)` and its own stepping stops.
//
// createWreckage(parent, { level, smoke, load }) → {
//   add(piece, { q, key, object, scale }) → key: a piece in `parent`'s space;
//     q the orientation of the ship it came off ([x, y, z, w], its collider's
//     axes are that ship's), key its name here (the piece's id by default);
//     object: the ship's own torn part (./ownParts.js's cut, its origin the
//     collider's middle) drawn in place of a wreckage model, `scale` the
//     ship model's scale into `parent`; the wreckage models are then the
//     inner debris thrown with it (`debris(piece, n)`)
//   debris(piece, n, { q }) → keys: n of the debris chunks from where the
//     piece broke, small, scattered round its way
//   place(key, pos, q): set where it is (a physics body's); stops its own motion
//   stub(group, part, length) → the stub's object: a part's torn root on
//     `group` (a ship's model, nose +z, `length` its units a ship),
//     unstub(group): every stub off it
//   update(dt), glows(into) → [{ at, size, colour, strength }] (the hot ones,
//     for the light pool, as lib/three/explosions.js's), clear(), dispose(),
//     count (pieces drawn) }
// `level` is the device's detail (low, mid, high, ultra: the cut loaded, and
// ./wreckagePlan.js's LIVE); `smoke` a ./hurtSmoke.js the pieces smoke
// through (none, no smoke); `load(name, level)` → Promise of a model's scene
// (the gen3d cut by default; a test hands its own).

import * as THREE from 'three';
import { gen3dUrlChecked } from '../gen3d';
import { loadGltf } from '../gltf';
import { hurtOf } from './hurtLook';
import { LIVE, MODELS, STUB, burnOf, createPieceState, fadeAt, fitTo, heatAt, isGone, modelFor, stepPiece } from './wreckagePlan';

const HOT = new THREE.Color(1, 0.55, 0.18); // (the glow's colour at its hottest: white-orange, over the bloom's line)
const COOL = new THREE.Color(0.7, 0.08, 0.01); // (and as it goes out: a dull red)
const TINT = new THREE.Color();
const GLOW = 2.5; // the glow's strength at its hottest, in whites (over the bloom's line, on the darkest of the maps only)

const defaultLoad = (name, level) =>
  gen3dUrlChecked(name, level)
    .then((url) => loadGltf(url))
    .then((m) => m?.scene ?? null);

// the hot metal: the model's own darks (the charred and the torn) glow, never
// the paint. No shader of its own (a GLSL site the WebGPU port would have to
// remove): the darks are read off the model's colour map once, on the CPU,
// into a mask that is its emissive map, and the heat is its emissive colour.
const masks = new WeakMap(); // a colour map → its char mask (null where it can't be read)
const MASK = 512; // the mask's size: a glow needs no finer
function charMask(map) {
  if (!map?.image) return null;
  if (masks.has(map)) return masks.get(map);
  let mask = null;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = MASK;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(map.image, 0, 0, MASK, MASK);
    const px = g.getImageData(0, 0, MASK, MASK);
    const d = px.data;
    for (let i = 0; i < d.length; i += 4) {
      // (the map is sRGB: its luminance squared is near enough linear for a threshold)
      const l = ((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255) ** 2.2;
      const t = Math.min(1, Math.max(0, (0.09 - l) / 0.07));
      const v = Math.round(t * t * (3 - 2 * t) * 255);
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
    g.putImageData(px, 0, 0);
    mask = new THREE.CanvasTexture(c);
    mask.flipY = map.flipY;
    mask.channel = map.channel;
  } catch {
    mask = null; // (no DOM, or a map not yet decoded: no glow on it)
  }
  masks.set(map, mask);
  return mask;
}

function heated(material) {
  const m = material.clone();
  m.side = THREE.DoubleSide; // (a torn shell is open: from inside, its far wall shows, lit, never a black cage)
  m.transparent = false;
  const mask = charMask(material.map);
  m.userData.glows = Boolean(mask);
  if (mask) {
    m.emissiveMap = mask;
    m.emissive = new THREE.Color(0, 0, 0);
    m.emissiveIntensity = 0;
  }
  return m;
}

// how hot a heated material is: its emissive, where it has a mask to glow through
function setHeat(m, heat, colour) {
  if (m.userData.setHeat) return m.userData.setHeat(heat, colour); // (an own part's glow layer: ./ownParts.js)
  if (!m.userData.glows) return;
  m.emissive.copy(colour);
  m.emissiveIntensity = heat;
}

export function createWreckage(parent, { level = 'high', smoke = null, load = defaultLoad } = {}) {
  const cap = LIVE[level] ?? LIVE.high;
  const models = new Map(); // name → Promise of its scene
  const ready = new Map(); // name → its scene, once here
  const pieces = new Map(); // key → { s, group, inner, name, materials, size, placed, fit }
  const stubs = new Map(); // group → [object]
  let disposed = false;
  let n = 0;

  const want = (name) => {
    if (!models.has(name)) {
      models.set(
        name,
        Promise.resolve(load(name, level))
          .then((scene) => {
            if (scene && !disposed) ready.set(name, scene);
            return scene;
          })
          .catch(() => null),
      );
    }
    return models.get(name);
  };

  // a copy of a model with its own heated materials, laid by `fit`
  const dress = (name, fit) => {
    const scene = ready.get(name);
    if (!scene) return null;
    const inner = scene.clone(true);
    const materials = [];
    inner.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const one = (mat) => {
        const h = heated(mat);
        materials.push(h);
        return h;
      };
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
      o.castShadow = true;
      o.receiveShadow = true;
    });
    inner.quaternion.set(...fit.turn);
    inner.scale.setScalar(fit.scale);
    return { inner, materials };
  };

  const drop = (key) => {
    const p = pieces.get(key);
    if (!p) return;
    p.group.removeFromParent();
    for (const m of p.materials) m.dispose();
    smoke?.forget?.(`wreck:${key}`);
    pieces.delete(key);
  };

  const dressPiece = (p) => {
    const d = dress(p.name, p.fit);
    if (!d) return;
    p.group.add(d.inner);
    p.materials = d.materials;
  };

  const api = {
    add(piece, { q = [0, 0, 0, 1], key = piece?.id ?? `piece-${n}`, object = null, scale = 1 } = {}) {
      if (!piece || disposed) return null;
      n += 1;
      key = String(key);
      if (pieces.has(key)) drop(key);
      // the oldest goes first
      while (pieces.size >= cap) drop(pieces.keys().next().value);
      const name = modelFor(piece.kind);
      const size = piece.collider?.size ?? [1, 1, 1];
      const fit = fitTo(name, size);
      const group = new THREE.Group();
      group.name = `wreck:${key}`;
      const s = createPieceState(piece, q);
      group.position.set(...s.pos);
      group.quaternion.set(...s.q);
      parent.add(group);
      const p = { s, group, name, fit, size: { x: size[0], y: size[1], z: size[2] }, materials: [], placed: false, inner: null };
      pieces.set(key, p);
      if (object) {
        // the ship's own torn part (./ownParts.js), drawn as it was on the ship
        object.scale.setScalar(scale);
        p.group.add(object);
        p.materials = object.userData.materials ?? [];
      } else if (ready.has(name)) dressPiece(p);
      else
        want(name).then(() => {
          if (pieces.get(key) === p) dressPiece(p);
        });
      return key;
    },
    debris(piece, count = 2, { q = [0, 0, 0, 1], rand = Math.random } = {}) {
      if (!piece) return [];
      const size = piece.collider?.size ?? [1, 1, 1];
      const most = Math.max(...size);
      const keys = [];
      for (let i = 0; i < count; i++) {
        const k = 0.12 + 0.12 * rand();
        const kick = [0, 1, 2].map(() => (2 * rand() - 1) * most * 0.6);
        const bit = { id: `${piece.id}-bit${i}`, kind: 'debris', pos: [...piece.pos], vel: piece.vel.map((v, j) => v + kick[j]), spin: [0, 1, 2].map(() => (2 * rand() - 1) * 4), mass: 0, collider: { shape: 'cuboid', size: [most * k, most * k, most * k * 0.4] } };
        keys.push(api.add(bit, { q }));
      }
      return keys;
    },
    place(key, pos, q) {
      const p = pieces.get(String(key));
      if (!p) return;
      p.placed = true;
      if (pos) p.s.pos = [...pos];
      if (q) p.s.q = [...q];
    },
    stub(group, part, length = 1) {
      if (!group || !part?.break || disposed) return null;
      const b = part.box;
      const seam = part.break.seam;
      // the root's strip: the part's box, cut to a sixth of its reach along the seam
      const ext = [0, 1, 2].map((k) => (b[k + 3] - b[k]) * length);
      const size = ext.map((v, k) => v * (1 - (5 / 6) * Math.abs(seam[k])));
      const holder = new THREE.Group();
      holder.name = `stub:${part.id}`;
      holder.position.set(...part.break.root.map((v) => v * length));
      group.add(holder);
      (stubs.get(group) ?? stubs.set(group, []).get(group)).push(holder);
      const fit = fitTo(STUB, size);
      const put = () => {
        if (disposed || holder.parent !== group) return;
        const d = dress(STUB, fit);
        if (!d) return;
        holder.add(d.inner);
        holder.userData.materials = d.materials;
        for (const m of d.materials) setHeat(m, 0.4 * GLOW, COOL);
      };
      if (ready.has(STUB)) put();
      else want(STUB).then(put);
      return holder;
    },
    unstub(group) {
      for (const h of stubs.get(group) ?? []) {
        h.removeFromParent();
        for (const m of h.userData.materials ?? []) m.dispose();
      }
      stubs.delete(group);
    },
    update(dt) {
      if (!(dt > 0)) return;
      for (const [key, p] of [...pieces]) {
        if (p.placed) p.s.age += dt;
        else stepPiece(p.s, dt);
        const age = p.s.age;
        if (isGone(age)) {
          drop(key);
          continue;
        }
        p.group.position.set(...p.s.pos);
        p.group.quaternion.set(...p.s.q);
        const heat = heatAt(age);
        const fade = fadeAt(age);
        for (const m of p.materials) {
          setHeat(m, heat * GLOW, TINT.copy(COOL).lerp(HOT, heat));
          const fading = fade < 1;
          if (m.transparent !== fading) {
            m.transparent = fading;
            m.needsUpdate = true;
          }
          m.opacity = fade;
        }
        const hurt = burnOf(age);
        if (smoke && hurt !== null) {
          p.group.updateMatrixWorld();
          smoke.feed(`wreck:${key}`, p.group, p.size, hurtOf(hurt), dt, { seed: key, sites: { hull: [0, 0, 0] } });
        }
      }
    },
    glows(into = []) {
      for (const p of pieces.values()) {
        const heat = heatAt(p.s.age);
        if (heat <= 0.02) continue;
        const colour = COOL.clone().lerp(HOT, heat);
        into.push({ at: new THREE.Vector3(...p.s.pos), size: Math.max(p.size.x, p.size.y, p.size.z), colour: [colour.r, colour.g, colour.b], strength: heat });
      }
      return into;
    },
    clear() {
      for (const key of [...pieces.keys()]) drop(key);
      for (const g of [...stubs.keys()]) api.unstub(g);
    },
    dispose() {
      api.clear();
      disposed = true;
      ready.clear();
      models.clear();
    },
    get count() {
      return pieces.size;
    },
  };
  // (the six are asked for at once, so the first kill has them)
  for (const name of Object.keys(MODELS)) want(name);
  return api;
}
