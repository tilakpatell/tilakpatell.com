// The decks' crew: unnamed Imperial officers and stormtroopers, the owner's
// own 2017 bodies with the game's own clips (lib/three/walrus, animator),
// standing their posts and walking their beats in the walked rooms. An
// addition beside each room, never part of it: nothing of the room moves
// for them. By the living cast's rules they have no names and no lines.
//
//   posts: [{ id, kind: 'officer' | 'trooper' | 'admiral', at: [x, z], y?, yaw?, beat?: [[x, z], …], pace?, known?, height? }]
//     known: 'piett' for the one known person among them (Admiral Piett: the game's own officer in
//     olive-grey, wearing the game's own rank badge, at his 1.73 m; he has the lines already recorded for him and no new ones);
//     height: a figure's height in metres where it is not the body's own
//     a post with no beat stands at ease facing `yaw` (0 the bow, −z); one
//     with a beat walks it end to end and back, waiting WAIT seconds at each end
//   beatAt(post, seconds) → { x, z, yaw, speed }   where a post's figure is (pure)
//   lengthOf(beat) → metres (pure)
//   loadFigure(post, { level, packs, seed }) → Promise<{ post, holder, anim, stand } | null>   one post's
//     figure at ease on the game's stand, its kind's (standOf: a trooper to attention, arms at his
//     sides; null: its body would not load); ./deckPerson.js stands Piett with it
//   standOf(kind, has?) → the clip a kind stands on (STANDS), the officers' STAND where it has none (pure)
//   createCrew(scene, posts, { level, camera }) → Promise<{ figures, update(dt), dispose() }>
//     every figure loaded before it resolves (the loader waits for the room);
//     a body that will not load leaves its post empty and is named in `missing`

import * as T from 'three';
import { createAnimator } from '../../lib/three/animator';
import { createAnimBudget } from '../../lib/three/animBudget';
import { cutFor, faceAlongZ, loadWalrusBody, packUrls } from '../../lib/three/walrus';

export const BODIES = Object.freeze({
  officer: '/models/galaxy/bf2017/crew/officer.glb',
  trooper: '/models/galaxy/bf2017/crew/stormtrooper.glb',
  // the generated admiral (public/models/gen3d/crew-admiral-piett*, credited there): a body of the
  // owner's own on the game's skeleton, at Piett's 1.73 m as made, moved by the game's own clips
  admiral: '/models/gen3d/crew-admiral-piett.glb',
});
// a body's cut for a level: the game's bodies by lib/three/walrus's rule, a generated one by gen3d's four
const GEN3D = Object.freeze({ ultra: '.ultra', high: '.hq', mid: '', low: '.lo' });
export const bodyFile = (kind, level = 'high') => (BODIES[kind].startsWith('/models/gen3d/') ? BODIES[kind].replace(/\.glb$/, `${GEN3D[level] ?? GEN3D.high}.glb`) : cutFor(BODIES[kind], level));
// The game's officer wears white; a fleet officer's tunic, breeches and cap are olive-grey. The
// colour is laid over the body's own maps on this figure's own copies of its materials: the cloth's
// weave, seams and shading stay the game's, and its black boots, belt and gloves stay black.
// (a pale tint: it multiplies the cloth's own mid-grey, and lands on an olive-grey of about a third)
export const OLIVE_GREY = 0xb9bfad;
export const UNIFORM = Object.freeze(['M_Torso_05', 'M_Leg_03', 'SP_ImperialOfficer_Hat_mat_hat']);
export const BODY_HEIGHT = 1.77;
export const scaleFor = (height) => (height > 0 ? height / BODY_HEIGHT : 1);

export const WAIT = 4; // seconds stood at each end of a beat
export const PACE = 1.15; // metres a second: a watch-keeper's walk
// The game's own unarmed clips (lib/three/walrusSets/npc.js): hands empty, never a rifle's hold.
export const STAND = 'idle.patrol';
export const WALK = 'loco.patrol';
// A trooper stands to attention, arms down at his sides: the officers' parade rest (hands clasped
// behind the back) puts a trooper's gloves through his own back plate. Each kind's stand, by kind,
// the officers' where a kind has none of its own or its body lacks the clip.
export const STANDS = Object.freeze({ trooper: 'idle' });
export const standOf = (kind, has = () => true) => (STANDS[kind] && has(STANDS[kind]) ? STANDS[kind] : STAND);

export const lengthOf = (beat = []) => beat.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - beat[i][0], p[1] - beat[i][1]), 0);

export function beatAt(post, seconds = 0) {
  const beat = post.beat;
  if (!beat || beat.length < 2) return { x: post.at[0], z: post.at[1], yaw: post.yaw ?? 0, speed: 0 };
  const pace = post.pace ?? PACE;
  const length = lengthOf(beat);
  const leg = length / pace + WAIT;
  const t = ((seconds % (2 * leg)) + 2 * leg) % (2 * leg);
  const back = t >= leg;
  const along = Math.min(length, (back ? t - leg : t) * pace);
  const walking = along < length;
  // the way out, or the same way back
  let left = back ? length - along : along;
  let i = 0;
  while (i < beat.length - 2 && left > Math.hypot(beat[i + 1][0] - beat[i][0], beat[i + 1][1] - beat[i][1])) {
    left -= Math.hypot(beat[i + 1][0] - beat[i][0], beat[i + 1][1] - beat[i][1]);
    i++;
  }
  const [ax, az] = beat[i], [bx, bz] = beat[i + 1];
  const span = Math.hypot(bx - ax, bz - az) || 1;
  const k = Math.min(1, left / span);
  const sign = back ? -1 : 1;
  // yaw 0 faces −z: the heading of the leg, turned about at its far end
  const yaw = Math.atan2(-(bx - ax) * sign, -(bz - az) * sign);
  return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, yaw, speed: walking ? pace : 0 };
}

function uniform(model) {
  const own = new Map();
  model.traverse((o) => {
    if (!o.isMesh || !UNIFORM.includes(o.material?.name)) return;
    if (!own.has(o.material)) {
      const copy = o.material.clone();
      copy.color.setHex(OLIVE_GREY);
      own.set(o.material, copy);
    }
    o.material = own.get(o.material);
  });
  return own.size;
}

// One post's figure, standing at ease on the game's own clip: its body at the level's cut (the low
// one if that will not load), turned to face +z, in a holder the post's height scales.
export async function loadFigure(post, { level = 'high', packs = packUrls(null), seed = 17 } = {}) {
  const body = await loadWalrusBody(bodyFile(post.kind, level), { packs })
    .catch(() => loadWalrusBody(bodyFile(post.kind, 'low'), { packs }))
    .catch(() => null);
  if (!body) return null;
  faceAlongZ(body.model);
  if (post.known === 'piett' && post.kind === 'officer') uniform(body.model);
  const holder = new T.Group();
  holder.add(body.model);
  holder.userData.crew = post.id;
  holder.scale.setScalar(scaleFor(post.height));
  body.model.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  const anim = createAnimator(body.model, { clips: body.clips, library: false, seed });
  const stand = standOf(post.kind, (clip) => anim.has(clip));
  if (anim.has(stand)) anim.base(stand, { fade: 0 });
  return { post, holder, anim, stand, walking: false };
}

export async function createCrew(scene, posts, { level = 'high', camera = null } = {}) {
  const packs = packUrls(null);
  const root = new T.Group();
  root.name = 'deck-crew';
  root.userData.noLightmap = true;
  // (people move: the bake's export leaves them out by name, scripts/imperial-room-export.mjs)
  root.userData.roomLightExclude = true;
  const missing = [];
  const figures = (await Promise.all(posts.map(async (post, n) => {
    const figure = await loadFigure(post, { level, packs, seed: 17 + n * 31 });
    if (!figure) missing.push(post.id);
    else root.add(figure.holder);
    return figure;
  }))).filter(Boolean);
  scene.add(root);
  const budget = createAnimBudget({ near: 14, far: 40, max: 12 });
  let clock = 0;
  function place() {
    for (const { post, holder } of figures) {
      const at = beatAt(post, clock + (post.offset ?? 0));
      holder.position.set(at.x, post.y ?? 0, at.z);
      // (a 2017 body faces +z: half a turn puts it on the deck's yaw, whose 0 is the bow)
      holder.rotation.y = at.yaw + Math.PI;
    }
  }
  place();
  return {
    root, figures, missing,
    update(dt) {
      clock += dt;
      budget.frame();
      for (const f of figures) {
        const at = beatAt(f.post, clock + (f.post.offset ?? 0));
        f.holder.position.set(at.x, f.post.y ?? 0, at.z);
        f.holder.rotation.y = at.yaw + Math.PI;
        const walking = at.speed > 0;
        if (walking !== f.walking) {
          f.walking = walking;
          const clip = walking ? WALK : (f.stand ?? STAND);
          if (f.anim.has(clip)) f.anim.base(clip, { fade: 0.35 });
        }
        f.anim.locomote({ move: walking ? 0.5 : 0, speed: at.speed, side: 0, turn: 0, down: 0, air: 0 });
        f.anim.update(dt, { lodRate: budget.rate(f.holder.position, camera) });
        f.anim.post?.(dt);
      }
    },
    dispose() {
      for (const f of figures) f.anim.dispose?.();
      root.parent?.remove(root);
    },
  };
}
