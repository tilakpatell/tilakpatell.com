// The people aboard the Death Star as figures: a model on the site’s shared
// 24-bone skeleton (rigged by Meshy, or moved onto it by
// scripts/rig-transfer.mjs: old Ben, C-3PO), moved by the site’s animator
// (lib/three/animator.js), as the galaxy’s, the office’s and the universe’s
// people are. Rick’s idle, walk and run are its own (borrowed from
// src/lib/three/clipLibrary.js, retargeted to its hips and turned to face
// where its walk does), paced by locomotion to the ground it covers, so its
// feet don’t skate, it walks backward and sideways with its hips turned to
// the way it goes, and leans into turns; every other clip comes from the
// library when first asked for: stances, consoles, talk, sitting,
// crouching, hits, falls, shots, sabre strokes, the Force. The figure turns
// its chest and head to where it aims, and holds its gun in its right hand
// pointed that way. A kind can be dyed (dye.js) or tinted. Models from
// other worlds are loaded by URL, never imported. A model that doesn’t load
// stands in as a plain capsule, so nobody vanishes.
//
// A kind the cast names a row of the site’s cast table for (rules/cast.js’s
// `game`; PEOPLE’s for the player) is the 2017 game’s own body instead
// (loadGame, gameBody.js), the same person on the game’s whole skeleton:
// moved by the game’s clips through gameBody.js’s GAME_CLIPS, never the
// library’s (those are made for the 24-bone skeleton; the owner’s ruling,
// 2026-10-10), a pose the game has no clip for one frame of its nearest
// held, or a still; fallen as the game’s fifteen bodies
// (lib/three/ragdoll2017.js). Where the game’s body won’t load, the site’s
// model stands in, as above.
//
//   PEOPLE                 kind → { url, tall, game? }: the heroes and the stormtrooper (game: its cast table row)
//   FIGURE_SKIN            { gpu }: whether a figure made from now on is skinned on the GPU (below)
//   ALIAS                  the rules’ older clip names to the library’s (hit, die, dieFwd, dieBlown, taunt)
//   PRELOAD                the clips fetched up front, so the first fight isn’t late
//   motionOf(speed, side = 0, turn = 0) → { move, speed, side, turn }   pure: the animator’s motion for a
//     body going `speed` m/s ahead, `side` m/s to its right, turning `turn` rad/s to its left
//   playerKind({ side, hero, armour }) → kind   who the player is drawn as
//   loadPerson(kind, { tall, tint, dye, renderer, game }) → Promise<person>
//     kind: a PEOPLE key, or a model’s path; tall: metres (the kind’s own otherwise); tint: a colour
//     multiplied into its materials; dye: dye.js’s { color, gain, keep, roughness }; game: the cast
//     table’s row to try first (PEOPLE’s by default; null for none)
//   loadGame(game, { kind, tall, tint, dye }) → Promise<person | { droid: { scene, animations } } | null>
//     the person on the game’s body (a droid on its own rig as a model, for people.js to draw as the
//     surfaces’ droids are); null where it won’t load
//     person: { object, kind, tall, hand, bones, play(name, opts), stop(layer, fade), base(name, opts),
//       look(target | null), setAim(yaw, pitch, raised), hold(gun), fall(opts) → bool, rise(), fallen,
//       settled, fade(k), update(dt, motion?), dispose() }
//     object: feet at its origin, facing −z, so object.rotation.y = −yaw faces yaw
//     play: a library clip by name (or an ALIAS), on the 'full' body (default) or the 'upper' or
//       'lower' half; { loop, hold, fade, speed }; null or a walk name stops the full body’s clip
//     base: a looping state in place of the walk (crouch, sit.idle, a stance; null back to walking)
//     setAim: the aim’s turn (+ to the right) and tilt (+ up) from where it faces; `raised` false
//       carries the gun low
//     fall: let go as a ragdoll (lib/three/ragdollPhysics.js) from the pose it is in, { collide, push,
//       speed, velocity }; false for a figure that can’t (a stand-in); settled once it lies still
//     attach(bone, object): a prop hung on a bone (a helmet on the head), carried with it however the
//       figure is drawn
//     update: motion as motionOf’s, or a speed ahead in m/s; without it, how far the object moved

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createAnimator } from '../../../../lib/three/animator';
import { createFigureBatch } from '../../../../lib/three/gpuFigures/batch';
import { RICK_HIPS, borrowClips, faceForward, heading, preload, retarget } from '../../../../lib/three/clipLibrary';
import { loadGltf } from '../../../../lib/three/gltf';
import { rigRagdoll } from '../../../../lib/three/ragdollPhysics';
import { rig2017 } from '../../../../lib/three/ragdoll2017';
import { faceAlongZ } from '../../../../lib/three/walrus';
import { bodyOf } from '../../../../lib/cast/bodies';
import { BODY } from '../../../../lib/rooms/walker';
import { THIGH } from '../rules/seats';
import { dyed } from './dye';
import { faceOf, gameClip, gameRagdoll, isRifle, loadGameBody, loadGameDroid, loadPack, poseOf } from './gameBody';

export const PEOPLE = {
  luke: { url: '/models/galaxy/crew/luke.glb', tall: 1.72, game: 'luke' },
  han: { url: '/models/galaxy/crew/han.glb', tall: 1.85, game: 'han' },
  leia: { url: '/models/galaxy/crew/leia.glb', tall: 1.5, game: 'leia' },
  // (old Ben stays the site’s: the game’s Obi-Wan is the Clone Wars general)
  obiwan: { url: '/models/deathstar/obiwan.glb', tall: 1.78 },
  stormtrooper: { url: '/models/galaxy/troops/stormtrooper.glb', tall: 1.83, gloss: true, game: 'stormtrooper' },
};
const HEROES = ['luke', 'han', 'leia', 'obiwan'];

const WALKS = ['idle', 'walk', 'run'];
export const ALIAS = Object.freeze({ hit: 'hit.trooper', die: 'die.back', dieFwd: 'die.fwd', dieBlown: 'die.blown', taunt: 'taunt.trooper' });
const FALLS = new Set(['die', 'dieFwd', 'dieBlown', 'die.back', 'die.fwd', 'die.blown', 'die.2']);
export const PRELOAD = Object.freeze(['hit.trooper', 'hit.chest', 'hit.knock', 'die.back', 'die.fwd', 'shoot', 'idle.calm', 'talk', 'crouch', 'crouch.walk', 'sit.enter', 'sit.idle', 'sit.exit', 'kneel']);

const AIM = { yaw: 1.1, pitch: 0.9, chase: 12 }; // how far the chest and head turn and tilt, and how fast they follow
const SPINE = ['Spine', 'Spine01', 'Spine02']; // each takes a share of the turn, the neck and head the rest
const SHARE = { spine: 0.18, neck: 0.16, head: 0.3 };
const LOW = 0.75; // how far down a gun carried low points
const JUMP = 3; // metres moved in one update that are a teleport, not a stride
const WALK_MOVE = 0.45; // locomotion’s `move` at walking pace: all walk (its run starts at 0.55)

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function motionOf(speed, side = 0, turn = 0) {
  const ground = Math.hypot(speed || 0, side || 0);
  const move = ground <= BODY.walk ? (WALK_MOVE * ground) / BODY.walk : WALK_MOVE + (1 - WALK_MOVE) * clamp((ground - BODY.walk) / (BODY.run - BODY.walk), 0, 1);
  return { move, speed: speed || 0, side: side || 0, turn: turn || 0 };
}

export function playerKind({ side, hero, armour = false } = {}) {
  if (side === 'imperial' || armour) return 'stormtrooper';
  return HEROES.includes(hero) ? hero : 'luke';
}

// Rick’s three, fetched once for everyone; the rest come through the animator as asked for
let walks = null;
const ownWalks = () => (walks ??= Promise.all([borrowClips(WALKS), preload(PRELOAD)]).then(([w]) => w));

// ── the guns ──

// Each gun in metres, its grip at the origin and its muzzle towards −z: the
// parts as [shape, size, place, finish], where a 'rod' runs along z.
const GUNS = {
  // the E-11: a short black carbine, its finned shroud, the scope on top, the magazine out to the left
  e11: [
    ['box', [0.05, 0.07, 0.3], [0, 0.04, -0.1], 'dark'],
    ['rod', [0.024, 0.24], [0, 0.045, -0.36], 'dark'],
    ['rod', [0.013, 0.15], [0, 0.095, -0.12], 'grey'],
    ['box', [0.03, 0.1, 0.045], [0, -0.03, 0], 'dark'],
    ['box', [0.14, 0.025, 0.03], [-0.08, 0.035, -0.12], 'grey'],
    ['box', [0.02, 0.02, 0.22], [0, 0.085, 0.06], 'grey'],
  ],
  // the DL-44: Han’s heavy pistol, its scope, the flash hider at the muzzle
  dl44: [
    ['box', [0.04, 0.06, 0.2], [0, 0.04, -0.06], 'dark'],
    ['rod', [0.017, 0.12], [0, 0.04, -0.21], 'dark'],
    ['rod', [0.024, 0.04], [0, 0.04, -0.28], 'grey'],
    ['rod', [0.011, 0.1], [0, 0.085, -0.06], 'grey'],
    ['box', [0.03, 0.1, 0.04], [0, -0.03, 0], 'dark'],
  ],
  // the DH-17: the Tantive’s troopers’ pistol, short and plain
  dh17: [
    ['box', [0.04, 0.06, 0.22], [0, 0.04, -0.07], 'dark'],
    ['rod', [0.016, 0.09], [0, 0.045, -0.22], 'grey'],
    ['box', [0.03, 0.1, 0.04], [0, -0.03, 0], 'dark'],
    ['box', [0.02, 0.07, 0.025], [0, -0.04, -0.1], 'grey'],
  ],
  // the A280: a long rifle with a stock to the shoulder
  a280: [
    ['box', [0.05, 0.075, 0.42], [0, 0.04, -0.14], 'dark'],
    ['rod', [0.02, 0.32], [0, 0.05, -0.5], 'grey'],
    ['box', [0.04, 0.09, 0.26], [0, 0.0, 0.18], 'dark'],
    ['box', [0.03, 0.1, 0.045], [0, -0.03, 0], 'dark'],
    ['rod', [0.013, 0.16], [0, 0.1, -0.16], 'grey'],
  ],
};

function makeGun(kind, finish) {
  const spec = GUNS[kind];
  if (!spec) return null;
  const by = { dark: [], grey: [] };
  for (const [shape, size, [x, y, z], mat] of spec) {
    const g = shape === 'box' ? new THREE.BoxGeometry(...size) : new THREE.CylinderGeometry(size[0], size[0], size[1], 10).rotateX(Math.PI / 2);
    by[mat].push(g.translate(x, y, z));
  }
  const group = new THREE.Group();
  group.name = `gun-${kind}`;
  for (const [mat, geos] of Object.entries(by)) {
    if (!geos.length) continue;
    const merged = mergeGeometries(geos);
    for (const g of geos) g.dispose();
    group.add(new THREE.Mesh(merged, finish[mat]));
  }
  return group;
}

// ── turning bones in the world ──

const _pq = new THREE.Quaternion();
const _dq = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
// turn a bone about an axis given in the world (its parent’s turn undone, the turn made, the parent’s put back)
function turnWorld(bone, axis, angle) {
  if (!bone?.parent || Math.abs(angle) < 1e-5) return;
  bone.parent.getWorldQuaternion(_pq);
  _dq.setFromAxisAngle(axis, angle);
  const local = _pq.clone().invert().multiply(_dq).multiply(_pq);
  bone.quaternion.premultiply(local);
}

// ── its skin on the GPU (lane FL6) ──
// (docs/superpowers/plans/2026-12-14-engine-floor-laneFL6-figures.md)
// A figure's bones are 89% of the station's scene graph, and the frame used
// to walk and recompose every one of them. Here its model stays where it is,
// but the frame's walk stops at the model: its own world matrix is kept, its
// bones' are made only when something asks (getWorldPosition and its kin
// climb and make the chain, as the aim, the look, the hand and a ragdoll
// do). The model itself isn't drawn; each of its skinned meshes is, by a
// batch (lib/three/gpuFigures/batch.js) beside it, the model's own matrix its
// instance's, skinned on the GPU from the bones as the animator left them.
// A material the figure owns is drawn with as it is (its fade stays its
// own); a shared one is cloned for the batch. A body's cut swapped onto its
// bones (gameBody.js's swapBody) is drawn anew. A prop hung on a bone goes
// through attach(). Every figure made here comes this way; a figure added
// later must too. ?gpuskin=off draws them as before, to compare (and
// FIGURE_SKIN.gpu, read as each figure is made, for a tool's two pictures).
export const FIGURE_SKIN = { gpu: typeof location === 'undefined' || !/[?&#]gpuskin=off\b/.test(`${location.search}${location.hash}`) };
const _rn = new THREE.Matrix4();
// a node's matrix relative to the model, from the locals up to it
function relTo(model, node, out) {
  out.identity();
  for (let n = node; n && n !== model; n = n.parent) {
    if (n.matrixAutoUpdate) n.updateMatrix();
    out.premultiply(n.matrix);
  }
  return out;
}

function gpuSkin(model, owned) {
  const holder = model.parent;
  if (!FIGURE_SKIN.gpu || !holder) return null;
  const found = [];
  model.traverse((o) => o.isSkinnedMesh && found.push(o));
  if (!found.length || found.some((m) => m.bindMode !== THREE.AttachedBindMode || m.morphTargetInfluences?.length)) return null;
  // (the frame's walk stops here: the model's world, never its bones')
  model.updateMatrixWorld = function (force) {
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.matrixWorldNeedsUpdate || force) {
      if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      else this.matrixWorld.copy(this.matrix);
      this.matrixWorldNeedsUpdate = false;
    }
  };
  model.visible = false;
  let batches = [];
  let tracked = [];
  let clones = [];
  const riders = [];
  const build = () => {
    for (const { b } of batches) {
      b.mesh.removeFromParent();
      b.dispose();
    }
    for (const c of clones) c.dispose();
    batches = [];
    clones = [];
    tracked = [];
    const mine = new Set(owned);
    model.traverse((o) => o.isSkinnedMesh && tracked.push(o));
    for (const m of tracked) {
      const mats = [].concat(m.material).map((x) => {
        if (mine.has(x)) return x;
        const c = x.clone();
        clones.push(c);
        return c;
      });
      const b = createFigureBatch({ mesh: m, max: 1, material: Array.isArray(m.material) ? mats : mats[0], castShadow: m.castShadow, receiveShadow: m.receiveShadow });
      b.mesh.name = `${m.name || 'skin'}-gpu`;
      // (the batch's mesh where the skinned mesh was, and its instance the way back to the model: a
      // transparent figure's parts are sorted, and so drawn, in the order they were)
      const at = relTo(model, m, new THREE.Matrix4());
      b.mesh.matrixAutoUpdate = false;
      b.add(model, m, { matrix: at.clone().invert() });
      // (the bounds three sorts a transparent part by: the skinned mesh's own, from its pose when it is
      // first drawn, as three made them for it then; the bones walked once, for this)
      b.mesh.boundingSphere = null;
      b.mesh.computeBoundingSphere = () => {
        THREE.Object3D.prototype.updateMatrixWorld.call(model, true);
        m.skeleton.update();
        m.computeBoundingSphere();
        b.mesh.boundingSphere = m.boundingSphere.clone();
      };
      holder.add(b.mesh);
      batches.push({ b, at });
    }
  };
  build();
  return {
    attach(bone, object) {
      const carrier = new THREE.Object3D();
      carrier.matrixAutoUpdate = false;
      carrier.name = `on-${bone.name}`;
      carrier.add(object);
      holder.add(carrier);
      riders.push({ bone, carrier });
      model.updateMatrix();
      carrier.matrix.multiplyMatrices(model.matrix, relTo(model, bone, _rn)); // (where it is now, not a frame late)
    },
    draw() {
      if (tracked.some((m) => !m.parent)) build(); // (a cut swapped onto the bones)
      model.updateMatrix();
      for (const e of batches) {
        e.b.mesh.matrix.multiplyMatrices(model.matrix, e.at);
        e.b.mesh.matrixWorldNeedsUpdate = true;
        e.b.update();
      }
      for (const r of riders) {
        r.carrier.matrix.multiplyMatrices(model.matrix, relTo(model, r.bone, _rn));
        r.carrier.matrixWorldNeedsUpdate = true;
      }
    },
    dispose() {
      for (const { b } of batches) {
        b.mesh.removeFromParent();
        b.dispose();
      }
      for (const c of clones) c.dispose();
      for (const r of riders) r.carrier.removeFromParent();
    },
  };
}

// ── a person ──

function finishes() {
  return {
    dark: new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.45, metalness: 0.6 }),
    grey: new THREE.MeshStandardMaterial({ color: 0x4d5258, roughness: 0.4, metalness: 0.7 }),
  };
}

// The 24-bone skeleton’s chest and neck, the rules’ clip names as the
// library has them, and its ragdoll; a game body’s are loadGame’s
const MESHY = { spine: SPINE, neck: 'neck', clip: (name) => ALIAS[name] ?? name, ragdoll: (bones, opts) => rigRagdoll(bones, opts) };

// What every person does whatever its body: hold a gun, aim it, carry it,
// keep its own clock on how far it has gone, and move on its animator.
// `rig`: its skeleton’s chest and neck, the clip a name of the rules’ is on
// it (null: a still), and how it falls (null: on its clip alone).
function personOf({ object, kind, tall, hand, anim = null, bones = {}, owned, rig = MESHY, skin = null }) {
  const finish = finishes();
  const aim = { yaw: 0, pitch: 0, wantYaw: 0, wantPitch: 0, raised: true };
  let gun = null;
  let gunKind = null;
  let based = null;
  const last = new THREE.Vector3().copy(object.position);
  let lastYaw = object.rotation.y;
  let measured = 0;
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const frame = { forward, up: new THREE.Vector3(0, 1, 0) };
  const _q = new THREE.Quaternion();
  let m = motionOf(0);
  let rag = null; // the ragdoll it fell as, once it has
  let wasSolid = true; // the fade last set
  let lastFade = 1;
  const fadedOut = new Set(); // what the fade hid, to show again

  function pose(dt) {
    const k = 1 - Math.exp(-dt * AIM.chase);
    aim.yaw += (aim.wantYaw - aim.yaw) * k;
    aim.pitch += (aim.wantPitch - aim.pitch) * k;
    if (!anim || !bones.Hips) return;
    object.getWorldQuaternion(_q);
    right.set(1, 0, 0).applyQuaternion(_q).applyAxisAngle(up, -aim.yaw);
    for (const n of rig.spine) {
      turnWorld(bones[n], up, -aim.yaw * SHARE.spine);
      turnWorld(bones[n], right, aim.pitch * SHARE.spine);
    }
    for (const [n, share] of [[rig.neck, SHARE.neck], ['Head', SHARE.head]]) {
      turnWorld(bones[n], up, -aim.yaw * share);
      turnWorld(bones[n], right, aim.pitch * share);
    }
  }

  function carry() {
    if (!gun) return;
    if (hand) {
      object.worldToLocal(hand.getWorldPosition(_v));
      gun.position.copy(_v);
    } else gun.position.set(0.22, tall * 0.55, -0.15);
    gun.rotation.set(aim.raised ? aim.pitch : -LOW, -aim.yaw, 0, 'YXZ');
  }

  const person = {
    object,
    kind,
    tall,
    hand,
    bones,
    anim,
    play(name, { loop = false, fade = 0.2, layer = 'full', hold, speed = 1 } = {}) {
      if (!anim) return;
      if (name == null || WALKS.includes(name)) {
        anim.stop('full', fade);
        return;
      }
      const clip = rig.clip(name);
      if (!clip) return;
      // (a fall stays down; anything else fades back to what was under it)
      anim.play(clip, { layer, loop, hold: hold ?? FALLS.has(clip), fade, speed });
    },
    stop(layer = 'full', fade = 0.2) {
      anim?.stop(layer, fade);
    },
    base(name, opts) {
      if (!anim || (name ?? null) === based) return;
      based = name ?? null;
      anim.base(based, opts);
    },
    look(target) {
      anim?.look(target ?? null);
    },
    setAim(yaw, pitch, raised = true) {
      aim.wantYaw = clamp(yaw || 0, -AIM.yaw, AIM.yaw);
      aim.wantPitch = clamp(pitch || 0, -AIM.pitch, AIM.pitch);
      aim.raised = raised;
    },
    attach(bone, prop) {
      if (skin) skin.attach(bone, prop);
      else bone.add(prop);
    },
    hold(kind) {
      if (kind === gunKind) return;
      if (gun) {
        gun.removeFromParent();
        gun.traverse((o) => o.geometry?.dispose());
      }
      gunKind = kind ?? null;
      gun = kind ? makeGun(kind, finish) : null;
      if (gun) object.add(gun);
    },
    // Let go as a ragdoll from the pose it is in: its clips stop, its gun drops,
    // and from now on update steps the body. collide, push, speed, velocity:
    // ragdollPhysics.js’s. A figure with no skeleton of ours can’t, and says so.
    fall({ collide = null, push = { x: 0, y: 0, z: 0 }, speed = 2, velocity = null } = {}) {
      if (rag || !anim || !bones.Hips || !rig.ragdoll) return Boolean(rag);
      person.hold(null);
      object.updateMatrixWorld(true);
      rag = rig.ragdoll(bones, { collide, push, speed, velocity });
      return true;
    },
    // (up again, a checkpoint having put them back: the clips take the body back)
    rise() {
      rag = null;
    },
    get fallen() {
      return Boolean(rag);
    },
    // see-through, k of the way to solid (1): someone between the camera and you is faded so you
    // can see past them
    fade(k) {
      const solid = k >= 0.99;
      if (solid === wasSolid && (solid || Math.abs(k - lastFade) < 0.01)) return;
      wasSolid = solid;
      lastFade = k;
      for (const mat of owned) {
        mat.transparent = !solid;
        mat.opacity = solid ? 1 : k;
        mat.depthWrite = solid;
      }
      // what it wears or holds on materials it shares (the Death Star troopers' helmet, a gun) can't
      // be faded for it alone: out of sight while it is mostly faded
      // (only what the fade hid comes back: people.js hides the figure's own gun for its blaster)
      if (k > 0.5) {
        for (const o of fadedOut) o.visible = true;
        fadedOut.clear();
        return;
      }
      const mine = new Set(owned);
      object.traverse((o) => {
        if (!o.isMesh || mine.has(o.material) || !o.visible) return;
        o.visible = false;
        fadedOut.add(o);
      });
    },
    get settled() {
      return Boolean(rag?.settled);
    },
    update(dt, motion) {
      if (rag) {
        rag.step(dt);
        skin?.draw();
        return;
      }
      if (motion === undefined) {
        // (no word from the caller: how far the object moved, and turned, since the last update)
        const moved = Math.hypot(object.position.x - last.x, object.position.z - last.z);
        if (dt > 0 && moved < JUMP) measured += (moved / dt - measured) * (1 - Math.exp(-dt * 10));
        m = motionOf(measured, 0, dt > 0 ? wrap(object.rotation.y - lastYaw) / dt : 0);
      } else m = typeof motion === 'number' ? motionOf(motion) : motion;
      last.copy(object.position);
      lastYaw = object.rotation.y;
      if (anim) {
        anim.locomote(m);
        anim.update(dt);
        object.updateMatrixWorld(true);
        // (the object faces −z: its forward in the world)
        forward.set(0, 0, -1).applyQuaternion(object.getWorldQuaternion(_q));
        anim.after(dt, m, frame);
      }
      pose(dt);
      carry();
      skin?.draw();
    },
    dispose() {
      anim?.dispose();
      skin?.dispose();
      person.hold(null);
      object.removeFromParent();
      for (const mat of owned) mat.dispose();
      for (const mat of Object.values(finish)) mat.dispose();
    },
  };
  return person;
}

// A figure on the shared skeleton: scaled to `tall` from its skeleton at
// rest (the top of the head to the toes), its feet on the origin, turned to
// face −z, its materials finished (or dyed, or tinted) as its kind says.
function rig(model, walkClips, { kind, tall, tint, dye, gloss, key }) {
  const owned = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false; // (a skinned mesh's bounds don't follow its pose)
    const swap = (mat) => {
      // Meshy’s colours carry their own shading: matte, but armour keeps a plastic sheen
      const finish = { roughness: gloss ? 0.42 : 0.85, metalness: 0 };
      const c = dye ? dyed(mat, { ...finish, ...dye }) : Object.assign(mat.clone(), finish);
      if (!dye && tint != null) c.color?.multiply(new THREE.Color(tint));
      owned.push(c);
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
  const bones = {};
  model.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
  });
  model.updateMatrixWorld(true);
  const y = (n) => bones[n]?.getWorldPosition(new THREE.Vector3()).y;
  const top = y('head_end') ?? y('Head');
  const toes = Math.min(y('LeftToeBase') ?? 0, y('RightToeBase') ?? 0);
  const box = new THREE.Box3().setFromObject(model);
  const height = top != null ? top - toes : box.getSize(new THREE.Vector3()).y;
  const k = tall / Math.max(height, 1e-6);
  model.scale.multiplyScalar(k);
  model.position.y -= (top != null ? toes : box.min.y) * k;

  const hips = bones.Hips;
  const hipsY = hips?.position.y ?? RICK_HIPS;
  // Rick’s three made for these hips, the idle and the run turned to face where the walk does
  // (Meshy’s idle stands side-on, a fighter’s stance)
  const own = {};
  for (const n of WALKS) if (walkClips[n]) own[n] = retarget(walkClips[n], hipsY, walkClips[n].userData?.hips ?? RICK_HIPS);
  const upLocal = hips?.parent ? new THREE.Vector3(0, 1, 0).applyQuaternion(hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert()) : null;
  const ahead = upLocal && own.walk ? heading(own.walk, upLocal) : null;
  if (ahead != null) for (const n of ['idle', 'run']) if (own[n]) faceForward(own[n], upLocal, ahead);

  const turn = new THREE.Group();
  turn.rotation.y = Math.PI; // (Meshy’s figures face +z)
  turn.add(model);
  const object = new THREE.Group();
  object.name = `person-${kind}`;
  object.add(turn);
  // one animator a figure; copies of one model at one height share its strides and its clips
  const anim = hips && Object.keys(own).length ? createAnimator(model, { clips: own, hipsY, up: upLocal, key: `ds:${key}:${tall.toFixed(3)}`, seed: Math.floor(Math.random() * 1e6), unit: 1 }) : null;
  return personOf({ object, kind, tall, hand: bones.RightHand ?? null, anim, bones, owned, skin: gpuSkin(model, owned) });
}

// a plain capsule and head for a model that didn’t load: white for a trooper,
// grey for anyone else (and the others online, made pale: ./index.js)
export function standIn(kind, tall, tint) {
  const color = new THREE.Color(kind === 'stormtrooper' ? 0xe6e8ea : 0x8a8f96);
  if (tint != null) color.multiply(new THREE.Color(tint));
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const head = tall * 0.13;
  const r = tall * 0.12;
  const object = new THREE.Group();
  object.name = `person-${kind}`;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.1, tall - head * 2 - r * 2), 4, 10), mat);
  body.position.y = (tall - head * 2) / 2;
  const top = new THREE.Mesh(new THREE.SphereGeometry(head, 12, 10), mat);
  top.position.y = tall - head;
  object.add(body, top);
  const person = personOf({ object, kind, tall, hand: null, owned: [mat] });
  const dispose = person.dispose;
  person.dispose = () => {
    body.geometry.dispose();
    top.geometry.dispose();
    dispose();
  };
  return person;
}

export async function loadPerson(kind, { tall, tint = null, dye = null, renderer = null, game } = {}) {
  const who = PEOPLE[kind] ?? (typeof kind === 'string' && kind.startsWith('/') ? { url: kind, tall: BODY.h } : PEOPLE.stormtrooper);
  const height = tall ?? who.tall;
  // (the game’s body first, where there is one; the site’s model if it won’t come)
  const row = game === undefined ? who.game : game;
  const own = row ? await loadGame(row, { kind, tall: height, tint, dye }) : null;
  if (own && !own.droid) return own;
  const [gltf, clips] = await Promise.all([loadGltf(who.url, { renderer, fresh: true }), ownWalks().catch(() => ({}))]);
  if (!gltf?.scene) return standIn(kind, height, tint);
  return rig(gltf.scene, clips ?? {}, { kind, tall: height, tint, dye, gloss: Boolean(who.gloss), key: who.url });
}

// ── a person on the game's body ──

// the game's skeleton's chest and neck, for the aim's turn (Meshy's are SPINE and 'neck')
const GAME_SPINE = ['Spine', 'Spine1', 'Spine2'];
// the station's poses that turn the body from where it faces, fitted back to
// face the way the figure does: sat (its knees over the origin, its thighs
// THIGH up, as rules/seats.js places a sitter), knelt and slumped
const FITTED = { 'sit.idle': 'seat', kneel: 'turn', crouch: 'turn', 'sit.ground': 'turn' };

// One of the cast on the 2017 game's own body (gameBody.js): the person
// every other figure is, on the game's skeleton, moved by the game's clips
// (each of the station's names through gameClip), its fall the game's
// fifteen bodies (lib/three/ragdoll2017.js). A droid on its own rig comes
// back as { droid: { scene, animations } }, for people.js to draw as the
// surfaces' droids are. null where the game has no body for the kind or it
// won't load: the site's own model stands in.
export async function loadGame(game, { kind = game, tall, tint = null, dye = null } = {}) {
  if (bodyOf(game)?.rig === 'own') return loadGameDroid(game).then((droid) => droid && { droid });
  const finish = (mat) => {
    const c = dye ? dyed(mat, dye) : mat;
    if (c !== mat) mat.dispose();
    if (!dye && tint != null) c.color?.multiply(new THREE.Color(tint));
    return c;
  };
  const [body, row] = await Promise.all([loadGameBody(game, { finish }), gameRagdoll()]);
  if (!body) return null;
  const { model, owned } = body;
  const height = tall ?? body.row.tall;
  const bones = {};
  model.traverse((o) => o.isBone && !bones[o.name] && (bones[o.name] = o));
  // scaled to its height from its skeleton at rest (the top of its head, HeadEnd, to its toes), its feet on the origin
  model.updateMatrixWorld(true);
  const y = (n) => bones[n]?.getWorldPosition(_v).y;
  const top = y('HeadEnd') ?? y('Head');
  const toes = Math.min(y('LeftToeBase') ?? 0, y('RightToeBase') ?? 0);
  const k = height / Math.max((top ?? 1.8) - toes, 1e-6);
  model.scale.multiplyScalar(k);
  model.position.y -= toes * k;
  // where its chest faces at rest, for the fitted poses' turn
  model.updateMatrixWorld(true);
  const chest = bones.Spine2 ?? null;
  const rest = chest && { bone: chest, forward: new THREE.Vector3(0, 0, 1).applyQuaternion(chest.getWorldQuaternion(new THREE.Quaternion()).invert()) };
  // (and then turned to face the way it goes: the game's clips face +x, lib/three/walrus.js's faceAlongZ)
  faceAlongZ(model);

  const own = Object.fromEntries(Object.entries(body.clips).filter(([, c]) => !c.userData?.additive));
  const anim = createAnimator(model, { clips: own, bones, unit: 1, seed: Math.floor(Math.random() * 1e6), key: `ds:${body.row.url}:${height.toFixed(3)}`, library: false });
  const has = (n) => Object.hasOwn(own, n);
  const fit = new THREE.Group(); // (a fitted pose's turn and lift, between the figure's turn and its model)
  fit.add(model);
  const turn = new THREE.Group();
  turn.rotation.y = Math.PI; // (the game's figures face +z, as Meshy's do)
  turn.add(fit);
  const object = new THREE.Group();
  object.name = `person-${kind}`;
  object.add(turn);

  const fits = new Map(); // a fitted pose's name → { yaw, x, y, z }
  const asked = new Map(); // a pack's name → its promise
  let gun = null;
  let based = null;
  // the clip one of the station's names is on this body, made ready if it can be now: a held
  // frame added under the station's name, a pack's clip once the pack has come (null till then)
  const ready = (name) => {
    const spec = gameClip(name, has, { rifle: isRifle(gun) });
    if (!spec) return null;
    if (spec.pack && !has(spec.clip)) {
      if (!asked.has(spec.pack))
        asked.set(
          spec.pack,
          loadPack(model, spec.pack).then((got) => {
            for (const [n, c] of Object.entries(got)) if (!has(n) && anim.add(n, c)) own[n] = c;
            // (still sat, or down, when it came: into it now)
            if (based && gameClip(based, has)?.pack === spec.pack) person.base(based, { again: true });
          }),
        );
      return null;
    }
    if (!spec.pose) return spec.clip;
    // (under a name of its own: the pack's fallbacks already hold the station's, an idle's copy)
    const held = `${name}.held`;
    if (!has(held)) {
      const from = own[spec.clip];
      const pose = from && poseOf(from, from.duration * (spec.at ?? 1), held);
      if (!pose || !anim.add(held, pose)) return null;
      own[held] = pose;
    }
    return held;
  };
  // a fitted pose's turn (and a seat's place), measured once on a mixer of its own from the clip as it lands
  const fitOf = (name, clip) => {
    if (fits.has(name)) return fits.get(name);
    const mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(clip).play();
    mixer.setTime(clip.duration * 0.5);
    const yaw = faceOf(model, rest);
    let out = { yaw, x: 0, y: 0, z: 0 };
    if (FITTED[name] === 'seat') {
      model.updateMatrixWorld(true);
      const p = (n) => fit.worldToLocal(bones[n].getWorldPosition(new THREE.Vector3()));
      const knees = p('LeftLeg').add(p('RightLeg')).multiplyScalar(0.5).applyAxisAngle(_up, -yaw);
      const hips = p('Hips');
      out = { yaw, x: -knees.x, y: THIGH - (hips.y + knees.y) / 2, z: -knees.z };
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    fits.set(name, out);
    return out;
  };

  const person = personOf({
    object,
    kind,
    tall: height,
    hand: bones.RightHand ?? null,
    anim,
    bones,
    owned,
    skin: gpuSkin(model, owned),
    rig: {
      spine: GAME_SPINE,
      neck: 'Neck',
      clip: (name) => ready(ALIAS[name] ?? name),
      ragdoll: row ? (b, opts) => rig2017(b, row, opts) : null,
    },
  });
  // its base fitted, where the pose turns it, back to the way it faces
  const base = person.base;
  person.base = (name, opts = {}) => {
    if (!opts.again && (name ?? null) === based) return;
    based = name ?? null;
    const clip = based && ready(based);
    const f = clip && FITTED[based] ? fitOf(based, own[clip]) : null;
    fit.rotation.y = f ? -f.yaw : 0;
    fit.position.set(f?.x ?? 0, f?.y ?? 0, f?.z ?? 0);
    base(clip ?? null, opts);
  };
  const hold = person.hold;
  person.hold = (g) => {
    gun = g ?? null;
    hold(g);
  };
  const dispose = person.dispose;
  person.dispose = () => {
    body.gone();
    dispose();
  };
  return person;
}
