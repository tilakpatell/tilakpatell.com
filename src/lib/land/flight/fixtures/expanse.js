// The Expanse as the flight's pure tables are given it, for their tests: the
// thirteen rows expanse/flight/planets.js makes from the generator, written
// once by scripts/flight-expanse-fixture.mjs (planets.test.js holds the two
// equal), and the tables bound to them as the component binds them.
import EXPANSE from './expanse.json';
import { planetSpecOf as specWith, rowSpecOf as rowWith, planetsOf } from '../planetSpec.js';
import { lifeFor as lifeWith } from '../lifeTables.js';
import { occurrencesFor as occurrencesWith } from '../occurrences.js';
import { eventsFor as eventsWith } from '../eventTables.js';

export { EXPANSE };
export const PLANETS = planetsOf(EXPANSE);
export const planetSpecOf = (id, { handMade = false } = {}) => specWith(id, { expanse: EXPANSE, handMade });
export const lifeFor = (spec) => lifeWith(spec, { expanse: EXPANSE });
export const occurrencesFor = (spec, life = null) => occurrencesWith(spec, life, { expanse: EXPANSE });
export const eventsFor = (spec, life = null) => eventsWith(spec, life, { expanse: EXPANSE });

// Historical rows span the biomes the named families and rogues still use.
// These samples remain fixed as Astra regenerates the live roster above.
export const SAMPLE = [
  { id: 'e:1,0:0:0', name: 'Lithialsur', type: 'gas', seed: '9214131500749537690', radius: 87, moons: 3, rings: false, system: { faction: { id: 'dea' }, traffic: 0.8047664006179988, hazard: null } },
  { id: 'e:1,0:0:1', name: 'Selimo', type: 'forest', seed: '9214132600261165901', radius: 33, moons: 0, rings: false, system: { faction: { id: 'dea' }, traffic: 0.8047664006179988, hazard: null } },
  { id: 'e:1,0:0:2', name: 'Ramsaex', type: 'lava', seed: '9214129301726281268', radius: 33, moons: 0, rings: false, system: { faction: { id: 'dea' }, traffic: 0.8047664006179988, hazard: null } },
  { id: 'e:1,0:0:3', name: 'Taecle', type: 'ice', seed: '9214130401237909479', radius: 29, moons: 1, rings: false, system: { faction: { id: 'dea' }, traffic: 0.8047664006179988, hazard: null } },
  { id: 'e:1,0:0:4', name: 'Taedixa', type: 'rock', seed: '9214127102703024846', radius: 21, moons: 2, rings: false, system: { faction: { id: 'dea' }, traffic: 0.8047664006179988, hazard: null } },
  { id: 'e:1,0:0:5', name: 'Deapho', type: 'ice', seed: '9214128202214653057', radius: 24, moons: 0, rings: false, system: { faction: { id: 'dea' }, traffic: 0.8047664006179988, hazard: null } },
  { id: 'e:1,0:0:6', name: 'Vaemalo', type: 'desert', seed: '9214124903679768424', radius: 50, moons: 1, rings: false, system: { faction: { id: 'dea' }, traffic: 0.8047664006179988, hazard: null } },
  { id: 'e:1,0:1:0', name: 'Miace', type: 'desert', seed: '5034333057882641216', radius: 37, moons: 1, rings: false, system: { faction: { id: 'dea' }, traffic: 0.8586168136895715, hazard: null } },
  { id: 'e:1,0:1:1', name: 'Seritiai', type: 'ocean', seed: '5034334157394269427', radius: 65, moons: 3, rings: false, system: { faction: { id: 'dea' }, traffic: 0.8586168136895715, hazard: null } },
  { id: 'e:1,0:1:2', name: 'Tephaemom', type: 'rock', seed: '5034335256905897638', radius: 40, moons: 1, rings: true, system: { faction: { id: 'dea' }, traffic: 0.8586168136895715, hazard: null } },
  { id: 'e:1,0:2:0', name: 'Cunano', type: 'gas', seed: '9427996514885272807', radius: 83, moons: 6, rings: false, system: { faction: { id: 'empire' }, traffic: 0.8551512316526781, hazard: null } },
  { id: 'e:1,0:2:1', name: 'Nole', type: 'ocean', seed: '9427995415373644596', radius: 67, moons: 0, rings: false, system: { faction: { id: 'empire' }, traffic: 0.8551512316526781, hazard: null } },
  { id: 'e:1,0:2:2', name: 'Niathia', type: 'rock', seed: '9427998713908529229', radius: 45, moons: 1, rings: false, system: { faction: { id: 'empire' }, traffic: 0.8551512316526781, hazard: null } },
];
export const SAMPLE_PLANETS = planetsOf(SAMPLE);
const rows = [
  ...SAMPLE,
  { id: 'e:1,0:6:0', name: 'Vaeselil', type: 'forest', seed: '11249089252094924317', radius: 33, moons: 0, rings: false, system: { faction: { id: 'federation' }, traffic: 0.937552623649595, hazard: null } },
  { id: 'e:-12,0:2:0', name: 'Noufou', type: 'forest', seed: '13612941662712625517', radius: 43, moons: 0, rings: false, system: { faction: { id: 'independent' }, traffic: 0.05, hazard: null } },
  { id: 'e:-12,-11:7:0', name: 'Nyannee', type: 'forest', seed: '16369443862454879726', radius: 30, moons: 0, rings: false, system: { faction: { id: 'independent' }, traffic: 0.06330559229472907, hazard: null } },
  { id: 'e:-12,-9:2:1', name: 'Yeaooei', type: 'forest', seed: '7980225917686351507', radius: 48, moons: 0, rings: false, system: { faction: { id: 'E:-12,-9:f0' }, traffic: 0.05, hazard: 'storm' } },
];
export const rowSpecOf = (id, { handMade = false } = {}) => rowWith(id, { expanse: rows, handMade });
