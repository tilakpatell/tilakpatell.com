// Canonical universal planet preset table, astrophysical orbital-zone classifier,
// and deterministic custom-planet / galaxy-look / exoplanet mapper.
// Pure JS (no GPU required, runs in Node & workers) so orbit shaders, flight
// terrain, and the lighting/IBL standard (bondAlbedo, planetShineColor) share
// one deterministic physical contract.

import { mulberry32 } from '../space/asteroidField.js';

export const ARCHETYPES = Object.freeze({
  terrestrial: Object.freeze({
    id: 'terrestrial',
    bondAlbedo: 0.30,
    roughness: 0.78,
    metalness: 0.0,
    palette: ['#0a254d', '#1c809e', '#234c24', '#6d8a3f', '#c7a46b', '#5d564c', '#eef3f7', '#d8c598'],
    params: {
      oceanLevel: 0.02, mountainRelief: 0.85, cloudCover: 0.42, iceCaps: 0.16,
      cityDensity: 0.55, lavaActivity: 0.0, bandTurbulence: 0.0, craterDensity: 0.0,
      crimsonFissures: 0.0, stormIntensity: 0.25, desertBelt: 0.58, continentScale: 2.1,
    },
    atmo: { enabled: true, color: '#6eaeff', sunset: '#ff8a4c', top: 1.055, falloff: 4.2, density: 2.1, glow: 0.85, ozone: 1.0, fill: 0.16 },
    clouds: { cover: 0.42, sharpness: 1.85, scale: 2.8, drift: 0.0045, color: '#f6f8fc', shadowOffset: 0.014, shadowStrength: 0.68, storm: 0.25, lightning: 0.0 },
    moonPreset: 'lunar',
  }),
  desert: Object.freeze({
    id: 'desert',
    bondAlbedo: 0.34,
    roughness: 0.88,
    metalness: 0.0,
    palette: ['#d8b684', '#b88450', '#8b512f', '#3d2215', '#efe8d8', '#ead3ab', '#6f3e24', '#c99b66'],
    params: {
      oceanLevel: -1.0, mountainRelief: 1.05, cloudCover: 0.04, iceCaps: 0.0,
      cityDensity: 0.0, lavaActivity: 0.0, bandTurbulence: 0.0, craterDensity: 0.18,
      crimsonFissures: 0.0, stormIntensity: 0.1, desertBelt: 1.0, continentScale: 2.3,
    },
    atmo: { enabled: true, color: '#d8c8b0', sunset: '#ff7d3b', top: 1.030, falloff: 5.6, density: 0.90, glow: 0.56, ozone: 0.45, fill: 0.08 },
    clouds: { cover: 0.04, sharpness: 1.2, scale: 2.6, drift: 0.003, color: '#f0dfc4', shadowOffset: 0.012, shadowStrength: 0.45, storm: 0.0, lightning: 0.0 },
    moonPreset: 'regolith',
  }),
  gas_giant: Object.freeze({
    id: 'gas_giant',
    bondAlbedo: 0.42,
    roughness: 0.92,
    metalness: 0.0,
    palette: ['#f0dfc0', '#d8b482', '#b87f4d', '#8e5a34', '#e5cca0', '#f7ecd8', '#7a8a9c', '#c99662'],
    params: {
      oceanLevel: -1.0, mountainRelief: 0.15, cloudCover: 0.0, iceCaps: 0.0,
      cityDensity: 0.0, lavaActivity: 0.0, bandTurbulence: 0.62, craterDensity: 0.0,
      crimsonFissures: 0.0, stormIntensity: 0.55, desertBelt: 0.0, continentScale: 8.5,
    },
    atmo: { enabled: true, color: '#a8c6e8', sunset: '#f5b076', top: 1.028, falloff: 5.2, density: 1.65, glow: 0.6, ozone: 0.35, fill: 0.14 },
    clouds: { cover: 0.0, sharpness: 1.4, scale: 3.0, drift: 0.002, color: '#f7efe2', shadowOffset: 0.01, shadowStrength: 0.25, storm: 0.0, lightning: 0.0 },
    moonPreset: 'icy',
  }),
  ice: Object.freeze({
    id: 'ice',
    bondAlbedo: 0.62,
    roughness: 0.42,
    metalness: 0.0,
    palette: ['#edf3fa', '#b4d0ee', '#485464', '#26588c', '#d5e4f5', '#6e7b8c', '#9ec2e6', '#8c141c'],
    params: {
      oceanLevel: -1.0, mountainRelief: 0.78, cloudCover: 0.3, iceCaps: 1.0,
      cityDensity: 0.0, lavaActivity: 0.0, bandTurbulence: 0.0, craterDensity: 0.12,
      crimsonFissures: 0.0, stormIntensity: 0.3, desertBelt: 0.0, continentScale: 2.5,
    },
    atmo: { enabled: true, color: '#9cc8ff', sunset: '#d9a4c8', top: 1.055, falloff: 4.1, density: 1.85, glow: 0.65, ozone: 0.8, fill: 0.14 },
    clouds: { cover: 0.3, sharpness: 1.65, scale: 3.4, drift: 0.005, color: '#f2f7ff', shadowOffset: 0.012, shadowStrength: 0.55, storm: 0.2, lightning: 0.0 },
    moonPreset: 'icy',
  }),
  volcanic: Object.freeze({
    id: 'volcanic',
    bondAlbedo: 0.06,
    roughness: 0.74,
    metalness: 0.08,
    palette: ['#120f10', '#2d2624', '#4d0600', '#ff2a00', '#ff9e08', '#fff3b8', '#6e4e2a', '#1b1615'],
    params: {
      oceanLevel: -1.0, mountainRelief: 1.15, cloudCover: 0.22, iceCaps: 0.0,
      cityDensity: 0.0, lavaActivity: 1.0, bandTurbulence: 0.0, craterDensity: 0.2,
      crimsonFissures: 0.0, stormIntensity: 0.35, desertBelt: 0.0, continentScale: 2.6,
    },
    atmo: { enabled: true, color: '#c4401c', sunset: '#ff5218', top: 1.048, falloff: 4.0, density: 1.55, glow: 0.9, ozone: 0.0, fill: 0.1 },
    clouds: { cover: 0.22, sharpness: 1.05, scale: 2.9, drift: 0.0035, color: '#3b2b26', shadowOffset: 0.013, shadowStrength: 0.55, storm: 0.3, lightning: 0.2 },
    moonPreset: 'volcanic',
  }),
  ecumenopolis: Object.freeze({
    id: 'ecumenopolis',
    bondAlbedo: 0.14,
    roughness: 0.48,
    metalness: 0.34,
    palette: ['#6d727c', '#7a6652', '#26282f', '#c8c3b6', '#ff9d3b', '#ffe8b8', '#52d4ff', '#4b4d56'],
    params: {
      oceanLevel: -1.0, mountainRelief: 0.65, cloudCover: 0.15, iceCaps: 0.0,
      cityDensity: 1.0, lavaActivity: 0.0, bandTurbulence: 0.0, craterDensity: 0.0,
      crimsonFissures: 0.0, stormIntensity: 0.05, desertBelt: 0.0, continentScale: 3.0,
    },
    atmo: { enabled: true, color: '#9eb6e0', sunset: '#ff9658', top: 1.052, falloff: 4.0, density: 2.0, glow: 0.78, ozone: 0.5, fill: 0.14 },
    clouds: { cover: 0.15, sharpness: 1.1, scale: 3.1, drift: 0.004, color: '#d9dde6', shadowOffset: 0.012, shadowStrength: 0.5, storm: 0.0, lightning: 0.0 },
    moonPreset: 'mare',
  }),
  ocean_storm: Object.freeze({
    id: 'ocean_storm',
    bondAlbedo: 0.38,
    roughness: 0.16,
    metalness: 0.0,
    palette: ['#0c2235', '#1d445c', '#2b5a6e', '#3a4a54', '#506472', '#c8d6e2', '#e8f1f8', '#78c8ff'],
    params: {
      oceanLevel: 0.85, mountainRelief: 0.25, cloudCover: 0.68, iceCaps: 0.02,
      cityDensity: 0.08, lavaActivity: 0.0, bandTurbulence: 0.0, craterDensity: 0.0,
      crimsonFissures: 0.0, stormIntensity: 0.95, desertBelt: 0.0, continentScale: 2.2,
    },
    atmo: { enabled: true, color: '#7ea2c2', sunset: '#d48b6a', top: 1.06, falloff: 3.9, density: 2.4, glow: 0.82, ozone: 0.65, fill: 0.15 },
    clouds: { cover: 0.68, sharpness: 1.35, scale: 2.5, drift: 0.007, color: '#b4c2cf', shadowOffset: 0.015, shadowStrength: 0.72, storm: 0.95, lightning: 0.85 },
    moonPreset: 'icy',
  }),
  barren: Object.freeze({
    id: 'barren',
    bondAlbedo: 0.12,
    roughness: 0.92,
    metalness: 0.0,
    palette: ['#9a9690', '#504e4c', '#ccc7be', '#363330', '#7e7972', '#b8b2a8', '#42403e', '#d6d0c6'],
    params: {
      oceanLevel: -1.0, mountainRelief: 0.95, cloudCover: 0.0, iceCaps: 0.0,
      cityDensity: 0.0, lavaActivity: 0.0, bandTurbulence: 0.0, craterDensity: 0.92,
      crimsonFissures: 0.0, stormIntensity: 0.0, desertBelt: 0.0, continentScale: 2.0,
    },
    atmo: { enabled: false, color: '#000000', sunset: '#000000', top: 1.02, falloff: 5.0, density: 0.0, glow: 0.0, ozone: 0.0, fill: 0.0 },
    clouds: { cover: 0.0, sharpness: 1.0, scale: 3.0, drift: 0.0, color: '#ffffff', shadowOffset: 0.01, shadowStrength: 0.0, storm: 0.0, lightning: 0.0 },
    moonPreset: 'lunar',
  }),
});

export const ARCHETYPE_IDS = Object.freeze(Object.keys(ARCHETYPES));

export const ARCHETYPE_ALIASES = Object.freeze({
  terrestrial: 'terrestrial', earth: 'terrestrial', earthlike: 'terrestrial', ocean: 'terrestrial',
  forest: 'terrestrial', jungle: 'terrestrial', garden: 'terrestrial', lush: 'terrestrial',
  temperate: 'terrestrial', swamp: 'terrestrial', archipelago: 'terrestrial',
  desert: 'desert', arid: 'desert', canyon: 'desert', sand: 'desert', dune: 'desert', mars: 'desert',
  gas: 'gas_giant', gas_giant: 'gas_giant', giant: 'gas_giant', ice_giant: 'gas_giant',
  ringed: 'gas_giant', jovian: 'gas_giant', saturnian: 'gas_giant',
  ice: 'ice', frozen: 'ice', salt: 'ice', snow: 'ice', tundra: 'ice', glacier: 'ice',
  volcanic: 'volcanic', lava: 'volcanic', magma: 'volcanic', hell: 'volcanic',
  ecumenopolis: 'ecumenopolis', city: 'ecumenopolis', urban: 'ecumenopolis', megacity: 'ecumenopolis',
  ocean_storm: 'ocean_storm', storm: 'ocean_storm', tempest: 'ocean_storm', waterworld: 'ocean_storm',
  barren: 'barren', rocky: 'barren', rock: 'barren', moon: 'barren', airless: 'barren',
  asteroid: 'barren', dwarf: 'barren',
});

export const STELLAR_SPECTRA = Object.freeze({
  O: Object.freeze({ kelvin: 34000, luminosity: 40000, color: [0.62, 0.76, 1.0] }),
  B: Object.freeze({ kelvin: 18000, luminosity: 800, color: [0.74, 0.84, 1.0] }),
  A: Object.freeze({ kelvin: 8800, luminosity: 20, color: [0.90, 0.94, 1.0] }),
  F: Object.freeze({ kelvin: 6600, luminosity: 3.2, color: [1.0, 0.98, 0.94] }),
  G: Object.freeze({ kelvin: 5772, luminosity: 1.0, color: [1.0, 0.96, 0.89] }),
  K: Object.freeze({ kelvin: 4500, luminosity: 0.32, color: [1.0, 0.84, 0.64] }),
  M: Object.freeze({ kelvin: 3200, luminosity: 0.04, color: [1.0, 0.66, 0.42] }),
  'white dwarf': Object.freeze({ kelvin: 12000, luminosity: 0.004, color: [0.86, 0.93, 1.0] }),
  neutron: Object.freeze({ kelvin: 28000, luminosity: 0.0005, color: [0.72, 0.88, 1.0] }),
});

const SATURN_RING = Object.freeze({
  preset: 'saturn', inner: 1.28, outer: 2.34, density: 1.0,
  tintInner: [0.62, 0.54, 0.44], tintOuter: [0.88, 0.83, 0.74],
  tilt: [0.42, 0.14], cassiniGap: [0.64, 0.715], enckeGap: [0.885, 0.90],
});
const ICY_RING = Object.freeze({
  preset: 'icy', inner: 1.42, outer: 2.22, density: 0.72,
  tintInner: [0.72, 0.84, 0.96], tintOuter: [0.92, 0.96, 1.0],
  tilt: [0.36, -0.22], cassiniGap: [0.58, 0.65], enckeGap: [0.86, 0.875],
});
const DUST_RING = Object.freeze({
  preset: 'dust', inner: 1.32, outer: 2.15, density: 0.55,
  tintInner: [0.68, 0.50, 0.38], tintOuter: [0.52, 0.40, 0.32],
  tilt: [0.24, 0.1], cassiniGap: [0.52, 0.58], enckeGap: null,
});

export const NAMED_PLANET_PRESETS = Object.freeze({
  // Terrestrial / Living worlds
  earth: { archetype: 'terrestrial', params: { oceanLevel: 0.08, cloudCover: 0.46, iceCaps: 0.18, cityDensity: 0.72, desertBelt: 0.65 } },
  naboo: { archetype: 'terrestrial', palette: ['#0c2f62', '#1f8ea8', '#2a6128', '#6e9e3e', '#bfa772', '#645c50', '#f4f6f8', '#d2c08e'], params: { oceanLevel: 0.0, cloudCover: 0.36, iceCaps: 0.12, cityDensity: 0.38, desertBelt: 0.25 } },
  alderaan: { archetype: 'terrestrial', palette: ['#0b2d5c', '#207ea4', '#275832', '#5f8b46', '#a89c78', '#5e6268', '#f5f8fc', '#d0c49a'], params: { oceanLevel: 0.04, mountainRelief: 1.15, cloudCover: 0.4, iceCaps: 0.22, cityDensity: 0.45, desertBelt: 0.18 } },
  endor: { archetype: 'terrestrial', palette: ['#0e2b40', '#235e66', '#1e421c', '#4d662e', '#6d6b44', '#564e42', '#eef2f4', '#8e825e'], params: { oceanLevel: -0.22, mountainRelief: 0.55, cloudCover: 0.34, iceCaps: 0.06, cityDensity: 0.0, desertBelt: 0.05 } },
  scarif: { archetype: 'terrestrial', palette: ['#073168', '#1ecbc2', '#207a2c', '#4eb442', '#d2c48c', '#626852', '#ffffff', '#f4ecd0'], params: { oceanLevel: 0.36, mountainRelief: 0.4, cloudCover: 0.28, iceCaps: 0.0, cityDensity: 0.12, desertBelt: 0.0 } },
  chandrila: { archetype: 'terrestrial', palette: ['#0c3050', '#226c78', '#244e24', '#5b7a36', '#9d8a5a', '#5a564c', '#eef0f2', '#b8a878'], params: { oceanLevel: -0.08, cloudCover: 0.35, iceCaps: 0.08, cityDensity: 0.1, desertBelt: 0.12 } },
  yavin4: { archetype: 'terrestrial', palette: ['#0a2f42', '#1a6260', '#1d5220', '#346e2a', '#6d7042', '#4c563e', '#e0e8e0', '#74744c'], params: { oceanLevel: -0.14, cloudCover: 0.46, iceCaps: 0.0, cityDensity: 0.02, desertBelt: 0.0 } },
  kashyyyk: { archetype: 'terrestrial', palette: ['#09264a', '#1b6280', '#1c421a', '#3d602c', '#6f6a44', '#48483e', '#e8eef0', '#9e9266'], params: { oceanLevel: 0.02, cloudCover: 0.34, iceCaps: 0.04, cityDensity: 0.06, desertBelt: 0.0 } },
  dagobah: { archetype: 'terrestrial', palette: ['#141d19', '#253224', '#182414', '#2e3824', '#383628', '#363228', '#9ea296', '#3c3828'], params: { oceanLevel: -0.12, cloudCover: 0.62, iceCaps: 0.0, cityDensity: 0.0, desertBelt: 0.0 }, clouds: { color: '#7c8672', cover: 0.62, sharpness: 0.85 }, atmo: { color: '#86967c', sunset: '#c08e5c', density: 2.5 } },
  lothal: { archetype: 'terrestrial', palette: ['#163e5c', '#327282', '#4b6b32', '#9ea854', '#c0a462', '#827a6a', '#eef0ee', '#c2b688'], params: { oceanLevel: -0.24, cloudCover: 0.3, iceCaps: 0.04, cityDensity: 0.14, desertBelt: 0.4 } },
  sorgan: { archetype: 'terrestrial', palette: ['#123242', '#285f60', '#234828', '#507038', '#686a44', '#524e42', '#e8ece8', '#787256'], params: { oceanLevel: -0.1, cloudCover: 0.42, iceCaps: 0.02, cityDensity: 0.02, desertBelt: 0.0 } },
  felucia: { archetype: 'terrestrial', palette: ['#153232', '#286050', '#3f6e26', '#829c34', '#9e8a48', '#726244', '#e8ecd8', '#b6a65e'], params: { oceanLevel: -0.28, cloudCover: 0.38, iceCaps: 0.0, cityDensity: 0.0, desertBelt: 0.0 } },
  pillio: { archetype: 'terrestrial', palette: ['#09325e', '#248fac', '#32703c', '#72a058', '#bfa872', '#626258', '#f4f8fa', '#e6dab6'], params: { oceanLevel: 0.42, cloudCover: 0.38, iceCaps: 0.06, cityDensity: 0.0 } },
  vardos: { archetype: 'terrestrial', palette: ['#142c3e', '#325f6e', '#32503c', '#728262', '#8a826c', '#62625e', '#eef0f0', '#a6a696'], params: { oceanLevel: 0.1, cloudCover: 0.34, iceCaps: 0.1, cityDensity: 0.28 } },
  dantooine: { archetype: 'terrestrial', palette: ['#143850', '#326878', '#36602c', '#92a456', '#b8a268', '#726a5a', '#f0f2ee', '#b2a87c'], params: { oceanLevel: -0.28, cloudCover: 0.3, iceCaps: 0.05, cityDensity: 0.06 } },
  ordmantell: { archetype: 'terrestrial', palette: ['#0c2848', '#246482', '#325632', '#72824c', '#9e8860', '#826e58', '#eef0f2', '#c2b28e'], params: { oceanLevel: 0.22, cloudCover: 0.3, iceCaps: 0.05, cityDensity: 0.18 } },
  catoneimoidia: { archetype: 'terrestrial', palette: ['#0e2c3c', '#245460', '#264a2e', '#567248', '#7a7262', '#72665c', '#e8ecee', '#88806e'], params: { oceanLevel: -0.05, mountainRelief: 1.1, cloudCover: 0.48, iceCaps: 0.04, cityDensity: 0.22 } },
  malastare: { archetype: 'terrestrial', palette: ['#162838', '#325050', '#263a22', '#626c3c', '#7a6c50', '#665e54', '#e8e8e4', '#887c60'], params: { oceanLevel: -0.18, cloudCover: 0.3, iceCaps: 0.06, cityDensity: 0.1 } },
  lahmu: { archetype: 'terrestrial', palette: ['#102232', '#32505a', '#325032', '#72885c', '#625e56', '#32302e', '#e4e8e8', '#262422'], params: { oceanLevel: 0.18, cloudCover: 0.42, iceCaps: 0.04, cityDensity: 0.0 } },

  // Desert / Arid / Canyon worlds
  tatooine: { archetype: 'desert', palette: ['#d8b886', '#b8834e', '#874f2c', '#3c2114', '#f0e9da', '#ead4ac', '#6d3c22', '#c99862'], params: { mountainRelief: 1.15, cloudCover: 0.03, craterDensity: 0.08 }, atmo: { color: '#78a8e8', sunset: '#ff8a48', top: 1.026, falloff: 6.2, density: 0.95, glow: 0.62, fill: 0.06 } },
  korriban: { archetype: 'desert', palette: ['#dfc292', '#c1905a', '#915c36', '#422616', '#f2ece0', '#efdcb6', '#754626', '#cfa06a'], params: { mountainRelief: 0.85, cloudCover: 0.02, craterDensity: 0.1 } },
  geonosis: { archetype: 'desert', palette: ['#cb683c', '#a24622', '#7a3018', '#36130b', '#dda072', '#de814e', '#622614', '#b8562e'], params: { mountainRelief: 1.2, cloudCover: 0.04, craterDensity: 0.72 }, atmo: { color: '#ff9654', sunset: '#ff6028', density: 1.9 }, ring: DUST_RING },
  jedha: { archetype: 'desert', palette: ['#cbb89c', '#a48e72', '#766454', '#342a22', '#eae4da', '#dacab0', '#5e4e40', '#b8a286'], params: { mountainRelief: 1.05, cloudCover: 0.05, craterDensity: 0.25 }, atmo: { color: '#d4d0c8', sunset: '#ffb890', density: 1.3 } },
  ryloth: { archetype: 'desert', palette: ['#d9a66c', '#b6763e', '#854622', '#3a1b0e', '#eee4d0', '#eac08a', '#683418', '#c68c52'], params: { mountainRelief: 0.9, cloudCover: 0.04, craterDensity: 0.12 } },
  mandalore: { archetype: 'desert', palette: ['#a8a4b2', '#868092', '#585462', '#231f29', '#dfe4f0', '#c4c2d0', '#44404e', '#948ea0'], params: { mountainRelief: 0.75, cloudCover: 0.2, craterDensity: 0.58 }, atmo: { color: '#b4a4d6', sunset: '#d08ab0', density: 1.7 } },
  kessel: { archetype: 'desert', palette: ['#c4b898', '#988a6e', '#584c44', '#2a2420', '#f0ebe2', '#d8d0b8', '#423832', '#ada082'], params: { mountainRelief: 0.9, cloudCover: 0.02, craterDensity: 0.5 }, atmo: { color: '#e0d0a0', sunset: '#ffb060', density: 1.1 } },
  utapau: { archetype: 'desert', palette: ['#bca47a', '#98805c', '#766044', '#2a2016', '#d8ccb0', '#ccb88e', '#5c4a34', '#aa926a'], params: { mountainRelief: 1.0, cloudCover: 0.12, craterDensity: 0.95 } },
  mars: { archetype: 'desert', palette: ['#c86b42', '#9e4726', '#72301a', '#2e120a', '#e8d8cc', '#d88256', '#562212', '#b05834'], params: { mountainRelief: 1.1, cloudCover: 0.03, craterDensity: 0.65, iceCaps: 0.12 }, atmo: { color: '#e89b72', sunset: '#ff784c', density: 1.05 } },

  // Gas & Ice Giants
  bespin: { archetype: 'gas_giant', palette: ['#f4dcc2', '#e8b694', '#d48876', '#a86258', '#f0cab0', '#faf0e6', '#9aa4b4', '#dc9d82'], params: { bandTurbulence: 0.48, continentScale: 7.2, stormIntensity: 0.2 }, atmo: { color: '#ffc8a4', sunset: '#ff8a68', density: 2.1 } },
  yavin: { archetype: 'gas_giant', palette: ['#f4d4a8', '#dc7c42', '#b44424', '#7a2614', '#ea9e62', '#f8e6ca', '#7c4c44', '#cc6232'], params: { bandTurbulence: 0.82, continentScale: 10.0, stormIntensity: 0.72 }, atmo: { color: '#ffb080', sunset: '#ff6e3c', density: 1.9 } },
  'endor-giant': { archetype: 'gas_giant', palette: ['#b2ccc8', '#82aaae', '#58848c', '#365464', '#98bab8', '#d6e6e2', '#4c6e7e', '#6c969c'], params: { bandTurbulence: 0.52, continentScale: 8.5, stormIntensity: 0.3 }, atmo: { color: '#9ac4d0', sunset: '#e0b090', density: 1.85 } },
  saturn: { archetype: 'gas_giant', oblateness: 0.902, cassiniTextures: true, palette: ['#f0dfc0', '#d8b482', '#b87f4d', '#8e5a34', '#e5cca0', '#f7ecd8', '#788a9e', '#c99662'], params: { bandTurbulence: 0.58, continentScale: 9.2, stormIntensity: 0.42 }, ring: SATURN_RING },
  jupiter: { archetype: 'gas_giant', oblateness: 0.935, palette: ['#f4ead8', '#d4a678', '#b45c36', '#723824', '#e4c8a4', '#e05a36', '#6e6a70', '#c48658'], params: { bandTurbulence: 0.92, continentScale: 11.5, stormIntensity: 0.92 } },
  neptune: { archetype: 'gas_giant', palette: ['#68a4ee', '#3c72cc', '#224a9e', '#122864', '#528be0', '#d6ecff', '#1a3880', '#2e5eb6'], params: { bandTurbulence: 0.65, continentScale: 8.0, stormIntensity: 0.55 }, atmo: { color: '#5898ff', sunset: '#78b0ff', density: 2.1 }, ring: { ...ICY_RING, density: 0.25 } },
  uranus: { archetype: 'gas_giant', palette: ['#c8ecee', '#9ed8dc', '#74bcc4', '#4e96a0', '#b2e2e6', '#e8fafa', '#64aeb8', '#88cbd2'], params: { bandTurbulence: 0.28, continentScale: 6.0, stormIntensity: 0.15 }, atmo: { color: '#9ce0e8', sunset: '#b8e8ee', density: 1.8 }, ring: ICY_RING },
  venus: { archetype: 'gas_giant', oblateness: 1.0, palette: ['#e8c87e', '#cfa256', '#a87836', '#7c5222', '#dfc074', '#f4dc9e', '#8e6830', '#be8e44'], params: { bandTurbulence: 0.42, continentScale: 5.5, stormIntensity: 0.25 }, atmo: { color: '#f4d28a', sunset: '#ff9644', density: 2.8 } },
  najedha: { archetype: 'gas_giant', palette: ['#a2b2c2', '#7e90a4', '#6a7a8e', '#5a6a7e', '#c0ccd6', '#dce4ea', '#5c6e82', '#8ea0b2'], params: { bandTurbulence: 0.5, continentScale: 8.0, stormIntensity: 0.4 } },
  koliben: { archetype: 'gas_giant', palette: ['#c2b4a0', '#96846e', '#705e4a', '#4c3e30', '#b0a08a', '#dfd4c4', '#5c544e', '#84725c'], params: { bandTurbulence: 0.6, continentScale: 9.0, stormIntensity: 0.5 } },
  aurelia: { archetype: 'gas_giant', oblateness: 0.902, cassiniTextures: true, palette: ['#f4dfba', '#d8b27c', '#b47c48', '#84502e', '#e8cca0', '#faf0dc', '#74889e', '#c6925c'], params: { bandTurbulence: 0.6, continentScale: 9.5, stormIntensity: 0.45 }, ring: SATURN_RING },
  glacia: { archetype: 'gas_giant', palette: ['#b8e8f2', '#7cc4dc', '#4a92b8', '#285e88', '#98d6e8', '#e6f8fc', '#3876a0', '#60acc8'], params: { bandTurbulence: 0.35, continentScale: 7.0, stormIntensity: 0.3 }, ring: ICY_RING },

  // Ice / Frozen / Salt worlds
  hoth: { archetype: 'ice', params: { mountainRelief: 0.85, cloudCover: 0.32 } },
  ilum: { archetype: 'ice', palette: ['#e6f0fc', '#8cbce8', '#3e4c62', '#1c4c88', '#c6def6', '#5e7088', '#78aee0', '#18447a'], params: { mountainRelief: 0.95, cloudCover: 0.38 } },
  'crimson-salt': { archetype: 'ice', palette: ['#f4f2ee', '#e2ded8', '#524c48', '#8e1018', '#ebe8e2', '#6e6660', '#d2ccc4', '#b81420'], params: { mountainRelief: 0.55, cloudCover: 0.12, crimsonFissures: 1.0 }, atmo: { color: '#d8e0ec', sunset: '#ff9678', density: 1.45 } },
  'rhen-var': { archetype: 'ice', palette: ['#dce2ea', '#9aa6b4', '#444850', '#2c3e54', '#c0c8d2', '#626872', '#8290a0', '#28384c'], params: { mountainRelief: 1.2, cloudCover: 0.44, cityDensity: 0.1 } },
  mygeeto: { archetype: 'ice', palette: ['#e4eef8', '#96c0e8', '#48566a', '#2e6094', '#cce0f4', '#64768c', '#80b2e0', '#2a5686'], params: { mountainRelief: 0.9, cloudCover: 0.4 } },
  europa: { archetype: 'ice', palette: ['#ece8e0', '#d4c6b4', '#7a5a44', '#5c3422', '#e0d8cc', '#8e6e58', '#c4b09a', '#8c3c24'], params: { mountainRelief: 0.35, cloudCover: 0.0, crimsonFissures: 0.85 }, atmo: { enabled: false, density: 0.0 } },

  // Volcanic / Lava worlds
  mustafar: { archetype: 'volcanic', params: { lavaActivity: 1.0, cloudCover: 0.22 } },
  sullust: { archetype: 'volcanic', palette: ['#24201e', '#5a544e', '#4a0c00', '#ff5410', '#ffb020', '#fff0a8', '#9e8a3c', '#342e2a'], params: { lavaActivity: 0.58, cloudCover: 0.3 }, atmo: { color: '#c8b090', sunset: '#ff8a50', density: 1.8 } },
  nevarro: { archetype: 'volcanic', palette: ['#1e1b1a', '#564e4a', '#3e0a00', '#ff5214', '#ffa428', '#ffeeb0', '#6a5844', '#2c2725'], params: { lavaActivity: 0.32, cloudCover: 0.18 }, atmo: { color: '#c09a84', sunset: '#ff8050', density: 1.65 } },
  io: { archetype: 'volcanic', palette: ['#8c7e2c', '#c8b238', '#4e1200', '#ff4400', '#ffb81c', '#fff4b8', '#d8c848', '#4c3e18'], params: { lavaActivity: 0.42, cloudCover: 0.0 }, atmo: { enabled: false, density: 0.0 } },

  // Ecumenopolis / City worlds
  coruscant: { archetype: 'ecumenopolis', params: { cityDensity: 1.0, cloudCover: 0.15 } },
  corellia: { archetype: 'ecumenopolis', palette: ['#5f6a72', '#6e6454', '#20262e', '#b8c0c4', '#ffa440', '#ffe6b4', '#4ec4ff', '#3a464e'], params: { cityDensity: 0.78, cloudCover: 0.28 } },
  alsakan: { archetype: 'ecumenopolis', palette: ['#747a84', '#847462', '#262a32', '#d2cec2', '#ffaa48', '#ffeed0', '#64dcff', '#525660'], params: { cityDensity: 0.92, cloudCover: 0.18 } },
  narshaddaa: { archetype: 'ecumenopolis', palette: ['#50544e', '#625642', '#1c1e1c', '#9ea294', '#ff8c28', '#ffd880', '#48e8b8', '#363834'], params: { cityDensity: 0.95, cloudCover: 0.32 }, atmo: { color: '#9ca88c', sunset: '#ff8c44', density: 2.3 } },
  fondor: { archetype: 'ecumenopolis', palette: ['#787876', '#726250', '#2e2e32', '#b4b0a6', '#ffa644', '#ffe0ae', '#68c8ff', '#4e4c4a'], params: { cityDensity: 0.74, cloudCover: 0.3 } },

  // Ocean Storm worlds
  kamino: { archetype: 'ocean_storm', params: { cloudCover: 0.68, stormIntensity: 0.95 } },
  moncala: { archetype: 'ocean_storm', palette: ['#0a2e52', '#186a88', '#228ca4', '#305468', '#447084', '#c8e4f0', '#eef8fc', '#60e0ff'], params: { cloudCover: 0.44, stormIntensity: 0.48, cityDensity: 0.18 }, atmo: { color: '#6cb8e8', sunset: '#f09c72', density: 2.2 }, clouds: { color: '#e4f0f8', cover: 0.44, lightning: 0.25 } },
  eadu: { archetype: 'ocean_storm', palette: ['#121a22', '#202a34', '#2a3238', '#383c42', '#44484e', '#b4bcc4', '#d8e0e8', '#80a8c8'], params: { oceanLevel: -0.15, cloudCover: 0.72, stormIntensity: 0.9 }, clouds: { color: '#78828c', cover: 0.72, lightning: 0.75 } },

  // Barren / Rocky / Moons
  luna: { archetype: 'barren', moonPreset: 'lunar' },
  moon: { archetype: 'barren', moonPreset: 'lunar' },
  mercury: { archetype: 'barren', moonPreset: 'mare', palette: ['#7a7672', '#403d3a', '#a8a29c', '#2a2826', '#66625e', '#948e88', '#363330', '#b8b2aa'] },
  ghomrassen: { archetype: 'barren', moonPreset: 'regolith', palette: ['#a88b68', '#68523c', '#cfb694', '#3e3022', '#8e7454', '#bfa480', '#4e3c2c', '#dcc4a2'] },
  guermessa: { archetype: 'barren', moonPreset: 'lunar', palette: ['#8e9094', '#4a4c52', '#c0c2c6', '#2e3034', '#727478', '#a8aaae', '#3c3e42', '#d0d2d6'] },
  chenini: { archetype: 'barren', moonPreset: 'icy', palette: ['#d8e2ec', '#98aabe', '#f4f8fc', '#5c7896', '#b8c8d8', '#e6eef6', '#728ca6', '#ffffff'] },
  polismassa: { archetype: 'barren', moonPreset: 'regolith', palette: ['#9c9284', '#5e564c', '#c8beb0', '#3a342e', '#80766a', '#b6aca0', '#4a423a', '#d8cec0'] },
  dathomir: { archetype: 'barren', moonPreset: 'regolith', palette: ['#7e3a32', '#3c1816', '#a85a4e', '#220c0c', '#622a24', '#944a40', '#2e1210', '#be6e60'], atmo: { enabled: true, color: '#b83c34', sunset: '#ff4838', density: 1.5, top: 1.045, falloff: 4.0, glow: 0.65, ozone: 0.0, fill: 0.1 } },
  'moon-grey': { archetype: 'barren', moonPreset: 'lunar' },
  'moon-ice': { archetype: 'barren', moonPreset: 'icy', palette: ['#dfe8f0', '#a0b6c8', '#ffffff', '#6082a4', '#c2d2e0', '#eef4fa', '#7e9ab4', '#ffffff'] },
  'moon-dust': { archetype: 'barren', moonPreset: 'regolith', palette: ['#b89a72', '#7e6244', '#d8c09a', '#4e3e2c', '#9c805c', '#c8ae86', '#624c34', '#e4cea8'] },
  'moon-rust': { archetype: 'barren', moonPreset: 'regolith', palette: ['#9a4a30', '#5e2618', '#c47252', '#3a160e', '#7e3a24', '#b05e42', '#4c1e12', '#d48666'] },
  // Additional charted & flight worlds
  saleucami: { archetype: 'terrestrial', params: { oceanLevel: -0.34, cloudCover: 0.22, desertBelt: 0.45 } },
  wobani: { archetype: 'desert', params: { mountainRelief: 0.55, cloudCover: 0.5 } },
  kafrene: { archetype: 'barren', moonPreset: 'regolith' },
  tython: { archetype: 'terrestrial', params: { oceanLevel: -0.1, mountainRelief: 1.15, cloudCover: 0.34, cityDensity: 0.02 } },
  arvala: { archetype: 'desert', params: { mountainRelief: 0.95, cloudCover: 0.06, craterDensity: 0.22 } },
  trask: { archetype: 'ocean_storm', params: { oceanLevel: 0.55, cloudCover: 0.62, stormIntensity: 0.72 } },
  corvus: { archetype: 'terrestrial', palette: ['#161c20', '#2a3236', '#282c26', '#42423a', '#4c463c', '#3c3a38', '#c8c8c4', '#4e483e'], params: { oceanLevel: -0.18, cloudCover: 0.58 } },
  morak: { archetype: 'terrestrial', params: { oceanLevel: -0.22, cloudCover: 0.4, desertBelt: 0.05 } },
  plazir: { archetype: 'terrestrial', params: { oceanLevel: 0.08, cloudCover: 0.3, cityDensity: 0.42 } },
  seatos: { archetype: 'terrestrial', palette: ['#0c2c4a', '#246c7c', '#6e2824', '#9c3e2c', '#b46e48', '#564c4a', '#eceef0', '#c0a888'], params: { oceanLevel: 0.12, cloudCover: 0.36 } },
  kelvane: { archetype: 'ice', params: { mountainRelief: 1.0, cloudCover: 0.36 } },
  tessarim: { archetype: 'desert', params: { mountainRelief: 1.1, cloudCover: 0.08 } },
  thalmere: { archetype: 'ocean_storm', params: { cloudCover: 0.52, stormIntensity: 0.6 } },
  wanderer: { archetype: 'barren', moonPreset: 'icy', palette: ['#3a4452', '#1c222a', '#6e7e92', '#141a22', '#2c3440', '#586678', '#181e26', '#8494a8'] },
});

const clamp = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export function hexToLinearRgb(hex) {
  if (Array.isArray(hex) && hex.length >= 3) return [clamp(hex[0], 0, 1), clamp(hex[1], 0, 1), clamp(hex[2], 0, 1)];
  if (hex && typeof hex === 'object' && typeof hex.r === 'number') return [clamp(hex.r, 0, 1), clamp(hex.g, 0, 1), clamp(hex.b, 0, 1)];
  const str = String(hex ?? '#808080').trim().replace(/^#/, '');
  const full = str.length === 3 ? str.split('').map((c) => c + c).join('') : str.padEnd(6, '0').slice(0, 6);
  const n = Number.parseInt(full, 16);
  if (!Number.isFinite(n)) return [0.214, 0.214, 0.214];
  return [srgbToLinear(((n >> 16) & 255) / 255), srgbToLinear(((n >> 8) & 255) / 255), srgbToLinear((n & 255) / 255)];
}

export function hashSeedInt(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  const s = String(seed ?? 'astra-planet');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function hashSeedVec(seed) {
  const h = hashSeedInt(seed);
  return [((h & 0x3ff) % 997) + 1.0, (((h >>> 10) & 0x3ff) % 991) + 1.0, (((h >>> 20) & 0x3ff) % 983) + 1.0];
}

export function seedRng(seed) {
  return mulberry32(hashSeedInt(seed));
}

export function normalizeArchetype(name) {
  if (!name) return 'terrestrial';
  const key = String(name).trim().toLowerCase().replace(/[\s-]+/g, '_');
  return ARCHETYPE_ALIASES[key] ?? 'terrestrial';
}

/** Blackbody radiative equilibrium temperature in Kelvin. */
export function equilibriumTemperature({ semiMajorAxisAu = 1.0, starLuminosity = null, starClass = 'G', bondAlbedo = 0.3 } = {}) {
  const spec = STELLAR_SPECTRA[starClass] ?? STELLAR_SPECTRA[String(starClass ?? 'G')[0]?.toUpperCase()] ?? STELLAR_SPECTRA.G;
  const lum = Number.isFinite(starLuminosity) && starLuminosity > 0 ? starLuminosity : spec.luminosity;
  const a = Math.max(0.01, Number.isFinite(semiMajorAxisAu) ? semiMajorAxisAu : 1.0);
  const alb = clamp(bondAlbedo, 0, 0.95);
  return 278.5 * Math.pow(lum * (1 - alb), 0.25) / Math.sqrt(a);
}

/** Astrophysical classification of a procedural exoplanet from orbital & bulk parameters. */
export function classifyExoplanet({
  semiMajorAxisAu = 1.0,
  massEarth = 1.0,
  radiusEarth = 1.0,
  starLuminosity = null,
  starClass = 'G',
  temperatureK = null,
  seed = 1,
  rings = false,
} = {}) {
  const rand = seedRng(seed);
  const mass = Math.max(0.001, Number.isFinite(massEarth) ? massEarth : 1.0);
  const radius = Math.max(0.1, Number.isFinite(radiusEarth) ? radiusEarth : Math.cbrt(mass));
  const teq = Number.isFinite(temperatureK) && temperatureK > 0
    ? temperatureK
    : equilibriumTemperature({ semiMajorAxisAu, starLuminosity, starClass, bondAlbedo: mass > 10 ? 0.42 : 0.3 });

  if (mass >= 12 || radius >= 3.2) {
    const isIceGiant = teq < 170 || (mass < 45 && rand() < 0.55);
    const isHotJupiter = teq > 750;
    const palette = isHotJupiter
      ? ['#6a4236', '#4a2822', '#2c1512', '#180b0a', '#8c5842', '#e8743a', '#321c18', '#5c362a']
      : isIceGiant
        ? (rand() < 0.5 ? NAMED_PLANET_PRESETS.neptune.palette : NAMED_PLANET_PRESETS.uranus.palette)
        : (rand() < 0.5 ? NAMED_PLANET_PRESETS.saturn.palette : NAMED_PLANET_PRESETS.jupiter.palette);
    return {
      archetype: 'gas_giant',
      temperatureK: teq,
      palette,
      params: { bandTurbulence: isIceGiant ? 0.38 + rand() * 0.28 : 0.55 + rand() * 0.38, continentScale: 6.5 + rand() * 5.5, stormIntensity: 0.2 + rand() * 0.7 },
      ring: rings || (rand() < (isIceGiant ? 0.35 : 0.28)) ? (isIceGiant ? ICY_RING : SATURN_RING) : null,
      atmo: isIceGiant ? { color: '#78c4f4', sunset: '#9cd0f8' } : isHotJupiter ? { color: '#d4683c', sunset: '#ff5220' } : undefined,
    };
  }
  if (teq >= 680) {
    return { archetype: 'volcanic', temperatureK: teq, params: { lavaActivity: clamp((teq - 580) / 520, 0.35, 1.0), cloudCover: rand() * 0.28 } };
  }
  if (mass < 0.14 || radius < 0.52) {
    const moonPreset = teq < 175 ? 'icy' : teq > 420 ? 'mare' : rand() < 0.45 ? 'regolith' : 'lunar';
    return { archetype: 'barren', temperatureK: teq, moonPreset, params: { craterDensity: 0.65 + rand() * 0.3 } };
  }
  if (teq >= 325) {
    return { archetype: 'desert', temperatureK: teq, params: { cloudCover: rand() * 0.12, craterDensity: 0.15 + rand() * 0.45, mountainRelief: 0.7 + rand() * 0.5 } };
  }
  if (teq <= 215) {
    return { archetype: 'ice', temperatureK: teq, params: { cloudCover: 0.08 + rand() * 0.34, crimsonFissures: rand() < 0.18 ? 0.8 : 0.0 } };
  }
  const wetRoll = rand();
  if (wetRoll < 0.22) {
    return { archetype: 'ocean_storm', temperatureK: teq, params: { cloudCover: 0.45 + rand() * 0.3, stormIntensity: 0.55 + rand() * 0.4 } };
  }
  if (wetRoll < 0.3) {
    return { archetype: 'desert', temperatureK: teq, params: { cloudCover: 0.08 + rand() * 0.14, iceCaps: 0.06 } };
  }
  return {
    archetype: 'terrestrial',
    temperatureK: teq,
    params: {
      oceanLevel: -0.25 + rand() * 0.65,
      cloudCover: 0.22 + rand() * 0.38,
      iceCaps: clamp((295 - teq) / 140, 0.0, 0.42),
      cityDensity: rand() < 0.28 ? 0.18 + rand() * 0.55 : 0.0,
      desertBelt: 0.15 + rand() * 0.65,
      mountainRelief: 0.6 + rand() * 0.55,
    },
  };
}

/** Convert an existing galaxy/bodies.js LOOKS or lib/space/planetLook row into a universal config override. */
export function fromGalaxyLook(look) {
  if (!look || typeof look !== 'object') return {};
  const fam = look.family;
  const pal = look.pal ?? {};
  const p = look.p ?? {};
  const flags = new Set(look.flags ?? []);
  const archetype = fam === 'lush' && flags.has('STORMS') && (p.sea ?? 0) > 0.4 ? 'ocean_storm' : normalizeArchetype(fam ?? look.type);
  const base = ARCHETYPES[archetype];
  let palette = [...base.palette];
  const params = { ...base.params };
  if (fam === 'lush') {
    palette = [pal.deep ?? palette[0], pal.shallow ?? palette[1], pal.forest ?? palette[2], pal.grass ?? palette[3], pal.beach ?? palette[4], pal.rock ?? palette[5], pal.snow ?? palette[6], pal.beach ?? palette[7]];
    params.oceanLevel = p.sea ?? params.oceanLevel;
    params.mountainRelief = (p.mountains ?? 0.6) * 1.15;
    params.iceCaps = p.caps ?? params.iceCaps;
    params.cityDensity = flags.has('LIGHTS') ? 0.55 : 0.0;
    params.continentScale = p.scale ?? params.continentScale;
    params.stormIntensity = flags.has('STORMS') ? 0.9 : 0.2;
  } else if (fam === 'desert') {
    palette = [pal.sand ?? palette[0], pal.sand2 ?? palette[1], pal.rock ?? palette[2], pal.dark ?? palette[3], pal.salt ?? palette[4], pal.crest ?? palette[5], pal.dark ?? palette[6], pal.sand2 ?? palette[7]];
    params.craterDensity = flags.has('CRATERS') ? (p.craters ?? 0.6) : 0.08;
    params.mountainRelief = 0.65 + (p.mesas ?? 0.6) * 0.55;
  } else if (fam === 'gas') {
    palette = [pal.band1 ?? palette[0], pal.band2 ?? palette[1], pal.band3 ?? palette[2], pal.band4 ?? palette[3], pal.band5 ?? palette[4], pal.storm ?? palette[5], pal.band3 ?? palette[6], pal.band2 ?? palette[7]];
    params.bandTurbulence = p.turb ?? params.bandTurbulence;
    params.continentScale = p.bands ?? params.continentScale;
    params.stormIntensity = clamp((p.stormSize ?? 0.03) * 12, 0.0, 1.0);
  } else if (fam === 'ice') {
    palette = [pal.snow ?? palette[0], pal.ice ?? palette[1], pal.rock ?? palette[2], pal.deep ?? palette[3], pal.snow ?? palette[4], pal.rock ?? palette[5], pal.ice ?? palette[6], pal.deep ?? palette[7]];
    params.mountainRelief = 0.45 + (p.mountains ?? 0.55) * 0.8;
  } else if (fam === 'lava') {
    palette = [pal.crust ?? palette[0], pal.ash ?? palette[1], pal.ember ?? palette[2], pal.lava ?? palette[3], pal.hot ?? palette[4], '#fff4c0', pal.ash ?? palette[6], pal.crust ?? palette[7]];
    params.lavaActivity = clamp(Math.max(p.rivers ?? 0.5, p.lakes ?? 0.3) * (p.glow ?? 1.0), 0.1, 1.2);
  } else if (fam === 'city') {
    palette = [pal.steel ?? palette[0], pal.brown ?? palette[1], pal.dark ?? palette[2], pal.plaza ?? palette[3], pal.warm ?? palette[4], pal.white ?? palette[5], '#52d4ff', pal.dark ?? palette[7]];
    params.cityDensity = clamp((p.lights ?? 1.6) / 2.0, 0.2, 1.2);
  } else if (fam === 'moon') {
    palette = [pal.base ?? palette[0], pal.dark ?? palette[1], pal.bright ?? palette[2], pal.crack ?? palette[3], pal.base ?? palette[4], pal.bright ?? palette[5], pal.dark ?? palette[6], pal.bright ?? palette[7]];
    params.craterDensity = p.craters ?? 0.85;
  }
  const clouds = look.clouds ? { cover: look.clouds.cover ?? 0, sharpness: look.clouds.sharp ?? 1.5, scale: look.clouds.scale ?? 3.0, drift: look.clouds.drift ?? 0.004, color: look.clouds.color ?? '#ffffff' } : { cover: 0 };
  if (look.clouds) params.cloudCover = clouds.cover;
  const atmo = look.atmo ? { enabled: true, color: look.atmo.color ?? '#8ab8ff', sunset: look.atmo.sunset ?? '#ffa070', top: look.atmo.top ?? 1.055, falloff: look.atmo.falloff ?? 3.8, density: look.atmo.density ?? 2.0, glow: look.atmo.glow ?? 0.8 } : { enabled: false, density: 0 };
  const ring = look.skin?.ringsAt ? { ...DUST_RING, inner: look.skin.ringsAt[0], outer: look.skin.ringsAt[1] } : null;
  return { name: look.name, seed: look.seed ?? `${look.name ?? 'world'}:${fam ?? archetype}`, archetype, palette, params, clouds, atmo, ring, moonPreset: (p.cracks ?? 0) > 0.6 ? 'icy' : 'lunar' };
}

/** Weighted linear hemisphere bounce tint for orbital/flight planet-shine & IBL. */
export function computePlanetShineColor(config) {
  const pal = config.paletteLinear;
  const base = [
    (pal[0][0] * 0.35 + pal[1][0] * 0.25 + pal[2][0] * 0.22 + pal[4][0] * 0.18),
    (pal[0][1] * 0.35 + pal[1][1] * 0.25 + pal[2][1] * 0.22 + pal[4][1] * 0.18),
    (pal[0][2] * 0.35 + pal[1][2] * 0.25 + pal[2][2] * 0.22 + pal[4][2] * 0.18),
  ];
  const cloudW = clamp((config.clouds?.cover ?? 0) * 0.55, 0, 0.55);
  const cloudRgb = hexToLinearRgb(config.clouds?.color ?? '#ffffff');
  const atmoRgb = hexToLinearRgb(config.atmo?.color ?? '#8ab8ff');
  const atmoW = config.atmo?.enabled ? clamp((config.atmo.density ?? 1) * 0.08, 0, 0.22) : 0;
  return [0, 1, 2].map((i) => clamp(base[i] * (1 - cloudW - atmoW) + cloudRgb[i] * cloudW + atmoRgb[i] * atmoW, 0, 1));
}

/** Resolve any planet identifier, galaxy LOOKS/planetLook row, exoplanet descriptor, or custom params object. */
export function resolvePlanetConfig(input = 'terrestrial') {
  const raw = typeof input === 'string' ? { id: input } : (input ?? {});
  const idKey = raw.id ? String(raw.id).trim().toLowerCase().replace(/[\s_]+/g, '') : '';
  const idDash = raw.id ? String(raw.id).trim().toLowerCase().replace(/[\s_]+/g, '-') : '';
  const named = NAMED_PLANET_PRESETS[idDash] ?? NAMED_PLANET_PRESETS[idKey] ?? null;
  const fromLook = raw.family || (raw.pal && !raw.customPalette) ? fromGalaxyLook(raw) : null;
  const fromExo = !named && !fromLook && !raw.archetype && (raw.semiMajorAxisAu !== undefined || raw.massEarth !== undefined || raw.temperatureK !== undefined)
    ? classifyExoplanet(raw)
    : null;

  const archetype = normalizeArchetype(raw.archetype ?? named?.archetype ?? fromLook?.archetype ?? fromExo?.archetype ?? raw.type ?? 'terrestrial');
  const base = ARCHETYPES[archetype];
  const seed = raw.seed ?? fromLook?.seed ?? raw.id ?? archetype;

  const palette = [...base.palette];
  const applyPal = (src) => {
    if (!src) return;
    if (Array.isArray(src)) src.forEach((c, i) => { if (i < 8 && c !== undefined) palette[i] = c; });
  };
  applyPal(fromExo?.palette);
  applyPal(fromLook?.palette);
  applyPal(named?.palette);
  applyPal(raw.palette);
  applyPal(raw.customPalette);

  const params = {
    ...base.params,
    ...(fromExo?.params ?? {}),
    ...(fromLook?.params ?? {}),
    ...(named?.params ?? {}),
    ...(raw.params ?? {}),
  };
  if (raw.oceanLevel !== undefined) params.oceanLevel = clamp(Number(raw.oceanLevel), -1, 1);
  if (raw.mountainRelief !== undefined) params.mountainRelief = clamp(Number(raw.mountainRelief), 0, 2.5);
  if (raw.cloudCover !== undefined) params.cloudCover = clamp(Number(raw.cloudCover), 0, 1);
  if (raw.cityDensity !== undefined) params.cityDensity = clamp(Number(raw.cityDensity), 0, 1.5);
  if (raw.lavaActivity !== undefined) params.lavaActivity = clamp(Number(raw.lavaActivity), 0, 1.5);
  if (raw.iceCaps !== undefined) params.iceCaps = clamp(Number(raw.iceCaps), 0, 1);
  if (raw.bandTurbulence !== undefined) params.bandTurbulence = clamp(Number(raw.bandTurbulence), 0, 1.5);
  if (raw.craterDensity !== undefined) params.craterDensity = clamp(Number(raw.craterDensity), 0, 1.5);
  if (raw.crimsonFissures !== undefined) params.crimsonFissures = clamp(Number(raw.crimsonFissures), 0, 1);
  if (raw.stormIntensity !== undefined) params.stormIntensity = clamp(Number(raw.stormIntensity), 0, 1);
  if (raw.desertBelt !== undefined) params.desertBelt = clamp(Number(raw.desertBelt), 0, 1);

  const atmo = {
    ...base.atmo,
    ...(fromExo?.atmo ?? {}),
    ...(fromLook?.atmo ?? {}),
    ...(named?.atmo ?? {}),
    ...(raw.atmo ?? {}),
  };
  if (raw.atmoColor !== undefined) atmo.color = raw.atmoColor;
  if (raw.atmoDensity !== undefined) {
    atmo.density = clamp(Number(raw.atmoDensity), 0, 5);
    atmo.enabled = atmo.density > 0.01;
  }

  const clouds = {
    ...base.clouds,
    ...(fromLook?.clouds ?? {}),
    ...(named?.clouds ?? {}),
    ...(raw.clouds ?? {}),
  };
  if (raw.cloudCover !== undefined) clouds.cover = clamp(Number(raw.cloudCover), 0, 1);
  if (raw.cloudColor !== undefined) clouds.color = raw.cloudColor;
  clouds.storm = clamp(params.stormIntensity, 0, 1);

  let ring = raw.ring === false ? null : (raw.ring ?? named?.ring ?? fromLook?.ring ?? fromExo?.ring ?? null);
  if (ring || raw.ringDensity > 0 || (raw.ringOuter && raw.ringInner && raw.ringOuter > raw.ringInner)) {
    const baseRing = ring ?? SATURN_RING;
    const inner = clamp(Number(raw.ringInner ?? baseRing.inner ?? 1.3), 1.05, 5.0);
    const outer = clamp(Number(raw.ringOuter ?? baseRing.outer ?? 2.3), inner + 0.08, 8.0);
    const density = clamp(Number(raw.ringDensity ?? baseRing.density ?? 0.8), 0, 2.0);
    ring = density > 0.005 ? { ...baseRing, inner, outer, density } : null;
  }

  const paletteLinear = palette.map(hexToLinearRgb);
  const config = {
    id: raw.id ?? fromLook?.name?.toLowerCase() ?? archetype,
    name: raw.name ?? fromLook?.name ?? (raw.id ? String(raw.id) : archetype),
    archetype,
    seed,
    seedInt: hashSeedInt(seed),
    seedVec: hashSeedVec(seed),
    palette,
    paletteLinear,
    params,
    atmo,
    clouds,
    ring,
    moonPreset: raw.moonPreset ?? named?.moonPreset ?? fromExo?.moonPreset ?? fromLook?.moonPreset ?? base.moonPreset,
    bondAlbedo: clamp(Number(raw.bondAlbedo ?? base.bondAlbedo), 0.02, 0.9),
    roughness: base.roughness,
    metalness: base.metalness,
    hasCityLights: params.cityDensity > 0.02 && (archetype === 'terrestrial' || archetype === 'ecumenopolis' || archetype === 'ocean_storm' || archetype === 'ice'),
    hasCrimsonSalt: archetype === 'ice' && params.crimsonFissures > 0.05,
    hasLightning: clouds.lightning > 0.05 && clouds.cover > 0.15,
    oblateness: raw.oblateness ?? named?.oblateness ?? (archetype === 'gas_giant' ? 0.92 : 1.0),
    cassiniTextures: Boolean(raw.cassiniTextures ?? named?.cassiniTextures),
    planetShineColor: [0, 0, 0],
  };
  config.planetShineColor = computePlanetShineColor(config);
  return config;
}

export const getPlanetPreset = (idOrInput) => Object.freeze(resolvePlanetConfig(idOrInput));
