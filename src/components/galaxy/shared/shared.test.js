import { describe, expect, it } from 'vitest';
import * as models from './models';
import * as ground from './ground';
import * as fight from './fight';
import * as weather from './weather';
import * as fx from './fx';
import * as arms from './arms';
import * as blade from './blade';
import * as paint from './paint';
import * as hud from './hud';
import * as hunters from './hunters';
import * as surface from './surface';
import * as capital from './capital';

// The galaxy's face: exactly these names and nothing else, so a world that
// reads the galaxy through it knows what it may lean on
const FACE = [
  [models, ['FIGURES', 'GALAXY_KINDS', 'GROUPS', 'PROPS', 'SURFACE_MODELS', 'buildFigure', 'buildGalaxyShip', 'clusterSpecs', 'createKit', 'createPlacer', 'farCut', 'isGame', 'loadModel', 'lodUrlFor', 'modelUrlFor', 'usesModel', 'wantsLod']],
  [ground, ['SITES', 'makeHeight', 'siteOf']],
  [fight, ['ABILITIES', 'JET', 'abilitiesOf', 'forceOf', 'hitOf', 'jetStep', 'newJet', 'sensesFor', 'startBurst', 'stepBurst', 'strafeStep']],
  [weather, ['KINDS', 'createAir', 'createWeather', 'strikeAt']],
  [fx, ['LASER', 'createBolts', 'createFlashes', 'createHandArms']],
  [arms, ['HAND_WEAPONS', 'HERO_KEY', 'HILTS', 'PICKABLE', 'SABER_COLORS', 'heroById', 'pickableWith', 'readCrewStyle', 'skinsOf']],
  [blade, ['bladeInHand']],
  [paint, ['paintedKind', 'wearPaint']],
  [hud, ['WorldTab']],
  [hunters, ['FACTIONS']],
  [surface, ['STEP_TYPES', 'WALK', 'box', 'dome', 'part', 'passengerSeat', 'roamGround', 'rockGeometry', 'spawnProblems', 'standable']],
  [capital, ['foeSide', 'gunsOf', 'loadFoe']],
];

describe('galaxy/shared', () => {
  it.each(FACE.map(([mod, names], i) => [i, mod, names]))('face %i lends exactly its names', (_, mod, names) => {
    expect(Object.keys(mod).sort()).toEqual([...names].sort());
    for (const n of names) expect(['function', 'object', 'string']).toContain(typeof mod[n]);
  });
});
