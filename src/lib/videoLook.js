// The visitor's video settings (lib/video.js) as the space worlds draw them
// (the universe map and the galaxy, through universe/post.js's finish):
// only what they turned away from the quality level's own row, so a level
// picked whole keeps a world's look as it was (the Low row's grain off and
// bloom off are the lit worlds', not these, as lib/device's budget takes
// only the overrides too). Pure, so it's tested without a canvas; each
// scene applies it at the start and whenever a control is turned (its
// onVideo), with no reload.
//
//   fromVideo(values, level) → { grain, aberration, bloom, samples }
//   grain: how much of the map's own film grain (1, 0.5 or 0); aberration:
//   1 or 0; bloom: on or off; samples: the most a pixel the map multisamples
//   with (Infinity: as post.js's samplesAt has it)

import { holdsSharp } from './device.js';
import { presetValues } from './video.js';

const GRAIN = { off: 0, low: 0.5, full: 1 };
const BLUR = { off: 0, low: 0.4, full: 1 };
const BLOOM = { off: 0, low: 0.5, normal: 1, high: 1.3 };

export function fromVideo(values, level = 'high') {
  const row = presetValues(level);
  const turned = (id) => values?.[id] != null && values[id] !== row[id];
  const samples = turned('msaa') ? Number.parseInt(values.msaa, 10) : Number.NaN;
  return {
    grain: GRAIN[values?.filmGrain] ?? 0,
    aberration: turned('aberration') && values.aberration === 'off' ? 0 : 1,
    bloom: !(turned('bloom') && values.bloom === 'off'),
    samples: Number.isFinite(samples) ? samples : Infinity,
  };
}

// The Universe's controls use the same defaults at every quality level.
// `fixedResolution`: the visitor's Fixed, or a level that keeps its sharpness
// (lib/device's holdsSharp, High and Ultra), where Adaptive has nothing to
// lower: the map and the galaxy then pin their sharpness and take no
// calibrated step.
export function universeVideo(values, level) {
  const shared = fromVideo(values, level);
  const bloomAmount = BLOOM[values?.universeBloom] ?? 1;
  return {
    ...shared,
    grain: 0.6 * shared.grain,
    bloom: shared.bloom && bloomAmount > 0,
    bloomAmount,
    fixedResolution: values?.universeResolution === 'fixed' || holdsSharp({ detail: level }),
    flightBlur: BLUR[values?.universeBlur] ?? 0,
    cornerBlur: BLUR[values?.universeDefocus] ?? 0,
  };
}
