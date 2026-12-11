// How each good looks and reads in the Cargo and Market tabs: an icon's
// shape and a colour of its own, its family's name, and a lot's story (where
// it was got, how far out, and for a rare its grade). The icons themselves
// are menu/GoodIcon.jsx's, drawn from the shape named here. Pure data and
// words: no React, no DOM.
//
// SHAPES (the icon shapes there are); FAMILY_LOOK: { [family]: { name, colour } }
// lookOf(good) → { shape, colour, family, familyName, grade } (grade: 'Pure'
//   for a pure rare, 'Rare', 'Contraband' or null)
// storyOf(lot, { areaName }) → a short line: where a lot came from, or null
//   (areaName(sector) → the area's name there; areas.js's areaOf by default)

import { areaOf, distanceOf } from './areas';
import { GOODS } from './goods';

export const SHAPES = Object.freeze(['ore', 'crystal', 'drop', 'cloud', 'leaf', 'gear', 'chip', 'bar', 'cell', 'cross', 'crate', 'gem', 'shell', 'disc', 'scroll', 'flame', 'swirl', 'patch', 'vial', 'jug', 'stick']);

export const FAMILY_LOOK = Object.freeze({
  raw: { name: 'Raw', colour: '#b48a5a' },
  salvage: { name: 'Salvage', colour: '#8c96a4' },
  trade: { name: 'Trade goods', colour: '#6aa6d8' },
  refined: { name: 'Refined', colour: '#d8b04a' },
  made: { name: 'Made', colour: '#5ec79a' },
  specialty: { name: 'Specialty', colour: '#c47ad8' },
  rare: { name: 'Rare', colour: '#f06a8a' },
});

// [shape, colour] a good
const LOOK = {
  iron: ['ore', '#a0705a'],
  titanium: ['ore', '#b8c4cc'],
  ice: ['drop', '#9fe0ff'],
  gas: ['cloud', '#9ad0b0'],
  organics: ['leaf', '#6fbf5a'],
  scrap: ['gear', '#8a8a86'],
  components: ['gear', '#c8a060'],
  datacores: ['chip', '#5ad0e8'],
  food: ['leaf', '#e8b25a'],
  medicine: ['cross', '#f07a7a'],
  machinery: ['gear', '#7c9cc0'],
  electronics: ['chip', '#6ae0a0'],
  luxuries: ['gem', '#e8c0ff'],
  munitions: ['shell', '#d8a040'],
  alloys: ['bar', '#d8c08a'],
  fuelcells: ['cell', '#7af0c8'],
  patches: ['patch', '#5ec79a'],
  plating: ['bar', '#9fd6c0'],
  coils: ['cell', '#ffd27a'],
  boards: ['chip', '#7ad0ff'],
  cells: ['cell', '#7ad8ff'],
  ammo: ['shell', '#ffb870'],
  vibranium: ['ore', '#9a8ae8'],
  energon: ['cell', '#6ad8ff'],
  mithril: ['bar', '#dfe8f0'],
  herbs: ['leaf', '#8ad870'],
  paper: ['scroll', '#f2efe2'],
  rum: ['drop', '#c8783a'],
  pollos: ['crate', '#f0c24a'],
  vinyl: ['disc', '#2a2a32'],
  rigs: ['crate', '#e05a5a'],
  arcade: ['chip', '#ff7ad0'],
  imperialscrap: ['gear', '#9aa4b0'],
  spice: ['flame', '#f0a040'],
  kyber: ['crystal', '#7ac8ff'],
  bacta: ['cross', '#5ae0d0'],
  tibanna: ['cloud', '#d0c0ff'],
  portalfluid: ['swirl', '#7af07a'],
  plumbus: ['crate', '#f0a0c0'],
  kalaxian: ['crystal', '#c07af0'],
  megaseeds: ['leaf', '#c8e05a'],
  cometwater: ['drop', '#c8f0ff'],
  stellargas: ['cloud', '#ffb27a'],
  plasma: ['flame', '#ff7a5a'],
  contraband: ['crate', '#e04a4a'],
  // (the green rock of S3E2; fleeb juice and the time crystal have no colour on screen to go by: ours)
  isotope322: ['gem', '#5ef06a'],
  fleebjuice: ['drop', '#d8ec7a'],
  timecrystals: ['crystal', '#f5c542'],
  // (refined coaxium blue, as Solo's vials are before it goes red; beskar's dull silver; bantha milk's blue)
  coaxium: ['vial', '#3f8cff'],
  beskar: ['bar', '#aab2bc'],
  bluemilk: ['jug', '#8fc8ff'],
  deathsticks: ['stick', '#ff6a5a'],
  exotic: ['swirl', '#ff5ae0'],
  voidcrystal: ['crystal', '#8a7aff'],
  relics: ['scroll', '#e8c060'],
  silk: ['swirl', '#ffc0e8'],
};

const gradeOf = (g) => (g.pure ? 'Pure' : g.rare ? 'Rare' : g.contraband ? 'Contraband' : null);

export function lookOf(id) {
  const g = GOODS[id];
  if (!g) return null;
  const base = g.pure ? id.replace(/-pure$/, '') : id;
  const [shape, colour] = LOOK[base] ?? ['crate', FAMILY_LOOK[g.family].colour];
  return { shape, colour, family: g.family, familyName: FAMILY_LOOK[g.family].name, grade: gradeOf(g) };
}

const POCKETS = { starwars: 'the Star Wars galaxy', curve: 'the Curve' };
// (how each family came aboard: a rare found, a raw mined, the rest got)
const VERB = { rare: 'Found', made: 'Made', refined: 'Refined', raw: 'Mined', salvage: 'Salvaged' };

export function storyOf(lot, { areaName = (s) => areaOf(s).name } = {}) {
  const g = GOODS[lot?.good];
  if (!g || !lot.from) return null;
  const verb = VERB[g.family] ?? 'Got';
  if (lot.from.pocket) return `${verb} in ${POCKETS[lot.from.pocket] ?? 'another universe'}`;
  const d = distanceOf(lot.from.sector);
  if (d === 0) return `${verb} at the Core`;
  const name = areaName(lot.from.sector);
  return `${verb} ${d} sector${d === 1 ? '' : 's'} out${name ? `, in ${name}` : ''}`;
}
