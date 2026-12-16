// The crews' figures, loaded: who steps out of each ship (PARTY), and each
// one's figure, whatever it's made of (a Portal panic figure off the Meshy
// cast, a model of the site's on Rick's clips, a 2017 figure from the game
// on its own skeleton, or one built from shapes). footScene.js puts them on
// the ground; the galaxy's surface (galaxy/surface: scene.js, peers.js,
// crew.js) stands them on its worlds. Nothing here draws with GLSL of its
// own, so the surface can take it to the node renderer.
//
// The wardrobe's part (a look's body, its kind in the cast, and the look
// put on) comes in from whoever loads them, as wear = { bodyAsset,
// bodyKind, dress }: footScene.js hands in the classic wardrobe's
// (rickmorty/wardrobe/wear.js), the surface the node one's; the cast, as
// ever, comes in with each call.
//
//   figuresWith(wear) → { loadModel, loadParty, partyUrl }
//   loadSharedFigure(url, tall, { seed, from }), templateIn(models, url)
//   castSpec(kind), warmGameFigure(spec): a cast table's row as a spec, and its files fetched ahead
//   rigged, rigScene, built, seedFor, lookFor, HAND_GUNS, getLoader

import { CARRY } from '../../lib/arms/carry';
import * as THREE from 'three';
import { bodyTries, triedLine } from './bodyTries';
import { gltfLoader } from '../../lib/three/gltf';
import { animatorCalls, seedOf } from '../../lib/three/figureCalls';
import { createAnimator } from '../../lib/three/animator';
import { cutsToLoad, faceAlongZ, loadWalrusBody, loadWalrusPacks, packUrls, richClips, swapBody } from '../../lib/three/walrus';
import { createCutter, cutUrl } from '../../lib/three/walrusCuts';
import { withStance } from '../../lib/three/walrusStance';
import { locomotionFor } from '../../lib/three/walrusSets/stance';
import { createAdditiveLayer } from '../../lib/three/additiveLayer';
import { capeOf } from '../../lib/three/capeCloth';
import { loadOwnRigBody } from '../../lib/three/ownRig';
import { OWN_RIGS } from '../../lib/three/walrusClips';
import { cloneScene, loadGLTF } from '../../lib/three/gltfCache';
import { detailLevel } from '../../lib/detail';
import { device } from '../../lib/device';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RICK_HIPS, borrowClips, faceForward, heading as headingOf, retarget } from '../rickmorty/portal/clips';
import { EVERYONE, LOOK_KEY, defaultLook, readLooks, writeLook } from '../rickmorty/wardrobe/looks';
import { local } from '../../lib/hooks';
import { bodyOf, cutsOf } from '../../lib/cast/bodies';
import { smoothNormals } from '../cockpit/crew';
import { buildFigure } from './builtFigures';
import { METRE } from './foot';

const V = THREE.Vector3;

// A Star Wars kind on the 2017 game's own body: its row of the site's one
// cast table (lib/cast/bodies.js), as a figure's spec reads it (the file,
// how tall, the game's skeleton and the pack of its clips), so the map's
// crews are the same people the galaxy's worlds draw
// (docs/superpowers/specs/2026-10-21-battlefront-by-default-design.md,
// decision 4)
export const castSpec = (kind) => {
  const row = bodyOf(kind);
  return { tall: row.tall, src: { url: row.url }, rig: row.rig, pack: row.pack ?? null, ownRig: row.ownRig ?? null, cuts: cutsOf(row) };
};

// who steps out of each ship: the one you play first, and who comes along
// (tall in metres; src: a Portal panic figure, a model of the site's, or
// one built here; the Falcon's and the X-wing's people the game's, by
// castSpec; the weapon they carry and its colour, lib/arms/carry.js's one
// table for every ground)
// (a crew member's weapon and its colour, from the one table: gun null, bolt null for none)
const armed = (id) => ({ gun: CARRY[id]?.weapon ?? null, bolt: CARRY[id]?.colour ?? null });
export const PARTY = {
  cruiser: [
    { id: 'rick', name: 'Rick', tall: 1.88, src: { meshy: 'rick' }, ...armed('rick') },
    { id: 'morty', name: 'Morty', tall: 1.6, src: { meshy: 'morty' }, ...armed('morty') },
  ],
  rv: [
    { id: 'walt', name: 'Walt', tall: 1.79, src: { url: '/models/albuquerque/walt.glb' }, ...armed('walt') },
    { id: 'jesse', name: 'Jesse', tall: 1.73, src: { url: '/models/albuquerque/jesse.glb' }, ...armed('jesse') },
  ],
  falcon: [
    { id: 'chewie', name: 'Chewie', ...castSpec('chewie'), ...armed('chewie') },
    { id: 'han', name: 'Han', ...castSpec('han'), ...armed('han') },
  ],
  xwing: [
    { id: 'luke', name: 'Luke', ...castSpec('luke'), ...armed('luke') },
    // (the game's astromech on his own skeleton and clips, at the film's 1.09 m; the built droid only where his file won't come: footScene.js)
    { id: 'artoo', name: 'Artoo', ...castSpec('astromech'), tall: 1.09, ...armed('artoo') },
  ],
  // (the Star Destroyer's: Vader, the game's own body and its clips, and the officer of his bridge)
  destroyer: [
    // (his blade, lit and swung aboard his own ship: places/dockScene.js; the galaxy's hero row has the same)
    { id: 'vader', name: 'Vader', ...castSpec('vader'), gun: null, bolt: null, saber: { color: '#ff3b3b', hilt: 'vader', stance: 'single' } },
    { id: 'officer', name: 'Officer', ...castSpec('officer'), gun: 'blaster', bolt: '#ff3b30' },
  ],
};

// ── Loading the people ──

export const getLoader = () => gltfLoader();

// (Rick’s clips, for every Meshy figure without its own, are borrowed as
// the wardrobe’s cast borrows them: rickmorty/portal/clips.js)

// each figure's seed: its name and which of that name it is, so two of a
// kind (a squad's troopers, two pilots' Walts) never breathe or step together
const seeds = new Map(); // name → how many
export const seedFor = (name) => {
  const n = seeds.get(name) ?? 0;
  seeds.set(name, n + 1);
  return seedOf(name, n);
};

// a rigged figure: { model (feet on y = 0, facing +z, `tall` metres in map
// units), bones, update(dt, move, motion?), after(dt, motion, frame), loco,
// mixer, act, anim, play, stop, base, look, react, dispose }, on an animator
// of its own (lib/three/animator.js). With `motion` (locomotion.js: how fast
// it's going which way, turning, in the air, hit, going down) its clips are
// paced to the ground and posed on top by `after`, once it's placed;
// without, they play at the old pace (the galaxy's worlds, until they hand
// it over too). play, base, look and react are the animator's
// (lib/three/figureCalls.js's animatorCalls: the clip library's clips, on
// the Meshy skeleton these all stand on). `key`: the figure's template (its file, for
// the library's copies), `seed`: its clocks; `up` (in the space its hips
// turn in) and `hipsY`, for the library's clips made for it. A figure with a
// cape (the game's Vader: a mesh under a …cape_mesh node) has it hung on
// cloth (lib/three/capeCloth.js), stepped by `after`, once the frame's pose
// is laid and the figure placed; `cape` is null for anyone else. A caller
// that poses the body after `after` (a lit blade's arms) may set cape.late
// and call cape.step(dt, { up, moving }) itself, once its own pose is on.
const SOLE = 0.05; // (a sole's depth under the toes' joint, at most, as a share of the height: the 2017 game's is under 2%)
export function rigged(model, clips, tall, owned, { seed = seedFor('rigged'), key = null, up = null, hipsY = null, library = true } = {}) {
  const bones = {};
  model.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
  });
  // how tall it stands, from its skeleton at rest: the top of the head to the toes
  model.updateMatrixWorld(true);
  const y = (n) => bones[n]?.getWorldPosition(new V()).y;
  // (the game's rig ends its head in HeadEnd, Meshy's in head_end)
  const top = y('head_end') ?? y('HeadEnd') ?? y('Head');
  const toes = Math.min(y('LeftToeBase') ?? 0, y('RightToeBase') ?? 0);
  const box = new THREE.Box3().setFromObject(model);
  const height = top != null ? top - toes : box.getSize(new V()).y;
  const k = (tall * METRE) / Math.max(height, 1e-6);
  model.scale.multiplyScalar(k);
  // the soles on the ground: the mesh's lowest point, where it reaches under
  // the toes' joint (the joint sits a few centimetres up inside the foot:
  // stood on it, every figure's soles were under the ground, the 2017 game's
  // about 3 cm), else the joint; not something that hangs well below the
  // feet (further under the joint than a sole goes: SOLE of its height)
  const under = toes - box.min.y;
  const sole = top == null ? box.min.y : Number.isFinite(under) && under > 0 && under < height * SOLE ? box.min.y : toes;
  model.position.y -= sole * k;
  // (the game's additive clips are laid over the pose, never played as one: lib/three/additiveLayer.js)
  const own = Object.fromEntries(Object.entries(clips).filter(([, clip]) => clip && !clip.userData?.additive));
  const adds = Object.fromEntries(Object.entries(clips).filter(([, clip]) => clip?.userData?.additive));
  const anim = createAnimator(model, { clips: own, bones, hipsY, up, unit: METRE, seed, key: key == null ? null : `${key}:${tall}`, library });
  const additive = Object.keys(adds).length ? createAdditiveLayer(model, adds) : null;
  if (additive) anim.post((step) => additive.apply(step));
  const cape = capeOf(model, { level: detailLevel(), metre: METRE });
  let moving = false;
  const act = Object.fromEntries(['idle', 'walk', 'run'].filter((n) => anim.actions[n]).map((n) => [n, anim.actions[n]]));
  // (library: false, and the calls too play only the figure's own: a 2017
  // figure never takes a library clip, nor reacts with one)
  const calls = animatorCalls(anim, { model, seed, own: Object.keys(own), act, library });
  return {
    model,
    bones,
    loco: anim.loco,
    mixer: anim.mixer,
    act,
    anim,
    update(dt, move, motion) {
      // (walking or turning: what the cape learns its ground by)
      moving = motion ? Math.hypot(motion.speed ?? 0, motion.side ?? 0) > 0.05 * METRE || Math.abs(motion.turn ?? 0) > 0.05 : move > 0.05;
      calls.tick(dt, motion ? Math.hypot(motion.speed ?? 0, motion.side ?? 0) > 0.05 * METRE : move > 0.05);
      anim.locomote(motion ? { move, ...motion } : { move });
      anim.update(dt);
    },
    after: (dt, motion, frame) => {
      anim.after(dt, motion, frame);
      if (cape && !cape.late) cape.step(dt, { up: frame?.up, moving });
    },
    cape,
    play: calls.play,
    stop: calls.stop,
    base: calls.base,
    look: calls.look,
    // (a hit with the side it came in from: the game's additive flinch on top
    // of whatever it's doing, where it has one; else the reaction as ever)
    react: (event, ctx = {}) => (event === 'hit' && ctx.side && additive?.hit(ctx.side, ctx.kind) ? { event, clip: `add.hit.${ctx.side}`, layer: 'additive' } : calls.react(event, ctx)),
    // the chest aimed by pitch and yaw through the game's additive aims (the
    // stance's own, `prefix` 'p.' or 'l.', where it has them); false when it has none
    aimAt: (pitch, yaw = 0, prefix = '') => {
      if (!additive?.has('add.aim.up')) return false;
      additive.aim(pitch, yaw, prefix);
      return true;
    },
    dispose() {
      cape?.dispose();
      anim.dispose();
      for (const o of owned) o?.dispose?.();
    },
  };
}

// the wardrobe’s look for the cruiser’s Rick or Morty, the RV’s Walt or
// Jesse (as kept, or as given: a pilot’s from the wire may have one cast’s
// and not the other’s, which are then as the show has them)
const WEARS = new Set(EVERYONE);
export const lookFor = (who, looks) => (WEARS.has(who) ? readLooks(looks ?? local.get(LOOK_KEY))[who] : null);
const HAND_GUNS = { portalgun: 'portal', laserpistol: 'laser' }; // the wardrobe's hand gear that's a gun on foot

// A figure from Star Wars Battlefront II (2017), on the game's whole
// skeleton and moved by the game's own clips (lib/three/walrus.js: the
// humanoid pack and, for a hero, theirs over it; never the library's, which
// are made for Meshy's rig): the same figure every loader here returns,
// with its sockets (Wep_Root, where its saber or blaster sits) and its clips
// (the saber's strokes come from these). Its materials are the copy's own.
async function walrusFigure(spec) {
  // (its light cut first, then the one lib/detail's level wants, put on the
  // figure as it lands: a hero's full cut is 10 to 45 MB of the game's own
  // maps, and nobody waits that long to see Luke; on a saver connection the
  // light one only; and the full one when the light one isn't there: a
  // figure is never lost for want of a cut)
  // (past its own, the soldiers', the additive layer's and the stances'
  // packs only where the device's level can spend them: walrus.js's richClips)
  const rich = richClips(detailLevel());
  const packs = spec.packs ?? packUrls(spec.pack, { extras: rich });
  // (and the stance of the weapon it takes up: lib/three/walrusStance.js)
  // (and its empty hands' walk where its own pack has none: never the rifle cycle, walrusSets/stance.js's locomotionFor)
  return withStance(await gameFigure(spec, (url) => loadWalrusBody(url, { packs })), { enabled: rich, rest: locomotionFor(spec.id ?? spec.pack, null, spec.pack) });
}

// What a 2017 figure on the game's skeleton asks for first (its light cut,
// and its packs at the device's level), fetched into the page's cache
// (gltfCache) ahead of it: a landing's crew and the troops made the frame
// they're first needed are then a copy from memory, not a fetch.
export function warmGameFigure(spec) {
  if (spec.rig !== 'walrus' || !spec.src?.url) return Promise.resolve(null);
  const level = detailLevel();
  const first = spec.cuts?.full ? cutUrl(spec.src.url, spec.cuts.lod ? 'lod1' : 'plain') : cutsToLoad(spec.src.url, level, { lowData: Boolean(device().saveData) })[0];
  return Promise.all([loadGLTF(first), loadWalrusPacks(spec.packs ?? packUrls(spec.pack, { extras: richClips(level) }))]).catch(() => null);
}

// A 2017 droid or beast on a skeleton of its own (lib/three/ownRig.js: the
// B1, the B2, the droideka, the Ewok, the astromech, the probe, the
// tauntaun), moved by its rig's pack of the game's clips, with no sockets:
// otherwise as walrusFigure's.
async function ownRigFigure(spec) {
  const fig = await gameFigure(spec, (url) => loadOwnRigBody(url, { rig: spec.ownRig, packs: spec.packs, bones: spec.bones ?? {} }).then((b) => ({ ...b, sockets: null })));
  // (its skeleton's name, for its own set of the game's hit capsules: boltPlay.js)
  return Object.assign(fig, { rig: 'own', skeleton: OWN_RIGS[spec.ownRig]?.skeleton ?? null });
}

// A 2017 figure from its body loader. A hero (three files by the level,
// walrus.js's cutsToLoad): its light cut, then the level's swapped on as it
// lands. A kind at full fidelity (`cuts.full`, phase 2's cast): its light
// cut, then the cut its distance wants, through cutAt (lib/three/
// walrusCuts.js: the full one near, within a page's share of the GPU's
// texture memory, the far one past the level's mid). Either way the cut
// goes onto the same bones (walrus.js's swapBody), so the animator, the
// sockets and the saber keep theirs; its small parts cast no shadow.
async function gameFigure(spec, loadBody) {
  const cuts = spec.cuts?.full ? spec.cuts : null;
  const level = detailLevel();
  const lowData = Boolean(device().saveData);
  const [first, next] = cuts ? [cutUrl(spec.src.url, cuts.lod ? 'lod1' : 'plain'), null] : cutsToLoad(spec.src.url, level, { lowData });
  const { model, clips, sockets } = await loadBody(first).catch((e) => (first === spec.src.url ? Promise.reject(e) : loadBody(spec.src.url)));
  // (turned to face the way it goes: the game's clips face +x, lib/three/walrus.js's faceAlongZ)
  faceAlongZ(model);
  // (a kind with repainted maps wears them here as on the galaxy's worlds: one Vader, galaxy/shared/paint.js; fetched
  // only for a 2017 crew file, and nothing done for a kind without paint)
  const wear = () => (/\/bf2017\/crew\//.test(spec.src.url) ? import('../galaxy/shared/paint').then(({ wearPaint }) => wearPaint(model, spec.src.url)).catch(() => null) : null);
  wear();
  // (each mesh's materials, the copy's own, returned for the figure to free)
  const dress = (root) => {
    const mats = [];
    const meshes = [];
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false; // a skinned mesh's bounds don't follow its pose
      mats.push(...[].concat(o.material));
      meshes.push(o);
    });
    // (its small parts, the eyes, the teeth and the hair's cut-out cards,
    // cast no shadow: each part is a draw of its own, twice with one, and a
    // 2017 hero has up to thirteen; the body, the clothes and the cape do.
    // The cast, a crowd of five to nine parts a figure, casts its body's
    // alone: a world of thirty soldiers is otherwise a hundred draws more)
    const trisOf = (o) => (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
    const body = cuts ? meshes.reduce((a, b) => (trisOf(b) > trisOf(a) ? b : a), meshes[0]) : null;
    for (const o of meshes) {
      o.userData.noShadow = cuts ? o !== body : trisOf(o) < 1500 || o.material?.alphaTest > 0;
      if (o.isSkinnedMesh) o.castShadow = !o.userData.noShadow;
    }
    return mats;
  };
  const owned = dress(model);
  const hips = model.getObjectByName('Hips');
  const fig = rigged(model, clips, spec.tall, owned, { seed: seedFor(spec.id ?? spec.src.url), key: spec.src.url, library: false });
  let gone = false;
  const own = fig.dispose;
  fig.dispose = () => {
    gone = true;
    own();
  };
  // (a cut onto the figure: the old one's materials freed and forgotten, the new one's kept to free)
  const swap = (gltf) => {
    if (gone || !gltf) return;
    const full = cloneScene(gltf);
    const mats = dress(full);
    const old = swapBody(model, full);
    if (!old.length) return mats.forEach((m) => m.dispose());
    // (the paint watches the meshes it is given for their first frame: a cut swapped on before that frame, behind a
    // lift or a landing, takes the first one's meshes with it, so the new ones are watched in their turn)
    wear();
    for (const o of old)
      for (const m of [].concat(o.material)) {
        m.dispose();
        const i = owned.indexOf(m);
        if (i >= 0) owned.splice(i, 1);
      }
    owned.push(...mats);
  };
  if (next)
    loadGLTF(next)
      .then(swap)
      .catch(() => {}); // (the light cut stays: it was already a whole figure)
  const cutter = cuts ? createCutter({ url: spec.src.url, cuts, level, lowData, load: (u) => loadGLTF(u), swap }) : null;
  return Object.assign(fig, { rig: 'walrus', sockets, clips, hipsY: hips?.position.y ?? null, cutAt: cutter ? (d) => cutter.at(d) : null });
}

// A loaded Meshy figure (its scene, or a copy of one: `shared`, whose
// geometry and materials are the original's to free) rigged with Rick's
// clips, turned to walk the way it faces; `seed` and `key` as rigged's
export function rigScene(model, clips, tall, { shared = false, seed, key = null } = {}) {
  {
    const owned = [];
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false; // a skinned mesh's bounds don't follow its pose
      if (shared) return;
      const m = o.material;
      if (m) {
        // Meshy's colours carry their own shading: keep them matte
        m.roughness = 0.85;
        m.metalness = 0;
        owned.push(m, m.map);
      }
      smoothNormals(o.geometry);
      owned.push(o.geometry);
    });
    const hips = model.getObjectByName('Hips');
    const hipsY = hips?.position.y ?? RICK_HIPS;
    const own = { idle: retarget(clips.idle, hipsY), walk: retarget(clips.walk, hipsY), run: retarget(clips.run, hipsY) };
    // (up, in the space the hips turn in: the library's clips are turned about it to face ahead too)
    const up = hips?.parent ? new V(0, 1, 0).applyQuaternion(hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert()) : null;
    if (up && own.walk) {
      const ahead = headingOf(own.walk, up);
      if (ahead != null) for (const n of ['idle', 'run']) if (own[n]) faceForward(own[n], up, ahead);
    }
    // (the hips' height at rest goes with it, for the library's clips scaled to it)
    return Object.assign(rigged(model, own, tall, owned, { seed, key, up, hipsY: hips ? hipsY : null }), { hipsY: hips ? hipsY : null });
  }
}

// One figure per file, the rest copies of it: a battle's dozen troopers
// share one stormtrooper's geometry and maps (and the library's clips made
// for it), as the landings' troops share theirs. The first is rigged to
// keep the materials and smooth the normals; it's never drawn, and stays
// for the next world that wants one. (galaxy/surface/crew.js)
// (`from`: another such set of originals, url → Promise<{ scene, clips } |
// null>: a world whose copies are to take its own look, which goes onto the
// materials they share, keeps its own, as the map does its crews')
const sharedModels = new Map(); // url → Promise<{ scene, clips } | null>
// (the original, fetched and rigged the first time it's asked for)
export const templateIn = (models, url) => {
  if (!models.has(url))
    models.set(
      url,
      Promise.all([getLoader().loadAsync(url), borrowClips()]).then(
        ([gltf, clips]) => {
          rigScene(gltf.scene, clips, 1);
          return { scene: gltf.scene, clips };
        },
        () => {
          models.delete(url); // (a failed fetch is tried again next time)
          return null;
        },
      ),
    );
  return models.get(url);
};
export async function loadSharedFigure(url, tall, { seed, from = sharedModels } = {}) {
  const tpl = await templateIn(from, url);
  return tpl ? rigScene(cloneSkinned(tpl.scene), tpl.clips, tall, { shared: true, seed, key: url }) : null;
}

// ── The loaders that dress them ──

// The loaders a look goes through, on the wardrobe handed in (wear: its
// bodyAsset, bodyKind and dress); everything else they reach is the
// module's, the seeds and the shared models among it, whoever binds them.
export function figuresWith({ bodyAsset, bodyKind, dress }) {
  // (`templates`: a model of the site's as a copy of the one figure of it
  // kept there, loadSharedFigure's, rather than fetched and made afresh:
  // footScene's own, the map's alone)
  async function loadModel(spec, cast, looks = null, { templates = null } = {}) {
    if (spec.src.meshy) {
      const look = lookFor(spec.src.meshy, looks);
      // (the cast's figure reads its motion in metres: it's told how tall it stands)
      const opts = { tall: spec.tall, seed: seedFor(spec.id ?? spec.src.meshy) };
      let c = null;
      if (look) {
        const asset = bodyAsset(look);
        if (asset !== spec.src.meshy) await cast.load(null, [asset]).catch(() => {});
        c = cast.make(bodyKind(look), 0, opts);
      }
      c ??= cast.make(spec.src.meshy, 0, opts);
      if (!c) return null;
      // (on foot they carry a gun of their own, gunplay.js's: the look's
      // portal gun or laser pistol is that gun, held and fired; anything else
      // in the hand stays in the wardrobe)
      const gun = HAND_GUNS[look?.gear?.hand] ?? null;
      const undress = look ? dress(c, spec.gun ? { ...look, gear: { ...look.gear, hand: 'none' } } : look) : () => {};
      // the cast stands c.height tall in its own units: to metres, in map units
      c.group.scale.setScalar((spec.tall * METRE) / c.height);
      const k = c.group.scale.x; // (the cast's units, in the map's)
      const bones = {};
      c.group.traverse((o) => {
        if (o.isBone) bones[o.name] = o;
      });
      // The cast's own animator (one a figure: never a second over its
      // mixer), its motion's speeds in the cast's units and its crouch's drop
      // back in the map's.
      const anim = c.anim ?? null;
      const inCast = (m) => m && { ...m, speed: (m.speed ?? 0) / k, side: (m.side ?? 0) / k };
      return {
        model: c.group,
        bones,
        loco: anim && {
          get drop() {
            return anim.loco.drop * k;
          },
          rig: anim.loco.rig,
          strides: anim.loco.strides,
        },
        mixer: c.mixer ?? null,
        act: c.act ?? null,
        anim,
        update(dt, move, motion) {
          c.update(0, move, 0, { dt, motion: inCast(motion), after: false });
        },
        after: (dt, motion, frame) => c.after(dt, motion, frame),
        play: c.play,
        stop: c.stop,
        base: c.base,
        look: c.look,
        react: c.react,
        gun,
        // (its look off, and what the cast made for this one figure alone: the
        // cast itself lasts the page)
        dispose: () => {
          undress();
          c.release?.();
        },
      };
    }
    if (spec.rig === 'walrus' && spec.src.url) return walrusFigure(spec);
    if (spec.rig === 'own' && spec.src.url) return ownRigFigure(spec);
    if (spec.src.url && templates) return loadSharedFigure(spec.src.url, spec.tall, { seed: seedFor(spec.id ?? spec.src.url), from: templates });
    if (spec.src.url) {
      const [gltf, clips] = await Promise.all([getLoader().loadAsync(spec.src.url), borrowClips()]);
      return rigScene(gltf.scene, clips, spec.tall, { seed: seedFor(spec.id ?? spec.src.url), key: spec.src.url });
    }
    return built(spec);
  }

  // Walt and Jesse: the site’s own figures, loaded as anyone’s is (above),
  // in the body their look has (Mr. White and Heisenberg are Walt’s one
  // figure, Jesse in the lab’s suit his own) and dressed in it. They keep
  // their own guns, as the cruiser’s two do: a bag of blue in the hand stays
  // in the wardrobe. Anyone else is loaded as they were.
  // each body in turn (./bodyTries.js: their own, the site's figure of them, a trooper), each that does not
  // arrive said loudly, so the faceless built figure is never drawn for one whose file is missing
  async function loadParty(spec, cast, looks = null, opts = {}) {
    let last = null;
    for (const { spec: s, as } of bodyTries(spec, castSpec)) {
      if (last) console.error(triedLine(spec, as, last));
      try {
        const fig = await loadOne(s, cast, as ? null : looks, opts);
        if (fig?.model) return fig;
      } catch {
        /* the next body */
      }
      last = s.src?.url ?? s.src?.meshy ?? null;
    }
    if (last) console.error(`[on foot] no body of ${spec?.name ?? spec?.id} arrived (the last tried: ${last}).`);
    return null;
  }
  async function loadOne(spec, cast, looks = null, { templates = null } = {}) {
    const look = spec.src.url ? lookFor(spec.id, looks) : null;
    if (!look) return loadModel(spec, cast, looks, { templates });
    const fig = await loadModel({ ...spec, src: { url: bodyAsset(look) } }, cast, looks, { templates });
    // (as the show has them, there’s nothing to put on)
    if (!fig?.model || JSON.stringify(writeLook(look)) === JSON.stringify(writeLook(defaultLook(spec.id)))) return fig;
    const undress = dress({ group: fig.model }, spec.gun ? { ...look, gear: { ...look.gear, hand: 'none' } } : look);
    const own = fig.dispose;
    fig.gun = HAND_GUNS[look.gear.hand] ?? null;
    fig.dispose = () => {
      undress();
      own?.();
    };
    return fig;
  }

  // the model a party member's figure is, where it's one of the site's (their
  // look's body: Heisenberg's is Walt's own figure, the lab suit Jesse's);
  // none for one on the game's own skeleton, which is never a copy made on
  // Rick's clips (warmGameFigure fetches theirs)
  const partyUrl = (spec, looks = null) => {
    if (!spec.src.url || spec.rig) return null;
    const look = lookFor(spec.id, looks);
    return look ? bodyAsset(look) : spec.src.url;
  };

  return { loadModel, loadParty, partyUrl };
}

// A party figure in its own model, wearing nothing of the wardrobe's: the
// game's bodies, the site's models and the built ones, as loadModel loads
// them. One the Meshy cast makes is null: the cast and the wardrobe's gear
// draw in a toon ramp, so a world of one art (docs/health/RULES.md) takes
// its figures from here, and stands a built one in for that.
const unworn = figuresWith({ bodyAsset: () => null, bodyKind: () => null, dress: () => () => {} });
export const loadPlainFigure = async (spec) => (spec.src?.meshy ? null : unworn.loadModel(spec, null));

// ── People built from shapes (no figure of their own) ──

// (./builtFigures.js builds them; here each gets its own seed, as every figure does)
export const built = (spec) => buildFigure(spec, seedFor(spec.id ?? spec.src.built));
