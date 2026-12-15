// fly-exit-check's judge (scripts/fly-exit-check.mjs): whether the way up
// out of a generated planet is one flight. The check samples the page every
// 100 ms from take-off until the map has the controls; this reads those
// samples and says what went wrong, if anything.
//
// One flight is: at every sample a world is drawing (the flight, or the
// map), it holds exactly one visible ship (the hero's, wherever it is), no
// loading card and no cover stands over it, and the map's first ship is
// within `reach` of the planet left (in its radii: over its air, not parked
// off at home), and the samples end on the map.
//
//   exitVerdict(samples, { reach = 3 }) → { ok, faults: [why], scenes: [module ids in order] }   (pure)
//     samples: [{ t (ms), scene ('flight' | 'universe' | null), ships (visible ships in it),
//       card (a loading card shown), cover (a cover shown), from (the map ship's distance from the
//       planet, in its radii, or null), drawn (false while the map has the canvas but has not yet drawn
//       a frame of its own, the flight's last frame still over it: its ship is not seen there yet) }]

export function exitVerdict(samples, { reach = 3 } = {}) {
  const faults = [];
  const scenes = [];
  if (!Array.isArray(samples) || samples.length === 0) return { ok: false, faults: ['no samples'], scenes };
  let firstMap = null;
  for (const s of samples) {
    const at = `${Math.round(s.t ?? 0)} ms`;
    if (scenes[scenes.length - 1] !== s.scene) scenes.push(s.scene);
    if (!s.scene) faults.push(`${at}: no world drawing`);
    else if (s.ships !== 1) faults.push(`${at}: ${s.ships} ships visible in the ${s.scene}`);
    if (s.card) faults.push(`${at}: a loading card is up`);
    if (s.cover) faults.push(`${at}: a cover is up`);
    if (s.scene === 'universe' && s.drawn !== false && !firstMap) firstMap = s;
  }
  if (!firstMap) faults.push('the map never came up');
  else if (!(Number.isFinite(firstMap.from) && firstMap.from <= reach)) faults.push(`the map's first ship is ${Number.isFinite(firstMap.from) ? `${firstMap.from.toFixed(1)} radii` : 'nowhere near'} from the planet (${reach} at most)`);
  if (samples[samples.length - 1].scene !== 'universe') faults.push('the samples end before the map has the controls');
  return { ok: faults.length === 0, faults, scenes };
}
