// The galaxy's ships and stations as the set pieces place them: the models
// that load (Battlefront II (2017)'s where the game has the ship, lane S1 of
// the galaxy-in-space design: the capitals from the space levels' kits
// (scripts/bf2017-fleet.mjs), every fighter the game has (at every tier,
// far copies too), Slave I as lane V imported it (surface/), the Death Star,
// the pilot’s smaller Falcon and the galaxy's own from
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
// createModels({ prepare(object) → Promise, plate(root) }) → { slot(kind, size, { tint }) → slot,
// (`plate`: the Star Destroyer's paint layer for the near cut, handed in by the scene: ./imperialFleet.js)
//   want(kinds), arrivals(), prebuild(kinds), hulls, builtCount, update(t), dispose() }
// hulls: the kinds’ hit shapes, loaded with their models (hulls.js), and for
// a kind with no hull file (the Rick and Morty and Breaking Bad fleets, a
// file that never came) made from the model drawn for it
// (lib/three/drawnHull.js), in a slice of spare time the first time it is
// asked for and again once its loaded model replaces its stand-in; `hulls.get(kind)`
// is a Hull or null until it has loaded
// slot: { holder (place it, turn it), kind, size, ready }; every model sits in
// its holder centred, nose along +z, +y up, `size` long nose to tail (a
// station, or a ship that flies upright, `size` at its biggest side:
// universe/shipFit.js).

import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { budget, device } from '../../lib/device';
import { FLEET_FALCON, heroFile } from '../../lib/heroFile';
import { gen3dUrl } from '../../lib/three/gen3d';
import { cloneScene, loadGLTF } from '../../lib/three/gltfCache';
import { fitScale } from '../universe/shipFit';
import { BUILT_KINDS } from '../universe/trafficModels';
import { GALAXY_KINDS, buildGalaxyShip } from './fleet';
import { createHulls } from './hulls';
import { imperialHull } from '../../lib/three/imperial';
import { freeImperial, imperialCuts, imperialModel } from './imperialFleet';
import { drawnHull } from '../../lib/three/drawnHull';
import { dressShip } from '../../lib/three/shipLook';
import { dressDeathStar } from './deathStarTrench';
import { paintCapital } from '../../lib/three/capitalPaint';
import { plateShip } from './hullPlates';

// The Star Destroyer and the six TIEs are the site’s own (lib/three/imperial.js),
// at every level and range: their rows name the masters, and load() below
// takes each level’s cut and its far mesh from imperialCuts. None has a row
// in HIGH_CUTS, LIGHT_CUTS or ULTRA, a file under lod/ or a hull bin.
const IMPERIAL = Object.fromEntries(['destroyer', 'tie', 'interceptor', 'tiebomber', 'tieadvanced', 'tiestriker', 'tiedefender'].map((kind) => [kind, imperialHull(kind, 'near', 'ultra')]));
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
  destroyer: IMPERIAL.destroyer,
  venator: { url: '/models/galaxy/venator.glb', nose: 0 },
  moncal: { url: '/models/galaxy/moncal.glb', nose: 0 },
  // the game's fighters as lane V imported them, native (surface/: facing +z);
  // Slave I stands as it lands, the way it flies here (shipFit.js's BY_SPAN)
  // (the X-wing is charles.woods's High Poly X-Wing Fighter since the hero-ship
  // lane, 2026-12-14: scripts/hero-ships.mjs, docs/assets/hero-ships.md;
  // 620,145 triangles with its cockpit, nose to -z as it came; mid and low
  // fetch its 153,860-triangle light cut, xwing.lo.glb, which a desktop
  // steps down to past MID_REACH)
  xwing: { url: '/models/galaxy/hero/xwing.glb', nose: Math.PI, asMade: true, mid: '/models/galaxy/hero/xwing.lo.glb' },
  interceptor: IMPERIAL.interceptor,
  falcon: { url: FLEET_FALCON, nose: 0 },
  slave1: { url: '/models/galaxy/surface/slave1.glb', nose: 0 },
  scimitar: { url: '/models/galaxy/surface/scimitar.glb', nose: 0 },
  tiestriker: IMPERIAL.tiestriker,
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
  tie: IMPERIAL.tie,
  tiebomber: IMPERIAL.tiebomber,
  tieadvanced: IMPERIAL.tieadvanced,
  // the A-wing: the owner's own (his Meshy model of 2026-12-14, cut by
  // scripts/awing-hero.mjs: 300,000 triangles, its 8,192 colour map beside it
  // and 4,096 normal and metal-roughness maps inside), nose to -x as it came;
  // mid and low fetch its 40,000-triangle light cut, awing.lo.glb (lib/three/
  // lighter.js), and every tier's far copy is baked from it. `asMade`: its
  // maps say how rough and how metal each texel is, so finishShip() leaves its
  // factors at the export's (docs/assets/awing.md)
  // `mid`: its light cut again, drawn on a desktop from MID_REACH lengths
  // out, so a battle's A-wings past a few lengths cost 40,000 triangles each
  awing: { url: '/models/galaxy/hero/awing.glb', nose: Math.PI / 2, asMade: true, mid: '/models/galaxy/hero/awing.lo.glb' },
  ywing: { url: '/models/galaxy/ywing.glb', nose: 0 },
  uwing: { url: '/models/galaxy/uwing.glb', nose: Math.PI },
  n1: { url: '/models/galaxy/n1.glb', nose: 0 },
  arc170: { url: '/models/galaxy/arc170.glb', nose: Math.PI },
  vulture: { url: '/models/galaxy/vulture.glb', nose: Math.PI },
  trifighter: { url: '/models/galaxy/trifighter.glb', nose: 0 },
  cloudcar: { url: '/models/galaxy/cloudcar.glb', nose: -Math.PI / 2 },
  vwing: { url: '/models/galaxy/vwing.glb', nose: Math.PI / 2 },
  hyena: { url: '/models/galaxy/hyena.glb', nose: Math.PI / 2 },
  xwing65: { url: '/models/galaxy/hero/xwing.glb', nose: Math.PI, asMade: true, mid: '/models/galaxy/hero/xwing.lo.glb' }, // (Starfighter Assault's T-65: the X-wing above, docs/assets/hero-ships.md)
  // the Death Star, the game's Nebulon-B and its kits' Arquitens and
  // Lucrehulk (scripts/bf2017-fleet.mjs), and the galaxy's own from Sketchfab
  // where the game has no model (the head's list)
  deathstar: { url: '/models/universe/death-star.glb', nose: 0 },
  // (the Nebulon-B's file has its bow to -z, its engine block to +z: a half turn, so it flies bow first; till
  // 2026-12-19 nose 0 flew it engine first. Its parts, kit mounts and hull turned with it: shipPartsCorvettes.js,
  // capitalKitMounts.js, galaxyHulls.json's `turn`)
  nebulon: { url: '/models/galaxy/nebulon.glb', nose: Math.PI },
  bwing: { url: '/models/galaxy/bwing.glb', nose: 0 },
  ghost: { url: '/models/galaxy/ghost.glb', nose: 0 },
  executor: { url: '/models/galaxy/executor.glb', nose: 0 },
  shuttle: { url: '/models/galaxy/shuttle.glb', nose: 0 },
  lightcruiser: { url: '/models/galaxy/lightcruiser.glb', nose: -Math.PI / 2 },
  gozanti: { url: '/models/galaxy/gozanti.glb', nose: 0 },
  lucrehulk: { url: '/models/galaxy/lucrehulk.glb', nose: 0 },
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
  // (the second Death Star is the site's own since 2026-12-19, made in code:
  // scripts/deathstar2-ilm.mjs, its dish where stationFx.js's DISH says)
  deathstar2: { url: '/models/galaxy/deathstar2.glb', nose: 0 },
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
  tiedefender: IMPERIAL.tiedefender,
  // (the Eta-2 is Petri Liuhto's Jedi Star Fighter since the hero-ship lane:
  // 369,032 triangles, its 2,048 and 1,024 maps and tangents as they came,
  // nose to +z; its 73,798-triangle light cut on mid and low, and from
  // MID_REACH on a desktop, docs/assets/hero-ships.md)
  eta2: { url: '/models/galaxy/hero/eta2.glb', nose: 0, asMade: true, mid: '/models/galaxy/hero/eta2.lo.glb' },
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
  slave1: '/models/galaxy/surface/slave1.lod1.glb',
  scimitar: '/models/galaxy/surface/scimitar.lod1.glb',
};
const LIGHT_DETAILS = new Set(['low', 'mid']);
// And the stations' light cuts, which low and mid draw in place of the plain
// one: the second Death Star's ~54k triangles with its maps at 1,024 and 2,048
// (scripts/deathstar2-ilm.mjs), against the plain cut's ~161k.
export const LIGHT_STATIONS = { deathstar2: '/models/galaxy/deathstar2.lo.glb' };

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
const SURFACE_FILES = { ywing: 'ywing', uwing: 'uwing', n1: 'n1fighter', arc170: 'arc170', vulture: 'vulture', trifighter: 'trifighter', cloudcar: 'cloudcar', vwing: 'vwing', hyena: 'hyena' };
export const HIGH_CUTS = Object.fromEntries(Object.entries(SURFACE_FILES).map(([kind, file]) => [kind, { url: `/models/galaxy/surface/${file}.glb`, nose: 0 }]));

// The Nebulon-B's close-up cut: the game's own frigate at its first LOD
// (16,029 triangles, `_source`: lab/assets/bf2017/web/models.jsonl) with its
// engine and its lights and 1,024 maps (scripts/bf2017-fleet.mjs's hq/nebulon
// row, over Daniel Andersson's), which holds up with a fighter flying along
// its hull. Only a desktop with a graphics card loads it (detail high or
// ultra); a laptop or a phone keeps the lighter one. It has its own far-off
// copy, since the plain one's, fitted to this hull's box, would sit wrong on
// it (scripts/galaxy-lod.mjs hq/<kind>). The battles' subsystems, batteries
// and hulls (universe/wars.js) are shares of the ship's length, so they hold
// on either cut. nose: as each comes. (The Star Destroyer's close-up cut was
// Daniel Andersson's too; it is the kit's ultra cut below since, lane S1.)
// The Delta-7's and IG-2000's close-up cuts are their Sketchfab originals at
// the archive's own 2,048 maps (scripts/sketchfab-galaxy.mjs delta7hq,
// ig2000hq): the same mesh and nose as the plain cuts, whose maps are 512.
export const HQ = {
  nebulon: { url: '/models/galaxy/hq/nebulon.glb', nose: Math.PI }, // (bow to -z as it comes, as the plain cut's)
  delta7: { url: '/models/galaxy/hq/delta7.glb', nose: 0 },
  ig2000: { url: '/models/galaxy/hq/ig2000.glb', nose: 0 },
};
// The kits' ultra cuts (lane S1: scripts/bf2017-space.mjs --fleet --ultra,
// bf2017-fleet.mjs's `ultra` rows): each capital at its own cap by its length
// (the Star Destroyer's 1,600 m the whole 60,000 triangles, a corvette's no
// less than 8,000; `_source`: bf2017-space.mjs's capOf) with every map at the
// game's own 1,024, in the bucket (scripts/assets-publish.mjs), loaded on a
// desktop (high and ultra) since the space fidelity design (2026-10-15): the
// fleet's cut carries its maps at 256 and 128 (bf2017-space.mjs's FLEET_CUT),
// a texel to several metres of a Star Destroyer, which is why the war's
// capitals read blurred close up; a phone and a laptop keep that cut. The
// same hulls as the fleet's cuts, so each keeps its far-off copy. (What a
// desktop pays: the Star Destroyer's 21.6 MB, about 160 MB of graphics
// memory at 1,024, by lib/glbTextures' count: the design names the lighter
// `high` cut, 1,024 colour and 512 data maps at the fleet's triangles, as the
// owner's next desktop run.)
export const ULTRA = {
  moncal: '/models/galaxy/moncal.ultra.glb',
  venator: '/models/galaxy/venator.ultra.glb',
  corvette: '/models/galaxy/corvette.ultra.glb',
  providence: '/models/galaxy/providence.ultra.glb',
};
// And the Death Stars' finest cuts, loaded only on the strongest graphics
// (ultra), as the planets' biggest maps are: the first's 4096-pixel maps
// (scripts/deathstar-hd.mjs), the second's ~495k-triangle cut with its hull
// maps to 8,192 (scripts/deathstar2-ilm.mjs; GPU-compressed, about 140 MB of
// graphics memory). Each keeps the plain cut's far-off copy (and the first
// Death Star none: the world draws its sphere).
// The bucket's best (2026-12-15, docs/assets/bucket-best.md): what Ultra
// draws once a ship of the kind is up close, each the game's own model at
// full detail from the owner's bucket. The fighters' surface `.ultra.glb`
// (lane V's: the game's LOD 0, its maps at the game's size, 2,048), where
// High keeps the plain surface cut (LOD 0 or 1, 1,024 maps) and Mid and Low
// the game's light LOD of the same model; and the capitals' max cuts
// (scripts/bf2017-fleet.mjs --max: every part of the kit at LOD 0, nothing
// simplified, every map the library's native master as UASTC), where High
// keeps the kit's capped ultra cut above and Mid and Low the fleet's cut.
// Ultra arrives on the High file and takes this one in place once it lands
// (createModels' loadMax). The first system waits for both behind the veil.
// (the four whose game maps are larger than the web tier's 2,048 take their
// `.max.glb`, that ultra cut with those maps at 4,096 from the library:
// scripts/bf2017-native-up.mjs)
const NATIVE_UP = new Set(['xwing', 'ywing', 'arc170', 'vwing']);
export const MAX = {
  ...Object.fromEntries(Object.entries({ ...SURFACE_FILES, slave1: 'slave1', scimitar: 'scimitar' }).map(([kind, file]) => [kind, `/models/galaxy/surface/${file}.${NATIVE_UP.has(file) ? 'max' : 'ultra'}.glb`])),
  venator: '/models/galaxy/venator.max.glb',
  moncal: '/models/galaxy/moncal.max.glb',
  corvette: '/models/galaxy/corvette.max.glb',
};
export const HD_MAPS = {
  deathstar: '/models/universe/death-star.hq.glb',
  deathstar2: '/models/galaxy/deathstar2.hq.glb',
};
// The SHORT ships' finest cuts (2026-12-15, scripts/ship-maps-bake.mjs):
// each ship's own file, its mesh, UVs and colour maps byte for byte, with a
// normal and a metal-rough map made from its colour wherever it had none,
// drawn on High and Ultra (over any cut above); Mid and Low keep the old
// file and its plates. A row is a file for both levels, or one a level. Such
// a row is `asMade` and `ownMaps`: its maps are the truth, and the plates
// dress only its bare hull, and lay their detail over a colour map under
// 1,024 (hullPlates.js's bindPlates, `own`).
export const PBR = {
  freighter: '/models/galaxy/freighter.pbr.glb',
  acclamator: '/models/galaxy/acclamator.pbr.glb',
  deathstar: { high: '/models/universe/death-star.pbr.glb', ultra: '/models/universe/death-star.hq.pbr.glb' },
};
const HQ_DETAILS = new Set(['high', 'ultra']);
// (a table of kind → url laid over the models that have the kind, the same nose)
const over = (models, table) => Object.fromEntries(Object.entries(table).filter(([k]) => models[k]).map(([k, url]) => [k, { ...models[k], url }]));
// (over the row it stands on, so its nose and far copy hold; no `max` above it)
const finest = (models, detail) => ({ ...models, ...Object.fromEntries(Object.entries(PBR).filter(([k, url]) => models[k] && (typeof url === 'string' || url[detail])).map(([k, url]) => [k, { ...models[k], max: undefined, url: typeof url === 'string' ? url : url[detail], asMade: true, ownMaps: true }])) });
export const withHq = (models, detail) =>
  HQ_DETAILS.has(detail)
    ? finest({
        ...models,
        ...Object.fromEntries(Object.entries(HQ).filter(([k]) => models[k]).map(([k, d]) => [k, { url: d.url, nose: d.nose, hq: true }])),
        ...Object.fromEntries(Object.entries(HIGH_CUTS).filter(([k]) => models[k]).map(([k, d]) => [k, { ...models[k], url: d.url, nose: d.nose, farNose: models[k].nose }])),
        ...over(models, ULTRA),
        // (the whole Falcon near the camera, the one you fly: lib/heroFile.js; its far copy is the small cut’s on every tier)
        ...over(models, { falcon: heroFile('falcon', FLEET_FALCON, detail) }),
        ...(detail === 'ultra' ? over(models, HD_MAPS) : {}),
        ...(detail === 'ultra' ? Object.fromEntries(Object.entries(MAX).filter(([k]) => models[k]).map(([k, max]) => [k, { ...models[k], ...(HIGH_CUTS[k] ? { url: HIGH_CUTS[k].url, nose: 0, farNose: models[k].nose } : ULTRA[k] ? { url: ULTRA[k] } : {}), max }])) : {}),
      }, detail)
    : LIGHT_DETAILS.has(detail)
      ? { ...models, ...over(models, LIGHT_CUTS), ...over(models, LIGHT_STATIONS) }
      : models;
// Ships made again with Meshy (the ship-models lane, 2026-12-16: from
// multi-view reference pictures at 4K geometry and 8K maps, packed by
// scripts/gen3d/web.mjs), each fitted to its old file's nose, size and place,
// so it stands in its row on every level: the ultra cut on Ultra, hq on High,
// the plain one on Mid, lo on Low. Their maps are the truth (`asMade`,
// `ownMaps`). REMADE_ON false puts every old file back.
export const REMADE_ON = true;
export const REMADE = { twilight: 'ship-twilight', naboocruiser: 'ship-naboocruiser', shuttle: 'ship-shuttle', gozanti: 'ship-gozanti', transport: 'ship-transport', lightcruiser: 'ship-lightcruiser', zeta: 'ship-zeta' };
// (not the Lucrehulk: its 18 turrets are the old file's own `CannonA` parts, split at load by
// capitalFoes.js and placed by capitalHardpoints.js; its one-mesh remake, gen3d/ship-lucrehulk,
// waits until it carries those cannon as named parts in the same places)
const REMADE_CUT = { ultra: '.ultra', high: '.hq', mid: '', low: '.lo' };
export const remadeUrl = (kind, detail) => `/models/gen3d/${REMADE[kind]}${REMADE_CUT[detail] ?? ''}.glb`;
const remade = (models, detail) => (REMADE_ON ? { ...models, ...Object.fromEntries(Object.keys(REMADE).filter((k) => models[k]).map((k) => [k, { ...models[k], url: remadeUrl(k, detail), max: undefined, asMade: true, ownMaps: true }])) } : models);
// the models as a device of this detail loads them (MODELS is this device's)
const LIGHT = { ...MODELS };
export const modelsAt = (detail) => remade(withHq(LIGHT, detail), detail);
Object.assign(MODELS, modelsAt(device().detail));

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
// A row's `mid` cut between its model and its far copy, from this many
// times its size: its light cut (`.lo.glb`), only where a device draws the
// full model (high and ultra: elsewhere the loader already fetched the light
// cut as the model; a cut of another name would be stepped to on every
// tier). At 6 lengths a 9.6 m fighter is about 150 pixels long on a 1080p
// screen.
export const MID_REACH = 6;
export const midOf = (def, detail = device().detail) => (def?.mid && (HQ_DETAILS.has(detail) || !def.mid.endsWith('.lo.glb')) ? def.mid : null);
export const lodUrl = (kind, models = MODELS) => (models[kind] && kind !== 'deathstar' ? (imperialHull(kind, 'far')?.url ?? `/models/galaxy/lod/${models[kind].hq ? 'hq/' : ''}${kind}.glb`) : null);
// A kind's far copy as another map flies it, whole and at every range: the
// universe map's fleet (universe/glbFleet.js, through galaxy/shared/models.js),
// where a fighter is a few pixels long. The file lodUrl names, and the turn
// that brings it nose to +z: the one it was baked with (a desktop's
// fighter's `farNose`, the fleet file's), as fitLod turns it here.
export const farCut = (kind) => {
  const imperial = imperialHull(kind, 'far');
  if (imperial) return imperial;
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
// enough to bloom, nothing mirror-shiny, a bare hull grey (a row that is
// `asMade` keeps its surfaces as they were made, its glow alone turned up:
// a map is the truth, and the clamp would scale every texel of it; the
// X-wing's glass, rough 0.04, and its steel are what its cut gave them)
export async function finishShip(kind, root, def = MODELS[kind] ?? {}) {
  const { asMade = false, ownMaps = false } = def;
  paintCapital(root, kind);
  await plateShip(root, kind, { ownMaps });
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      // (a material the capital restore baked keeps its maps, roughness and per-material glow, 8.5 to 10.5 on the drives)
      if (m.userData.capitalRestore) continue;
      if (bare(m) && !asMade) {
        m.color.copy(HULL);
        if ('metalness' in m) m.metalness = Math.max(m.metalness, 0.45);
        if ('roughness' in m) m.roughness = Math.min(m.roughness, 0.6);
      }
      if ('roughness' in m && !asMade && !m.userData.plated) m.roughness = Math.min(Math.max(m.roughness ?? 1, 0.35), 0.75);
      if (!m.userData.hull && /glow|light|engine/i.test(m.name) && m.emissive) {
        if (m.emissive.getHex() === 0) m.emissive.copy(m.color);
        m.emissiveIntensity = 3.2;
      } else if (!m.userData.hull && m.emissiveMap) m.emissiveIntensity = 2.2;
    }
  });
  // (every layer the file holds bound, in its colour space, sharp, in shadow: lib/three/shipLook.js)
  dressShip(root, { anisotropy: budget().aniso });
  // (the first Death Star's trench cut to the one the ship flies, on every level: deathStarTrench.js)
  if (kind === 'deathstar') dressDeathStar(root);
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
    if (!o.isMesh || o.userData.imperialExhaust) return;
    const swap = (m) => {
      if (!swapped.has(m)) {
        const n = m.clone();
        if (n.color && n.toneMapped !== false && (n.userData.hull || !/glow|light|engine/i.test(n.name))) n.color.multiply(c);
        swapped.set(m, n);
      }
      return swapped.get(m);
    };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
  return [...swapped.values()];
}

// a loaded model's geometry, materials and maps let go of on the graphics chip
function freeHolder(holder) {
  holder.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
      m.dispose();
    }
  });
}

// triangles kept of a hull made from a drawn model (a capital ship's wants its wings' edges)
const DRAWN_HULL_TRIS = 2500;

// a slice of the page's spare time (a timer where there's no such thing)
const idle = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(fn, 0));
const unidle = (id) => (typeof requestIdleCallback === 'function' ? cancelIdleCallback(id) : clearTimeout(id));

// (`load` is the page's one parse of a file, gltfCache.js; a test hands in its own)
// (`hulls` is the hit shapes’ loader, hulls.js, reading MODELS’s rows for the HQ cut; a test hands in its own)
export function createModels({ prepare = null, plate = null, load: fetchModel = loadGLTF, hulls = createHulls({ models: MODELS }) } = {}) {
  const loaded = new Map(); // kind → { holder, size, fit } (a loaded model, normalised)
  const lods = new Map(); // kind → the LOD's scene, in the shared material
  const mids = new Map(); // kind → its `mid` cut's holder, fitted like the full model and warmed
  const lodReady = new Map(); // kind → its holder, fitted like the full model and warmed
  const lodLoading = new Set();
  const lodMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 });
  const loading = new Map(); // kind → Promise
  const built = new Map(); // kind → { model (buildGalaxyShip's), holder, size }
  const slots = [];
  const queue = []; // kinds to build ahead (prebuild)
  let slice = 0; // the idle callback that builds the next
  const lost = new Set(); // Imperial kinds whose files never came
  let dead = false;
  // An Imperial ship is never drawn built in code while its files are on
  // their way: its slot waits for the far mesh, a few tens of kilobytes.
  const standIn = (kind) => (IMPERIAL[kind] && !lost.has(kind) ? null : (template(kind) ?? template(STAND_IN[kind])));

  // Start with the small file so even a slow link can show a painted
  // squadron. Each cut takes the slot independently as it warms.
  const loadImperial = (kind, cuts) => {
    const levels = [];
    const p = Promise.all(cuts.reverse().map(async (cut) => {
      const model = await imperialModel(kind, cut, fetchModel, true, { plate }).catch(() => null);
      if (!model) return;
      try {
        // Only Low uses the single distant mesh as its close ship too.
        // Retain its vertex colours and share the fleet’s small maps.
        if (!dead && kind === 'destroyer' && cuts.length === 1) await plateShip(model.holder, kind, { size: 512 });
        if (!dead && prepare) await prepare(model.holder);
      } catch {
        freeImperial(model);
        return;
      }
      if (dead) return freeImperial(model);
      levels.push(model);
      levels.sort((a, b) => a.distance - b.distance);
      loaded.set(kind, { ...levels[0], levels });
      for (const slot of slots) if (slot.kind === kind) fill(slot);
    })).then(() => {
      // Neither file came (offline, a bucket down): only then the built one.
      if (dead || levels.length) return;
      lost.add(kind);
      for (const slot of slots) if (slot.kind === kind) fill(slot);
    });
    loading.set(kind, p);
    return p;
  };

  const load = (kind) => {
    const def = MODELS[kind];
    if (!def || loading.has(kind)) return loading.get(kind);
    const cuts = imperialCuts(kind, LOD_NEAR);
    if (cuts.length) return loadImperial(kind, cuts);
    // (the parse is the page's, shared with the fleets and the planets' models: this
    // works on a copy of it, which finishShip and normalise change as they like)
    const far = loadLod(kind);
    const near = fetchModel(def.url)
      .then((gltf) => (gltf && !dead ? cloneScene(gltf) : null))
      .then(async (root) => {
        if (!root) return;
        await finishShip(kind, root, def);
        if (dead) return;
        const n = normalise(root, def.nose, kind);
        // (a skinned one's copies need bones of their own: SkeletonUtils)
        root.traverse((o) => o.isSkinnedMesh && (n.skinned = true));
        if (prepare) await prepare(n.holder);
        if (dead) return;
        loaded.set(kind, n);
        for (const s of slots) if (s.kind === kind && !s.real) fill(s);
        await Promise.all([fitLod(kind), loadMid(kind), loadMax(kind)]);
      })
      .catch(() => {});
    const p = Promise.all([near, far]);
    loading.set(kind, p);
    return p;
  };

  // the kind's LOD: its normals worked out (the file has none) and the one
  // material for them all, then fitted once the full model's here too
  // a row's `mid` cut, in its own materials (tuned as the model's), put where
  // the model is, once the model's here
  const loadMid = (kind) => {
    const url = midOf(MODELS[kind]);
    const full = loaded.get(kind);
    if (!url || !full || mids.has(kind)) return;
    mids.set(kind, null); // (coming)
    return fetchModel(url)
      .then(async (gltf) => {
        if (!gltf || dead) return;
        const root = cloneScene(gltf);
        await finishShip(kind, root);
        if (dead) return;
        const holder = fitLike(root, full.fit);
        if (prepare) await prepare(holder);
        if (dead) return;
        mids.set(kind, holder);
        for (const s of slots) if (s.kind === kind && s.lod && !s.mid) fill(s);
      })
      .catch(() => {});
  };

  // a row's `max` cut (Ultra's: MAX above), fitted where the model it
  // replaces sits and warmed, then put in every slot of the kind; the cut it
  // replaces freed (its geometry and maps are the page's cached ones, uploaded
  // again if a fleet draws them later)
  const maxed = new Set();
  const loadMax = (kind) => {
    const url = MODELS[kind]?.max;
    const full = loaded.get(kind);
    if (!url || !full || full.skinned || maxed.has(kind)) return;
    maxed.add(kind);
    return fetchModel(url)
      .then(async (gltf) => {
        if (!gltf || dead) return;
        const root = cloneScene(gltf);
        await finishShip(kind, root);
        if (dead) return;
        const holder = fitLike(root, full.fit);
        if (prepare) await prepare(holder);
        if (dead || loaded.get(kind) !== full) return;
        loaded.set(kind, { ...full, holder, max: true });
        for (const s of slots) if (s.kind === kind && s.real) fill(s);
        freeHolder(full.holder);
      })
      .catch(() => {});
  };

  const loadLod = (kind) => {
    const url = lodUrl(kind);
    if (!url || lodLoading.has(kind)) return;
    lodLoading.add(kind);
    return fetchModel(url)
      .then((gltf) => {
        if (!gltf || dead) return;
        const root = gltf.scene.clone(true); // (the geometry the cache's; the material swapped on this copy only)
        paintCapital(root, kind);
        root.traverse((o) => {
          if (!o.isMesh) return;
          if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
          // (a far copy with its own maps keeps its material: scripts/galaxy-lod.mjs's TEXTURED)
          if (!o.material?.map) o.material = lodMaterial;
        });
        lods.set(kind, root);
        return fitLod(kind);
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

  // Instance matrices, unlike the geometry, belong to the slot. Drop their
  // buffers even on a progressive swap while the scene keeps drawing.
  function releaseCopy(slot) {
    if (slot.paint) for (const m of slot.paint) m.dispose();
    slot.model?.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
    });
  }

  // a slot's model: the loaded one's copy if it's here, else a copy of the
  // built stand-in (the kind's own built version, or STAND_IN's; else nothing yet)
  function fill(s) {
    const real = loaded.get(s.kind);
    const src = real ?? standIn(s.kind);
    if (!src) return;
    if (s.model) {
      releaseCopy(s);
      s.inner.remove(s.model);
    }
    let copy = src.skinned ? cloneSkinned(src.holder) : src.holder.clone(true);
    if (real?.levels) {
      const lod = new THREE.LOD();
      lod.addLevel(copy, 0);
      for (const level of real.levels.slice(1)) lod.addLevel(level.holder.clone(true), level.distance * s.size);
      lod.addLevel(new THREE.Object3D(), LOD_FAR * s.size);
      copy = lod;
    }
    if (s.tint) s.paint = tinted(copy, s.tint);
    // (the loaded model near, its LOD farther, nothing past that)
    const far = real && !s.tint && !real.skinned ? lodReady.get(s.kind) : null;
    const midCut = far ? mids.get(s.kind) : null;
    if (far) {
      const lod = new THREE.LOD();
      const [[near], [mid], [end]] = lodLevels(s.size);
      lod.addLevel(copy, near);
      if (midCut) lod.addLevel(midCut.clone(true), MID_REACH * s.size);
      lod.addLevel(far.clone(true), mid);
      lod.addLevel(new THREE.Object3D(), end);
      copy = lod;
    }
    s.model = copy;
    s.real = Boolean(real);
    s.lod = Boolean(far || real?.levels);
    s.mid = Boolean(midCut);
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
      const src = loaded.get(kind) ?? standIn(kind);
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
    slot(kind, size, { tint = null } = {}) {
      const holder = new THREE.Group();
      const inner = new THREE.Group();
      inner.scale.setScalar(size);
      holder.add(inner);
      const s = { kind, size, holder, inner, model: null, real: false, lod: false, ready: false, tint };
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
    // A snapshot for the veil. Each promise includes all the cuts the
    // slots will take, even those requested once the close model fits.
    arrivals() {
      const jobs = [...loading].map(([kind, p]) => [kind, () => p]);
      jobs.push(['hit shapes', () => hulls.ready()]);
      return jobs;
    },
    // build these kinds' templates ahead, for the slots of a system about to be
    // built (they flew as the loaded model's stand-in, or are the built ship itself)
    prebuild(kinds) {
      if (dead) return;
      hulls.want(kinds);
      for (const k of kinds) {
        const kind = BUILT.has(k) ? k : STAND_IN[k];
        if (kind && BUILT.has(kind) && !IMPERIAL[k] && !built.has(kind) && !loaded.has(k) && !queue.includes(kind)) queue.push(kind);
      }
      if (queue.length && !slice) slice = idle(buildNext);
    },
    // the hit shapes, for the battle (Hull | null by kind)
    hulls: shapes,
    // The first sun follows the nearest visible capital across slot swaps.
    get slots() {
      return slots;
    },
    // how many templates are built (for the tests)
    get builtCount() {
      return built.size;
    },
    loaded: (kind) => loaded.has(kind),
    // let a slot go (its holder off the scene; the shared parts stay)
    drop(s) {
      releaseCopy(s);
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
      for (const s of slots) {
        releaseCopy(s);
        s.holder.removeFromParent();
      }
      slots.length = 0;
      for (const b of built.values()) {
        b.model.dispose();
        b.holder.traverse((o) => o.isMesh && o.geometry.dispose());
      }
      built.clear();
      // (a loaded model's geometry and textures are the page's cached ones, shared with
      // the fleets: freed with this scene, uploaded again if something draws them later)
      for (const l of loaded.values()) {
        if (l.levels) {
          l.levels.forEach(freeImperial);
          continue;
        }
        freeHolder(l.holder);
      }
      loaded.clear();
      for (const l of lods.values()) l.traverse((o) => o.isMesh && o.geometry.dispose());
      lods.clear();
      lodReady.clear();
      // (a mid cut's geometry and maps are the page's cached ones, freed as a loaded model's are)
      for (const h of mids.values()) {
        h?.traverse((o) => {
          if (!o.isMesh) return;
          o.geometry.dispose();
          for (const v of Object.values(o.material)) if (v?.isTexture) v.dispose();
          o.material.dispose();
        });
      }
      mids.clear();
      lodMaterial.dispose();
    },
  };
}
