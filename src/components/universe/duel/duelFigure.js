// A figure posed by the duel: its bones set from one of the game's clips at
// the second the fight says (./duelPose.js), after its own animator has run,
// as the hold on a gun is laid after it. Each clip is moved onto the figure's
// rig the first time it is asked for (lib/three/strokes.js) and sampled
// through its tracks' own interpolants; a change of clip is blended over
// BLEND seconds from where the bones were, so nothing snaps.
//
//   BLEND → s
//   createDuelFigure(fig, strokes) → { pose({ clip, t, loop }, dt) → whether it was posed, clips() → how many made } | null
//     fig: { bones, model }, on a rig rigNames knows; null for one it does not

import * as THREE from 'three';
import { bindRestOf, rigNames, rigTarget, strokeClip } from '../../../lib/three/strokes';

export const BLEND = 0.12;

export function createDuelFigure(fig, strokes) {
  const bones = fig?.bones ?? {};
  const byName = (n) => bones[n] ?? null;
  const names = rigNames(byName);
  if (!names || !strokes) return null;
  // (from its rest as the skin was bound, whatever pose it is in as the duel begins)
  const target = rigTarget(byName, { names, rest: bindRestOf(fig.model) });
  const made = new Map(); // clip → { dur, quats: [{ bone, at }], hips: at | null }
  const make = (name) => {
    if (made.has(name)) return made.get(name);
    const clip = strokeClip(strokes, name, target);
    const out = clip && {
      dur: clip.duration,
      quats: clip.tracks.filter((t) => t.name.endsWith('.quaternion')).map((t) => ({ bone: byName(t.name.slice(0, -'.quaternion'.length)), at: t.createInterpolant() })),
      hips: clip.tracks.find((t) => t.name.endsWith('.position'))?.createInterpolant() ?? null,
    };
    made.set(name, out);
    return out;
  };
  let last = null;
  let blend = 1;
  const from = new Map(); // bone → its quaternion as the last clip left it
  const q = new THREE.Quaternion();
  return {
    clips: () => made.size,
    pose({ clip, t, loop }, dt = 0) {
      const c = make(clip);
      if (!c) return false;
      if (clip !== last) {
        // (from where the bones are now, whatever put them there)
        for (const { bone } of c.quats) if (bone) from.set(bone, bone.quaternion.clone());
        blend = last == null ? 1 : 0;
        last = clip;
      }
      blend = Math.min(1, blend + dt / BLEND);
      const at = loop ? ((t % c.dur) + c.dur) % c.dur : Math.min(Math.max(t, 0), c.dur - 1e-4);
      for (const { bone, at: interp } of c.quats) {
        if (!bone) continue;
        q.fromArray(interp.evaluate(at));
        if (blend < 1 && from.has(bone)) bone.quaternion.copy(from.get(bone)).slerp(q, blend);
        else bone.quaternion.copy(q);
      }
      if (c.hips && bones[names.Hips]) {
        const p = c.hips.evaluate(at);
        bones[names.Hips].position.y = blend < 1 ? bones[names.Hips].position.y + (p[1] - bones[names.Hips].position.y) * blend : p[1];
      }
      return true;
    },
  };
}
