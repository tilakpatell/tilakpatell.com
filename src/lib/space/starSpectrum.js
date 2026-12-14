// Astra photometry.js uses a partially adapted three-band Planck spectrum.
// Generated hosts carry a class, so use its representative temperature.
// Lookup is shared by orbit, reflected light and daylight in the atmosphere.
import { luma } from '../colour.js';

const temperatures = { O: 35000, B: 16000, A: 8500, F: 6600, G: 5772, K: 4500, M: 3200 };
const bands = [610, 550, 460].map(nm => 1.438777e7 / nm);
const spectra = new Map(Object.entries(temperatures).map(([type, kelvin]) => {
  const rgb = bands.map(b => (Math.expm1(b / temperatures.G) / Math.expm1(b / kelvin)) ** .52);
  const y = luma(rgb);
  return [type, Object.freeze(rgb.map(c => c / y))];
}));

// Compact stars and unclassified sources keep the colour of their own material.
export const starSpectrum = type => spectra.get(type) ?? null;
