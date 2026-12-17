// A ship's engines as one bank: its nozzles mapped onto its own model, their
// glow and their light (nozzleGlow.js's shader) taught to its materials, and
// the one number that drives them all, its thrust. Every ship uses this and
// nothing else for its engines' glow and light: no card, no disc, no sprite,
// no point light. The owner, 2026-12-15: “it should have proper lighting in
// the exhaust directly mapped to the model area, not just a round light”.
//
// The nozzles are a table in the model's own frame ({ at, aft, r, depth? },
// nozzleFaces.js). Mapping finds the model's faces inside each (its engine
// layer where the file has one, its bell where it has a bell, the stern's
// own faces else), takes each bell's depth from those faces, and says which
// nozzles found none (`unmapped`: a mount that does not fit its model).
// Nothing is remodelled or repainted: the faces are the file's.
//
// What it does (the kind's row of lib/flight/engineKinds.js):
//   - one light a nozzle, in the middle of its mouth (lightsOf: inside its bounds by construction)
//   - brightness follows thrust (set(level), 0…1: nozzle.js's thrust), as the thrust's square
//   - the glow cools after shutdown, and the bell's metal stays hot a while longer (step)
//   - a tiny, fast flicker, each nozzle its own
//
// LIGHT_K: a nozzle's light on a face a radius off its mouth, at full thrust, against the key's 2.35
// lightsOf(nozzles, kind, level) → [{ at, aft, r, reach, strength, colour }]: the lights, as numbers (pure)
// stateOf(kind, level, { glow, heat }, dt) → { glow, heat }: the glow and the metal's heat a step on (pure)
// uniformsOf(kind, state) → { glow: [throat, lip, metal, flicker depth], light: [strength, reach, hz, 0] } (pure)
// depthsOf(found, nozzles) → each nozzle's depth, from the faces found in it (pure)
// createEngineBank(root, { kind, nozzles, level, colour, gain, light }) → the bank (`light`: its light on the hull's share of
//   LIGHT_K, for a nozzle flush in the hull whose plating takes it at a graze: the Falcon's grille), or null with no nozzles:
//   { kind, nozzles, found: { count, unmapped }, lights(), level, set(level), teach() → how many materials
//     were taught this time (again after a livery copies them), copy(rootCopy) → a bank of its own for a
//     copy of the model (its materials copied, so each copy has its own thrust), driver (its mark on the model: an
//     Object3D that draws nothing), dim(index, share) (what is left of one nozzle, 0…1: under 0.5 it stutters, at
//     0 it is dark), damaged(health) (every nozzle by the ship's engines' health, dimsOf), dims, dispose() }
// dimsOf(count, health) → each nozzle's share by the engines' health (struck.damage().engines, 1 whole … 0):
//   all of them as bright as the health; under DARK_AT one bell, the last, goes dark (pure)
// bankOf(object) → the bank of a model (found by the materials it taught, so a clone of the model finds its template's)

import * as THREE from 'three';
import { ENGINE_KINDS, LEVELS, brightness, kindOf } from '../flight/engineKinds';
import { exhaustOf, linearOf } from '../flight/exhaustSpec';
import { prefersReducedMotion } from '../hooks';
import { setBanks } from './bankHook';
import { DEPTH, facesIn, mapped, placeIn } from './nozzleFaces';
import { BANK_TIME, GLOW, MOST, taughtNozzles, teachNozzles } from './nozzleGlow';

// (a nozzle's light on the hull at full thrust: 84, six times what it was, from the comparison with the engines drawn
// from scratch, docs/superpowers/left/universe-flight/engines-from-scratch-against-the-bank.md: the bank's glow kept,
// its light given the reach a real light had; till then the hull beside every engine read all but unlit on the owner's GPU)
export const LIGHT_K = 84;

const rowOf = (kind) => ENGINE_KINDS[kindOf(kind) ?? 'ion'] ?? ENGINE_KINDS.ion;

export const DARK_AT = 0.25;
export function dimsOf(count, health = 1) {
  const h = Math.max(0, Math.min(1, Number.isFinite(health) ? health : 1));
  return Array.from({ length: Math.max(0, count | 0) }, (_, i) => (h < DARK_AT && i === count - 1 ? 0 : h));
}

export function lightsOf(nozzles, kind, level) {
  const row = rowOf(kind);
  const colour = linearOf(exhaustOf(kind).rim);
  const strength = LIGHT_K * Math.sqrt(brightness(kindOf(kind) ?? 'ion', level)); // (as the thrust: uniformsOf's light)
  // (a slot's section lights as a disc of its own area: its height by its length)
  return nozzles.map((n) => {
    const r = n.wide > 0 ? Math.sqrt(n.r * n.wide) : n.r;
    return { at: [...n.at], aft: [...n.aft], r, reach: row.light.reach * r, strength, colour };
  });
}

// The glow follows the thrust up at once (the drive's spool is the caller's: what is set is already smooth) and
// cools when it falls: to a twentieth in the kind's time. The metal heats in about a second and cools three
// times as slowly as the gas.
export function stateOf(kind, level, last = { glow: 0, heat: 0 }, dt = 0) {
  const row = rowOf(kind);
  const want = brightness(kindOf(kind) ?? 'ion', level);
  const step = Math.max(0, Number.isFinite(dt) ? dt : 0);
  const glow = Math.max(want, last.glow * Math.exp((-3 * step) / row.cool));
  const warm = last.heat + (glow - last.heat) * (1 - Math.exp(-3 * step));
  const heat = glow >= last.heat ? Math.max(last.heat, Math.min(glow, warm)) : Math.max(glow, last.heat * Math.exp(-step / row.cool));
  return { glow, heat };
}

// (`gain`: how much brighter than its kind a ship's own engine burns: the Falcon's grille, a sheet of light where a
// bell has a throat)
export function uniformsOf(kind, state, gain = 1, light = 1) {
  const row = rowOf(kind);
  return {
    glow: [gain * row.glow.throat * state.glow, row.glow.lip * state.glow, GLOW.heat * Math.sqrt(Math.max(0, state.heat)), row.flicker.depth],
    // (the light on the hull goes as the thrust itself, the glow's square root: the bell's look goes as its square, but
    // at idle and cruise that left the hull beside it unlit, the owner's RTX 5090 on all eight ships, 2026-12-16)
    light: [gain * light * LIGHT_K * Math.sqrt(Math.max(0, state.glow)), row.light.reach, row.flicker.hz, 0],
  };
}

// (a bell is as deep as the deepest face found in it; a nozzle with none, or only a flat plate at its mouth, keeps a shallow one)
export function depthsOf(deepest, nozzles) {
  return nozzles.map((n, i) => n.depth ?? Math.max(0.35, Math.min(4, Number.isFinite(deepest[i]) && deepest[i] > 0.05 ? deepest[i] : DEPTH * 0.25)));
}

// A bank adds no mesh to its ship. It is found from the model by the materials it taught (a clone of the model
// shares them, so it finds its template's bank; a copy made by bank.copy has its own), and its clock is stepped as
// one of those materials is drawn (three's Material.onBeforeRender), so it runs while the ship is on screen and
// stands when it is not. What it leaves on the model is a mark: an Object3D that draws nothing, the engines' part
// of the hull as lib/three/imperial.js's callers look for it (`userData.imperialExhaust`), with a geometry and a
// material of nothing for those that free or fade the part they are handed.
const BANKS = new WeakMap();
const NOTHING = new THREE.BufferGeometry();
const BLANK = new THREE.MeshBasicMaterial({ visible: false });
class BankMark extends THREE.Object3D {
  get geometry() {
    return NOTHING;
  }
  get material() {
    return BLANK;
  }
  // (a walk over a model that swaps every material, gltfCache's among them, may write here: the mark stays blank)
  set geometry(_) {}
  set material(_) {}
}
function stepBank() {
  BANKS.get(this.userData.engineBank?.uniforms.uBankGlow)?.step();
}

export function bankOf(object) {
  let found = null;
  object?.traverse?.((o) => {
    if (found || !o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) found ??= BANKS.get(taughtNozzles(m)?.uniforms.uBankGlow) ?? null;
  });
  return found;
}

// (the same place, to what a float keeps: a model moved under its holder comes back a hair off, and is not another mesh)
const near = (a, b) => a.elements.every((v, i) => Math.abs(v - b.elements[i]) <= 1e-5 * Math.max(1, Math.abs(v)));
const now = () => (typeof performance !== 'undefined' ? performance.now() / 1000 : 0);
const lit = (m) => Boolean(m && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial));

function positionsOf(geometry) {
  const p = geometry.attributes.position;
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    out[i * 3] = p.getX(i);
    out[i * 3 + 1] = p.getY(i);
    out[i * 3 + 2] = p.getZ(i);
  }
  return out;
}

// (a twin of a material: the same shader as its teachers left it before the bank, and what they left on it)
function twinOf(m) {
  const t = taughtNozzles(m);
  const c = m.clone();
  c.onBeforeCompile = t ? (t.before ?? THREE.Material.prototype.onBeforeCompile) : m.onBeforeCompile;
  c.customProgramCacheKey = t ? (t.key ?? THREE.Material.prototype.customProgramCacheKey) : m.customProgramCacheKey;
  for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(m.userData))) if (!d.enumerable && k !== 'engineBank') Object.defineProperty(c.userData, k, d);
  return c;
}
const frameOf = (from) => ({ uBankFromModel: { value: from.clone() }, uBankToModel: { value: new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().copy(from).invert()) } });

function makeBank(root, { kind, nozzles, level, found, uniforms, frames, gain = 1, light = 1, nodes = [], moving = [] }) {
  let state = stateOf(kind, level);
  // A nozzle on a part that moves (a wing: `node`, under the model) keeps its place and direction in that part's
  // frame, and a mesh that moves (userData.moves) its own material and frame; pose() puts both where the parts are
  // now, once a frame as the bank steps, or when a driver that moves the parts itself asks.
  const posed = nozzles.map((n) => ({ ...n, at: [...n.at], aft: [...n.aft] }));
  const movers = new Map(moving.map((e) => [e.key, e]));
  const invRoot = new THREE.Matrix4();
  const rel = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const pose = () => {
    if (!movers.size && !nodes.some(Boolean)) return;
    invRoot.copy(root.matrixWorld).invert();
    nozzles.forEach((n, i) => {
      const node = nodes[i];
      if (!node || !n.local) return;
      rel.multiplyMatrices(invRoot, node.matrixWorld);
      v.set(...n.local.at).applyMatrix4(rel);
      posed[i].at[0] = v.x;
      posed[i].at[1] = v.y;
      posed[i].at[2] = v.z;
      uniforms.uBankAt.value[i].set(v.x, v.y, v.z, n.r);
      v.set(...n.local.aft).transformDirection(rel);
      posed[i].aft[0] = v.x;
      posed[i].aft[1] = v.y;
      posed[i].aft[2] = v.z;
      uniforms.uBankAft.value[i].set(v.x, v.y, v.z, n.depth);
      if (n.local.side) {
        v.set(...n.local.side).transformDirection(rel);
        uniforms.uBankSide.value[i].set(v.x, v.y, v.z, n.wide);
      }
    });
    for (const { mesh, frame } of movers.values()) {
      rel.multiplyMatrices(invRoot, mesh.matrixWorld);
      frame.uBankFromModel.value.copy(rel);
      frame.uBankToModel.value.setFromMatrix4(rel.invert());
    }
  };
  let last = null;
  const followers = [];
  const write = () => {
    const u = uniformsOf(kind, state, gain, light);
    uniforms.uBankGlow.value.set(...u.glow);
    uniforms.uBankLight.value.set(...u.light);
    for (const f of followers) f.material.emissiveIntensity = f.idle + (f.full - f.idle) * state.glow;
  };
  const shared = {};
  const driver = new BankMark();
  driver.name = 'Engine bank';
  driver.userData.imperialExhaust = true; // (what lib/three/imperial.js's callers look for: the engines' part of a hull)
  driver.userData.engineBank = true;
  root.add(driver);
  const bank = {
    kind,
    // (each nozzle where it is now: a nozzle on a moving part, as last posed)
    get nozzles() {
      return posed;
    },
    found,
    driver,
    pose,
    get level() {
      return level;
    },
    get state() {
      return state;
    },
    lights: () => lightsOf(posed, kind, level).map((l, i) => ({ ...l, strength: l.strength * (uniforms.uBankDim.value[i] ?? 1) })),
    // A part the model's file lays across a mouth (the X-wing's): drawn as the hot gas between the throat and the
    // mouth (nozzleGlow.js's uBankHaze), brightest down the axis and as bright as the throat, not as a flat pane of
    // its own emissive (at boost that was a pink-white disc over each bell, hiding the throat and its vanes). Its own
    // emissive still follows the glow from `idle` to `full`, for a shader that has not taken the bank.
    follow(material, idle, full) {
      followers.push({ material, idle, full });
      material.emissiveIntensity = idle + (full - idle) * state.glow;
      if (!material.userData.engineHaze) {
        material.userData.engineHaze = true;
        material.needsUpdate = true;
      }
    },
    set(next) {
      level = Math.max(0, Math.min(1, Number.isFinite(next) ? next : 0));
    },
    // what is left of one nozzle (combat damage): 1 whole, under 0.5 it stutters, 0 dark; its light with it
    dim(index, share) {
      const d = uniforms.uBankDim.value;
      if (index >= 0 && index < d.length) d[index] = Math.max(0, Math.min(1, Number.isFinite(share) ? share : 1));
    },
    // every nozzle by the ship's engines' health (struck.damage().engines)
    damaged(health) {
      dimsOf(nozzles.length, health).forEach((share, i) => bank.dim(i, share));
    },
    get dims() {
      return [...uniforms.uBankDim.value];
    },
    // once a frame, however many of its meshes are drawn
    // (`clock`: seconds; a stage that runs its own time sets it)
    clock: now,
    step(at = bank.clock()) {
      if (at === last) return;
      const dt = last === null ? 0 : Math.max(0, at - last);
      last = at;
      state = stateOf(kind, level, state, bank.clock === now ? Math.min(dt, 0.25) : dt);
      BANK_TIME.value = prefersReducedMotion() ? 0 : at;
      pose();
      write();
    },
    teach() {
      let taught = 0;
      root.updateWorldMatrix(true, true);
      const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
      root.traverse((o) => {
        if (!o.isMesh || o === driver) return;
        // (this mesh's place in the bank's frame, and the turn back: its normal's and its light's)
        const from = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
        const parts = Boolean(o.isInstancedMesh);
        const one = (m) => {
          if (!lit(m)) return m;
          const t = taughtNozzles(m);
          // (a mesh that moves: a material and a frame of its own, shared only by meshes that move with it, set alike)
          if (o.userData.moves) {
            const key = `${o.parent?.uuid}|${o.matrix.elements.map((e) => e.toFixed(4)).join()}|${(t?.from ?? m).uuid}`;
            const had = movers.get(key);
            if (t && t.uniforms === uniforms && had && t.frame === had.frame) return m;
            if (had?.material && taughtNozzles(had.material)?.frame === had.frame && !t) return had.material;
            const c = twinOf(m);
            const frame = had?.frame ?? frameOf(from);
            if (teachNozzles(c, uniforms, nozzles.length, frame, { parts })) {
              c.onBeforeRender = stepBank;
              taught++;
            }
            Object.defineProperty(c.userData, 'engineBank', { value: { ...taughtNozzles(c), from: t?.from ?? m }, enumerable: false, configurable: true });
            movers.set(key, { key, mesh: o, frame, material: c });
            return c;
          }
          if (t) {
            // (taught for another mesh that sits elsewhere in the model, or is not instanced as this is: a copy for this one)
            if (t.uniforms !== uniforms || (t.parts === parts && near(t.frame.uBankFromModel.value, from))) return m;
            const kept = (shared[`${m.uuid}|${parts}|${from.elements.map((v) => v.toFixed(4)).join()}`] ??= m.clone());
            if (taughtNozzles(kept)) return kept;
            kept.onBeforeCompile = t.before ?? THREE.Material.prototype.onBeforeCompile;
            kept.customProgramCacheKey = t.key ?? THREE.Material.prototype.customProgramCacheKey;
            for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(m.userData))) if (!d.enumerable && k !== 'engineBank') Object.defineProperty(kept.userData, k, d);
            m = kept;
          }
          const frame = { uBankFromModel: { value: from.clone() }, uBankToModel: { value: new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().copy(from).invert()) } };
          if (teachNozzles(m, uniforms, nozzles.length, frame, { parts })) {
            m.onBeforeRender = stepBank;
            taught++;
          }
          return m;
        };
        o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
      });
      return taught;
    },
    // a copy of the model (made by Object3D.clone, which shares its materials): its own materials and its own thrust
    copy(rootCopy) {
      // (its own places too where its nozzles ride moving parts: a copy's wings move apart from the template's; else shared)
      const places = (u) => (nodes.some(Boolean) ? { value: u.value.map((x) => x.clone()) } : u);
      const own = { ...uniforms, uBankAt: places(uniforms.uBankAt), uBankAft: places(uniforms.uBankAft), uBankSide: places(uniforms.uBankSide), uBankGlow: { value: new THREE.Vector4() }, uBankLight: { value: new THREE.Vector4() }, uBankDim: { value: nozzles.map(() => 1) } };
      const copies = new Map();
      const moverFrames = new Map([...movers.values()].map((e) => [e.frame, e]));
      const copiedMoving = [];
      const copyOf = (m, o) => {
        const t = taughtNozzles(m);
        if (!t) return m;
        if (!copies.has(m)) {
          const c = m.clone();
          c.onBeforeCompile = m.onBeforeCompile;
          c.customProgramCacheKey = m.customProgramCacheKey;
          c.onBeforeRender = stepBank;
          // (what the other teachers left on it, not enumerable either, goes with it: a copy taught twice would not compile)
          for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(m.userData))) if (!d.enumerable) Object.defineProperty(c.userData, k, d);
          const mover = moverFrames.get(t.frame);
          const frame = mover ? frameOf(t.frame.uBankFromModel.value) : t.frame;
          if (mover) copiedMoving.push({ key: mover.key, mesh: o, frame, material: c });
          Object.defineProperty(c.userData, 'engineBank', { value: { ...t, uniforms: own, frame }, enumerable: false, configurable: true });
          copies.set(m, c);
        }
        return copies.get(m);
      };
      let old = null;
      rootCopy.traverse((o) => {
        if (o instanceof BankMark) old = o;
        else if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map((m) => copyOf(m, o)) : copyOf(o.material, o);
      });
      // (its driver where the template's was: in the model's own frame, the nozzles' frame)
      const frame = old?.parent ?? rootCopy;
      old?.removeFromParent();
      const ownNodes = nodes.map((n) => (n ? (rootCopy.getObjectByName(n.name) ?? null) : null));
      const made = makeBank(frame, { kind, nozzles, level, found, uniforms: own, frames, gain, light, nodes: ownNodes, moving: copiedMoving });
      made.copies = [...copies.values()];
      return made;
    },
    dispose() {
      driver.removeFromParent();
      BANKS.delete(uniforms.uBankGlow);
      for (const m of bank.copies ?? []) m.dispose();
    },
  };
  BANKS.set(uniforms.uBankGlow, bank);
  write();
  return bank;
}

export function createEngineBank(root, { kind, nozzles: table, level = LEVELS.cruise, colour = null, gain = 1, light = 1 } = {}) {
  const list = (table ?? []).slice(0, MOST).map((n) => {
    const l = Math.hypot(...n.aft) || 1;
    const sl = n.side ? Math.hypot(...n.side) || 1 : 1;
    return { at: [...n.at], aft: n.aft.map((v) => v / l), r: n.r, depth: n.depth, ...(n.wide > 0 && n.side ? { side: n.side.map((v) => v / sl), wide: n.wide } : {}), node: n.node ?? null };
  });
  if (!root || !list.length) return null;
  // the model's own faces in each nozzle, and how deep each bell is by them
  root.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const m = new THREE.Matrix4();
  const count = new Array(list.length).fill(0);
  const deepest = new Array(list.length).fill(0);
  const mid = [0, 0, 0];
  let layer = null; // the file's own engine colour: its layer's emissive, the dimmer of them where it has two (the rim's, not the core's)
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes?.position) return;
    m.multiplyMatrices(inv, o.matrixWorld);
    const positions = positionsOf(o.geometry);
    const index = o.geometry.index?.array ?? null;
    const f = facesIn(positions, index, list, { matrix: m.elements });
    const e = m.elements;
    // The model's own engine layer: a mesh that is nothing but faces inside the nozzles. It says where the glow
    // goes; its own flat emissive (a file's, or one a name match turned up) gives way to the bank's.
    if (f.faces.length && f.faces.length === (index ? index.length : positions.length / 3) / 3)
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
        // (a see-through part laid across a mouth is not the nozzle's inside: it stays as its file made it)
        if (!mat?.emissive || mat.userData.engineLayer || mat.transparent) continue;
        // (the material stays exactly as its file exported it, colour, map and strength; the shader draws the bank's
        // glow on its faces in place of its flat emissive, nozzleGlow.js's uBankLayer, and the bank's colour starts
        // from the file's: `authored`)
        const strength = mat.emissiveIntensity ?? 1;
        if (strength > 0 && mat.emissive.getHex() !== 0 && (!layer || strength * Math.max(mat.emissive.r, mat.emissive.g, mat.emissive.b) < layer.weight)) layer = { colour: [mat.emissive.r, mat.emissive.g, mat.emissive.b], weight: strength * Math.max(mat.emissive.r, mat.emissive.g, mat.emissive.b) };
        mat.userData.engineLayer = true;
      }
    for (let k = 0; k < f.faces.length; k++) {
      const i = f.of[k];
      count[i]++;
      mid[0] = mid[1] = mid[2] = 0;
      for (let c = 0; c < 3; c++) {
        const v = (index ? index[f.faces[k] * 3 + c] : f.faces[k] * 3 + c) * 3;
        const [x, y, z] = [positions[v], positions[v + 1], positions[v + 2]];
        mid[0] += (e[0] * x + e[4] * y + e[8] * z + e[12]) / 3;
        mid[1] += (e[1] * x + e[5] * y + e[9] * z + e[13]) / 3;
        mid[2] += (e[2] * x + e[6] * y + e[10] * z + e[14]) / 3;
      }
      // (the throat is the deepest face near the axis: a wall's far end is not the throat of a bell that narrows)
      const { rho, down } = placeIn(mid, list[i]);
      if (rho < 0.7 && down > deepest[i]) deepest[i] = down;
    }
  });
  const depths = depthsOf(deepest, list);
  // (a nozzle on a moving part: its place and direction in that part's frame, as the model stands now)
  const nodes = list.map((n) => n.node);
  const nozzles = list.map(({ node, ...n }, i) => {
    if (!node) return Object.freeze({ ...n, depth: depths[i] });
    const back = new THREE.Matrix4().multiplyMatrices(inv, node.matrixWorld).invert();
    const at = new THREE.Vector3(...n.at).applyMatrix4(back).toArray();
    const aft = new THREE.Vector3(...n.aft).transformDirection(back).toArray();
    const side = n.side ? new THREE.Vector3(...n.side).transformDirection(back).toArray() : undefined;
    return Object.freeze({ ...n, depth: depths[i], local: Object.freeze({ at, aft, ...(side ? { side } : {}) }) });
  });
  const found = { count, unmapped: mapped(nozzles, { count }) };
  const uniforms = {
    uBankAt: { value: nozzles.map((n) => new THREE.Vector4(...n.at, n.r)) },
    uBankAft: { value: nozzles.map((n) => new THREE.Vector4(...n.aft, n.depth)) },
    uBankSide: { value: nozzles.map((n) => new THREE.Vector4(...(n.side ?? [0, 0, 0]), n.wide ?? 0)) },
    // (the model's own emissive where its file has an engine layer, unless the caller names a colour; else the kind's on screen)
    uBankColour: { value: new THREE.Vector3(...(colour ? linearOf(colour) : (layer?.colour ?? linearOf(exhaustOf(kind).rim)))) },
    uBankGlow: { value: new THREE.Vector4() },
    uBankLight: { value: new THREE.Vector4() },
    uBankDim: { value: nozzles.map(() => 1) },
  };
  const bank = makeBank(root, { kind, nozzles, level, found, uniforms, frames: {}, gain, light, nodes });
  bank.authored = layer?.colour ?? null;
  bank.teach();
  return bank;
}

// (said to whoever asks through ./bankHook.js, as this module loads)
setBanks({ make: createEngineBank, find: bankOf });
