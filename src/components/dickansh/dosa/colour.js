// The colour of a dosa as it cooks, for ./art.jsx: the batter's own colour
// raw, then pale, golden, crisp and burnt (the bands of ./rules.js's
// DONENESS). dosaColor(batter, cook) → '#rrggbb'.

import { BATTERS } from './rules';

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => {
  const [x, y] = [hex(a), hex(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};

// raw batter → pale → golden → crisp → burnt
const BROWN = [
  [0.2, '#f0dca4'],
  [0.48, '#e3a443'],
  [0.72, '#c0701f'],
  [0.9, '#5a3214'],
  [1.1, '#24160d'],
];

export function dosaColor(batter, cook) {
  const raw = BATTERS[batter]?.color ?? BATTERS.rice.color;
  // (a green batter keeps some of its green as it browns)
  const keep = batter === 'pesara' ? 0.35 : 0;
  let from = [0, raw];
  for (const stop of BROWN) {
    if (cook <= stop[0]) {
      const t = (cook - from[0]) / (stop[0] - from[0]);
      return mix(mix(from[1], stop[1], t), raw, keep);
    }
    from = stop;
  }
  return mix(BROWN.at(-1)[1], raw, keep);
}
