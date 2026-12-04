// The galaxy's ships and stations as the set pieces place them: the models
// that load (Battlefront II (2017)'s where the game has the ship, lane S1 of
// the galaxy-in-space design: the capitals from the space levels' kits
// (scripts/bf2017-fleet.mjs), every fighter the game has (at every tier,
// far copies too), the Falcon and Slave I as lane V imported them
// (surface/), the Death Star, and the galaxy's own from
// Sketchfab and Meshy for what the game has no model of: the Executor, the
// Acclamator, the Gozanti, the Lambda shuttle, the Coreship, the B-wing, the
// Ghost, the IG-2000, the Delta-7, the Nubian, the Munificent, the
// Interdictor) and the ones built in code (galaxy/fleet.js: everything else). Each kind is made once, its first
// copy kept as a template, and every ship of that kind after it is a copy
// sharing its geometry and materials (so the four Star Destroyers over Hoth
// cost one build). A kind that loads
// flies as its built stand-in until it's here (its own, or STAND_IN's where
// it has none), and a slot swaps over the moment it is.
//
// createModels({ prepare(object) → Promise }) → { slot(kind, size, { tint, parts }) → slot,
//   want(kinds), prebuild(kinds), withParts(slot), hulls, slots, builtCount, update(t), dispose() }
// hulls: the kinds’ hit shapes, loaded with their models (hulls.js), and for
// a kind with no hull file (the Rick and Morty and Breaking Bad fleets, a
// file that never came) made from the model drawn for it
// (lib/three/drawnHull.js), in a slice of spare time the first time it is
// asked for and again once its loaded model replaces its stand-in; `hulls.get(kind)`
// is a Hull or null until it has loaded
// slot: { holder (place it, turn it), kind, size, ready, parts (a flagship's
// asked for with `parts`: capitalParts.js's partsOf, once its cut's here;
// `gone`, the ids it has lost) }; every model sits in
// its holder centred, nose along +z, +y up, `size` long nose to tail (a
// station, or a ship that flies upright, `size` at its biggest side:
// universe/shipFit.js).

import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { budget, device } from '../../lib/device';
import { gen3dUrl } from '../../lib/three/gen3d';
import { cloneScene, loadGLTF } from '../../lib/three/gltfCache';
import { fitScale } from '../universe/shipFit';
import { BUILT_KINDS } from '../universe/trafficModels';
import { GALAXY_KINDS, buildGalaxyShip } from './fleet';
import { createHulls } from './hulls';
import { cutting, disposeLooks, partsOf, partSpecs } from './capitalParts';
import { dressCapital } from './capitalLook';
import { casting, shadowed } from './capitalShadow';
import { dressGameHull, dressGameMaps } from './capitalHull';
import { dressGameKit } from './capitalKit';
import { drawnHull } from '../../lib/three/drawnHull';

// which way each loaded model's nose points as it comes (turned to +z): the
// game's wherever Battlefront II (2017) has the ship, and the galaxy's own
// from Sketchfab (scripts/sketchfab-galaxy.mjs) and Meshy where it has not,
// which take over from the ones built in code. (The universe map's fleet,
// universe/glbFleet.js, flies these kinds' far copies, `farCut` below,
// through galaxy/shared/models.js; it lends this table nothing since lane C2.)
export const MODELS = {
  // the war's capitals from the game's space levels, each its kit at the
  // fleet's cut, written bow to +z (scripts/bf2017-fleet.mjs's `space` rows;
  // the universe map keeps its own Star Destroyer and Venator)
  // (the MC80 was written stern to +z: its engines' modules and skirts sit
  // at that end, so it flew into every battle tail first; turned half round
  // since, its hull with it: hulls.js's TURNED, scripts/capitals-shot.mjs
  // --views nose shows which way each one flies)
  destroyer: { url: '/models/galaxy/destroyer.glb', nose: 0 },
  venator: { url: '/models/galaxy/venator.glb', nose: 0 },
  moncal: { url: '/models/galaxy/moncal.glb', nose: Math.PI },
  // the game's fighters as lane V imported them, native (surface/: facing +z);
  // Slave I stands as it lands, the way it flies here (shipFit.js's BY_SPAN)
  xwing: { url: '/models/galaxy/surface/xwing.glb', nose: 0 },
  interceptor: { url: '/models/galaxy/surface/tieinterceptor.glb', nose: 0 },
  falcon: { url: '/models/galaxy/falcon.glb', nose: 0 }, // (the game's landmark Falcon with its legs left out, in flight: scripts/bf2017-fleet.mjs)
  slave1: { url: '/models/galaxy/surface/slave1.glb', nose: 0 },
  scimitar: { url: '/models/galaxy/surface/scimitar.glb', nose: 0 },
  tiestriker: { url: '/models/galaxy/surface/tiestriker.glb', nose: 0 },
  // the game's other fighters, the fleet's files (scripts/bf2017-fleet.mjs's
  // `kind` rows, credited to EA DICE since 2026-10-10): each the kind's light
  // cut from surface/ (`<kind>.lod1.glb`, the same bytes and a turn), written
  // turned so the row's nose brings it back to +z. A desktop draws the plain
  // cut instead (HIGH_CUTS below), and every tier's far copy is baked from
  // this file (scripts/galaxy-lod.mjs). None of these is a Sketchfab or Meshy
  // model (measured 2026-10-21, lane C2 of the Battlefront-by-default design;
  // scripts/bf2017-fleet.test.mjs holds it). The catalog's `.far` cuts are not
  // their far copies: 20 to 331 KB each with one to four materials and maps,
  // 1,068 KB for the fourteen, where the baked copies are one mesh and one
  // draw each, no maps, 11 to 28 KB, 219 KB in all (`_source`:
  // galaxyAssets.json's bytes and the files' own primitives).
  tie: { url: '/models/galaxy/tie.glb', nose: 0 },
  tiebomber: { url: '/models/galaxy/tiebomber.glb', nose: 0 },
  tieadvanced: { url: '/models/galaxy/tieadvanced.glb', nose: 0 },
  awing: { url: '/models/galaxy/awing.glb', nose: 0 },
  ywing: { url: '/models/galaxy/ywing.glb', nose: 0 },
  uwing: { url: '/models/galaxy/uwing.glb', nose: Math.PI },
  n1: { url: '/models/galaxy/n1.glb', nose: 0 },
  arc170: { url: '/models/galaxy/arc170.glb', nose: Math.PI },
  vulture: { url: '/models/galaxy/vulture.glb', nose: Math.PI },
  trifighter: { url: '/models/galaxy/trifighter.glb', nose: 0 },
  cloudcar: { url: '/models/galaxy/cloudcar.glb', nose: -Math.PI / 2 },
  vwing: { url: '/models/galaxy/vwing.glb', nose: Math.PI / 2 },
  hyena: { url: '/models/galaxy/hyena.glb', nose: Math.PI / 2 },
  xwing65: { url: '/models/galaxy/xwing65.glb', nose: 0 }, // (the game's T-65, Starfighter Assault's: scripts/bf2017-fleet.mjs)
  // the Death Star, the game's Nebulon-B and its kits' Arquitens and
  // Lucrehulk (scripts/bf2017-fleet.mjs), and the galaxy's own from Sketchfab
  // where the game has no model (the head's list)
  deathstar: { url: '/models/universe/death-star.glb', nose: 0 },
  nebulon: { url: '/models/galaxy/nebulon.glb', nose: Math.PI }, // (written engines to +z, as the MC80 was: turned half round, its hull too)
  bwing: { url: '/models/galaxy/bwing.glb', nose: 0 },
  ghost: { url: '/models/galaxy/ghost.glb', nose: 0 },
  executor: { url: '/models/galaxy/executor.glb', nose: 0 },
  shuttle: { url: '/models/galaxy/shuttle.glb', nose: 0 },
  lightcruiser: { url: '/models/galaxy/lightcruiser.glb', nose: Math.PI / 2 }, // (−π/2 flew it engines first: its bridge and engines are at the stern this way round, its hull turned with it)
  gozanti: { url: '/models/galaxy/gozanti.glb', nose: 0 },
  lucrehulk: { url: '/models/galaxy/lucrehulk.glb', nose: Math.PI }, // (its engines were at +z and the ring's mouth astern: turned half round, its hull too)
  coreship: { url: '/models/galaxy/coreship.glb', nose: 0 },
  munificent: { url: '/models/galaxy/munificent.glb', nose: 0 },
  acclamator: { url: '/models/galaxy/acclamator.glb', nose: 0 },
  delta7: { url: '/models/galaxy/delta7.glb', nose: 0 },
  nubian: { url: '/models/galaxy/nubian.glb', nose: 0 },
  razorcrest: { url: '/models/galaxy/surface/razorcrest.glb', nose: 0 }, // (the one the surfaces fly)
  // the ones that were built in code till somebody's model was found
  // (scripts/sketchfab-galaxy.mjs): the YT-2400, the Xg-1, the GR-75, the
  // IG-2000 and the second Death Star (Bespin's cloud cars came that way too,
  // and are the game's since: above; Cloud City stays built: world.js's
  // solids and landing fit its disc); and the
  // Interdictor, which came that way as a flat white wedge and was made
  // again with Meshy (scripts/meshy-galaxy-library.mjs, turned nose to +z)
  freighter: { url: '/models/galaxy/freighter.glb', nose: 0 },
  gunboat: { url: '/models/galaxy/gunboat.glb', nose: 0 },
  transport: { url: '/models/galaxy/transport.glb', nose: 0 },
  ig2000: { url: '/models/galaxy/ig2000.glb', nose: 0 },
  interdictor: { url: '/models/galaxy/interdictor.glb', nose: 0 },
  deathstar2: { url: '/models/galaxy/deathstar2.glb', nose: 0 }, // (N8's since, scripts/deathstar-hd.mjs: dish to +z)
  // and the ones made with Meshy from Wookieepedia's picture of each
  // (scripts/meshy-galaxy-library.mjs), every one come nose to -x: the
  // Hound's Tooth, the Punishing One, the Hammerhead and the Gauntlet,
  // which were built in code; and the Twilight, the TIE Defender, the
  // Eta-2, the Sentinel, the Zeta, the Fang and the Naboo yacht, for the
  // systems to fly (the Scimitar, the TIE striker, the V-wing and the Hyena
  // came that way too, and are the game's since: above)
  houndstooth: { url: '/models/galaxy/houndstooth.glb', nose: Math.PI / 2 },
  punishingone: { url: '/models/galaxy/punishingone.glb', nose: Math.PI / 2 },
  hammerhead: { url: '/models/galaxy/hammerhead.glb', nose: Math.PI / 2 },
  gauntlet: { url: '/models/galaxy/gauntlet.glb', nose: Math.PI / 2 },
  twilight: { url: '/models/galaxy/twilight.glb', nose: Math.PI / 2 },
  tiedefender: { url: '/models/galaxy/tiedefender.glb', nose: Math.PI / 2 },
  eta2: { url: '/models/galaxy/eta2.glb', nose: Math.PI / 2 },
  sentinel: { url: '/models/galaxy/sentinel.glb', nose: Math.PI / 2 },
  zeta: { url: '/models/galaxy/zeta.glb', nose: Math.PI / 2 },
  fang: { url: '/models/galaxy/fang.glb', nose: Math.PI / 2 },
  naboocruiser: { url: '/models/galaxy/naboocruiser.glb', nose: Math.PI / 2 },
  // the galaxy's CR90 corvette and Providence, the game's (the space
  // levels' corvettecr90_01 and providenceclassdreadnaught_01 at the fleet's
  // cut, bow to +z: scripts/bf2017-fleet.mjs; the universe map keeps the
  // lighter cr90.glb for its traffic)
  corvette: { url: '/models/galaxy/corvette.glb', nose: 0 },
  providence: { url: '/models/galaxy/providence.glb', nose: 0 },
  // the universe map's wars' flagships (scripts/meshy-war.mjs: Rick and
  // Morty's from the show's own pictures, Breaking Bad's from words)
  councildread: { url: '/models/universe/war/councildread.glb', nose: Math.PI / 2 },
  fedbattleship: { url: '/models/universe/war/fedbattleship.glb', nose: 0 },
  superlab: { url: '/models/universe/war/superlab.glb', nose: Math.PI / 2 },
  hacienda: { url: '/models/universe/war/hacienda.glb', nose: 0 }, // (its thrusters either side)
};
// the ones made again here (scripts/gen3d, remade from these models' own
// renders): kind → the made model's name, loaded in the light cut whatever the
// device. None now: the X-wing was the last, and it is the game's since (lane
// S1; the Death Star's trench run keeps gen3d's). The table stays for the next.
export const MADE = {};
for (const [kind, name] of Object.entries(MADE)) if (MODELS[kind]) MODELS[kind] = { ...MODELS[kind], url: gen3dUrl(name, 'low') };

// The game's fighters' light cuts (lane V's `.lod1`: the game's LOD under
// 7,000 triangles, maps at 512 and 256), which a phone or a laptop (low and
// mid) draws in place of the plain cut, as the surfaces do
// (surface/catalog/index.js's modelUrlFor); the far copy is the same hull's.
// `_source`: the plain cuts' bytes, src/data/galaxyAssets.json: the X-wing's
// 3,147 KB against its light cut's 672, the interceptor's 2,164 against 638.
export const LIGHT_CUTS = {
  xwing: '/models/galaxy/surface/xwing.lod1.glb',
  interceptor: '/models/galaxy/surface/tieinterceptor.lod1.glb',
  slave1: '/models/galaxy/surface/slave1.lod1.glb',
  scimitar: '/models/galaxy/surface/scimitar.lod1.glb',
  tiestriker: '/models/galaxy/surface/tiestriker.lod1.glb',
};
const LIGHT_DETAILS = new Set(['low', 'mid']);

// The game's other fighters at their plain cut on a desktop (high and ultra):
// lane V's surface files, the game's LOD0 with its 1,024 maps
// (surface/catalog/bf2017-vehicles.js's rows: the TIE fighter's 57,264
// triangles, the Y-wing's 58,416), where the fleet's file of each
// (`<kind>.glb`, scripts/bf2017-fleet.mjs: the same model's light cut, under
// 7,000 triangles with maps at 512 and 256) stays the phone's and the
// laptop's and every tier's far copy. That light cut on every tier is why
// the war's fighters read soft beside the game's (the space fidelity design,
// 2026-10-15). A surface file faces +z as it comes (the catalog's `yaw: 0`),
// so its nose is 0 whatever the fleet row's turn; the fleet file was written
// turned back by that row's nose, so both draw the same way round. The far
// copy, baked from the fleet file, keeps that row's turn (`farNose`, the
// fleet row's nose: till 2026-10-21 a desktop turned it by the surface
// file's 0, so the U-wing, the ARC-170 and the vulture flew their far copies
// tail first and the cloud car, the V-wing and the Hyena side on; lane C2).
// `_source`: src/data/galaxyAssets.json (the surface files' bytes: the TIE
// fighter's 2,152 KB against the fleet's 669; the Y-wing's 3,692 against
// 1,476) and the catalog's `tex: 1024`.
export const HIGH_CUTS = Object.fromEntries(
  Object.entries({ tie: 'tiefighter', tiebomber: 'tiebomber', tieadvanced: 'tieadvanced', awing: 'awing', ywing: 'ywing', uwing: 'uwing', n1: 'n1fighter', arc170: 'arc170', vulture: 'vulture', trifighter: 'trifighter', cloudcar: 'cloudcar', vwing: 'vwing', hyena: 'hyena', xwing65: 'xwing' }).map(([kind, file]) => [kind, { url: `/models/galaxy/surface/${file}.glb`, nose: 0 }]),
);

// The Nebulon-B's close-up cut: the game's own frigate at its first LOD
// (16,029 triangles, `_source`: lab/assets/bf2017/web/models.jsonl) with its
// engine and its lights and 1,024 maps (scripts/bf2017-fleet.mjs's hq/nebulon
// row, over Daniel Andersson's), which holds up with a fighter flying along
// its hull. A computer loads it (detail mid and up: rowsFor); a phone, or
// the lowest detail, keeps the lighter one. It has its own far-off
// copy, since the plain one's, fitted to this hull's box, would sit wrong on
// it (scripts/galaxy-lod.mjs hq/<kind>). The battles' subsystems, batteries
// and hulls (universe/wars.js) are shares of the ship's length, so they hold
// on either cut. nose: as each comes. (The Star Destroyer's close-up cut was
// Daniel Andersson's too; it is the kit's ultra cut below since, lane S1.)
export const HQ = {
  nebulon: { url: '/models/galaxy/hq/nebulon.glb', nose: Math.PI },
};
// The kits' ultra cuts (lane S1: scripts/bf2017-space.mjs --fleet --ultra,
// bf2017-fleet.mjs's `ultra` rows): each capital at its own cap by its length
// (the Star Destroyer's 1,600 m the whole 60,000 triangles, a corvette's no
// less than 8,000; `_source`: bf2017-space.mjs's capOf) with every map at the
// game's own 1,024, in the bucket (scripts/assets-publish.mjs), loaded on a
// desktop (high and ultra) since the space fidelity design (2026-10-15), and
// on any computer at mid with the memory for them since 2026-10-24 (rowsFor): the
// fleet's cut carries its maps at 256 and 128 (bf2017-space.mjs's FLEET_CUT),
// a texel to several metres of a Star Destroyer, which is why the war's
// capitals read blurred close up; a phone and the lowest detail keep that
// cut, and every capital's hull is plated over its maps whatever the cut
// (capitalPlating.js, but for the lowest detail). The
// same hulls as the fleet's cuts, so each keeps its far-off copy. (What a
// desktop pays: the Star Destroyer's 21.6 MB, about 160 MB of graphics
// memory at 1,024, by lib/glbTextures' count: the design names the lighter
// `high` cut, 1,024 colour and 512 data maps at the fleet's triangles, as the
// owner's next desktop run.)
export const ULTRA = {
  destroyer: '/models/galaxy/destroyer.ultra.glb',
  moncal: '/models/galaxy/moncal.ultra.glb',
  venator: '/models/galaxy/venator.ultra.glb',
  corvette: '/models/galaxy/corvette.ultra.glb',
  providence: '/models/galaxy/providence.ultra.glb',
};
// And the Death Stars' 4096-pixel maps (scripts/deathstar-hd.mjs), loaded
// only on the strongest graphics (ultra), as the planets' biggest maps are:
// the two take about a quarter of a gigabyte of graphics memory between
// them. The same hulls as the 2048 cuts, so each keeps its own far-off copy
// (and the first Death Star none: the world draws its sphere).
export const HD_MAPS = {
  deathstar: '/models/universe/death-star.hq.glb',
  deathstar2: '/models/galaxy/deathstar2.hq.glb',
};
const HQ_DETAILS = new Set(['high', 'ultra']);
// (a table of kind → url laid over the models that have the kind, the same nose)
const over = (models, table) => Object.fromEntries(Object.entries(table).filter(([k]) => models[k]).map(([k, url]) => [k, { ...models[k], url }]));
export const withHq = (models, detail) =>
  HQ_DETAILS.has(detail)
    ? {
        ...models,
        ...Object.fromEntries(Object.entries(HQ).filter(([k]) => models[k]).map(([k, d]) => [k, { url: d.url, nose: d.nose, hq: true }])),
        ...Object.fromEntries(Object.entries(HIGH_CUTS).filter(([k]) => models[k]).map(([k, d]) => [k, { ...models[k], url: d.url, nose: d.nose, farNose: models[k].nose }])),
        ...over(models, ULTRA),
        ...(detail === 'ultra' ? over(models, HD_MAPS) : {}),
      }
    : LIGHT_DETAILS.has(detail)
      ? { ...models, ...over(models, LIGHT_CUTS) }
      : models;
// the models as a device of this detail loads them (MODELS is this device's):
// a computer at mid draws a desktop's rows, the capitals' ultra cuts and the
// fighters' plain ones (the owner, 2026-10-24: medium and up as good as the
// ships get; only a phone and the lowest detail cut hard), a phone at mid the
// light ones (lib/device's `phone`), and so does a computer at mid for its
// memory (lib/device's `why`: 4 GB or less, where the ultra cuts' quarter of
// a gigabyte of maps would crowd out the rest)
const LIGHT = { ...MODELS };
export const rowsFor = (detail, { phone = false, memory = false } = {}) => (detail === 'mid' && !phone && !memory ? 'high' : detail);
export const modelsAt = (detail, opts) => withHq(LIGHT, rowsFor(detail, opts));
Object.assign(MODELS, modelsAt(device().detail, { phone: device().phone, memory: device().why.includes('memory') }));

// what every system's arrival loads, whatever's there (galaxy/scene.js): the
// Star Destroyer and the corvette the set pieces and the battles fly, and the
// X-wing and the interceptor that fight over nearly every world
export const ARRIVAL = ['destroyer', 'corvette', 'xwing', 'interceptor'];

const BUILT = new Set([...BUILT_KINDS, ...GALAXY_KINDS]);

// a kind with no built version of its own flies as another's till its model
// loads (else its slot would be empty, and the ship would pop in): the
// Venator as a Star Destroyer, Slave I and the Falcon as a freighter, the TIE
// bomber as a TIE, Gideon's cruiser as a Star Destroyer, the Gozanti and the
// Ghost as freighters, the Invisible Hand as a Munificent, the wars'
// flagships as a ship of their side (the superlab as a Madrigal freighter,
// the hacienda as the cartel's lowrider). The Death Star has
// none here: the world puts a sphere of its own in its place.
export const STAND_IN = {
  venator: 'destroyer',
  slave1: 'freighter',
  falcon: 'freighter',
  tiebomber: 'tie',
  lightcruiser: 'destroyer',
  gozanti: 'freighter',
  providence: 'munificent',
  ghost: 'freighter',
  councildread: 'councilship',
  fedbattleship: 'fedcruiser',
  superlab: 'madrigal',
  hacienda: 'lowrider',
  // the Meshy-made library ships: each as the nearest built one of its kind
  twilight: 'freighter',
  scimitar: 'shuttle',
  tiedefender: 'tie',
  tiestriker: 'tie',
  vwing: 'delta7',
  xwing65: 'xwing',
  eta2: 'delta7',
  hyena: 'vulture',
  sentinel: 'shuttle',
  zeta: 'shuttle',
  fang: 'awing',
  naboocruiser: 'nubian',
};

// Far off, a ship is its LOD (scripts/galaxy-lod.mjs: one mesh of a few
// thousand triangles, its look baked into vertex colours), and farther still
// nothing (the engine glow keeps it a glint): past LOD_NEAR times its size, and
// LOD_FAR times. Tinted and skinned slots keep the full model at every range.
export const LOD_NEAR = 45;
export const LOD_FAR = 900;
export const lodUrl = (kind, models = MODELS) => (models[kind] && kind !== 'deathstar' ? `/models/galaxy/lod/${models[kind].hq ? 'hq/' : ''}${kind}.glb` : null);
// A kind's far copy as another map flies it, whole and at every range: the
// universe map's fleet (universe/glbFleet.js, through galaxy/shared/models.js),
// where a fighter is a few pixels long. The file lodUrl names, and the turn
// that brings it nose to +z: the one it was baked with (a desktop's
// fighter's `farNose`, the fleet file's), as fitLod turns it here.
export const farCut = (kind) => {
  const url = lodUrl(kind);
  return url && { url, nose: MODELS[kind].farNose ?? MODELS[kind].nose ?? 0 };
};
export const lodLevels = (size) => [
  [0, 'full'],
  [LOD_NEAR * size, 'lod'],
  [LOD_FAR * size, 'none'],
];

// the models the hunters fly (universe/glbFleet.js flies them: the galaxy's
// droids and Imperial TIEs, and its X-wings and interceptors in the cut this
// device loads, each built until it's here). The fighters are the whole
// models, not the far copies the universe map flies (glbFleet.js's GLB:
// farCut above, where a fighter is a few pixels long), which have no
// normals, so a wingman flying beside you came out in facets. The bounty
// hunters' ships and the navy's gunboats are their models too, where they
// were only ever the built ones; Boba Fett's Slave I is the galaxy's, the
// game's (till lane C2 this table took glbFleet.js's whole GLB, and with it
// the universe map's Meshy Slave I, on a hull of its own, hunter/slave1).
// And the Star Destroyer and the corvette that jump in on you
// (universe/setpieces.js) are the battles' ones, which every arrival has
// loaded already: the game's Star Destroyer, where the universe map's would
// have been another 470 KB of a lesser ship, and the corvette is the
// galaxy's own.
export const HUNTER_GLB = {
  ...Object.fromEntries(['vulture', 'trifighter', 'tie', 'tieadvanced', 'xwing', 'interceptor', 'ywing', 'awing', 'tiebomber', 'gunboat', 'ig2000', 'houndstooth', 'punishingone', 'destroyer', 'corvette'].map((k) => [k, { ...MODELS[k], built: true }])),
  // (the war's other hunters and what their capital ships drop in: the
  // Republic's fighters, Wedge in an X-wing, a Mon Calamari cruiser, a Venator)
  ...Object.fromEntries(['arc170', 'delta7', 'moncal', 'venator'].map((k) => [k, { ...MODELS[k], built: false }])),
  slave1: { ...MODELS.slave1, built: false }, // (no built one: it waits)
  redleader: { ...MODELS.xwing, built: false },
};

// a mesh the game's export gives no colour map (a hull whose maps its shader
// graph binds: the MC80's main hull, the Nebulon-B's), drawn the game's hull
// grey and a little metal, not plain white, as the space levels draw theirs
// (spaceLevel.js's HULL, `_source` there)
export const HULL = new THREE.Color(0x6b6f76);
const bare = (m) => !m.map && !m.emissiveMap && m.color?.getHex() === 0xffffff;

// a model's materials tuned to the scene's light: engines and lights hot
// enough to bloom, nothing mirror-shiny, a bare hull grey
function tune(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (bare(m)) {
        m.color.copy(HULL);
        if ('metalness' in m) m.metalness = Math.max(m.metalness, 0.45);
        if ('roughness' in m) m.roughness = Math.min(m.roughness, 0.6);
      }
      if ('roughness' in m) m.roughness = Math.min(Math.max(m.roughness ?? 1, 0.35), 0.75);
      if (/glow|light|engine/i.test(m.name) && m.emissive) {
        if (m.emissive.getHex() === 0) m.emissive.copy(m.color);
        m.emissiveIntensity = 3.2;
      } else if (m.emissiveMap) m.emissiveIntensity = 2.2;
    }
  });
}

// centred, nose to +z (a turn of `nose` about y), 1 long nose to tail (or 1
// at its biggest side: shipFit.js)
function normalise(root, nose = 0, kind = null) {
  const turn = new THREE.Group();
  turn.rotation.y = nose;
  turn.add(root);
  turn.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(turn, true);
  const size = box.getSize(new THREE.Vector3());
  const k = fitScale(kind, size);
  const holder = new THREE.Group();
  holder.add(turn);
  turn.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-1);
  holder.scale.setScalar(k);
  return { holder, size: size.multiplyScalar(k), fit: { nose, centre: turn.position.clone().negate(), k } };
}

// another model of the same thing (its LOD) put where `fit` put the first
function fitLike(root, { nose, centre, k }) {
  const turn = new THREE.Group();
  turn.rotation.y = nose;
  turn.position.copy(centre).negate();
  turn.add(root);
  const holder = new THREE.Group();
  holder.add(turn);
  holder.scale.setScalar(k);
  return holder;
}

// a copy in another paint (a slot's `tint`), darker or coloured
function tinted(root, color) {
  const c = new THREE.Color(color);
  const swapped = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const swap = (m) => {
      if (!swapped.has(m)) {
        const n = m.clone();
        if (n.color && n.toneMapped !== false && !/glow|light|engine/i.test(n.name)) n.color.multiply(c);
        swapped.set(m, n);
      }
      return swapped.get(m);
    };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
  return [...swapped.values()];
}

// triangles kept of a hull made from a drawn model (a capital ship's wants its wings' edges)
const DRAWN_HULL_TRIS = 2500;

// a slice of the page's spare time (a timer where there's no such thing)
const idle = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(fn, 0));
const unidle = (id) => (typeof requestIdleCallback === 'function' ? cancelIdleCallback(id) : clearTimeout(id));

// (`load` is the page's one parse of a file, gltfCache.js; a test hands in its own)
// (`hulls` is the hit shapes’ loader, hulls.js, reading MODELS’s rows for the HQ cut; a test hands in its own)
export function createModels({ prepare = null, load: fetchModel = loadGLTF, hulls = createHulls({ models: MODELS }) } = {}) {
  const loaded = new Map(); // kind → { holder, size, fit } (a loaded model, normalised)
  const lods = new Map(); // kind → the LOD's scene, in the shared material
  const lodReady = new Map(); // kind → its holder, fitted like the full model and warmed
  const lodLoading = new Set();
  const lodMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 });
  const loading = new Map(); // kind → Promise
  const built = new Map(); // kind → { model (buildGalaxyShip's), holder, size }
  const slots = [];
  const owned = []; // tinted materials, ours to free
  const queue = []; // kinds to build ahead (prebuild)
  let slice = 0; // the idle callback that builds the next
  let dead = false;

  const load = (kind) => {
    const def = MODELS[kind];
    if (!def || loading.has(kind)) return loading.get(kind);
    // (the parse is the page's, shared with the fleets and the planets' models: this
    // works on a copy of it, which tune and normalise change as they like)
    loadLod(kind);
    const p = fetchModel(def.url)
      .then((gltf) => (gltf && !dead ? cloneScene(gltf) : null))
      .then(async (root) => {
        if (!root) return;
        tune(root);
        // (the game's own hull where the export left it bare: capitalHull.js; as it came if that fails)
        // (and a cut that wears the game's maps already, them at the pack's sizes, with their ORM)
        // (and a kit the level pack has whole, its parts the pack's own: capitalKit.js)
        const dressing = { detail: device().detail, phone: device().phone, aniso: budget().aniso };
        await Promise.all([dressGameHull(root, kind, dressing), dressGameMaps(root, kind, dressing), dressGameKit(root, kind, dressing)]);
        if (dead) return;
        const n = normalise(root, def.nose, kind);
        // (a capital's hull plated, its windows lit, its engines burning aft:
        // capitalLook.js; and the sun's shadow on it, cast and taken, or a
        // fighter's cast on a capital: capitalShadow.js)
        if (dressCapital(n.holder, kind, { plating: device().detail !== 'low', size: device().phone ? 1024 : 2048, lite: device().phone })) shadowed(n.holder);
        else casting(n.holder);
        // (a skinned one's copies need bones of their own: SkeletonUtils)
        root.traverse((o) => o.isSkinnedMesh && (n.skinned = true));
        if (prepare) await prepare(n.holder);
        if (dead) return;
        loaded.set(kind, n);
        for (const s of slots) if (s.kind === kind && !s.real) fill(s);
        cutLater(kind, n);
        fitLod(kind);
      })
      .catch(() => {});
    loading.set(kind, p);
    return p;
  };

  // the kind's LOD: its normals worked out (the file has none) and the one
  // material for them all, then fitted once the full model's here too
  const loadLod = (kind) => {
    const url = lodUrl(kind);
    if (!url || lodLoading.has(kind)) return;
    lodLoading.add(kind);
    fetchModel(url)
      .then((gltf) => {
        if (!gltf || dead) return;
        const root = gltf.scene.clone(true); // (the geometry the cache's; the material swapped on this copy only)
        root.traverse((o) => {
          if (!o.isMesh) return;
          if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
          o.material = lodMaterial;
        });
        lods.set(kind, root);
        fitLod(kind);
      })
      .catch(() => {});
  };
  const fitLod = async (kind) => {
    const full = loaded.get(kind);
    const far = lods.get(kind);
    if (!full || !far || full.skinned || lodReady.has(kind)) return;
    // (turned as the file it was baked from was: a desktop's fighter's `farNose`)
    const holder = fitLike(far, { ...full.fit, nose: MODELS[kind].farNose ?? full.fit.nose });
    lodReady.set(kind, null); // (being warmed)
    if (prepare) await prepare(holder);
    if (dead) return;
    lodReady.set(kind, holder);
    for (const s of slots) if (s.kind === kind && s.real && !s.lod && !s.tint) fill(s);
  };

  // a capital's cut (capitalParts.js: its subsystems, batteries and three
  // sections apart: drawn for the ship whose objectives they are, and for any
  // that breaks up), made in spare time once its model's here and warmed
  // before a slot draws it; a slot that asked for its parts swaps over to it then
  const cutLater = (kind, n) => {
    if (!partSpecs(kind).length || n.cutting) return;
    const run = cutting(n.holder, kind);
    n.cutting = true;
    // (a step at a time while the page has time to spare: a few milliseconds a slice)
    const step = async (deadline) => {
      if (dead) return;
      const until = performance.now() + Math.max(2, Math.min(8, deadline?.timeRemaining?.() ?? 6));
      let r;
      do r = run.next();
      while (!r.done && performance.now() < until);
      if (!r.done) return idle(step);
      const cut = r.value;
      // (its new pieces too: the sun's shadow on them as on the whole ship)
      shadowed(cut.holder);
      if (prepare) await prepare(cut.holder);
      if (dead) return;
      n.cut = cut;
      for (const s of slots) if (s.kind === kind && s.wantsParts) fill(s);
    };
    idle(step);
  };

  const template = (kind) => {
    if (built.has(kind)) return built.get(kind);
    if (!BUILT.has(kind)) return null;
    const model = buildGalaxyShip(kind);
    // (buildGalaxyShip makes it 1 long in z; fitted as the loaded ones are, so
    // a ship keeps its length when its model takes over)
    const s = model.size;
    const k = fitScale(kind, s);
    const holder = new THREE.Group();
    holder.add(model.group);
    holder.scale.setScalar(k);
    const t = { model, holder, size: s.clone().multiplyScalar(k) };
    built.set(kind, t);
    return t;
  };

  // the next of the kinds to build ahead, one to a slice of idle time (a ship is
  // its geometry and the canvases its lights and panels are drawn on: several
  // together in a frame would be a hitch)
  const buildNext = () => {
    slice = 0;
    if (dead) return;
    const kind = queue.shift();
    if (kind === undefined) return;
    try {
      template(kind);
    } catch {
      // (it's built when a slot wants it, and fails there if it's going to)
    }
    if (queue.length) slice = idle(buildNext);
  };

  // a slot's model: the loaded one's copy if it's here, else a copy of the
  // built stand-in (the kind's own built version, or STAND_IN's; else nothing yet)
  function fill(s) {
    const real = loaded.get(s.kind);
    const cut = s.wantsParts ? real?.cut : null;
    const src = cut ?? real ?? template(s.kind) ?? template(STAND_IN[s.kind]);
    if (!src) return;
    if (s.model) s.inner.remove(s.model);
    let copy = src.skinned ? cloneSkinned(src.holder) : src.holder.clone(true);
    if (s.tint) owned.push(...tinted(copy, s.tint));
    // (the loaded model near, its LOD farther, nothing past that)
    const far = real && !s.tint && !real.skinned ? lodReady.get(s.kind) : null;
    if (far) {
      const lod = new THREE.LOD();
      const [[near], [mid], [end]] = lodLevels(s.size);
      lod.addLevel(copy, near);
      lod.addLevel(far.clone(true), mid);
      lod.addLevel(new THREE.Object3D(), end);
      copy = lod;
    }
    s.model = copy;
    // (its parts, where it's the cut: those shot off already stay gone)
    s.parts = cut ? partsOf(copy) : null;
    if (s.parts) for (const id of s.gone) for (const m of s.parts.knock(id) ?? []) m.visible = false;
    s.real = Boolean(real);
    s.lod = Boolean(far);
    s.ready = true;
    s.inner.add(copy);
    if (prepare && !real) {
      copy.visible = false;
      prepare(copy).then(() => (copy.visible = true));
    }
  }

  // The hit shapes: the kind's own file where there is one (hulls.js), else
  // what is drawn of it, so a ship nobody made a hull for is still hit on its
  // wings and not on a ball: made from the loaded model, or its stand-in
  // until that's here, one a slice of spare time, never in the frame that asked.
  const drawn = new Map(); // kind → { hull, real: whether it was the loaded model's }
  const drawnQueue = [];
  let drawnSlice = 0;
  const drawNext = () => {
    drawnSlice = 0;
    if (dead) return;
    const kind = drawnQueue.shift();
    if (kind === undefined) return;
    try {
      const src = loaded.get(kind) ?? template(kind) ?? template(STAND_IN[kind]);
      // (nothing drawn for it yet: asked again once its model is here, and never where none is coming)
      drawn.set(kind, { hull: src ? drawnHull(src.holder, { maxTris: DRAWN_HULL_TRIS, name: kind }) : null, real: loaded.has(kind) || !MODELS[kind] });
    } catch {
      drawn.set(kind, { hull: null, real: true }); // (nothing to make one of: it keeps its sphere)
    }
    if (drawnQueue.length) drawnSlice = idle(drawNext);
  };
  const shapes = {
    want: (kinds) => hulls.want(kinds),
    get(kind) {
      const own = hulls.get(kind);
      if (own || hulls.has?.(kind)) return own;
      const have = drawn.get(kind);
      if ((!have || (!have.real && loaded.has(kind))) && !drawnQueue.includes(kind)) {
        drawnQueue.push(kind);
        if (!drawnSlice) drawnSlice = idle(drawNext);
      }
      return have?.hull ?? null;
    },
    has: (kind) => Boolean(hulls.has?.(kind)),
    dispose: () => hulls.dispose(),
  };

  return {
    // a ship of `kind`, `size` long (a station `size` at its biggest side), in a holder to place
    // (`parts`: the ship whose objectives are on it, drawn as its cut, capitalParts.js)
    slot(kind, size, { tint = null, parts = false } = {}) {
      const holder = new THREE.Group();
      const inner = new THREE.Group();
      inner.scale.setScalar(size);
      holder.add(inner);
      const s = { kind, size, holder, inner, model: null, real: false, lod: false, ready: false, tint, wantsParts: parts, parts: null, gone: new Set() };
      slots.push(s);
      if (MODELS[kind]) load(kind);
      // (and its hull, so a ship placed without a want before it still gets one)
      hulls.want([kind]);
      fill(s);
      return s;
    },
    // start loading these now (before a slot wants them)
    want(kinds) {
      for (const k of kinds) if (MODELS[k]) load(k);
      hulls.want(kinds);
    },
    // build these kinds' templates ahead, for the slots of a system about to be
    // built (they flew as the loaded model's stand-in, or are the built ship itself)
    prebuild(kinds) {
      if (dead) return;
      hulls.want(kinds);
      for (const k of kinds) {
        const kind = BUILT.has(k) ? k : STAND_IN[k];
        if (kind && BUILT.has(kind) && !built.has(kind) && !loaded.has(k) && !queue.includes(kind)) queue.push(kind);
      }
      if (queue.length && !slice) slice = idle(buildNext);
    },
    // the hit shapes, for the battle (Hull | null by kind)
    hulls: shapes,
    // the slots out there now (the capitals' shadow fits itself to one: capitalShadow.js)
    get slots() {
      return slots;
    },
    // how many templates are built (for the tests)
    get builtCount() {
      return built.size;
    },
    loaded: (kind) => loaded.has(kind),
    // a slot drawn as its kind's cut from now (a capital about to break up):
    // whether its parts are there to break
    withParts(s) {
      s.wantsParts = true;
      if (!s.parts && loaded.get(s.kind)?.cut) fill(s);
      return Boolean(s.parts);
    },
    // let a slot go (its holder off the scene; the shared parts stay)
    drop(s) {
      s.holder.removeFromParent();
      const i = slots.indexOf(s);
      if (i >= 0) slots.splice(i, 1);
    },
    // the built ones' own motion (blinking lights, engine flicker): once per
    // kind, its copies share the materials
    update(t) {
      for (const b of built.values()) b.model.update(t);
    },
    dispose() {
      dead = true;
      hulls.dispose();
      if (drawnSlice) unidle(drawnSlice);
      drawnSlice = 0;
      drawn.clear();
      if (slice) unidle(slice);
      slice = 0;
      queue.length = 0;
      for (const s of slots) s.holder.removeFromParent();
      slots.length = 0;
      for (const b of built.values()) {
        b.model.dispose();
        b.holder.traverse((o) => o.isMesh && o.geometry.dispose());
      }
      built.clear();
      // (a loaded model's geometry and textures are the page's cached ones, shared with
      // the fleets: freed with this scene, uploaded again if something draws them later)
      for (const l of loaded.values()) {
        // (a cut's own drawings: its parts' and sections' indices over the model's attributes)
        l.cut?.holder.traverse((o) => o.isMesh && (o.userData.part || o.userData.section !== undefined) && o.geometry.dispose());
        l.holder.traverse((o) => {
          if (!o.isMesh) return;
          o.geometry.dispose();
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
            m.dispose();
          }
        });
      }
      loaded.clear();
      for (const l of lods.values()) l.traverse((o) => o.isMesh && o.geometry.dispose());
      lods.clear();
      lodReady.clear();
      lodMaterial.dispose();
      disposeLooks();
      for (const m of owned) m.dispose();
    },
  };
}
