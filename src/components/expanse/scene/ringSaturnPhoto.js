// Saturn's ring drawn as the photoreal ring (behind `?rings=photo`): its
// measured strips (scripts/ring-maps.mjs, loaded by solarDraw.js) read back
// to pixels once, made into the photo ring's profile (lib/space/ringSaturn.js)
// and drawn by ringPhoto.js with Saturn's own hue, lit by the same sums as
// every ring. solarRings.js lays it in its ring's place and keeps its own
// shadow on the planet (lib/three/ringShadow.js), so this one lays none.
//
// stripRow(image, channels) → Uint8Array: the first row of a loaded strip,
//   `channels` bytes a pixel (4 or 3)
// createSaturnPhoto({ inner, outer, radius, colour, light }) → ringPhoto.js's
//   ring, or null where the strips can't be read (no document: a test, a worker)

import { saturnProfile } from '../../../lib/space/ringSaturn';
import { createRingPhoto } from './ringPhoto';

export function stripRow(image, channels) {
  if (typeof document === 'undefined' || !image?.width) return null;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = 1;
  const g = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
  if (!g) return null;
  g.drawImage(image, 0, 0, image.width, 1, 0, 0, image.width, 1);
  const rgba = g.getImageData(0, 0, image.width, 1).data;
  if (channels === 4) return new Uint8Array(rgba);
  const out = new Uint8Array(image.width * channels);
  for (let i = 0; i < image.width; i++) for (let c = 0; c < channels; c++) out[i * channels + c] = rgba[i * 4 + c];
  return out;
}

export function createSaturnPhoto({ inner, outer, radius, colour, light }) {
  const c = stripRow(colour?.image, 4);
  const l = stripRow(light?.image, 3);
  if (!c || !l) return null;
  const width = Math.min(colour.image.width, light.image.width);
  // (the strips' widths are a power of two, as the ring's mips want)
  const profile = saturnProfile({ colour: c.subarray(0, width * 4), light: l.subarray(0, width * 3), width });
  // (no grains yet: their sizes are a generated ring's, by the ship; Saturn's are left to a later round)
  return createRingPhoto({ inner, outer, radius, profile, shadow: false, grains: false });
}
