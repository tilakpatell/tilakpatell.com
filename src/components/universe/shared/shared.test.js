import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DYNAMIC, FROM, SIDE_EFFECT, resolve, uncomment } from '../../../../scripts/health/graph.mjs';
import { EXEMPT as NOT_A_RAMP } from '../../../../scripts/health/art-mix.mjs';
import * as online from './online';
import * as flying from './flying';
import * as jump from './jump';
import * as room from './room';
import * as hangar from './hangar';
import * as powers from './powers';
import * as afoot from './afoot';
import * as wallet from './wallet';
import * as walletHooks from './walletHooks';
import * as powerBar from './powerBar';
import * as fit from './fit';
import * as space from './space';
import * as trench from './trench';
import * as menu from './menu';
import * as foot from './foot';
import * as crew from './crew';
import * as cast from './cast';
import * as ship from './ship';
import * as hull from './hull';
import * as dress from './dress';
import * as paints from './paints';
import * as market from './market';
import * as holes from './holes';
import * as rig from './rig';
import * as loading from './loading';
import * as ahead from './ahead';
import * as ride from './ride';
import * as foes from './foes';
import * as places from './places';
import * as lens from './lens';

// The universe's face: exactly these names and nothing else
const FACE = [
  [hull, ['heroFile', 'loadHeroModel']],
  [online, ['EXPANSIONS', 'STALE_MS', 'cleanName', 'createLimiter', 'isMate', 'useOnline']],
  [jump, ['CREW_JUMP', 'createJumpDoor', 'createJumpRun']],
  [flying, ['BOLT_COLOURS', 'BUILT_KINDS', 'POWERS', 'armsView', 'arsenalOf', 'blastPunch', 'chargeFor', 'createArmory', 'createEngines', 'createShipExhaust', 'createSliver', 'difficultyOf', 'createGalaxyPowers', 'createPowerTiles', 'createPowers', 'createRounds', 'createShots', 'createStruck', 'createUniqueArms', 'fan', 'gainPower', 'muzzleOf', 'nextBarrel', 'picksFor', 'powerOn', 'powersView', 'pressPower', 'retunePowers', 'shotLook', 'steer', 'stepPowers', 'turnToward']],
  [room, ['joinAsVisitor']],
  [hangar, ['GoodIcon', 'LINES', 'POWERS', 'POWER_ICONS', 'POWER_KEYS', 'SHIP_WEAPONS', 'SKILL_NODES', 'STOCK_LOADOUT', 'ShipyardBody', 'armsView', 'arsenalOf', 'createArmory', 'crewById', 'picksFor', 'powersOf', 'shipSheet', 'signatureLine', 'systemRows', 'useYard']],
  [powers, ['POWERS', 'POWER_ICONS', 'POWER_KEYS', 'picksFor', 'powersOf']],
  [afoot, ['WorldMenuItem', 'useWorldMenu']],
  [wallet, ['EARN', 'LEVELS', 'TITLES', 'createPayLedger', 'tellSkills', 'useEarn', 'useEconomy', 'useWallet', 'useWalletValue']],
  [walletHooks, ['tellSkills', 'useWallet', 'useWalletValue']],
  [powerBar, ['PowerBar']],
  [fit, ['coreOf', 'statsOf', 'tiersOf', 'useShipyardPage']],
  [space, ['MOVERS', 'PALETTE', 'PLACES', 'SECTORS', 'SECTOR_RADIUS', 'SUN', 'WONDERS', 'mapSectorOf', 'ringAt', 'sectorOf', 'systemOf', 'tint', 'trenchBand', 'trenchOf']],
  [trench, ['TRENCH_PLATING', 'platingUrls']],
  [menu, ['GroundMenu', 'WorldMenu', 'WorldMenuItem', 'readGroundTab', 'useFlightMode', 'useWorldMenu']],
  [paints, ['paintsFor']],
  [market, ['MarketTab', 'createAidPlay', 'galaxyPort']],
  [rig, ['FLIGHT_FEEL', 'FOV', 'GLANCE', 'HITSTOP', 'SCRAPE_SHAKE', 'SHIP', 'SPEED_LOOK', 'boostSound', 'boostingAt', 'camFollowK', 'capitalFlight', 'catchUp', 'chaseViewOf', 'cockpitViewOf', 'coreStats', 'createDust', 'createSeatProbe', 'createSeatSky', 'createShipFollow', 'createSkyReflect', 'cruiseOf', 'driveShip', 'dustToward', 'fadeFlare', 'fadeKick', 'feelSpeed', 'flareShown', 'fightSteps', 'glanceShip', 'keyFlies', 'lensOf', 'newView', 'noseOf', 'padAxes', 'poseShip', 'pulsedSpace', 'readControls', 'readSpeed', 'rushOf', 'scrapeK', 'scrapeSound', 'seatProbeLevel', 'shakeAtLeast', 'shipEngine', 'spawn', 'steerInput', 'step', 'swapFlight', 'throttleMem', 'veilShip']],
  [loading, ['ShipBrief', 'crewById', 'parseShip']],
  [ahead, ['artooPhrase', 'crewById', 'speakerFor', 'startAhead', 'warmProps']],
  [ride, ['createSpaceEnvironment']],
  [foes, ['buildTraffic']],
  [places, ['MOONS', 'byId']],
  [lens, ['aberrationFor', 'createPost', 'fitCorona', 'solarSurface']],
  [holes, ['HOLE_DRIVE', 'TRACE', 'blackHoleParts', 'captured', 'createEscape', 'diskNormal', 'fadeLight', 'fallAt', 'fallWatch', 'plungeAt', 'pullAt', 'startFall', 'strainFeel', 'strainFor', 'traceDisk', 'traceTake', 'wellOf', 'wellSound']],
];

describe('universe/shared', () => {
  it.each(FACE.map(([mod, names], i) => [i, mod, names]))('face %i lends exactly its names', (_, mod, names) => {
    expect(Object.keys(mod).sort()).toEqual([...names].sort());
    for (const n of names) expect(['function', 'object', 'number']).toContain(typeof mod[n]);
  });
});

// The faces a landing borrows: the walk, its camera and its words (light),
// and the crew's figures (heavy, for a lazy import), with a string among them
// (SHIP_KEY), so they're held here rather than by FACE's types
const LANDING = [
  [foot, ['CAM', 'FOOT', 'FOOT_FOV', 'FOOT_WORDS', 'LAND_WORDS', 'METRE', 'SHIP_NAMES', 'chaseView', 'createJump', 'easeView', 'motionOf', 'person', 'walk']],
  [crew, ['PARTY', 'SHIP_KEY', 'buildGun', 'builtFigure', 'createGunplay', 'loadCrewFigure', 'parseShip']],
  // (the crews as the landing draws them, in the visitor's own looks: heavy, and a toon ramp)
  [cast, ['PARTY', 'SHIP_KEY', 'builtFigure', 'crewCast', 'loadCrewFigure', 'lookFor', 'parseShip']],
  // (the ship you fly, whole: heavy too)
  [ship, ['heroKind', 'loadHeroShip']],
  // (and dressed as the map dresses it, its model taken as the map takes it, for the cutscene’s worker)
  [dress, ['createPlumes', 'dressShip', 'shipMaps', 'takeShip']],
];

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
// every file a source reaches by static imports (an import() is another chunk, later)
async function reach(entry, { later = false } = {}) {
  const seen = new Set([ROOT + entry]);
  for (const f of seen) {
    const text = uncomment(readFileSync(f, 'utf8'));
    const found = [...text.matchAll(FROM), ...text.matchAll(SIDE_EFFECT), ...(later ? text.matchAll(DYNAMIC) : [])];
    for (const m of found) for (const to of await resolve(m[2], f)) if (/\.jsx?$/.test(to)) seen.add(to);
  }
  return [...seen].map((f) => f.slice(ROOT.length).replaceAll('\\', '/'));
}

describe('universe/shared, for a landing', () => {
  it('the landing’s faces lend exactly their names', () => {
    for (const [mod, names] of LANDING) {
      expect(Object.keys(mod).sort()).toEqual([...names].sort());
      for (const n of names) expect(mod[n]).toBeDefined();
    }
  });

  it('the crew face never reaches footScene', async () => {
    const files = await reach('src/components/universe/shared/crew.js');
    // (it reaches the figures, so the check means something)
    expect(files).toContain('src/components/universe/footFigures.js');
    expect(files.filter((f) => f.endsWith('universe/footScene.js'))).toEqual([]);
  });

  it('the cast face never reaches footScene either', async () => {
    const files = await reach('src/components/universe/shared/cast.js');
    expect(files).toContain('src/components/universe/crewFigures.js');
    expect(files.filter((f) => f.endsWith('universe/footScene.js'))).toEqual([]);
  });

  // (one art: the Meshy cast as the map paints it and the classic wardrobe's gear draw in a
  // toon ramp, as scripts/health/art-mix.mjs reads one, and stay footScene's; the flight's
  // figures and its ship are the same models in a plain lit paint, rickmorty's shared/plain.js)
  const RAMP = /\bMeshToonMaterial\b|\bgradientMap\b/;
  const TOON = /rickmorty\/(portal\/(meshyCast|toonCore)|wardrobe\/(wear|wearCore|gear)|cruiser3d)\.js$/;
  it('the crew face reaches no toon ramp', async () => {
    const files = await reach('src/components/universe/shared/crew.js');
    expect(files.filter((f) => RAMP.test(uncomment(readFileSync(ROOT + f, 'utf8'))))).toEqual([]);
    // (the looks' data it reads and the cast without its paint, but not the cast painted, nor the gear that dresses a figure)
    expect(files).toContain('src/components/rickmorty/wardrobe/looks.js');
    expect(files).toContain('src/components/rickmorty/portal/meshyCastCore.js');
    expect(files.filter((f) => TOON.test(f))).toEqual([]);
  });

  // (its cruiser a chunk of its own, import(): followed here too, as art-mix follows it; and as art-mix
  // reads one, lib/three/frameGuard names a ramp’s slot to guard a material’s textures, not to draw with
  // one: the face reaches it through lib/three/renderer’s disposeTree, which a model is let go with)
  it('the ship face reaches no toon ramp, nor the map’s scene', async () => {
    const files = [...new Set([...(await reach('src/components/universe/shared/ship.js')), ...(await reach('src/components/rickmorty/shared/plain.js'))])];
    expect(files).toContain('src/components/universe/shipModels.js');
    expect(files).toContain('src/components/rickmorty/cruiser3dCore.js');
    expect(files.filter((f) => !NOT_A_RAMP.includes(f) && RAMP.test(uncomment(readFileSync(ROOT + f, 'utf8'))))).toEqual([]);
    expect(files.filter((f) => TOON.test(f) || /universe\/(scene|footScene|shipLoad)\.js$/.test(f))).toEqual([]);
  });

  // (the entry cutscene’s worker has no page: the face it dresses the ship by reaches no page’s code, not
  // even later, by an import(), as the cruiser’s is taken; heroShip.js reaches the achievements’ and React’s
  // refresh, which stop a worker in development)
  it('the cutscene’s face reaches no page, now or later', async () => {
    expect(typeof globalThis.window).toBe('undefined'); // (and it loaded above with none)
    const files = await reach('src/components/universe/shared/dress.js', { later: true });
    expect(files).toContain('src/components/universe/shipDress.js');
    expect(files).toContain('src/components/universe/shipLoad.js');
    expect(files).toContain('src/components/rickmorty/cruiser3d.js');
    expect(files.filter((f) => f.endsWith('.jsx') || /universe\/(heroShip|scene|footScene)\.js$/.test(f) || f.startsWith('src/pages/'))).toEqual([]);
  });

  // (the galaxy and the Curve fly on it: it brings the rig, never the map that uses it too)
  it('the rig’s face never reaches the map’s scene', async () => {
    const files = await reach('src/components/universe/shared/rig.js');
    expect(files).toContain('src/components/universe/flightRig.js');
    expect(files.filter((f) => /universe\/(scene|footScene)\.js$/.test(f))).toEqual([]);
  });

  it('the walk’s face stays light', async () => {
    const files = await reach('src/components/universe/shared/foot.js');
    expect(files).toContain('src/components/universe/foot.js');
    expect(files.filter((f) => /universe\/(footScene|footFigures|crewFigures|scene)\.js$/.test(f))).toEqual([]);
  });
});
