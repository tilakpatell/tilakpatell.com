// Shared shader-free kit loader and instanced pool core for ./kit.js (classic
// GLSL) and ./kitNodes.js (node renderer). Holds no GLSL and no three/tsl, so
// node closures stay GLSL-free and classic bundles stay lean.

import * as THREE from 'three';
import { budget } from '../budgets';
import { detailLevel, modelTexCap } from '../detail';
import { hashSeed } from '../land/spec';
import { loadGltf } from './gltf';
import { lodBand } from './lod';
import { dissolveOf } from './scatter/grid';
import { coverageTexture, fitTexture } from './textures';

export const CUT = 0.3; // a leaf map's alpha cut
export const WEIGHT = '_wind'; // the wind weight's attribute, as three's loader names it
const GROWTH = 1.5; // a pool's capacity, grown by half again when it overflows
const HYSTERESIS = 0.1; // a band edge's dead zone, a share of its distance
const EVERY = 0.5; // seconds between re-sorts
const MOVE = 20; // or metres of camera travel
const DISSOLVE = 0.25; // the last share of a pool's reach its items shrink away over

function dressBase(m, def, src, dressExtra) {
  if (src.color) m.color.copy(src.color);
  m.vertexColors = false;
  if (src.map) m.map = src.map;
  if (def.maps?.normal && src.normalMap) {
    m.normalMap = src.normalMap;
    if (src.normalScale) m.normalScale.copy(src.normalScale);
  }
  if (!def.leaf && src.side != null) m.side = src.side;
  dressExtra?.(m, def, src);
  m.needsUpdate = true;
}

function floats(a) {
  const out = new THREE.BufferAttribute(new Float32Array(a.count * a.itemSize), a.itemSize);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out.setComponent(i, c, a.getComponent(i, c));
  return out;
}

const BAKE_ATTRS_CLASSIC = ['position', 'normal', 'tangent'];
const BAKE_ATTRS_NODES = ['position', 'normal', 'tangent', WEIGHT];

function bake(geometry, local, floatWeight) {
  const g = geometry.clone();
  for (const name of floatWeight ? BAKE_ATTRS_NODES : BAKE_ATTRS_CLASSIC) if (g.attributes[name]) g.setAttribute(name, floats(geometry.attributes[name]));
  g.applyMatrix4(local);
  if (!g.attributes[WEIGHT]) {
    g.setAttribute(
      WEIGHT,
      floatWeight
        ? new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1)
        : new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count).fill(255), 1, true),
    );
  }
  return g;
}

function fetchManifest(url) {
  return fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`kit: couldn't load ${url} (${r.status})`))));
}

export function createKitLoader(
  { kitMaterial, puffFor, REF, measureMap, floatWeight = false, dressExtra = null, onBendGeometry = null, puffTones = null },
  pack,
  { load = loadGltf, base = '/kit', house = null, wind = null, manifest = null, puffs = true, puffWind = null, tint = null, crowns = null } = {},
) {
  const root = `${base}/${pack}`;
  let index = null;
  let gone = false;
  let warned = false;
  const files = new Map();
  const baked = new Map();
  const rounded = onBendGeometry ? new WeakSet() : null;
  const mats = new Map();
  const dressed = new Set();
  const models = new Map();
  const lods = new Map();
  const puffed = new Map();

  const ready = Promise.resolve(manifest ?? fetchManifest(`${root}/index.json`)).then((m) => (index = m));
  ready.catch(() => {});

  function info(name) {
    if (!index) throw new Error(`kit ${pack}: ${name} asked for before the manifest is in (await kit.manifest)`);
    return index.models?.[name] ?? null;
  }

  function material(name) {
    if (!index) throw new Error(`kit ${pack}: material ${name} asked for before the manifest is in (await kit.manifest)`);
    let m = mats.get(name);
    if (!m) {
      const def = index.materials?.[name];
      if (!def) throw new Error(`kit ${pack}: no material ${name} in its manifest`);
      m = kitMaterial(def, { house, wind, tint: tint?.[name] ?? null, crowns });
      m.name = name;
      mats.set(name, m);
    }
    return m;
  }

  function cover(m) {
    if (!m.map.userData.covered) {
      fitTexture(m.map, modelTexCap());
      coverageTexture(m.map, { cut: CUT });
      m.map.userData.covered = true;
    }
    if (typeof document !== 'undefined' && m.map.generateMipmaps && !warned) {
      warned = true;
      console.warn(`kit ${pack}: ${m.name}'s map keeps the graphics chip's mips (its pixels couldn't be read), so far crowns will thin`);
    }
  }

  function adopt(scene) {
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const name = o.material?.name;
      const m = material(name);
      const def = index.materials[name];
      if (!dressed.has(name)) {
        dressed.add(name);
        dressBase(m, def, o.material, dressExtra);
        const t = tint?.[name];
        if (t?.recolour != null) m.userData.recolour.uRecolourRef.value = measureMap(m.map) ?? REF;
        else if (t != null) m.color.set(t);
        if (def.leaf && m.map) cover(m);
      }
    });
    const roots = new Map();
    for (const o of scene.children) roots.set(o.userData?.name ?? o.name, o);
    return { scene, roots };
  }

  function fileOf(file) {
    const url = `${root}/${file}`;
    if (!files.has(url)) {
      const p = Promise.resolve(load(url)).then((got) => {
        if (!got?.scene) throw new Error(`kit ${pack}: couldn't load ${url}`);
        if (gone) throw new Error(`kit ${pack}: disposed of while ${url} loaded`);
        return adopt(got.scene);
      });
      p.catch(() => files.delete(url));
      files.set(url, p);
    }
    return files.get(url);
  }

  function inMetres(geometry, local) {
    const list = baked.get(geometry) ?? baked.set(geometry, []).get(geometry);
    let hit = list.find((b) => b.local.equals(local));
    if (!hit) list.push((hit = { local, geometry: bake(geometry, local, floatWeight) }));
    return hit.geometry;
  }

  function partsOf(node, scene) {
    scene.updateMatrixWorld(true);
    const inv = scene.matrixWorld.clone().invert();
    const parts = [];
    node.traverse((o) => {
      if (!o.isMesh) return;
      const part = o.geometry.userData?.part ?? 'main';
      const m = material(o.material.name);
      const local = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const def = index.materials[o.material.name];
      if (def?.wind && !o.isSkinnedMesh) {
        const g = inMetres(o.geometry, local);
        if (onBendGeometry && !rounded.has(g) && onBendGeometry(g, def, crowns)) rounded.add(g);
        parts.push({ geometry: g, material: m, local: new THREE.Matrix4(), part });
      } else parts.push({ geometry: o.geometry, material: m, local, part });
    });
    return parts;
  }

  function find(cache, name, suffix, make) {
    if (!cache.has(name)) {
      const p = ready.then(async () => {
        const row = info(name);
        if (!row) throw new Error(`kit ${pack}: no model ${name} in its manifest`);
        const { scene, roots } = await fileOf(row.file);
        if (gone) throw new Error(`kit ${pack}: disposed of while ${name} loaded`);
        const node = roots.get(name + suffix);
        if (!node) throw new Error(`kit ${pack}: ${row.file} has no ${suffix ? `LOD1 of ${name}` : name}`);
        return make(partsOf(node, scene), row);
      });
      p.catch(() => cache.delete(name));
      cache.set(name, p);
    }
    return cache.get(name);
  }

  return {
    pack,
    manifest: ready,
    info,
    material,
    model: (name) => find(models, name, '', (parts, row) => ({ parts, radius: row.radius, height: row.height, kind: row.kind, tones: row.tones ?? null })),
    lod1: (name) => find(lods, name, '.lod1', (parts) => parts),
    puff(name) {
      if (gone) return null;
      if (!puffed.has(name)) {
        const row = info(name);
        const tones = row?.tones ? (puffTones ? puffTones(row.tones, tint, crowns) : row.tones) : null;
        puffed.set(name, puffs && tones && !row.rig ? puffFor(tones, { radius: row.radius, height: row.height, trunk: row.trunk, wind: puffWind, seed: hashSeed(name), house }) : null);
      }
      return puffed.get(name);
    },
    dispose() {
      gone = true;
      for (const m of mats.values()) m.dispose();
      for (const list of baked.values()) for (const b of list) b.geometry.dispose();
      for (const p of puffed.values()) {
        p?.geometry.dispose();
        p?.material.dispose();
      }
      for (const c of [files, baked, mats, dressed, models, lods, puffed]) c.clear();
    },
  };
}

// ── the pools ──

function place(out, o, it, b, c = it.c, s = it.s, k = it.v) {
  const { x, y, z } = it;
  for (let j = 0; j < 16; j += 4) {
    const b0 = b[j];
    const b1 = b[j + 1];
    const b2 = b[j + 2];
    const b3 = b[j + 3];
    out[o + j] = c * b0 + s * b2 + x * b3;
    out[o + j + 1] = k * b1 + y * b3;
    out[o + j + 2] = -s * b0 + c * b2 + z * b3;
    out[o + j + 3] = b3;
  }
}

const itemOf = ({ x = 0, y = 0, z = 0, yaw = 0, scale = 1, rise = 1 }) => ({ x, y, z, c: Math.cos(yaw) * scale, s: Math.sin(yaw) * scale, k: scale, v: scale * rise, band: -1, slot: -1 });

export function createPool(kit, name, { bands = null, reach = null, dissolve = DISSOLVE, cap = 256, shadows = true, puff = null, lod1 = null, wait: start = Math.random() * EVERY } = {}) {
  const row = kit.info(name);
  if (!row) throw new Error(`createPool: kit ${kit.pack} has no model ${name}`);
  if (row.rig) throw new Error(`createPool: ${name} is rigged, and a pool draws still props`);
  const far = puff ?? kit.puff?.(name) ?? null;
  const level = budget(detailLevel());
  const [near, mid] = bands ?? [level.near, level.mid];
  const edges = [near, mid, reach ?? 2 * mid];
  const withLod1 = lod1 ?? level.lod1;

  const group = new THREE.Group();
  group.name = `kit:${name}`;
  const keys = new Map();
  const stats = { total: 0, levels: [0, 0, 0], sorts: 0 };
  const parts = [null, null, null];
  const slots = [[], [], []];
  let meshes = [[], [], []];
  let capacity = Math.max(1, Math.ceil(cap));
  const last = { x: Infinity, z: Infinity };
  let wait = start;
  let dirty = true;
  let gone = false;

  function make(lvl, part, i) {
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    mesh.castShadow = shadows && lvl === 0;
    mesh.receiveShadow = true;
    mesh.name = `${name}:${lvl}:${i}`;
    mesh.userData.level = lvl;
    group.add(mesh);
    return mesh;
  }

  function counted(sent = 0b111) {
    for (let l = 0; l < 3; l++) {
      const n = slots[l].length;
      stats.levels[l] = n;
      for (const m of meshes[l]) {
        m.count = n;
        m.visible = n > 0;
        if (!(sent & (1 << l))) continue;
        if (n) m.instanceMatrix.needsUpdate = true;
        m.boundingSphere = null;
      }
    }
  }

  function write() {
    for (const list of slots) list.length = 0;
    for (const list of keys.values()) {
      for (const it of list) {
        const l = it.band;
        it.slot = -1;
        if (l < 0 || l > 2) continue;
        it.slot = slots[l].length;
        slots[l].push(it);
        const at = it.slot * 16;
        const ps = parts[l];
        if (!ps) continue;
        const dx = last.x - it.x;
        const dz = last.z - it.z;
        const d = Math.hypot(dx, dz);
        const f = dissolve > 0 && d < Infinity ? dissolveOf(d, edges[2], dissolve) : 1;
        let c = it.c * f;
        let s = it.s * f;
        if (l === 2 && far && d > 1e-6 && d < Infinity) {
          c = (dz / d) * it.k * f;
          s = (dx / d) * it.k * f;
        }
        for (let i = 0; i < ps.length; i++) place(meshes[l][i].instanceMatrix.array, at, it, ps[i].local.elements, c, s, it.v * f);
      }
    }
    counted();
  }

  function unslot(list) {
    let sent = 0;
    for (const it of list) {
      const l = it.band;
      const at = slots[l]?.[it.slot] === it ? it.slot : -1;
      it.slot = -1;
      if (at < 0) continue;
      const end = slots[l].length - 1;
      const moved = slots[l].pop();
      if (at === end) continue;
      slots[l][at] = moved;
      moved.slot = at;
      for (const m of meshes[l]) m.instanceMatrix.array.copyWithin(at * 16, end * 16, end * 16 + 16);
      sent |= 1 << l;
    }
    counted(sent);
  }

  function sort(cx, cz) {
    for (const list of keys.values()) for (const it of list) it.band = lodBand(Math.hypot(it.x - cx, it.z - cz), edges, it.band, HYSTERESIS);
    last.x = cx;
    last.z = cz;
    dirty = false;
    stats.sorts += 1;
    write();
  }

  function grow() {
    if (stats.total <= capacity) return;
    while (capacity < stats.total) capacity = Math.ceil(capacity * GROWTH);
    meshes = meshes.map((list, l) =>
      list.map((old, i) => {
        const mesh = make(l, parts[l][i], i);
        mesh.instanceMatrix.array.set(old.instanceMatrix.array);
        mesh.count = old.count;
        mesh.visible = old.visible;
        group.remove(old);
        old.dispose();
        return mesh;
      }),
    );
  }

  const pool = {
    stats,
    group,
    ready: null,
    set(key, items = []) {
      const list = Array.from(items, itemOf);
      if (!list.length) return pool.free(key);
      const was = keys.get(key);
      stats.total += list.length - (was?.length ?? 0);
      keys.set(key, list);
      if (was) unslot(was);
      grow();
      dirty = true;
    },
    free(key) {
      const list = keys.get(key);
      if (!list) return;
      keys.delete(key);
      stats.total -= list.length;
      unslot(list);
    },
    shift(dx, dz) {
      for (const list of keys.values())
        for (const it of list) {
          it.x += dx;
          it.z += dz;
        }
      last.x += dx;
      last.z += dz;
      write();
    },
    get bands() {
      return [edges[0], edges[1]];
    },
    setBands([n, m]) {
      edges[0] = n;
      edges[1] = m;
      edges[2] = reach ?? 2 * m;
      dirty = true;
    },
    update(camera, dt = 0) {
      if (gone) return;
      wait -= dt;
      const due = wait <= 0;
      if (due) wait = EVERY + (wait % EVERY);
      const { x, z } = camera.position;
      if (dirty || due || !(Math.hypot(x - last.x, z - last.z) < MOVE)) sort(x, z);
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      for (const list of meshes)
        for (const m of list) {
          group.remove(m);
          m.dispose();
        }
      meshes = [[], [], []];
      keys.clear();
      for (const list of slots) list.length = 0;
      stats.total = 0;
      stats.levels.fill(0);
    },
  };

  let lodError = null;
  const lodParts = withLod1
    ? kit.lod1(name).catch((e) => {
        lodError = e;
        return null;
      })
    : null;
  pool.ready = Promise.all([kit.model(name), lodParts]).then(([full, lod]) => {
    if (gone) return pool;
    if (lodError) console.warn(`createPool: ${name}'s LOD1 won't load (${lodError.message}); its full parts stand in`);
    const lod1Parts = lod ?? full.parts;
    parts[0] = full.parts;
    parts[1] = lod1Parts;
    parts[2] = far ? [{ geometry: far.geometry, material: far.material, local: new THREE.Matrix4() }] : lod1Parts;
    meshes = parts.map((list, l) => list.map((p, i) => make(l, p, i)));
    write();
    return pool;
  });
  pool.ready.catch((e) => {
    if (!gone) console.warn(`createPool: ${name} won't load (${e?.message ?? e}); its pool draws nothing`);
  });
  return pool;
}
