// The people of the worlds made with Meshy (scripts/meshy-galaxy.mjs:
// public/models/galaxy/crew/), each rigged on a humanoid skeleton and
// walked with Rick's clips, borrowed (universe/footScene.js's
// loadPartyFigure), on an animator of its own (lib/three/animator.js);
// Jabba lies still, as he was made, breathing. A figure kind with one of
// these is that model; one without is built (figures.js).
//
// crewFigure(kind, i) → { model (in metres), tall, anim, update(dt, move,
// motion?), play, stop, base, look, react, dispose } or null (i: which of a
// life entry's figures, for a kind with other faces, and its clocks')
//   update: once it's placed (where it stands and which way it faces this
//   frame). motion: how it's moving, in metres a second (speed along its
//   facing, side to its right, turn to its left, as lib/ai/body.js's
//   bodyFrom gives it): its feet paced to the ground it covers, its hips
//   turned to a sidestep, leaning into its turns. Without, its clips go at
//   `move`'s old pace. Either way the clips played over its walk (a wave, a
//   drink, a scared step back) and its head's look are laid on.
//   cutAt(distance): a full-fidelity 2017 kind's cut kept to its distance
//   (null on the others)
//   A 2017 kind is dressed in the game's surface shader the first time the
//   node renderer draws it (crewSurface.js); the classic renderer keeps its own.
//   Skinned on the GPU (lane FL6: lib/three/gpuFigures/figure.js, the node
//   renderer's skin): its bones are out of the frame's walk (a walk the game
//   asks for still makes them), and it is drawn by that walk, after all the
//   game poses (an arm laid on a gun among it), its skinned meshes by batches culled
//   as they were, the dress put on through them; attach(bone, object) hangs
//   a prop on a bone (gunplay's guns and sabers). ?gpuskin=off, or
//   CREW_SKIN.gpu, draws them as before, to compare.
//   play, stop, base, look, react: the animator's (meshyCast.js's
//   animatorCalls: the clip library's clips, on the Meshy skeleton these
//   all stand on); on Jabba they do nothing.

import * as THREE from 'three';
import { looks } from './looks';
import { METRE } from '../../universe/foot';
import { breathe } from '../../../lib/three/gait';
import { NO_CALLS, seedOf } from '../../../lib/three/figureCalls';
import { boundFigure } from '../../../lib/three/figureBounds';
import { EVERYONE } from '../../rickmorty/wardrobe/looks';
import { CREW, cutsOf, faceOf, figureLoaderFor, fileOf } from './crewList';
import { cloneModel, loadGlb } from './placer';
import { skinFigure } from '../../../lib/three/gpuFigures/figure';
import { withSkinNodes } from '../../../lib/three/gpuFigures/skinNodes';
import { watchCrew } from './crewSurface';

// (the list itself is crewList.js, plain data a page can read)
export { CREW, figureLoaderFor, fileOf };

// (the wardrobe's people come dressed as kept, each their own figure;
// anyone else is a copy of their file's one: a battle's troopers share theirs)
const DRESSED = new Set(EVERYONE);

const UP = new THREE.Vector3(0, 1, 0);
// A figure's skinned meshes are culled as one sphere round the whole figure
// (lib/three/figureBounds.js): centred at its middle, out to its height and
// a fifth more with 2.5 m over, room for a roll, a leap or a fall away from
// where it stands. Before this every figure of a world was drawn every
// frame wherever the camera looked, and into each of the sun's cascades:
// Geonosis at low drew 700,000 triangles of people, most of them behind you.
export const figureSphere = (tall) => ({ centre: [0, (tall * METRE) / 2, 0], radius: (tall * 1.2 + 2.5) * METRE });
const _q = new THREE.Quaternion();

// a kind its loader refuses (an own rig whose pack isn't built yet): skipped,
// with one line for the kind
const said = new Set();
const refused = (kind, e) => {
  if (!said.has(kind)) {
    said.add(kind);
    console.warn(`[surface] ${kind} skipped: ${e?.message ?? e}`);
  }
  return null;
};

// (read as each figure is made: off, they're drawn as before, for a tool's two pictures)
export const CREW_SKIN = { gpu: typeof location === 'undefined' || !/[?&#]gpuskin=off\b/.test(`${location.search}${location.hash}`) };

export async function crewFigure(kind, i = 0) {
  if (!CREW[kind]) return null;
  const c = faceOf(CREW[kind], i);
  const seed = seedOf(kind, i);
  if (c.still) {
    const gltf = await loadGlb(fileOf(c));
    if (!gltf) return null;
    const model = cloneModel(gltf);
    const body = new THREE.Group();
    body.add(model);
    let t = 0;
    // a rig of its own (scripts/auto-rig.mjs): `idle` looped, and now and then `move`
    // (a lean, a laugh) played once over it; with none, it breathes by its scale
    const clip = (name) => gltf.animations?.find((a) => a.name === name);
    const mixer = clip('idle') ? new THREE.AnimationMixer(model) : null;
    let move = null, next = 6 + (seed % 1) * 8;
    if (mixer) {
      mixer.clipAction(clip('idle')).play().time = (seed % 1) * clip('idle').duration;
      if (clip('move')) {
        move = mixer.clipAction(clip('move'));
        move.setLoop(THREE.LoopOnce, 1);
      }
    }
    return {
      model: body,
      tall: c.tall,
      anim: null,
      // (breathing, at a pace and a place in it of its own)
      update(dt) {
        t += dt;
        if (mixer) {
          if (move && t > next) {
            move.reset().fadeIn(0.4).play();
            next = t + move.getClip().duration + 8 + ((seed * 7.1 + t) % 1) * 10;
          }
          mixer.update(dt);
          return;
        }
        const b = breathe(t, seed);
        model.scale.set(1 + b * 0.012, 1 + b * 0.018, 1);
      },
      ...NO_CALLS,
      dispose() {
        mixer?.stopAllAction();
      },
    };
  }
  const how = figureLoaderFor(c, DRESSED.has(kind));
  const fig =
    how === 'shared'
      ? await looks().loadSharedFigure(fileOf(c), c.tall, { seed }).catch(() => null)
      : await looks().loadPartyFigure({ id: kind, name: kind, tall: c.tall, src: { url: fileOf(c) }, rig: c.rig, pack: c.pack, ownRig: c.ownRig, bones: c.bones, cuts: cutsOf(c) }, null).catch((e) => refused(kind, e));
  if (!fig) return null;
  const model = new THREE.Group();
  model.scale.setScalar(1 / METRE);
  model.add(fig.model);
  model.traverse((o) => {
    if (o.isMesh) o.castShadow = !o.userData.noShadow; // (a 2017 figure's small parts: none)
  });
  // (and drawn only where it is in view; a cut swapped on later brings new
  // meshes, bounded as its old ones go: `rebound`, each step)
  const sphere = figureSphere(c.tall);
  const firstSkinned = () => {
    let found = null;
    model.traverse((o) => (found ??= o.isSkinnedMesh ? o : null));
    return found;
  };
  boundFigure(model, sphere);
  let bounded = firstSkinned();
  const rebound = () => {
    if (bounded?.parent) return;
    boundFigure(model, sphere);
    bounded = firstSkinned();
  };
  // (a 2017 figure in the game's own surface shader on the node renderer:
  // its pack's recipes, by the file it is; crewSurface.js)
  const file = fileOf(c);
  // (dressed from the figure's own model: its meshes are all there, and a
  // batch beside it, skinned on the GPU, is never dressed itself)
  if (/\/bf2017\/crew\//.test(file ?? '')) watchCrew(fig.model, file.split('/').pop().replace(/\.glb$/, ''));
  const skin = CREW_SKIN.gpu ? skinFigure(fig.model, { skin: withSkinNodes, walk: 'frame' }) : null;
  const forward = new THREE.Vector3();
  return {
    model,
    tall: c.tall,
    anim: fig.anim ?? null,
    // (its bones by name: a rider's limbs are put on what it rides, riders.js)
    bones: fig.bones ?? null,
    // (a 2017 figure's: the game's skeleton, its sockets and its clips, for the saber and the gun)
    rig: fig.rig ?? null,
    sockets: fig.sockets ?? null,
    // (a 2017 figure's weapon stance: lib/three/walrusStance.js)
    stance: fig.stance ?? null,
    // (and its chest aimed by the game's additive aims: footScene's rigged)
    aimAt: fig.aimAt ?? null,
    // (a droid's or a beast's own skeleton, by the game's name: its hit capsules)
    skeleton: fig.skeleton ?? null,
    clips: fig.clips ?? null,
    update(dt, move, motion = null) {
      rebound();
      // (the figure reads its motion in the units it stands in, under this
      // group: metres over the group's scale, which is the map's units over
      // the caller's own scale)
      const k = model.scale.x || 1 / METRE;
      const m = motion ? { ...motion, speed: (motion.speed ?? 0) / k, side: (motion.side ?? 0) / k } : null;
      // (the far ones are stepped four frames' worth at once: in tenths,
      // the most the animator takes at a time, up to four)
      for (let left = Math.min(dt, 0.4); left > 1e-6; left -= 0.1) {
        if (m) fig.update(Math.min(0.1, left), move, m);
        else fig.update(Math.min(0.1, left), move);
      }
      // its bones over the clips, which way it faces as it's placed
      model.getWorldQuaternion(_q);
      forward.set(0, 0, 1).applyQuaternion(_q);
      fig.after?.(dt, m, { forward, up: UP });
    },
    // (a prop hung on a bone, drawn with it: gunplay's; null where the figure
    // is drawn as ever, and the prop goes on the bone itself)
    attach: skin ? (bone, object) => skin.attach(bone, object) : null,
    play: fig.play ?? NO_CALLS.play,
    stop: fig.stop ?? NO_CALLS.stop,
    base: fig.base ?? NO_CALLS.base,
    look: fig.look ?? NO_CALLS.look,
    react: fig.react ?? NO_CALLS.react,
    // (a kind at full fidelity: told how far it is from the eye, it draws
    // the cut that distance wants, lib/three/walrusCuts.js; nothing on others)
    cutAt: fig.cutAt ?? null,
    dispose: () => {
      skin?.dispose();
      fig.dispose();
    },
  };
}
