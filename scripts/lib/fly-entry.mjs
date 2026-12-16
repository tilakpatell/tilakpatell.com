// fly-entry-check's judge (scripts/fly-entry-check.mjs): whether the way down onto a generated
// planet shows no loading cover. The check samples the page every 100 ms from the commit (the dive
// begun) until the flight hands the visitor the controls; this reads those samples.
//
// No cover is: at every sample a world is drawing (the map, or the flight), it holds exactly one
// visible ship, no loading card and no cover stands over it, and the samples end on the flight with
// the controls the visitor's.
//
//   entryVerdict(samples) → { ok, faults: [why], scenes: [module ids in order] }   (pure)
//     samples: [{ t (ms), scene ('universe' | 'flight' | null), ships (visible ships in it),
//       card (a loading card shown), cover (a cover shown), controls (the flight's controls are the
//       visitor's) }]

export function entryVerdict(samples) {
  const faults = [];
  const scenes = [];
  if (!Array.isArray(samples) || samples.length === 0) return { ok: false, faults: ['no samples'], scenes };
  for (const s of samples) {
    const at = `${Math.round(s.t ?? 0)} ms`;
    if (scenes[scenes.length - 1] !== s.scene) scenes.push(s.scene);
    if (!s.scene) faults.push(`${at}: no world drawing`);
    else if (s.ships !== 1) faults.push(`${at}: ${s.ships} ships visible in the ${s.scene}`);
    if (s.card) faults.push(`${at}: a loading card is up`);
    if (s.cover) faults.push(`${at}: a cover is up`);
  }
  const last = samples[samples.length - 1];
  if (last.scene !== 'flight' || !last.controls) faults.push('the samples end before the flight hands over the controls');
  return { ok: faults.length === 0, faults, scenes };
}
