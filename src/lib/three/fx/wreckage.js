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
// createWreckage(parent, { level, smoke, load, loadBroken, loadTrim }) → {
//   warm(kind) → Promise | null: preload a ship’s pre-fractured GLB and the
//     shared interior trim sheet ahead of its first break (no-op for a kind
//     not in BROKEN_SHIPS)
//   add(piece, { q, key, object, scale, ship, source, size }) → key: a piece in
//     `parent`'s space; q the orientation of the ship it came off ([x, y, z, w],
//     its collider's axes are that ship's), key its name here (the piece's id
//     by default); object: the ship's own torn part (./ownParts.js's cut, its
//     origin the collider's middle) drawn in place of a wreckage model, `scale`
//     the ship model's scale into `parent`; `ship` + `source` (+ `size`): a
//     pre-fractured ship (public/models/broken/<kind><cut>.glb,
//     docs/assets/broken-ships.md), binding `extras.shipMaterial` slots onto the
//     live `source` ship’s PBR materials and `interior` onto the shared trim
//     sheet (`public/models/broken/trim/interior.*.webp`), with instant fallback
//     to the generic `break-*` models until the broken GLB is ready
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
import { loadBytes } from '../../assetLoad';
import { CUTS, gen3dUrlChecked } from '../gen3d';
import { loadGltf } from '../gltf';
import { imageBitmapOk, sharpen } from '../textures';
import { hurtOf } from './hurtLook';
import { LIVE, MODELS, STUB, burnOf, createPieceState, fadeAt, fitTo, heatAt, isGone, modelFor, stepPiece } from './wreckagePlan';

const HOT = new THREE.Color(1, 0.55, 0.18); // (the glow's colour at its hottest: white-orange, over the bloom's line)
const COOL = new THREE.Color(0.7, 0.08, 0.01); // (and as it goes out: a dull red)
const TINT = new THREE.Color();
const GLOW = 2.5; // the glow's strength at its hottest, in whites (over the bloom's line, on the darkest of the maps only)

// Ships with pre-fractured cuts under public/models/broken/ (docs/assets/broken-ships.md).
export const BROKEN_SHIPS = Object.freeze({
  tie: '/models/broken/tie.glb',
});
export const BROKEN_TRIM = '/models/broken/trim/interior';

const withBase = (path) => `${import.meta.env?.BASE_URL ?? '/'}${path.replace(/^\//, '')}`.replace(/\/\/models/, '/models');

export function brokenUrl(kind, level = 'high') {
  const base = Object.hasOwn(BROKEN_SHIPS, kind) ? BROKEN_SHIPS[kind] : null;
  if (!base) return null;
  const suffix = CUTS[level] ?? '';
  return withBase(base.replace(/\.glb$/, `${suffix}.glb`));
}

export function trimUrls(base = BROKEN_TRIM, level = 'high') {
  const suffix = level === 'low' ? '.lo' : '';
  return {
    color: withBase(`${base}.color${suffix}.webp`),
    normal: withBase(`${base}.normal${suffix}.webp`),
    orm: withBase(`${base}.orm${suffix}.webp`),
  };
}

const defaultLoad = (name, level) =>
  gen3dUrlChecked(name, level)
    .then((url) => loadGltf(url))
    .then((m) => m?.scene ?? null);

const defaultLoadBroken = (kind, level) => {
  const url = brokenUrl(kind, level);
  return url ? loadGltf(url).then((m) => m?.scene ?? null) : Promise.resolve(null);
};

// A glTF-oriented external WebP map (v = 0 at the top of the image, flipY off,
// matching fracture_core.py’s trim UVs and GLTFLoader’s own convention).
async function loadGltfMap(url, { color = false } = {}) {
  const buf = await loadBytes(url);
  const blob = new Blob([buf], { type: 'image/webp' });
  let tex;
  if (imageBitmapOk()) {
    const img = await createImageBitmap(blob, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    tex = new THREE.Texture(img);
    tex.flipY = false;
  } else {
    const src = URL.createObjectURL(blob);
    try {
      tex = await new THREE.TextureLoader().loadAsync(src);
      tex.flipY = false;
    } finally {
      URL.revokeObjectURL(src);
    }
  }
  return sharpen(tex, { color, wrap: true });
}

async function defaultLoadTrim(base = BROKEN_TRIM, level = 'high') {
  const urls = trimUrls(base, level);
  const [color, normal, orm] = await Promise.all([
    loadGltfMap(urls.color, { color: true }),
    loadGltfMap(urls.normal, { color: false }),
    loadGltfMap(urls.orm, { color: false }),
  ]);
  return { color, normal, orm };
}

function collectShipMaterials(source) {
  const out = new Map();
  if (!source) return out;
  if (source instanceof Map) {
    for (const [k, v] of source) if (k && v) out.set(k, v);
    return out;
  }
  if (typeof source.traverse === 'function') {
    source.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      // Prefer the ship’s persistent shared material when a temporary scorch clone (hunters.js’s castWas) is mounted.
      const mat = o.userData?.castWas ?? o.material;
      const list = Array.isArray(mat) ? mat : [mat];
      for (const m of list) if (m?.name && !out.has(m.name)) out.set(m.name, m);
    });
    return out;
  }
  if (typeof source === 'object') {
    for (const [k, v] of Object.entries(source)) if (k && v) out.set(k, v);
  }
  return out;
}

function brokenRoot(scene) {
  if (!scene) return null;
  if (scene.userData?.fracture) return scene;
  return scene.children?.find((c) => c.userData?.fracture || /_broken$/.test(c.name)) ?? scene;
}

function findBrokenPiece(scene, pieceId) {
  const root = brokenRoot(scene);
  if (!root || !pieceId) return null;
  const want = [`piece_${pieceId}`];
  if (pieceId === 'fore' || pieceId === 'aft') want.push(`piece_body-${pieceId}`);
  const children = root.children ?? [];
  for (const name of want) {
    const found = children.find((c) => c.name === name);
    if (found) return { root, node: found };
  }
  return null;
}

function brokenScale(fracture, pieceNode, { explicitScale, size, colliderSize }) {
  if (Number.isFinite(explicitScale) && explicitScale > 0) return explicitScale;
  const unitLength = fracture?.unit?.length > 0 ? fracture.unit.length : 1;
  if (Number.isFinite(size) && size > 0) return size / unitLength;
  const unitSize = pieceNode?.userData?.collider?.size;
  if (unitSize && colliderSize) {
    const want = Math.max(...colliderSize);
    const have = Math.max(...unitSize);
    if (want > 0 && have > 0) return want / have / unitLength;
  }
  return (fracture?.metres ?? 1) / unitLength;
}

const PHYSICAL_NODE = /_physical_(?:dynamic|fixed)$/;

function disposeTrimMaps(maps) {
  if (!maps) return;
  const seen = new Set();
  for (const tex of [maps.color, maps.normal, maps.orm]) {
    if (!tex || seen.has(tex)) continue;
    seen.add(tex);
    tex.dispose?.();
  }
}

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

function heated(material, { vertexColors = false } = {}) {
  const m = material.clone();
  m.side = THREE.DoubleSide; // (a torn shell is open: from inside, its far wall shows, lit, never a black cage)
  m.transparent = false;
  if (vertexColors) m.vertexColors = true;
  const mask = charMask(material.map);
  m.userData.glows = Boolean(mask);
  if (mask) {
    m.emissiveMap = mask;
    m.emissive = new THREE.Color(0, 0, 0);
    m.emissiveIntensity = 0;
  }
  return m;
}

function applyTrimMaps(material, maps) {
  if (!maps) return material;
  if (maps.color) material.map = maps.color;
  if (maps.normal) material.normalMap = maps.normal;
  if (maps.orm) {
    material.aoMap = maps.orm;
    material.roughnessMap = maps.orm;
    material.metalnessMap = maps.orm;
  }
  material.color.setHex(0xffffff);
  material.roughness = 1;
  material.metalness = 1;
  const mask = charMask(maps.color);
  material.userData.glows = Boolean(mask);
  if (mask) {
    material.emissiveMap = mask;
    material.emissive = new THREE.Color(0, 0, 0);
    material.emissiveIntensity = 0;
  }
  material.needsUpdate = true;
  return material;
}

function buildInteriorMaterial(trimMaps, slotMat, trimBase, hasColor) {
  const m = new THREE.MeshStandardMaterial({
    color: slotMat?.color ? slotMat.color.clone() : new THREE.Color(0.35, 0.35, 0.36),
    roughness: slotMat?.roughness ?? 0.6,
    metalness: slotMat?.metalness ?? 0.6,
    side: THREE.DoubleSide,
    vertexColors: hasColor,
    transparent: false,
  });
  m.name = 'interior';
  m.userData.trim = trimBase;
  m.userData.glows = false;
  if (trimMaps) applyTrimMaps(m, trimMaps);
  return m;
}

// how hot a heated material is: its emissive, where it has a mask to glow through
function setHeat(m, heat, colour) {
  if (m.userData.setHeat) return m.userData.setHeat(heat, colour); // (an own part's glow layer: ./ownParts.js)
  if (!m.userData.glows) return;
  m.emissive.copy(colour);
  m.emissiveIntensity = heat;
}

export function createWreckage(parent, { level = 'high', smoke = null, load = defaultLoad, loadBroken = defaultLoadBroken, loadTrim = defaultLoadTrim } = {}) {
  const cap = LIVE[level] ?? LIVE.high;
  const models = new Map(); // name → Promise of its scene
  const ready = new Map(); // name → its scene, once here
  const brokenModels = new Map(); // ship kind → Promise of its broken GLB scene
  const brokenReady = new Map(); // ship kind → its broken GLB scene
  const trimPromises = new Map(); // trim base → Promise of { color, normal, orm }
  const trimReady = new Map(); // trim base → { color, normal, orm }
  const pieces = new Map(); // key → { key, s, group, inner, name, fit, size, colliderSize, materials, placed, pieceId, ship, shipMats, shipSize, explicitScale, broken }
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

  const wantBroken = (kind) => {
    if (!Object.hasOwn(BROKEN_SHIPS, kind)) return Promise.resolve(null);
    if (!brokenModels.has(kind)) {
      brokenModels.set(
        kind,
        Promise.resolve(loadBroken(kind, level))
          .then((scene) => {
            if (scene && !disposed) brokenReady.set(kind, scene);
            return scene;
          })
          .catch(() => null),
      );
    }
    return brokenModels.get(kind);
  };

  const wantTrim = (base = BROKEN_TRIM) => {
    if (!trimPromises.has(base)) {
      trimPromises.set(
        base,
        Promise.resolve(loadTrim(base, level))
          .then((maps) => {
            if (!maps) return null;
            if (disposed) {
              disposeTrimMaps(maps);
              return null;
            }
            trimReady.set(base, maps);
            return maps;
          })
          .catch(() => null),
      );
    }
    return trimPromises.get(base);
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

  const clearVisual = (p) => {
    if (p.inner) {
      p.inner.removeFromParent();
      p.inner = null;
    }
    for (const m of p.materials) m.dispose();
    p.materials = [];
  };

  const applyLook = (p) => {
    const age = p.s.age;
    const heat = heatAt(age);
    const fade = fadeAt(age);
    const fading = fade < 1;
    for (const m of p.materials) {
      setHeat(m, heat * GLOW, TINT.copy(COOL).lerp(HOT, heat));
      if (m.transparent !== fading) {
        m.transparent = fading;
        m.needsUpdate = true;
      }
      m.opacity = fade;
    }
  };

  const drop = (key) => {
    const p = pieces.get(key);
    if (!p) return;
    p.group.removeFromParent();
    clearVisual(p);
    smoke?.forget?.(`wreck:${key}`);
    pieces.delete(key);
  };

  const dressPiece = (p) => {
    if (p.broken) return;
    const d = dress(p.name, p.fit);
    if (!d) return;
    clearVisual(p);
    p.group.add(d.inner);
    p.inner = d.inner;
    p.materials = d.materials;
    if (p.s.age > 0) applyLook(p);
  };

  const dressBroken = (p) => {
    const scene = brokenReady.get(p.ship);
    if (!scene) return false;
    const hit = findBrokenPiece(scene, p.pieceId);
    if (!hit) return false;
    const fracture = hit.root.userData?.fracture ?? null;
    const inner = new THREE.Group();
    inner.name = `broken:${p.ship}:${p.pieceId}`;
    for (const child of hit.node.children ?? []) {
      if (PHYSICAL_NODE.test(child.name)) continue;
      inner.add(child.clone(true));
    }
    const materials = [];
    const pendingTrim = [];
    inner.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const hasColor = Boolean(o.geometry?.attributes?.color);
      const bindOne = (slotMat) => {
        const trimBase = slotMat.userData?.trim ?? (slotMat.name === 'interior' ? BROKEN_TRIM : null);
        if (trimBase) {
          const maps = trimReady.get(trimBase) ?? null;
          const mat = buildInteriorMaterial(maps, slotMat, trimBase, hasColor);
          materials.push(mat);
          if (!maps) pendingTrim.push({ mat, trimBase });
          return mat;
        }
        const slotName = slotMat.userData?.shipMaterial ?? slotMat.name;
        const liveMat = slotName ? p.shipMats.get(slotName) : null;
        const mat = heated(liveMat ?? slotMat, { vertexColors: hasColor });
        if (slotName) mat.userData.shipMaterial = slotName;
        if (liveMat) mat.userData.bound = true;
        materials.push(mat);
        return mat;
      };
      o.material = Array.isArray(o.material) ? o.material.map(bindOne) : bindOne(o.material);
      o.castShadow = true;
      o.receiveShadow = true;
    });
    const s = brokenScale(fracture, hit.node, { explicitScale: p.explicitScale, size: p.shipSize, colliderSize: p.colliderSize });
    inner.scale.setScalar(s);
    clearVisual(p);
    p.group.add(inner);
    p.inner = inner;
    p.materials = materials;
    p.broken = true;
    if (p.s.age > 0) applyLook(p);
    for (const { mat, trimBase } of pendingTrim) {
      wantTrim(trimBase).then((maps) => {
        if (!maps || disposed || pieces.get(p.key) !== p || !p.materials.includes(mat)) return;
        applyTrimMaps(mat, maps);
        applyLook(p);
      });
    }
    return true;
  };

  const api = {
    warm(kind) {
      if (!Object.hasOwn(BROKEN_SHIPS, kind) || disposed) return null;
      return Promise.all([wantBroken(kind), wantTrim(BROKEN_TRIM)]);
    },
    add(piece, { q = [0, 0, 0, 1], key = piece?.id ?? `piece-${n}`, object = null, scale, ship = null, source = null, size: shipSize = null } = {}) {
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
      const hasBroken = Boolean(ship && Object.hasOwn(BROKEN_SHIPS, ship));
      const p = {
        key,
        s,
        group,
        name,
        fit,
        size: { x: size[0], y: size[1], z: size[2] },
        colliderSize: size,
        materials: [],
        placed: false,
        inner: null,
        pieceId: piece.id ?? null,
        ship: hasBroken ? ship : null,
        shipMats: hasBroken ? collectShipMaterials(source) : new Map(),
        shipSize,
        explicitScale: scale,
        broken: false,
      };
      pieces.set(key, p);
      if (object) {
        // the ship's own torn part (./ownParts.js), drawn as it was on the ship
        object.scale.setScalar(scale ?? 1);
        p.group.add(object);
        p.inner = object;
        p.materials = object.userData.materials ?? [];
      } else if (hasBroken) {
        wantTrim(BROKEN_TRIM);
        if (!dressBroken(p)) {
          // Instant fallback to the procedural wreckage model so frame-0 kills never drop pieces.
          if (ready.has(name)) dressPiece(p);
          else
            want(name).then(() => {
              if (pieces.get(key) === p && !p.broken) dressPiece(p);
            });
          if (!brokenReady.has(ship)) {
            wantBroken(ship).then(() => {
              if (pieces.get(key) === p && !p.broken) dressBroken(p);
            });
          }
        }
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
        applyLook(p);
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
      for (const maps of trimReady.values()) disposeTrimMaps(maps);
      trimReady.clear();
      trimPromises.clear();
      brokenReady.clear();
      brokenModels.clear();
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
