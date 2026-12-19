// The castle’s lit windows as light, not paint: each pane is lit, dim or dark by
// a draw of its own (about four in ten blaze, a quarter glow low, the rest are
// dark rooms), a candle-and-hearth amber of 1900–2600 K, HDR 2.5–5.5× at night
// (what the selective bloom takes and halos), brighter low in the room than up
// under the arch, a slow breathing in each. By day the lit ones keep only a
// faint warm look behind the glass, so the castle is alive at noon and
// restrained there; at dusk they come on one at a time by their thresholds.
// Pure TSL nodes: materials.js sets them as the glass’s emissive.
//
//   windowGlow({ aLit, uv, night, eye, time, hash, taper, room }) →
//     { state: node 0…1 (this window’s own: 0 dark, ~0.3 dim, 1 lit), on: node (it is burning now, 0…1),
//       candle: vec3 node (the pane’s emitted light, before leading and stain),
//       spill: vec3 node (what it throws on its reveal and sill) }
//   (aLit: the pane’s threshold, its own; uv: the pane outline’s metres; night, eye: the castle’s uniforms)

import { float, mix, sin, smoothstep, vec3 } from 'three/tsl';

export function windowGlow({ aLit, uv, night, eye, time, hash, taper = float(1), room = float(1) }) {
  // this window’s own draw: dark, dim or lit, and how bright a lit one burns
  const draw = hash(vec3(aLit.mul(211.3), 4.7, 9.1));
  const burn = hash(vec3(aLit.mul(97.1), 1.3, 2.9));
  const lit = smoothstep(0.3, 0.34, draw); // (a third of the windows are dark rooms)
  const full = smoothstep(0.58, 0.62, draw); // (and the rest, a few low)
  const state = mix(float(0.3), float(1), full).mul(lit);
  const on = smoothstep(aLit.sub(0.05), aLit.add(0.05), night);
  // 1900 K candle-red to 2600 K amber-gold, by the window
  const hue = mix(vec3(1.0, 0.4, 0.1), vec3(1.0, 0.62, 0.26), sin(aLit.mul(97.3)).mul(0.5).add(0.5));
  const flicker = sin(time.mul(aLit.mul(3).add(1.3)).add(aLit.mul(41))).mul(0.07).add(sin(time.mul(aLit.mul(7).add(4.1))).mul(0.03)).add(0.92);
  // (brighter low in the room, where the fire and the candles are: the pane’s uv y is its metres from the sill)
  const vertical = mix(float(1.35), float(0.7), smoothstep(0.2, 4.5, uv.y));
  // 2.5…5.5 HDR at night; by day, the eye stopped down against it, the lit ones only a trace
  const gain = burn.mul(3).add(2.5);
  const against = float(0.5).div(eye.max(0.5));
  const nightLight = on.mul(state).mul(gain).mul(against);
  const dayTrace = float(1).sub(night).mul(lit).mul(state).mul(0.2).mul(burn.mul(0.6).add(0.7));
  const candle = hue.mul(nightLight.add(dayTrace)).mul(flicker).mul(room).mul(vertical).mul(taper);
  const spill = hue.mul(on).mul(state).mul(flicker).mul(smoothstep(0.0005, 0.002, aLit)).mul(0.5);
  return { state, on, candle, spill };
}
