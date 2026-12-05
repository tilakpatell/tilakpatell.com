// The hero as Meshy made him (scripts/meshy-dickansh.mjs: from the birthday
// video, in its sherwani), on Meshy's skeleton and the cloth bones
// scripts/hero-rig.mjs gave his skirt, so the site's clip library walks and
// dances him (lib/three/clipLibrary.js, animator.js): a proud strut down the
// carpet, a dance on the dais for each of ./hero.js's party dances, a fidget
// now and then when he stands, his head turned to whatever he's given to
// look at, a lean into his turns, and his coat on springs (./herorig.js).
// Until he's loaded, and wherever he can't be, ./herobody.js's hand-made one
// stands in (./heroset.js holds both).
//
// createHeroFigure({ url, height, clips }) → { group, ready: Promise<boolean>,
//   update(person, t, dt), dispose }
// person: ./herofolk.js's row ({ x, y, z, face, kind, look }): kind 'walk',
//   'idle' or a party dance; look, a point in the world or nothing
// clips: the library's clips for his idle and his walk (CLIPS by default)

import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createAnimator } from '../../lib/three/animator';
import { faceAhead, forFigure, restOf } from '../../lib/three/clipLibrary';
import { loadGltf } from '../../lib/three/gltf';
import { createHeroRig, turnRate } from './herorig';

const URL = '/models/dickansh/hero.glb';
export const TINT = 0xcca371;
// his idle and walk: the library's calm idle keeps his arms down (the
// default one holds them out, as the figure it was made for stands), and a
// proud strut is a hero's walk
export const CLIPS = { idle: 'idle.calm', walk: 'walk.proud', run: 'run' };
const FIDGETS = { fidgets: ['look.short', 'cheer.one'], every: [7, 14] };
// a party dance (./hero.js) → the library's
export const DANCE_CLIPS = { disco: 'dance.hiphop', pushpa: 'dance.gangnam', bolly: 'dance.joy', thumka: 'dance.funny', bhangra: 'dance.joy', uncle: 'dance.funny', wave: 'wave' };
export const danceOf = (kind) => (kind === 'walk' || kind === 'idle' ? null : (DANCE_CLIPS[kind] ?? 'dance.hiphop'));

export function createHeroFigure({ url = URL, height = 1.76, clips = CLIPS } = {}) {
  const group = new THREE.Group();
  group.name = 'hero-figure';
  group.visible = false;
  let st = null;
  let gone = false;
  const last = new THREE.Vector3(NaN, 0, 0);
  const q = new THREE.Quaternion();
  const frame = { forward: new THREE.Vector3(), up: new THREE.Vector3() };

  const ready = (async () => {
    const gltf = await loadGltf(url);
    if (gone) return false;
    const model = cloneSkinned(gltf.scene);
    const hips = model.getObjectByName('Hips');
    if (!hips) return false;
    model.updateMatrixWorld(true);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    const hipsY = hips.position.y;
    const rest = restOf(model);
    const key = 'dickansh:hero';
    const names = ['idle', 'walk', 'run'];
    const got = await Promise.all(names.map((c) => forFigure(clips[c] ?? c, { hipsY, up, key, rest }).catch(() => forFigure(c, { hipsY, up, key, rest }).catch(() => null))));
    if (gone) return false;
    const own = {};
    names.forEach((c, i) => got[i] && (own[c] = got[i]));
    if (!own.idle || !own.walk) return false;
    faceAhead(own, up);
    // stood on the ground at his height
    const box = new THREE.Box3().setFromObject(model);
    const k = height / Math.max(box.max.y - box.min.y, 1e-3);
    model.scale.setScalar(k);
    model.position.y = -box.min.y * k;
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      // (a skinned mesh's bounds don't follow its pose: one figure, always drawn)
      o.frustumCulled = false;
      // (Meshy's colours carry their own shading: matte, as the site's other Meshy people are)
      if ('roughness' in o.material) o.material.roughness = 0.85;
      if ('metalness' in o.material) o.material.metalness = 0;
      // (his skin a shade darker and the sherwani more golden than Meshy painted them)
      o.material.color?.setHex(TINT);
    });
    group.add(model);
    // (the coat's springs measure him as he was made: before any clip poses him)
    const rig = createHeroRig(model);
    const anim = createAnimator(model, { clips: own, hipsY, up, rest, key: `${key}:${k.toFixed(2)}`, seed: 3, unit: k });
    anim.idles(FIDGETS);
    anim.update(0);
    st = { model, anim, rig, dance: null, face: NaN };
    group.visible = true;
    return true;
  })().catch(() => false);

  return {
    group,
    ready,
    update(p, t, dt) {
      if (!st) return;
      group.position.set(p.x, p.y ?? 0, p.z);
      group.rotation.y = p.face ?? 0;
      // how fast he's going (the carpet's walk), from where he was
      const moved = Number.isNaN(last.x) || dt <= 0 ? 0 : Math.hypot(p.x - last.x, p.z - last.z) / dt;
      last.set(p.x, 0, p.z);
      const dance = danceOf(p.kind);
      if (dance !== st.dance) {
        st.dance = dance;
        if (dance) st.anim.play(dance, { loop: true, fade: 0.35 });
        else st.anim.stop('full', 0.35);
      }
      const speed = dance || p.kind === 'idle' ? 0 : Math.min(2.5, Math.max(p.kind === 'walk' ? 0.6 : 0, moved));
      // (a lean into a turn, from how fast he's turning)
      const turn = Math.max(-3, Math.min(3, turnRate(st.face, p.face ?? 0, dt)));
      st.face = p.face ?? 0;
      const motion = { move: speed > 0.05 ? Math.min(1, speed / 1.4) * 0.5 : 0, speed, side: 0, turn, down: 0, air: 0 };
      st.anim.look(p.look ?? null, { yaw: 1, pitch: 0.45, rate: 3 });
      st.anim.locomote(motion);
      st.anim.update(dt);
      group.updateMatrixWorld(true);
      group.getWorldQuaternion(q);
      frame.forward.set(0, 0, 1).applyQuaternion(q);
      frame.up.set(0, 1, 0).applyQuaternion(q);
      st.anim.after(dt, motion, frame);
      st.rig.update(dt);
    },
    dispose() {
      gone = true;
      st?.anim.dispose();
      st?.model.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
      });
      st = null;
    },
  };
}
