// A generated planet's arrival, in its own colours (./plan.js says where everything is; this, what it
// looks like): the cloud it comes out of is the deck the ship dove through on the map (the page came
// in under it); the dust it throws up is its ground's paint where it strikes, a little paler, and the
// furrow it ploughs is that paint darkened (churned snow, not brown earth, on a snow world); the
// spray off a skim is its water's; the smoke is a burnt dark lifted toward grey, a little of its
// sky in it. Its weather and its
// sky are the flight's own, already round the camera (../weather.js, ../skyLook.js), so the arrival
// falls through them and draws none of its own.
// Pure.
//
//   lookOf(spec, { cover, ground }) → { cloud, dust, furrow, smoke, spray }: '#rrggbb' each
//     cover: the deck's colour, the page's state's (else the sky's clouds, else its high sky)
//     ground: [r, g, b, a] bytes and a pull (lib/land/flight/biomeTint.js's paintAt), or none: the
//       palette's low

import { skyOf } from '../skyLook.js';

const HEX = /^#[0-9a-f]{6}$/i;
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (c) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const colour = (...hexes) => hexes.find((h) => typeof h === 'string' && HEX.test(h)) ?? null;

export const DUST_PALE = 0.25; // of the way to white: dust thrown up is paler than the ground it was
export const FURROW_DARK = 0.3; // of the way to black: the ground turned over, its shade under it
export const SMOKE = '#2e2925';
export const SMOKE_GREY = '#9a9894'; // (what a column of smoke reads as from a way off: grey, not a hole in the ground)

export function lookOf(spec, { cover = null, ground = null } = {}) {
  const palette = spec?.palette ?? {};
  const cloud = colour(cover, skyOf(spec)?.clouds?.colour, palette.skyHigh, palette.high) ?? '#ffffff';
  const painted = Array.isArray(ground) && ground.length >= 4 && ground[3] > 0 ? ground.slice(0, 3) : null;
  const low = colour(palette.low, palette.rock) ?? '#8a7a66';
  const dust = hexOf(mix(painted ?? rgbOf(low), [255, 255, 255], DUST_PALE));
  const furrow = hexOf(mix(painted ?? rgbOf(low), [0, 0, 0], FURROW_DARK));
  const sky = colour(palette.skyLow, palette.skyHigh);
  // (a burnt dark lifted toward grey, a little of the sky in it: on pale sand a black smoke read as
  // a hole in the ground)
  const grey = mix(rgbOf(SMOKE), rgbOf(SMOKE_GREY), 0.55);
  const smoke = hexOf(sky ? mix(grey, rgbOf(sky), 0.2) : grey);
  const spray = colour(spec?.water?.colour) ? hexOf(mix(rgbOf(spec.water.colour), [255, 255, 255], 0.6)) : '#e4ecef';
  return { cloud, dust, furrow, smoke, spray };
}
