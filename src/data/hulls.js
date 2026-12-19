// Every hull that flies or is seen in the universe, in one table: how long
// it really is, in metres, where that figure comes from, and how it flies.
// The owner, 2026-12-15: “Make sure scaling of ships is uniform. A Star
// destroyer is much much larger than a ship like space cruise or millennium
// falcon”, and “Star destroyer is slower but a cruiser like ricks should be
// fast but the millennium falcon should not be so fast it goes from one
// planet to another in like a second”.
//
// One metre, one number. MAP_METRE is a metre in the universe map's units,
// and the people on foot are measured in it too (universe/foot.js's METRE is
// this), so a ship drawn at its map length stands at its true size beside a
// person 1.8 m tall when it lands, and two ships in one view are in true
// proportion (a Star Destroyer is 46 Falcons long). It was the number the
// walkers were already measured in (0.027) and the wars' fleets were near
// enough built to (wars.js's Star Destroyer was 38, the table's is 43.2).
//
// A row: [metres, source, how it flies]; `code: true`, a hull with no model,
// built in code (fleetBreakingbad.js, fleetRickmorty.js), as the models lane
// has them (2026-12-15), so it isn't taken for a model to be measured. Where there is no published figure
// the source says `estimate:` and why the number is what it is; the owner
// gave Rick's cruiser's (“a car-sized saucer, about 6 m”). Lengths are nose
// to tail; a traveller who isn't a ship (Mr. Meeseeks, Birdperson, a
// balloon) is measured along his biggest side, as universe/shipFit.js fits
// him.
//
// How it flies, in metres and seconds: cruise and boost (m/s), acceleration
// and braking (m/s²), turn and roll (radians a second). The order the owner
// asked for: a Star Destroyer slow to gather way and to turn; a freighter
// quick for its size but not a blur; the fighters the nimblest; Rick's
// cruiser the fastest in normal flight. The travel times it gives across the
// map's real distances are in hulls.sized.test.js. Two of the map's own
// limits hold the crews' numbers: every cruise is under the speed a landing
// allows through a world's air (entry.js's ENTRY.fast, 10 map units, 370
// m/s), so a ship lands at cruise; and every brake is at least the map's
// (ship.js's SHIP.brake, 10 map units, 370 m/s²), which the autopilot plans
// its stops on.
//
// The bay a hull fits, and its mass class, follow from its length
// (bayOf, massOf): the home stations' hangar takes a freighter of up to
// BAY.freighter metres (44: the Falcon's 34.75 fits, the Ghost's 43.9 just).

export const MAP_METRE = 0.027; // map units in a metre
export const PERSON = 1.8; // metres, a person standing

// sources, named once
const ICS = 'Star Wars: Incredible Cross-Sections (DK, 1998)';
const ICS2 = 'Star Wars: Attack of the Clones Incredible Cross-Sections (DK, 2002)';
const ICS3 = 'Star Wars: Revenge of the Sith Incredible Cross-Sections (DK, 2005)';
const VEH = 'Star Wars: The Complete Vehicles (DK, 2013)';
const R1 = 'Rogue One: A Star Wars Story, The Ultimate Visual Guide (DK, 2016)';
const WP = (page) => `Wookieepedia, “${page}”, technical specifications`;
const CAR = (model) => `the maker's published length of the ${model}`;

// how each kind of hull flies (m/s, m/s², rad/s); a row may change any of it
const FLY = {
  rick: { cruise: 333, boost: 890, accel: 300, brake: 450, turn: 2.0, roll: 3.0 },
  fighter: { cruise: 296, boost: 700, accel: 230, brake: 420, turn: 2.4, roll: 3.6 },
  interceptor: { cruise: 360, boost: 780, accel: 260, brake: 280, turn: 2.9, roll: 4.2 },
  bomber: { cruise: 240, boost: 480, accel: 150, brake: 180, turn: 1.7, roll: 2.6 },
  freighter: { cruise: 260, boost: 520, accel: 140, brake: 370, turn: 1.6, roll: 2.2 },
  car: { cruise: 240, boost: 500, accel: 160, brake: 200, turn: 2.0, roll: 2.6 },
  van: { cruise: 185, boost: 370, accel: 90, brake: 370, turn: 1.1, roll: 1.4 },
  transport: { cruise: 180, boost: 340, accel: 50, brake: 60, turn: 0.6, roll: 0.7 },
  frigate: { cruise: 120, boost: 220, accel: 20, brake: 25, turn: 0.25, roll: 0.25 },
  capital: { cruise: 60, boost: 110, accel: 6, brake: 8, turn: 0.08, roll: 0.06 },
  walker: { cruise: 40, boost: 80, accel: 30, brake: 40, turn: 1.5, roll: 1.5 },
  drift: { cruise: 8, boost: 12, accel: 1, brake: 1, turn: 0.1, roll: 0.05 },
};
const row = (metres, source, fly, own = {}) => ({ metres, source, ...FLY[fly], ...own });

export const HULLS = Object.freeze({
  // ── the ships you fly (universe/crews.js) ──
  cruiser: row(6, 'estimate: no published figure; the owner, 2026-12-15, “a car-sized saucer, about 6 m”', 'rick'),
  xwing: row(13.4, `${VEH} (12.5 m in ${ICS}: the later figure is taken)`, 'fighter'),
  falcon: row(34.75, ICS, 'freighter'),
  rv: row(8.2, CAR('1986 Fleetwood Bounder (27 ft)'), 'van'),

  // ── Star Wars ──
  xwing65: row(13.4, VEH, 'fighter'),
  tie: row(7.5, `${WP('TIE/ln space superiority starfighter')} (height across the vertical solar wings; 6.4 m L × 6.4 m W × 7.5 m H; fitted by BY_SPAN)`, 'fighter'),
  interceptor: row(9.6, ICS, 'interceptor'),
  tieadvanced: row(9.2, VEH, 'interceptor'),
  tiedefender: row(10.0, `${WP('TIE/D Defender')} (wingspan across the three radial wings; 10.0 m W × 8.7 m H; fitted by BY_SPAN)`, 'interceptor'),
  tiebomber: row(7.8, ICS, 'bomber'),
  tiestriker: row(12.9, WP('TIE/sk x1 experimental air superiority fighter'), 'fighter'),
  awing: row(9.6, ICS, 'interceptor'),
  ywing: row(16, `${ICS} (23.4 m in later sources)`, 'bomber'),
  bwing: row(16.9, ICS, 'bomber'),
  uwing: row(24.98, R1, 'transport', { cruise: 240, boost: 460, turn: 1.0 }),
  n1: row(11.0, `${WP('Naboo N-1 starfighter')}`, 'interceptor'),
  nubian: row(76, `${WP('J-type 327 Nubian royal starship')}`, 'transport'),
  naboocruiser: row(29.2, `${WP('J-type star skiff')} (scripts/meshy-galaxy-library.mjs builds naboocruiser from File:Nabooskiff-SWCTP.png)`, 'transport'),
  razorcrest: row(24, `${WP('Razor Crest')}`, 'freighter'),
  scimitar: row(26.5, `${WP('Scimitar')}`, 'freighter'),
  cloudcar: row(7, `${WP('Storm IV Twin-Pod cloud car')}`, 'fighter'),
  shuttle: row(20, `${ICS} (Lambda-class, wings up)`, 'transport'),
  slave1: row(21.5, ICS2, 'freighter'),
  ghost: row(43.9, WP('Ghost'), 'freighter'),
  vulture: row(3.5, ICS3, 'interceptor'),
  trifighter: row(5.4, ICS3, 'interceptor'),
  arc170: row(12.71, ICS3, 'fighter'),
  delta7: row(8, ICS2, 'interceptor'),
  vwing: row(7.9, ICS3, 'interceptor'),
  hyena: row(8.8, 'estimate: no figure in the references here; a bomber the size of a vulture droid scaled up, as the Clone Wars draws it', 'bomber'),
  skiff: row(9.1, `${ICS} (the Bantha-II cargo skiff)`, 'van'),
  // the bounty hunters' ships and the Imperial gunboat the hunters fly (universe/sides.js)
  gunboat: row(10, 'the Alpha-class Xg-1 Star Wing (assault gunboat) spec sheets: 10 m (rpggeneration.fandom.com “Assault Gunboat”; Wookieepedia refused the fetch)', 'fighter'),
  ig2000: row(20, 'the Aggressor assault fighter (IG-2000) spec sheets: 20 m (swd6.fandom.com and xwing-miniatures.fandom.com “IG-2000”)', 'fighter'),
  houndstooth: row(29.2, 'estimate: no figure reachable from here; a YT-2000 (the YT line, a third longer than the Falcon’s disc), the commonly given 29.2 m', 'freighter'),
  punishingone: row(20.1, 'the JumpMaster 5000 in the D6 conversions (rancorpit.com, Starships and Speeders D6): 20.1 m', 'fighter'),
  gunship: row(17.4, `${ICS2} (the LAAT/i)`, 'transport', { cruise: 220, boost: 420, turn: 1.0 }),
  transport: row(90, `${WP('GR-75 medium transport')}`, 'transport'),
  corvette: row(150, ICS, 'frigate', { cruise: 160, boost: 280, turn: 0.35 }),
  gozanti: row(63.8, WP('Gozanti-class cruiser'), 'frigate', { cruise: 150, boost: 260, turn: 0.4 }),
  nebulon: row(300, ICS, 'frigate'),
  lightcruiser: row(325, WP('Arquitens-class command cruiser'), 'frigate'),
  moncal: row(1200, WP('MC80 Liberty type Star Cruiser'), 'capital'),
  destroyer: row(1600, ICS, 'capital'),
  // the other capitals of the galaxy's battles, so every ship that is fought has its length here
  hammerhead: row(315, WP('Sphyrna-class Hammerhead corvette'), 'frigate'),
  interdictor: row(600, WP('Immobilizer 418 cruiser'), 'capital'),
  acclamator: row(752, `${ICS2} (the Acclamator-class assault ship)`, 'capital'),
  munificent: row(825, WP('Munificent-class star frigate'), 'capital'),
  providence: row(1088, `${ICS3} (the Invisible Hand)`, 'capital'),
  venator: row(1137, `${ICS3} (the Venator-class Star Destroyer)`, 'capital'),
  lucrehulk: row(3170, `${WP('Lucrehulk-class Battleship')} (its diameter, across the ring)`, 'capital'),
  coreship: row(696, `${WP('Lucrehulk-class Battleship')} (core ship sphere diameter, fitted by BY_SPAN)`, 'capital'),
  executor: row(19000, `${WP('Executor-class Star Dreadnought')} (map battles cap it separately at 160 in galaxy/battles.js)`, 'capital'),

  // ── Rick and Morty (no published lengths: estimates, from how the show draws each beside its people) ──
  saucer: row(6, 'estimate: a saucer the size of Rick’s cruiser, as the show draws them', 'rick', { cruise: 320, boost: 640 }),
  councilship: row(6, 'estimate: another Rick’s cruiser, the same car-sized saucer', 'rick', { cruise: 380, boost: 820 }),
  citadelsaucer: row(6, 'estimate: the Council cruiser under a name of its own (fleetRickmorty.js draws it as the councilship)', 'rick', { cruise: 380, boost: 820 }),
  patrol: row(9, 'estimate: a one-seat Federation fighter, an X-wing’s size less its wings', 'fighter'),
  gromflomite: row(8, 'estimate: a Gromflomite’s one-seat fighter, a little under the patrol’s', 'interceptor'),
  mortyfighter: row(7, 'estimate: a one-seat Morty fighter, a TIE’s size', 'interceptor'),
  squanchship: row(10, 'estimate: Squanchy’s ship, a fighter of the show’s size', 'fighter'),
  poopyship: row(8, 'estimate: Mr. Poopybutthole’s little ship, a fighter of the show’s size', 'fighter'),
  zigerion: row(40, 'estimate: a Zigerion scam ship, about a light freighter’s size as the show draws it', 'freighter'),
  gearship: row(60, 'estimate: a Gearworld ship, half again a light freighter', 'transport', { code: true }),
  hauler: row(80, 'estimate: a Federation hauler, a medium transport’s size', 'transport'),
  federation: row(300, 'estimate: a Federation cruiser, a frigate’s size as the show draws it over a city', 'frigate', { code: true }),
  fedcruiser: row(600, 'estimate: the Federation’s capital cruiser, twice the everyday one', 'capital', { cruise: 80, boost: 140, turn: 0.1 , code: true }),
  fedbattleship: row(1400, 'estimate: the Federation’s flagship, a Star Destroyer’s class', 'capital', { code: true }),
  councildread: row(1200, 'estimate: the Citadel’s dreadnought, a Star Destroyer’s class', 'capital', { code: true }),
  meeseeks: row(1.9, 'estimate: Mr. Meeseeks standing, a little over a person', 'walker'),
  birdperson: row(4, 'estimate: Birdperson’s wingspan, about twice his height', 'walker', { cruise: 120, boost: 220 }),
  phoenixperson: row(4, 'estimate: as Birdperson', 'walker', { cruise: 140, boost: 260 }),

  // ── Breaking Bad (the cars, flying, at their makers' lengths; the rest estimates) ──
  suv: row(5.13, CAR('2007 Chevrolet Tahoe'), 'car'),
  suvace: row(5.13, CAR('2007 Chevrolet Tahoe (Hank’s, the suv with a spotlight)'), 'car'),
  deachopper: row(12.9, 'estimate: a light utility helicopter nose to tail rotor, as the Bell 407 (12.7 m) and the Eurocopter AS350 (12.9 m) are published', 'van'),
  lowrider: row(5.33, CAR('1964 Chevrolet Impala'), 'car', { cruise: 270, boost: 560 }),
  mikesedan: row(5.0, CAR('2005 Chrysler 300'), 'car'),
  saulcaddy: row(5.33, CAR('1997 Cadillac DeVille'), 'car', { cruise: 270, boost: 560 }),
  beater: row(5.1, CAR('1980 Chevrolet Monte Carlo'), 'car'),
  gusvolvo: row(4.71, CAR('2004 Volvo V70'), 'car'),
  cousins: row(5.6, 'estimate: a full-size American sedan', 'car', { cruise: 280, boost: 600 }),
  pickup: row(5.5, 'estimate: a full-size pickup truck', 'van'),
  pestvan: row(5.7, CAR('Chevrolet Express van'), 'van'),
  pollostruck: row(7.5, 'estimate: a box truck of the Pollos Hermanos’ kind', 'van'),
  madrigal: row(400, 'estimate: Madrigal’s flying freighter, a frigate’s size', 'frigate', { code: true }),
  superlab: row(1000, 'estimate: the flying superlab, a capital ship', 'capital', { code: true }),
  hacienda: row(1100, 'estimate: Don Eladio’s flying hacienda, a capital ship', 'capital', { code: true }),
  balloon: row(20, 'estimate: a fiesta hot-air balloon, about 20 m tall', 'drift'),

  // ── a light freighter of no one's in particular, as the traffic flies it ──
  freighter: row(34.75, `the YT-1300’s length (${ICS}): a light freighter`, 'freighter'),
});

export const BAY = { fighter: 15, freighter: 44 }; // metres: the longest each pad takes
export const bayOf = (id) => {
  const m = HULLS[id]?.metres ?? Infinity;
  return m <= BAY.fighter ? 'fighter' : m <= BAY.freighter ? 'freighter' : 'none';
};
export const massOf = (id) => {
  const m = HULLS[id]?.metres ?? Infinity;
  return m <= 15 ? 'light' : m <= 60 ? 'medium' : m <= 400 ? 'heavy' : 'capital';
};
// a hull too big to bring down with a fighter's guns: a solid to fly round
// or into, as a planet is (a corvette's 150 m is; a medium transport's 90 m,
// a runner you can shoot down, isn't)
export const SOLID = 120; // metres
export const solidHull = (id) => (HULLS[id]?.metres ?? 0) >= SOLID;
export const hullOf = (id) => (Object.hasOwn(HULLS, id) ? HULLS[id] : null);
// how long a hull is drawn on the map (and on foot): its metres in map units
export const mapLength = (id) => {
  const h = hullOf(id);
  if (!h) throw new Error(`hulls.js has no row for “${id}”`);
  return h.metres * MAP_METRE;
};
// a speed or an acceleration of the table's, in map units a second (or a second, a second)
export const mapSpeed = (ms) => ms * MAP_METRE;
// a table of kinds (traffic.js's, wars.js's) with each row's `size` its length from this one
export const sized = (table, kindOf = (k) => k) => Object.fromEntries(Object.entries(table).map(([k, v]) => [k, { ...v, size: mapLength(kindOf(k, v)) }]));
