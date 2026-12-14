// The cast's Rick and Morty variants walk on the same two Meshy cycles.
// Prepare each once, before the animator measures its stride. Working on
// the clips keeps the extra movement under gestures, sitting and the look,
// including on frames where a distant figure holds its pose.
import { Euler, Quaternion } from 'three';

const prepared = new WeakSet();
const ricks = new Set(['rick', 'tinyrick', 'cop', 'cowboyrick', 'detectiverick', 'sweaterrick', 'suitrick', 'factoryrick', 'constructionrick', 'councilrick-a', 'councilrick-b', 'councilrick-c', 'rickprime', 'rickd3', 'simplerick', 'evilrick']);
const mortys = new Set(['morty', 'evilmorty', 'copmorty', 'bigmorty', 'slickmorty', 'campaignmorty']);

export function prepareStrides(asset, clips) {
  const morty = mortys.has(asset);
  if (!morty && !ricks.has(asset)) return;
  for (const name of ['walk', 'run']) {
    const source = clips[name];
    if (!source || prepared.has(source)) continue;
    const clip = source.clone();
    // These exports repeat their last pose at 1/30 s. Until that first
    // key the mixer holds still, once every loop. Spread the same steps
    // from zero to the original end so the feet carry straight through.
    const start = clip.tracks[0]?.times[0];
    if (start > 0 && start < clip.duration && clip.tracks.every((t) => t.times[0] === start)) {
      for (const t of clip.tracks) t.shift(-start).scale(clip.duration / (clip.duration - start));
    }
    shoulders(clip, morty, name === 'run');
    prepared.add(clip);
    clips[name] = clip;
  }
}

function shoulders(clip, morty, run) {
  // Rick stoops on his walk. Morty stands straighter but pitches further
  // into a sprint. The left foot leads near a fifth of the way round the
  // clip, then bears the weight as the other foot passes.
  const lean = morty ? (run ? 0.135 : 0.028) : (run ? 0.095 : 0.073);
  const roll = morty ? 0.038 : 0.024;
  const q = new Quaternion();
  const add = new Quaternion();
  const angles = new Euler();
  for (const { name, times, values } of clip.tracks) {
    if (!['Spine02.quaternion', 'Spine.quaternion', 'neck.quaternion'].includes(name) || times.length < 3) continue;
    for (let i = 0; i < times.length; i++) {
      const phase = 2 * Math.PI * (times[i] / clip.duration - (run ? 0.16 : 0.21));
      const across = -roll * Math.sin(phase);
      const twist = (run ? 0.053 : 0.032) * Math.cos(phase);
      // The shoulders turn against the leading leg. The neck counters the
      // turn and absorbs each landing a little after the chest.
      const dip = (run ? 0.024 : 0.014) * Math.sin(2 * phase);
      if (name === 'Spine02.quaternion') angles.set(lean * 0.6, 0, across);
      if (name === 'Spine.quaternion') angles.set(lean * 0.4 + dip, twist, 0);
      if (name === 'neck.quaternion') angles.set(-lean * 0.8 - dip * 0.6 + 0.01 * Math.cos(2 * phase), -twist * 0.85, -across * 0.75);
      q.fromArray(values, i * 4).multiply(add.setFromEuler(angles)).normalize().toArray(values, i * 4);
    }
  }
}
