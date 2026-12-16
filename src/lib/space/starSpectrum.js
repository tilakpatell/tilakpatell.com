// The colour of a generated star's light, by its class: a black body at the class's temperature through the
// CIE 1931 observer, as a camera white-balanced to the Sun records it (lib/light/realStar.js's starColour),
// at a luminance of 1, so brightness stays the caller's. The Sun's G is white; an M dwarf's light is the
// orange of a tungsten lamp on daylight film, an O star's pale blue. Shared by the map's key
// (universe/lighting.js), a generated system's planets (expanse/scene/near.js) and the flown sky's daylight
// (expanse/flight/skyLook.js); the disc a class is drawn with (expanse/gen/tables.js) is the same colour.
// (Till 2026-12-16 a three-band Planck curve taken to the power 0.52, "partially adapted": half as coloured
// as real life, an M dwarf lighting a ship pale cream; universe/starCases.js measured it.)
import { CLASS_KELVIN, starColour } from '../light/realStar.js';

const spectra = new Map(Object.entries(CLASS_KELVIN).map(([type, kelvin]) => [type, Object.freeze(type === 'G' ? [1, 1, 1] : starColour(kelvin))]));

// Compact stars and unclassified sources keep the colour of their own material.
export const starSpectrum = (type) => spectra.get(type) ?? null;

// The colour a star is drawn in, as CSS hex: its light's (above) with the brightest channel at 1, so the disc
// and what it lights are one colour; a star with no class keeps its own `color` (a white dwarf, a neutron star,
// a hand-made star). The generator's table keeps its colours (its sectors are frozen by them); what is drawn reads
// this.
const enc = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const hexOf = (rgb) => {
  const m = Math.max(...rgb);
  return `#${rgb.map((v) => Math.round(enc(v / m) * 255).toString(16).padStart(2, '0')).join('')}`;
};
const discs = new Map([...spectra].map(([type, rgb]) => [type, hexOf(rgb)]));
export const starHex = (star) => discs.get(star?.class) ?? star?.color ?? null;
