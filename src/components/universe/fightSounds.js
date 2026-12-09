// The fight in space, as the films sound it: a ship blown up, a bolt on your
// shields, a hunter’s cannon, your own ship going up. Each a recording
// (recordings.js says which; lib/clips.js’s rows), and each falling back to
// the sound made for it before (sounds.js) if the recording won’t play, so
// nothing that was heard is lost. Space only: a kill or a hurt on foot keeps
// sounds.js’s own.

import { CLIPS, playClip } from '../../lib/clips';
import { loadBuffer } from '../../lib/audio';
import { CANNON, hunterFire } from './recordings';
import { crashSound, enemyFireSound, hitSound, popSound } from './sounds';

// the clip, or what was made for it before
const recorded = (id, opts, made) => playClip(id, opts).then((h) => h || made());

// A ship shot down: a film explosion (a pilot in the open, the small pop)
export function shipDownSound(kind) {
  if (kind === 'pilot') return popSound();
  recorded('shipExplosion', { gain: 0.5 }, popSound);
}

// A bolt on your shields
export const shieldHitSound = () => recorded('blasterHit', { gain: 0.55 }, hitSound);

// A hunter’s shot at you: its ships’ cannon, a way off, or the thin zap.
// Each cannon’s gain puts it at the same level, a little under the TIE’s
// scream going past and well under your own guns (measured on the master
// output: about 0.04 RMS against your guns’ 0.16).
const AWAY = { tieCannon: 0.3, xwingCannon: 0.18 };
export function hunterShotSound(faction) {
  const id = hunterFire(faction);
  if (!id) return enemyFireSound();
  recorded(id, { gain: AWAY[id] ?? 0.2 }, enemyFireSound);
}

// Your ship going up: the deep boom as before, and the film’s big one over it
export function destroyedSound() {
  crashSound();
  playClip('explosionBig', { gain: 0.8 });
}

// Fetched and decoded ahead as a pack comes after you (your ship’s cannon,
// theirs, the hit and the blast), so the first of each isn’t late
export function warmFight(kind, faction) {
  for (const id of [CANNON[kind], hunterFire(faction), 'blasterHit', 'shipExplosion']) if (id) loadBuffer(CLIPS[id].src).catch(() => {});
}
