// The universe map in WebGL: the planets on a tilted disc among the stars,
// a faint orbit for each, and the planets' names as DOM buttons that React
// renders once and the scene moves as it draws (nothing re-renders per
// frame).
//
// Two ways to get round it:
// - With no ship picked, the camera flies between the planets (flight.js
//   does the numbers), a drag turns the map and a click picks a planet.
// - With a ship (Rick's cruiser, Luke's X-wing, the Falcon or Walt and
//   Jesse's RV), you fly it, Battlefront's way, free all the way round (it
//   loops, rolls and flies upside down): W and S for the throttle, A and D
//   to roll, the arrows to swing the nose left and right and pull it up and
//   down, Space to boost, F (held) to fire, T (Shift+T back) to switch
//   target, or drag on the map like a stick (a mouse swings the nose, a
//   finger turns it and works the throttle, with buttons to pull the nose up
//   and down). Let go and it rolls itself back upright. How quick each of
//   those is, and more (A and D can turn instead), is the visitor's to set
//   (controls.js, FlightSettings.jsx). The camera rides behind it, rolling
//   with it and swinging round after it, or, with V, you sit in the cockpit
//   (the intro's, cockpit/vehicles, drawn over the world from the pilot's
//   seat; the choice is kept between visits).
//   Fly close to a planet and you're at it (the panel shows its card); pick
//   one from its name or by clicking it and the ship flies itself there,
//   by the drive picked on the nav map (M, or the map button: NavMap.jsx,
//   nav.js): a jump to lightspeed that brings it out parked there
//   (hyperspeed, J for the place picked), or the autopilot on super speed
//   (the pulse drive pushed past itself) or cruising. The nav map can pull
//   back to the whole map in 3D, too. ship.js has the physics. A new ship starts
//   in the Core above the home system's edge, Tempest behind it, on a side of
//   its own, unless a place is picked or linked or it was flown before: then
//   there, or where it was left (arrival/firstMinute.js, which saves it).
//   Out past the home system is deep space (deep.js, deepspace.js), vast:
//   the fandoms' planets are out in their neighbourhoods (neighbourhoods.js), each
//   only a star until you come near it (farStars.js), as the galaxy's other
//   systems are, its name showing where you look, with
//   wonders between them, all reached on the pulse drive (click a wonder
//   and the ship takes you: ship.js's autopilot). You're not alone: traffic
//   (traffic.js), hunters after you (hunters.js, flown by hunterRules.js:
//   the Empire, the Federation, the Council of Ricks, more of them the more
//   trouble you make and nobody new while your shields are low; they steer
//   round the planets, which are cover; a pack that drops in ahead of you on
//   the way somewhere interdicts you: the pulse drive is cut to the boost
//   while they're on you, 40 s at most), with shields that take their hits
//   and come back, and now and then the director (director.js) sets
//   something going (setpieces.js: a Star Destroyer jumping in, portals, a
//   comet; a convoy, someone in distress; a supernova, far off). The guns
//   lock on to a hunter ahead (targeting.js) and a HUD over the canvas
//   (UniverseMap.jsx) shows the gun line, the lock, the lead to shoot at
//   and the way to wherever you're going. Fly into a wonder too fast and
//   it's a crash of its own kind: the Citadel takes you on into its world,
//   a star burns you back, a giant takes you down into its clouds. The
//   black hole, the Maw, pulls you in as you come near it, and past its
//   point of no return (maw.js) you watch your ship spiral down it from a
//   way off, then go in after it (infall.js draws the fall), and the page
//   goes on to what's beyond.
//   The ship flies as it came from its yard (outfit.js): a paint job on its
//   hull, glow and shots (livery.js) is all the hangar puts on it; the
//   skill tree and its core systems' tiers change how it flies and fights
//   (ship.js's tune). The autopilot flies it as it came, so it still stops
//   where it means to.
//   Gone online (online/), the other visitors flying it are here too
//   (online/pilots.js): their ships and callsigns, and their shots; the guns
//   lock on to anyone who isn't your ally (nor just back from being shot
//   down), a hit comes off their shields (they're told, and take it
//   themselves), and theirs off yours. The hunters after each pilot are in
//   everyone's sky: yours go out to the others (net.pack), theirs are
//   drawn here and can be shot at, the hit told to whoever they're after.
//
// A scene module, a world on the world runtime through ./module.js: create(
// canvas, ctx) draws with the runtime’s renderer (ctx.rt.gfx: the runtime
// sizes it, paces it and tells it the quality level, lowerQuality(level))
// and returns { ready, prepare, resize, render, update, setVisible,
//   lowerQuality, hover, dive, escape, whole, boost, climb, fire, dispose }.
// Props: selected (an id or null), ship (a crew id or null), loadout (its
// paint job: outfit.js's, which it wears), controls (the
// visitor's flying settings: controls.js), labels (a ref
// to { id: element }), stick (a ref to the steering ring), alt (a ref to the
// height gauge), shield (a ref to the shields bar), hud (a ref to the
// targeting HUD's box: the reticle, the lock, the lead and the nav bracket
// are its children), net (online/client.js's link to the other pilots, or
// null), tags (a ref to the box their callsigns go in), frozen (the page
// is leaving: stop drawing), covered (the menu's opaque still is over the
// whole page: stepped, not drawn, ./underStill.js; the 'uncovered' event
// says a fresh frame is drawn under it), onPick(id), onOpen(id) (a station's sign was
// clicked: go to its page), onEvent(event), onLand(), onCrash(id, page) (the ship
// went into a planet or a station too fast and the impact has played, or
// fell into the black hole and is gone: true if the page goes on into its
// page, or on through to what's beyond the hole, so the ship doesn't come back;
// `page`, where a wonder with a page of its own goes instead).

import * as THREE from 'three';
import { EMOTES } from '../../lib/emote';
import { prepareFlightCabin } from '../cockpit/flightCabin';
import { capturePointer } from '../../lib/pointer';
import { local as remembered } from '../../lib/hooks';
import { plan as cockpitPlan } from '../cockpit/timeline';
import { freeKit } from '../cockpit/kit';
import { bindRig, shipLight } from '../cockpit/rigLights';
import { createSeatProbe, createSeatSky, seatProbeLevel } from './seatProbe';
import { audioContext } from '../../lib/audio';
import { clamp01, disposeTree, easeOut, fitRatio, maxSide, precompile, precompilePasses, singlePass, texturesUnder } from '../../lib/three/renderer';
import { prepareScene, uploadSlices } from '../../lib/three/gpuWork';
import { calibrate, calibrationKey, frameTime, recall, remember } from '../../lib/three/calibrate';
import { prepFrame, readingIn } from './prepFrame';
import { breather } from '../../lib/breathe';
import { foreground } from '../../lib/foreground';
import { forgetShip, shipMounted, shipPending } from '../../lib/shipReady';
import { setJumpShip } from '../../lib/jumpShip';
import { settle as settleWithin } from '../../lib/settle';
import { device, holdMeasured, holdsSharp, measuresAuto, pixelRatio, quality as qualityNow } from '../../lib/device';
import { handheld } from '../../lib/handheld';
import { stepAt } from './qualityStep';
import { borrow } from './borrow';
import { DIVE_MS, FOV, camFollowK, cover, cameraFrom, focusPose, overviewPose, overviewYaw, poseAt, startFlight, worldPos } from './flight';
import { diveOf, undiveOf } from './dive';
import { createChaseFollow } from './chaseFollow';
import { FLIGHT_FEEL, HITSTOP, SCRAPE_SHAKE, chaseViewOf, cockpitViewOf, driveShip, feelSpeed, lensOf, poseShip, rushOf, swapFlight } from './flightRig';
import { boostingAt, dustToward, fadeFlare, fadeKick, flareShown, readSpeed, shakeAtLeast } from './speedLook';
import { GLANCE, catchUp, fightSteps, glanceShip } from './handling';
import { scrapeK, scrapeSound } from './scrapeSound';
import { easeOpen, sameOpen } from './openPart';
import { layoutSceneLabels, noseClear } from './sceneLabels';
import { BODIES, EARTH, ORDER, POSITIONS, REACH, RIM, SECTORS, SECTOR_OF, SUN, inExpanse, mapSectorOf, sectorOf } from './layout';
import { HOME_SPREAD, SUN_SCALE } from './scale';
import { MODEL_PLANETS, buildPlanet, growsIn, loadModels, loadTextures, orbitSolids } from './planets';
import { detailLevel } from '../../lib/detail';
import { createLazy, standIn, wanted as nearEnough } from './nearby';
import { loadSteps } from './loadSteps';
import { buildSun } from './sun';
import { placeSun } from './solarLimb';
import { createSolarBodies } from './solarDraw';
import { SOLAR_SOLIDS } from './solarGoals';
import { SOLAR_BODIES, SOLAR_PLANETS } from './solarSystem';
import { createMainBelt } from './mainBeltDraw';
import { createOuterSystem } from './outerDraw';
import { MAP_LENS, aberrationFor, createPost, createSpaceEnvironment } from './post';
import { createUniverseRtPtAdapter, reflectionsAsked } from './rtPtAdapter';
import { universeVideo } from '../../lib/videoLook';
import { grainFor } from '../../lib/three/noise';
import { createRelativeDraw } from './relative';
import { orbits } from './stationOrbits';
import { solarRadius } from './stellarImage';
import { createLensCover, lensStar } from './stellarLens';
import { createFlare, flareWeight } from '../../lib/three/flare';
import { sunShareOf } from '../../lib/three/exposure';
import { exposureOf, meteredExposure } from '../../lib/three/filmTone';
import { frameFade } from '../../lib/three/light/shafts';
import { DUST, createDustLight, gainOf, mediumAt } from './dustLight';
import { createSpeedFeel, feltBy } from '../../lib/flight/speedFeel';
import { createSpeedFx, hazeFrom, rushFrom } from '../../lib/three/speedFx';
import { createShots } from './shotForms';
import { BOLT_COLOURS, shotLook } from './shotLooks';
import { joinPicture } from '../../lib/three/picture';
import { turnToward } from '../../lib/three/light/turn';
import { createFeel, feelGroups } from '../../lib/three/feel';
import { feelSettings } from '../../lib/feel/settings';
import { createCockpitFeel } from '../../lib/flight/cockpitFeel';
import { bySize, createFelt, createFilm, createKick, criticalVignette, lossHold, lossView, padsInUse } from '../../lib/feel/felt';
import { fightState } from '../../runtime/hud/fightState';
import { THROUGH } from '../../lib/combat/flight/shipDamage';
import { bloomGroups } from '../../lib/three/bloom';
import { createImpacts, impactGroups } from '../../lib/impact';
import { debugOn, debugPanel } from '../../lib/debugPanel';
import { LEAN, OPEN_SPACE, OVERDRIVE, PLANETS, SHIP, SOLIDS, autopilot, clearPark, crashLoud, cruiseOf, forward, headingTo, helmAgility, hullFlight, holdReach, isPlace, noseOf, orbiting, parkAt, pulsedSpace, spawn, step } from './ship';
import { createFlownHelm, holdsOne } from './ships/flownHelm';
import { lostOf, panelOf, shieldOf, strikeHer, wornOf } from './ships/flownHits';
import { CAPITAL_AIM, capitalShotSpec, isTieLaunchCraft, selectDestroyerMuzzles } from './ships/destroyerCombat';
import { coreStats } from './ships/profiles';
import { outsideHere } from './ships/whereSheIs';
import { setOutside } from '../../runtime/imperial/outsideState';
import { SHOWS_FROM, jumpSize } from './ships/looks';
import { areaOf, galaxyNote, regionNote } from './regionOf'; // (the market's areaOf, with the Expanse's regions handed in)
import { distanceOf } from './market/areas';
import { harvest } from './market/harvest';
import { DEAL, EVENT_SHOCKS, cacheYield, dealAt, eventShock } from './market/events';
import { minutesLeft, nearStation, shortNews, stationSystems } from './market/shortage';
import { regenOf, wearAfter } from './ships/repairs';
import { createAidPlay } from './aidPlay';
import { dockFee, holdWorth, payout } from './market/sinks';
import { ABOARD_WORDS, CHART_WORDS, DOCK_WORDS, EXPLORE, FOOT_WORDS, HOLD, HOME_WORDS, LAND_WORDS, MARKET, SHIP_NAMES, SIGNS, STATION_ACTS, THINGS } from './words';
import { flyOffer, homeMarks, homePlaces } from './homeMarks';
import { nextHome } from './nextHome';
import { paintHomeNames } from './homeNames';
import { createHomeLanding } from './homeLanding';
import { bayMeets, fliesIn, screenUrl } from './places/homeBays';
import { createPressHeld, wantsDockCode } from './places/pressHeld';
import { createRefusal } from './places/refusal';
import { aboardOf } from './aboard/index';
import { spotSign } from './places/homeWords';
import { takeBack } from '../../lib/homeLanded';
import { GOODS, goodName } from './market/goods';
import { createScanner } from './explore/scanner';
import { PATROL, inspect, labEvery, labStep, patrolScan, portalReady, r2Patch, rangeOf } from './signatures';
import { dropPod, nearPod, podSpace, recoverInto, settlePod } from './signatures/pod';
import { promptOrder } from './promptOrder';
import { worthOf } from './explore/values';
import { placeMarket, stationFor } from './market/trade';
import { parseSectorKey, parseSpaceId, sectorAt } from '../../lib/space/address.js';
import { rowAt } from '../expanse/shared/gen';
import { HYPER, destinationById, formatDistance, parkFor, riftExit, wayHome as wayHomeOf } from './nav';
import { pilotId } from './pilotGoal';
import { FACTIONS, HUNTER_KINDS, NAMES, createHunters } from './hunters';
import { createLedger } from '../../lib/npc/ledger';
import { backLine, castWordOf, createSpaceCast, downLine, labelOf as castLabel, spaceLines } from './spaceCast';
import { shipVelocity } from './hunterRules';
import { difficultyOf } from './difficulty';
import { createSliver } from './director';
import { AHEAD_OF, crewAt, factionsOf, kindsOf, lawAt, pick as pickFaction, sideAt, sideFor, sideOf, wingOf } from './sides';
import { FOOT_FOV, TROOPS } from './foot';
import { GLB, createFleet } from './glbFleet';
import { createHullBuilds } from '../../lib/combat/hullBuilds';
import { createHitHulls } from './hitHulls';
import { createStruck } from './struck';
import { createHitFx } from '../../lib/three/fx/hitFx';
import { createHullScars, scarTexture } from '../../lib/three/fx/hullScars';
import { ECLIPSE } from './eclipse';
import { createKeyShade } from './keyShade';
import { createSetPieces } from './setpieces';
import { createLeviathans } from './leviathans';
import { createMeteors } from './meteors';
import { createMines } from './mines';
import { createExistingPlay } from './events/playExisting';
import { createFarPlay, createFightsPlay, createHerdsPlay, createSignalsPlay, createSweepsPlay, createWorkPlay } from './events/players';
import { createSceneEvents } from './events/sceneEvents';
import { DEBRIS_DRIFT, SKY_FAR, buildDeepSpace } from './deepspace';
import { FAR_SLOTS, FAR_STARS, createFarStars } from './farStars';
import { tonesOf } from './planetTone';
import { universeBudget } from './budget';
import { createLandmarks } from './landmarks';
import { createMapSky } from './mapSky';
import { SKY_REFLECT, createSkyReflect, reflectTier } from './skyReflect';
import { spaceLightAt } from './sky/place';
import { RING_CLEAR, createTwinkle, lightOf } from './sky/twinkle';
import { expanseNebulae } from './nebula/expanse';
import { aimFrom, jumpCoversFlight, jumpLock, jumpPhase, nameNear, nameShows } from './aim';
import { wonderTags } from './wonderTags';
import { aligned, steerToward } from '../galaxy/space';
import { createSectorPortals } from './sectorPortals';
import { createOddityScene } from './oddityScene';
import { CROSS, GUN, gunHit, gunTransit } from './gunPortal';
import { gunCatch, gunPull, gunPullAt, pullHand } from './gunPull';
import { createGunPortal } from './gunPortalFx';
import { CREW_JUMP, createJumpDoor } from './shared/jump';
import { createJumpRun } from './jumpRun';
import { createArrivalHold } from './arrivalHold';
import { createUnderStill } from './underStill';
import { setScreenCover } from '../../lib/screenCover';
import { alignInput, lengthOf, paceOf } from '../../lib/flight/jump';
import { HOLD_AT, JOIN, clearAfter } from '../hyperspace3d/timeline';
import { PORTALS, curveHold, portalHit, transit } from './portals';
import { ROCK_RELIEF } from '../../lib/three/rock';
import { ROCK_HIT, boxOf, nearBox, nearRing, rockDamage, rockGrid, sweep, toBelt, worldRing } from './rockHits';
import { createFarFights, fightLabel } from './farFights';
import { createWhere } from './whereNow';
import { createTrench } from './trench';
import { PHONE, createPhone } from './phone';
import { createSupernovae } from './supernova';
import { DEEP, DEEP_MOVERS, WONDERS, openness, reachOf, wonderById } from './deep';
import { HOLE_LIGHT, KEY as KEY_FULL, LIGHTS, STARS as LIT_STARS, dayYaw, holeLight, keyEase as keyTurn, lightAt, sunFor } from './lighting';
import { readSkyLevel } from './skyLevel';
import { lightMode, lightPlan } from './lightMode';
import { MOVERS, systemOf } from './systems';
import { rampOf } from './waypoints';
import { claimWorlds, setWorldsTime } from './worldsNow';
import { createWorldCarry } from './worldCarry';
import { createCrash } from './crash';
import { bodyFlavour, flavourOf } from './crashFlavour';
import { createExplosions } from '../../lib/three/explosions';
import { createSpaceLight } from './spaceLight';
import { createInfall } from './infall';
import { DISK_N, MAW, captured, fallAt, fallWatch, plungeAt, startFall, wellOf } from './maw';
import { EAT, createMawEats } from './mawEats';
import { pullFrom } from './wellFall';
import { createEscape, strainFeel, strainFor } from './escape';
import { TRACE, traceDisk, traceTake } from './holeTrace';
import { farSide } from './farSide';
import { createPulls } from './pullScene';
import { createPortalShot } from './portalShotScene';
import { DIVE as RIFT_DIVE } from './portalShot';
import { createEmergeShot } from './emergeOutScene';
import { HEAT_WORDS, STAR_HEAT, burnOf, hotEdge } from './starHeat';
import { TYPES as TRAFFIC_TYPES, createTraffic } from './traffic';
import { createWingmen } from './wingmen';
import { createSkirmishes } from './skirmishes';
import { createBelt, createDust } from './belt';
import { LENGTH, buildShip } from './shipModels';
import { crewLooks, takeShip } from './shipLoad';
import { SEEN_MS, swapFlare, veilShip } from './shipSwap';
import { createPlumes, dressShip, goneShip, hasModel, readyShip } from './shipDress';
import { PAINTS, paintById } from './paint';
import { FASTEST, STOCK, STOCK_LOADOUT, readLoadout, statsOf } from './outfit';
import { createNpcs } from './npcs';
import { NPCS, visitorsOf } from './npcs/index';
import { addVisitor, npcStation } from './npcs/portWatch';
import { downedYou, tells } from './npcRules';
import { createStanding } from './standing';
import { vendorAt } from './market/haggle';
import { createWanted } from './wanted';
import { inThe, jurisdictionAt, jurisdictionOf } from './jurisdiction';
import { createLaw } from './law';
import { readLooks } from '../rickmorty/wardrobe/looks';
import { BUILT_KINDS, buildTraffic } from './trafficModels';
import { bayAirSound, bayClearSound, bayDoorSound, bayKlaxon, entrySound, lockSound, missileLockSound, missileWarnSound, ringSound, shipEngine, wellSound } from './sounds';
import { createRingPasses } from './ringScene';
import { AIM, aimHand, convergeFrom, nose, sideOf as sideToYou } from './targeting';
import { createFriends } from '../../lib/combat/flight/friends';
import { rockCrash, speedAfter } from '../../lib/combat/flight/debris';
import { createFlightPath, flightVelocity } from './flightPath';
import { autoFireWants } from '../../lib/combat/flight/autoFire';
import { countermeasureNote, nextMuzzle, nextWingOrder, shipVelocity as flareVelocity, subtargetNote } from '../../lib/combat/flight/tacticalControls';
import { TRACK_AFTER_SHOT, createSight, shotReach } from '../../lib/combat/flight/sight';
import { createMissileLock, homingId, stepLauncher, stepMissileLock, toneStep } from '../../lib/combat/flight/ordnance';
import { HIT_ARC, SHAKEN_FOR, nearestOf, warnStep } from '../../lib/combat/flight/incoming';
import { DEFAULTS as CONTROL_DEFAULTS, STICK, createTargetButton, dragAims, dragSteers, holdTap, keyFlies, PAD_CAPS, padActive, padAxes, padPresses, padSticks, pointBy, pointStep, steerInput, targetMem, throttleMem, throttleOff } from './controls';
import { contactPrompt, createFlightSocial } from '../../lib/ai/flightSocial';
import { readPad } from '../games/pad';
import { createPilotRadio } from './npcs/radio';
import { padInUse, setPadInUse } from '../../lib/padInUse';
import { bindingsOf } from '../../lib/input/remap';
import { pressOf } from '../../lib/input/press';
import { createChord } from '../../lib/input/chord';
import { legends } from '../../lib/input/legend';
import { createHoldToggle } from '../../lib/input/toggle';
import { GATE_HOLD, createHoldButton } from '../../lib/input/holdButton';
import { loadHands } from '../../lib/input/store';
import { priced } from '../../lib/money';
import { FOOT_PRESSES, footInputOf } from './footInput';
import { UNIVERSES, byId } from './universes';
import { SIZE as PILOT_SIZE, createPilots } from './online/pilots';
import { arsenalOf, createArmory, fan, muzzleOf } from './weapons';
import { CADENCE, createGuns, pace, shotPunch } from '../../lib/combat/flight/guns';
import { createTrips } from './trips';
import { CORE, GENS, citadelGeometry, createSiege, segmentSphere } from './siege';
import { createCitadelSiege } from './citadelSiege';
import { GUARD, STALE_MS } from './online/protocol';
import { isMate } from './online/mates';
import { createLook, letGo } from '../../runtime/look';
import { reticleState } from '../../runtime/hud/reticle';
import { createSteady } from '../../runtime/hud/steady';
import { createAbilitiesWriter } from '../../runtime/hud/cluster.js';
import { createRadar, radarHz } from '../../lib/combat/flight/radar';
import { createFrame, distText, fillFlight } from '../../runtime/hud/flight/frame.js';
import { distText as tagDist } from './online/tagRules';
import { createFlightHud } from '../../runtime/hud/flight/flightHud.js';
import { createSightLayer } from '../../runtime/hud/flight/sightLayer.js';
import { clusterView } from './clusterView';
import { createRiftFeed } from './riftFeed';
import { createRounds } from './rounds';
import { createGalaxyPowers } from './powers';
import { createPlanetPlay } from './cataclysm/play';
import { PLANET_KEY } from './cataclysm/arms';
import { createUniqueArms } from './uniqueArms';
import { chargeFor, picksFor } from './shipPowers';
import { canPower, mixPost } from './powerSeams';
import { LASER, createBolts, createFlashes } from '../galaxy/shared/fx';
import { foeSide, loadFoe } from '../galaxy/shared/capital';
import { createCapitalRoam } from './capitalRoam';
import { coneFor } from '../../lib/combat/aim';
import { flownInto, wayIn, worldName } from './landings/wayin';
import { figureVoice } from './landings/voicelines';
import { reserveLights } from './landings/lamps';
import { daylit } from './landings/daylight';
import { createSkyLight } from './landings/skyEnv';
import { setToonSky } from '../../lib/three/toonSky';
import { sayVoiced, stopVoiced } from '../../lib/voiced';
import { ENTRY, LANDABLE, airTop, entryGuess } from './entry';
import { HOLD_LINES, holdOff as holdStation } from './holdOff';
import { bayOf, hullOf, mapLength } from '../../data/hulls';
import { cursorSteer } from '../../lib/flight/cursorAim';
import { fromAngles, rotate as rotVec } from '../../lib/flight/orient';
import { hullContains, hullHalfBeam } from './capitalRules';
import { createNearMaps } from './nearMaps';
import { poseFor } from './poses';
import { REMOVER, hitRemover, hpLeft, landingOpen, newRemover, stepRemover } from './remover';
import { NX5_LEN, createRemoverView } from './removerView';
import { UNIVERSE, createExpanse, leadAsk, sectorPools } from '../expanse/shared/space';
import { leadSystem, spaceTime } from '../expanse/shared/gen';
import { createScenePlaces } from './places/scenePlaces';
import { createSceneChart } from './charted/sceneChart';
import { goneRow } from './charted/gone';
import { createFirstMinute } from './arrival/firstMinute';
import { createSceneLanding } from './landing/sceneLanding';
import { approachOf, approachStep } from './landing/approach';
import { createThingDrawers } from './things/drawers';
import { createThingPlay } from './things';
import { createCargo } from './cargo';
import { DRIFT } from './cargo/drift';
import { geometryOf as cargoShape, materialOf as cargoLook } from './cargo/pieces';
import { upgrade, warmProps } from './meshyProps';
import { reserveHull, startAhead } from './startAhead';
import { loadGLTF } from '../../lib/three/gltfCache';
import { preloadDecoders } from '../../lib/three/gltf';
import { hullMaterials } from '../../lib/three/hull/materials';
import { PAD_ACT, createPadAct } from './cargo/padAct';
import { createOreLabel } from './cargo/oreLabel';
import { mkOf } from './cargo/work';
import { planetsAround } from './places/planetsAround';
import { richFields } from './cargo/richFields';
import { CABS, CAB_HFOV, CAB_VFOV, EYE, SEAT_KEY, cabCrew, crewKey, hasCab, seatFor } from './cabs';
import { createRide } from './ride/ride';
import { createAboard, WORDS as WALK_WORDS } from './aboard/falconWalk';
import { routeDock } from './aboard/walkRoute';
import { walkOf } from './aboard/walks';
import { projectTactical } from './aboard/commandHolo';
import { canDockFlagship, canLaunchKind, createFlagshipState, escortOrderState, flagshipPatrolStep, ventralLaunchPose } from './aboard/bayLaunch';
import { createFlagshipAnchor } from './aboard/flagshipScene';
import { planShipSwitch } from './aboard/shipSwitch';
import { insideOf, vPress } from './insideOf';
import { heldBySeat } from './ride/rideRules';
import { WEAPONS } from '../../lib/arms/ship';
import { blinkLook, boardNow, seatLook, seatTravel, stepBlink, stepLean, stepSeat } from '../../lib/flight/seatSwap';
import { REST_PITCH, SIT, seatControls, seatToe } from '../../lib/flight/seatControls';
import { runtime, universeStore } from '../../runtime';
import { EARN, deedToEarn } from './economy';
import { createPayLedger, hunterEarn } from './earnRules';
import { contact, keptSpeed } from '../../lib/combat/contact';
import { createKeepOut } from '../../lib/combat/keepOut';
import { LENGTH as CAPITAL_LENGTH } from './capitalRules';
import { createCapitalLight } from './capitalLight';
import { createShipHits, ramNote, solidsWith } from './shipHits';
import { createArrivalPulse } from './arrivalPulse';

const BOLTS = 40; // shots in flight at once (a spread throws five)
const MISSILES = 8; // heavy rounds in flight at once (weapons.js)
const SIEGE_NEAR = 420; // map units from the Citadel's middle: its parts can be locked on to
const SOLO_QUIET = 4; // seconds alone on the guns with nothing after the ship before a pack comes (ride/gunnerPilot.js flies the fight)
// (seconds between shots with the trigger held: lib/combat/flight/guns.js's CADENCE)
const BOLT_COLOR = BOLT_COLOURS; // (each crew's guns' colour: shotLooks.js, which the other pilots' shots wear too)
const IDLE = 40000; // ms sitting still before the crew get bored
const SAFE = 3; // seconds after coming back when other pilots' shots don't count
const RISE_WAIT = 20000; // ms at most a ship back up out of a planet's flight waits for that planet's sector (riseTo)
const RISE_DRIFT = 50; // map units: flown further than this meanwhile, it is not put back over the planet
const HELM_FAR = 600; // (the nav map's helm: moved further than this, the ship has left what was after it behind, as a jump does)
const NO_SHIPS = []; // (no big ship moving through: solidsWith's base)
const WRECKED = 1e4; // a ram's punches when it wrecks the other ship (contact.js's wreck): more than any ship's hit points
const RAM_CLEARED = 2; // seconds after a ram's kill a pack cleared is the ram's (said as one)
const PREFETCH_AFTER = 2.5; // seconds at a planet you could land on before what landing there wants is fetched (not as you fly past)
const PREFETCH_AHEAD = 2; // seconds, at most, from flying into its air when the part of it you'll come down on is fetched too
// a crash, in seconds from the moment it hits: on into the planet, the
// impact, on through into its page (a planet or a station, not the sun),
// or else the ship back again, and the end of its coming back. Into the
// black hole there's no impact: the fall plays out instead, on maw.js's
// timings, and goes on through to what's beyond it (and if the page doesn't
// take it on, back out past its reach)
const LANDING_IDS = new Set(LANDABLE.map((p) => p.id)); // (the worlds with air to hold off by its top, holdOff.js)
const CRASH = { impact: 0.32, through: 1.6, back: 2.7, done: 3.3 };
const FALL = { through: MAW.through, back: MAW.through + 0.3, done: MAW.through + 0.9 };
// into a giant it's a dive down into the clouds
const DIVE = { impact: 0.55, through: 1.7, back: 2.8, done: 3.4 };
// the camera through a crash: pulled back to watch it over `out` ms, and back behind the ship
// come out of hyperspace over `back` ms, each from rest and to rest (`gently`: smoothstep's
// curve, its turn at most 1.5 times its mean; easeOut's set off at 3 times it, a whip-pan).
const CRASH_CAM = { out: 1000, back: 1100 };
// out of a jump, the ship comes out as the overlay says its tunnel or its far mouth opens
// (jumps/styles.js's onExit), or this many seconds after it should have if it never does (jumpRun.js)
const OUT_LATE = 0.75;
const gently = (k) => k * k * (3 - 2 * k);
const INTERDICT = 40; // seconds, at most, that a pack holds the pulse drive down
const INTERDICT_IN = 2; // seconds it takes them to hold it all the way down (eased in: a pull, not a wall)
const TURN = 0.0042; // radians of map per px dragged
const DRAG = 6; // px a press may move and still be a click
const LIGHT = new THREE.Vector3(-0.6, 0.62, 0.48).normalize(); // key light, upper left

// (Battlefront's: W and S the throttle, A and D the roll, the arrows the
// nose, as a stick: controls.js's keyAxes)
const KEYS = { w: 'up', s: 'down', a: 'a', d: 'd', arrowleft: 'left', arrowright: 'right', arrowup: 'pitchUp', arrowdown: 'pitchDown', ' ': 'boost', shift: 'boost', f: 'fire' };
// on foot: W A S D or the arrows walk and turn, Space jumps, Shift runs, Q and E step sideways (and F fires, footKey)
const FOOT_KEYS = { ...KEYS, a: 'left', d: 'right', arrowup: 'up', arrowdown: 'down', ' ': 'jump', shift: 'boost', q: 'strafeL', e: 'strafeR', f: null };
// the lock's bracket on foot: ×1.6 the trooper's size on screen, 26 to 120 px (frame.js's BRACKET in flight)
const FOOT_LOCK = { k: 1.6, min: 26, max: 120 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// how far apart, in three dimensions (a square root: Math.hypot makes garbage
// of its arguments, and these run every frame)
const apart = (ax, ay, az, bx, by, bz) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by) + (az - bz) * (az - bz));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smoothstep = (a, b, x) => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

// a station's big sign shows in flight within this many of its reach (on approach), or picked or aimed at
const SIGN_NEAR = 10;

// A lag spike's step, held (2026-12-19): the ship's share of the wall clock a frame (handling.js's catchUp, `k`)
// flown MAX_FLIGHT_STEP seconds at most, never the 0.15 s leap that carried it into a world's air; and a frame a
// spike came before (HITCH_MS of wall clock, and over twice the frames' own running mean, so a device that is
// slow throughout is never one) said so: the scene holds its dive and its crashes for HITCH_SETTLE frames, so
// where a spike's step put the ship never starts either. `out` ({ k, hitch, typical }) written and returned.
export const MAX_FLIGHT_STEP = 0.06;
export const HITCH_MS = 100;
export const HITCH_SETTLE = 2; // (the spike's own frame and one after)
export function clampFlightStep(dt, k, wallMs, out = { k: 1, hitch: false, typical: 0 }) {
  const most = dt > 0 ? MAX_FLIGHT_STEP / dt : Infinity;
  const given = Number.isFinite(k) && k > 0 ? k : 1;
  out.k = Math.min(given, most);
  const wall = Number.isFinite(wallMs) && wallMs > 0 ? wallMs : 0;
  out.hitch = wall > HITCH_MS && wall > 2 * (out.typical || wall / 2);
  out.typical = out.typical ? out.typical + (Math.min(wall, 4 * out.typical) - out.typical) * 0.1 : wall;
  return out;
}
// The flight as it is, for a map made again after its context was lost (runtime.js's lost()): the ship's own
// numbers, the seat and whose ship, nothing that holds a part of the scene. null when there's no flight to keep.
export function flightOf(ship, { kind = null, view = null } = {}) {
  if (!ship || ![ship.x, ship.y, ship.z, ship.heading].every(Number.isFinite)) return null;
  const own = {};
  for (const [key, v] of Object.entries(ship)) if (typeof v === 'number' ? Number.isFinite(v) : typeof v === 'boolean') own[key] = v;
  return { kind, view, x: ship.x, y: ship.y, z: ship.z, heading: ship.heading, pitch: ship.pitch ?? 0, roll: ship.bank ?? 0, speed: ship.speed ?? 0, seat: view, ship: own };
}

export async function create(canvas, ctx) {
  const { reduced } = ctx;
  let props = ctx;
  // (the flight a lost map said of itself, for its first ship to fly on from: setShip, flightOf)
  let recoverState = ctx.recoverState ?? null;
  let disposed = false;
  const size = { w: 1, h: 1 };

  // the runtime’s renderer, its canvas at the screen’s own pixels, 2 at most
  // (module.js; how sharp the scene is drawn inside that is the post’s,
  // below), its size and sharpness the runtime’s; what the map sets on
  // it is set only while it draws, or goes back when it goes (./borrow.js)
  const { renderer } = ctx.rt.gfx;
  const borrowed = borrow(renderer);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.08, 45000); // (out to the far side of deep space; the near plane follows the view, place())
  scene.add(camera); // it carries the streaks
  const map = new THREE.Group(); // turned (yaw) by a drag, or to keep the camera behind the ship
  scene.add(map);
  // Wave 2's light (./rtPtAdapter.js): the engines, the planets' shine and the chrome hulls' probes for Wave 1's
  // tracer (?pt=) and, asked for with ?rt=1, its reflections; a frame it traced is the frame (render, below)
  const rtPt = createUniverseRtPtAdapter({ renderer, scene, camera, gfx: ctx.rt?.gfx, rtEnabled: reflectionsAsked() });
  rtPt.init().catch(() => {});
  const rtAt = new THREE.Vector3();

  // the names under the planets are the way in by keyboard and screen reader
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cursor = 'grab';

  // light: a key from the star that lights where you are, a fill from the
  // second (or a cool one from the far side), a little ambient (lighting.js;
  // set each frame by lights(), below). Until the first frame, the map's old
  // key from the upper left.
  const key = new THREE.DirectionalLight('#fff8f0', 2.35);
  key.position.copy(LIGHT).multiplyScalar(50);
  const fill = new THREE.DirectionalLight('#8497e6', 0.36);
  fill.position.set(0.7, -0.4, -0.3).multiplyScalar(50);
  const ambient = new THREE.AmbientLight('#a9b6ea', 0.31);
  scene.add(key, fill, ambient);
  // the key's whole light, before a world's shadow takes any (keyShade.js): what
  // the house measures shade against, so a ship in shadow is in shade, and what
  // the worlds still in their stars' light are given back (keyFix: lib/three/bodyLight.js)
  const keyFull = { color: key.color.clone(), intensity: key.intensity };
  const keyFix = { value: new THREE.Color(1, 1, 1) };
  // the map's ships, stations and landmarks in the one picture (lib/three/picture.js; the owner's rule,
  // docs/health/RULES.md, "Photoreal"): in space, so no air and no ground, and its tone left to the post
  // pass, which maps through the same film at the same exposure. The key keeps the strength lights()
  // gives it (lighting.js works in the picture's own unit, KEY the full sun, and a nova may pass it), so
  // the picture is handed no sun; what it changes here is the shade: no fill with no star behind it and
  // no ambient in space, the sky's own light in their place (skyLevel, below). The planets draw in
  // shaders of their own.
  const house = joinPicture({ renderer, scene, tier: device().detail, space: true, toneMap: false, shadows: false });
  let houseFrames = 0; // (the frames drawn: __universe().drawnFrames)
  // What comes into the scene is taken on as it comes, and only that (2026-12-19): three tells a parent of each
  // child added (`childadded`), heard on every node once, and the house look and the space light's finish go on
  // that subtree at the next frame; nothing taken on already is walked again. A walk of the whole scene every
  // 240 frames was a quarter-second hitch in flight. (A material put late on a mesh already in, never yet
  // drawn, the frame guard's adopt hook still takes on before its shader is made: lib/three/frameGuard.js)
  const houseHeard = new WeakSet(); // (the nodes listened to for what is added under them)
  const added = new Set();
  const onAdded = (e) => added.add(e.child);
  const hear = (o) => {
    if (houseHeard.has(o)) return;
    houseHeard.add(o);
    o.addEventListener('childadded', onAdded);
  };
  const adoptAdded = () => {
    if (!added.size) return;
    for (const o of added) {
      house.adopt(o);
      o.traverse(hear);
    }
    added.clear();
  };
  // the sky's own light on a face in shade (./skyLevel.js: the Milky Way's glow through Astra's sky plate,
  // in the key's unit), read once the picture is in; and whether the camera is out in it this frame (not
  // on a world's ground, not inside a station, where the ambient and the fill light as they did)
  let skyOwn = null;
  let inSpace = true;
  const LIT = lightPlan(lightMode()); // (main's space light, or the one from scratch with ?light=scratch: lightMode.js)
  const skyLevel = () => (inSpace ? (skyOwn ??= readSkyLevel(T['sky-glow'], KEY_FULL, undefined, { floor: LIT.floor })) : null);
  let skyBare = null;
  const skyBase = () => (inSpace ? (skyBare ??= readSkyLevel(T['sky-glow'], KEY_FULL, undefined, { floor: false })) : null); // (the sky's own level, what the captured sky gives the shade: the probe takes the rest of the floor)
  // the key's direction in world space, shared with every planet, which
  // puts its own sun in the key's place (lib/three/bodyLight.js, through planets.js)
  const keyW = { value: LIGHT.clone() };

  const rings = orbits();
  map.add(rings);
  // (no rocks round Earth: the home belt that ringed the stations is gone, the owner, 2026-12-16: "having rocks
  // around earth … should not be there but instead we should have the actual asteriod belt". Near Earth there are
  // the Moon and the stations; the main belt is round the Sun, between Mars and Jupiter. The camera's dust, belt.js)
  // and the rim: a ring of ice right round the edge of the map (layout.js's RIM)
  const rim = createBelt({ small: Math.min(window.innerWidth, window.innerHeight) < 600, band: RIM, seed: 2049, tones: ['#c9d8e8', '#9fb4c8', '#dfe8f2', '#8ea0b4'], scale: 14, spin: 0.0012, count: 700, tier: device().tier });
  map.add(rim.group);
  // the main belt round the Sun, between Mars and Jupiter, and the Trojans on Jupiter's orbit: a band of bodies from
  // afar, rocks round the ship as sparse as the belt is where it flies, Ceres, Vesta, Pallas and Hygiea (mainBeltDraw.js)
  const mainBelt = createMainBelt(map, { tier: device().tier, detail: device().detail, prepare: (o) => sendAndWarm(o), small: Math.min(window.innerWidth, window.innerHeight) < 600, jupiterAt: SOLAR_BODIES.find((b) => b.id === 'jupiter').at, sunAt: SUN.at, dpr: Math.min(2, window.devicePixelRatio || 1) });
  // and past Neptune, the Kuiper belt and the scattered disc, a faint thick ring from afar (outerDraw.js)
  const outerSys = createOuterSystem(map, { tier: device().tier, small: Math.min(window.innerWidth, window.innerHeight) < 600, sunAt: SUN.at, dpr: Math.min(2, window.devicePixelRatio || 1) });
  const dust = createDust({ small: Math.min(window.innerWidth, window.innerHeight) < 600 });
  map.add(dust.points);
  const camLocal = new THREE.Vector3();
  // in a station's inside the camera is in the scene's own space, the map
  // hidden (places/dockScene.js): what goes by where you are in the map (the
  // places round you, the sky, the sectors, the station's model kept) is
  // handed this instead, the camera where the ship is parked
  const mapEye = new THREE.PerspectiveCamera();
  const eyeOnMap = () => {
    if (!dock.hides() || !state.ship) return camera;
    mapEye.copy(camera, false);
    map.localToWorld(mapEye.position.set(state.ship.x, state.ship.y, state.ship.z));
    mapEye.updateMatrixWorld();
    return mapEye;
  };
  let dustAmount = 0;
  const dustSun = new THREE.Vector3();
  const pulse = createArrivalPulse(); // (the arrival ring: arrivalPulse.js)
  let pulseId = null;
  map.add(pulse.mesh);
  // how fast feels (lib/flight/speedFeel.js, the galaxy's too): the boost,
  // super speed and the drop out of it read off the speed into one look, and
  // what rides with the camera drawn from it (lib/three/speedFx.js)
  const speedFeel = createSpeedFeel();
  const travelVelocity = [0, 0, 0];
  const speedFx = createSpeedFx({ small: device().tier !== 'high' || Math.min(window.innerWidth, window.innerHeight) < 600 });
  camera.add(speedFx.group);

  // shots, flown by lib/combat/flight/guns.js and drawn as what each crew's
  // guns fire (shotForms.js, shotLooks.js: a laser, the Falcon's quad pair,
  // ion bolts, Rick's plasma, the RV's tracers…); a flak shell that runs out
  // of flight bursts there (the powers' flashes)
  const guns = createGuns({ count: BOLTS, point: () => new THREE.Vector3() });
  const shots = createShots(map, guns, { burst: (at) => powerFlashes.at(at, { size: 0.32, color: [3.2, 1.7, 0.55], life: 0.3 }) });
  const showBolts = () => shots.show();

  // the planets' maps first (half size on a phone or anything below a
  // desktop, lib/device), so nothing pops in; a weak device starts with the
  // nearer stars thinned out. The maps go by the device, not the window: a
  // desktop window under 600 tall as the map loaded (the browser's tools
  // docked under it) wore the half-size maps, and never a near set, all visit
  // (the owner: “a lot of planets are like blurry”)
  const { tier, detail, phone: mobile } = device();
  // The device flag includes tablets. Their Auto budget is unchanged,
  // but an Ultra tablet can load the same near maps as a desktop.
  const smallDevice = mobile && (detail !== 'ultra' || handheld());
  const compact = Math.min(window.innerWidth, window.innerHeight) < 600;
  const small = tier !== 'high' || compact;
  const smallMaps = tier !== 'high' || smallDevice;
  // how far it's got, for the map's loading screen, from the first map in
  // (./loadSteps.js; the runtime's 'prepare' events, which the runtime only
  // starts to pass on at the prepare, after the shaders made before it)
  const steps = loadSteps((value, step) => !disposed && ctx.rt?.events?.emit?.('prepare', { module: 'universe', value, step }));
  const T = await loadTextures({ small: smallMaps, maxTextureSize: renderer.capabilities?.maxTextureSize, onStep: steps.maps });
  // The making below in parts, the page given a turn between them once a
  // part has run 12 ms (lib/breathe): made all at once it was one task of
  // 1.5 s in software GL as the front door's welcome came up (the spare
  // ships, the landmarks, the planets, deep space and the environment the
  // biggest), and a click on it waited the lot out. Nothing started before
  // a breath reads a name made after it (the callbacks set going here are
  // the sky's bake, below, and the ship's, at setShip: both read only what's
  // made before them), so a promise kept in a breath finds what it needs.
  const breathe = breather(12);

  // what metal reflects, and the passes after the scene (post.js): its
  // shaders linked first, a slice at a time (./prepFrame.js's pace), so its
  // first making doesn't hold the page on their links
  // (at the probe's own size, ./skyReflect.js's `pmrem`: Ultra's 512, the rest 256)
  const envMaker = createSpaceEnvironment(renderer, T['sky-glow'], { joined: true, size: reflectTier({ small, level: device().detail }).pmrem }); // (the sky alone: the key is the sun, and the picture has no fill)
  await envMaker.prime({ frame: () => prepFrame() });
  let env = envMaker.make();
  await breathe();
  scene.environment = env.texture;
  // the space light (./spaceLight.js), made before anything in the scene is
  // compiled: the ambient's light from a probe with the near worlds' in it,
  // the finish on what the house look takes on, the ship's own shadow, its
  // live reflections and its engines' and the blasts' light, by the detail
  const spaceLit = createSpaceLight({ renderer, scene, map, camera, house, key, ambient, skyLevel, sky: T['sky-glow'], detail: device().detail, hero: () => (footOn() && foot.shade) || state.model?.group || null, hide: () => [dust.points, engines.mesh, engines.flames, ...exhaust.meshes, exhaust.sparks.mesh, sun.group], worlds: { near: () => nearest, sun: (id) => sunInMap[id], lit: (id) => worldLit[id].value, albedo: (id) => byId(id)?.palette?.base, key: keyFull }, engine: () => exhaust, blasts: { glows: (into) => (blasts.glows(into), hunters?.wreckGlows?.(into), into) }, glints: (into) => hitFx.glows(into), reflect: { probe: () => skyReflect, ready: () => mapSky.settled() && !onFoot(), whole: () => reflectWhole() }, station: (out) => places?.nearStation?.(out) ?? null, fleet: (p, r) => traffic?.near(p, r) ?? [], capital: (kind) => kind in CAPITAL_LENGTH, envDiffuse: LIT.envDiffuse, skyBase }); // (each thunk reads a name declared further down)
  // (drawn at the same Ultra target as the map's canvas, including on rotation:
  // the budget's least and the visitor's render resolution over a canvas of
  // the screen's own pixels, module.js's `canvas: 'screen'`, the pace's
  // steps coming off it; sharper than the canvas, folded down to it, and
  // softer, brought up to it by FSR 1, multisampled by how sharp it's drawn,
  // post.js's finish. Asked each frame, so the render resolution moved in
  // the settings is the next frame's. lib/device's answer where there's no
  // runtime: made at a handover, the renderer is still at the last world's
  // ratio)
  const targetLimit = { side: maxSide(renderer) };
  const mostRatio = () => fitRatio(size.w, size.h, ctx.rt?.quality?.ratioUnder?.(undefined, { unscaled: true, ultra4k: true, viewport: size }) ?? pixelRatio(), targetLimit);
  const post = createPost(renderer, scene, camera, { small, ratio: mostRatio(), upscale: true, top: mostRatio, chain: true, film: true, shafts: device().detail !== 'low', temporal: true });
  let videoValues = ctx.rt?.video;
  let video = universeVideo(videoValues, qualityNow().level);
  let adaptiveSharpness = 1;
  const updateSharpness = () => {
    post.sharpness = video.fixedResolution ? 1 : adaptiveSharpness;
  };
  let floorLite = false;
  const applyVideo = () => {
    updateSharpness();
    post.defocus(video.cornerBlur);
    if (floorLite && !video.fixedResolution) {
      post.lite({ fold: false });
      post.maxSamples(0);
      return;
    }
    post.restoreUpscaling();
    post.glowing(video.bloom);
    post.bloomAmount(video.bloomAmount);
    post.maxSamples(video.samples);
  };
  applyVideo();
  // the map's lens keeps the sky dark and gives the lit surfaces contrast
  post.setToe(...MAP_LENS.toe);
  post.contrast(MAP_LENS.contrast);

  // the sky (mapSky.js): the galaxy's band, dust and stars as Kashyyyk sees
  // them, its clouds left out: every nebula is a place now (nebula/)
  // (its far stars are the Expanse's own systems, asked of its worker pool once there is one: sky/starField.js)
  let skyLead = null;
  const leadThunk = (msg) => (skyLead ? skyLead(msg) : null);
  let disturbed = null; // (what has the generated worlds and stars: the physics and the Maw, set further down)
  const universe = typeof ctx.universe === 'bigint' ? ctx.universe : UNIVERSE;
  const mapSky = createMapSky(map, { renderer, universe, small, compact, level: device().detail, post, prepFrame, lead: leadThunk, out: (sys) => Boolean(disturbed?.star(sys)?.gone) }); // (a star blown or torn up shines no more in the sky)
  const { sky, followDrawn } = mapSky;
  // (what metal reflects is that sky and what's near, taken at the ship as it changes: ./skyReflect.js; on every level, Low's small and slow)
  const reflectAt = reflectTier({ small, level: device().detail });
  const skyReflect = reflectAt ? createSkyReflect({ renderer, sky: sky.group, root: scene, ...reflectAt }) : null; // (stepped by the space light, just after the frame is drawn: ./spaceLight.js)
  const reflectWhole = () => {
    envMaker.setSky(skyReflect.texture, SKY_REFLECT.gain);
    const next = envMaker.again();
    scene.environment = next.texture;
    env.dispose();
    env = next;
  };
  await breathe();

  // deep space, out past the home system: its wonders, and the trench run
  // round the Death Star's middle
  const deep = buildDeepSpace({ small, tier, detail, renderer }); // (and the map's nebulae: deep.nebulae)
  await breathe();
  // what the ship can hit among the rocks (rockHits.js): the belt, the rim,
  // the debris streams and a world's debris ring (joined once the worlds are
  // built, below), each from the same rocks its mesh draws. A rock
  // the ship's smashed is gone a while (`smashed`: field → index → when it's back)
  const RIM_SPIN = 0.0012;
  const rockFields = [
    { id: 'rim', grid: rockGrid(rim.rocks, 60), ring: RIM, spin: RIM_SPIN, field: rim },
    { id: 'main-belt', grid: rockGrid(mainBelt.rocks, 60), frame: mainBelt.frame, field: mainBelt.field },
    { id: 'debris', grid: rockGrid(deep.debris.rocks, 20), box: boxOf(deep.debris.rocks), field: deep.debris },
  ];
  const smashed = new Map(rockFields.map((f) => [f.id, new Map()]));
  map.add(deep.group);
  // the portals between the map's sectors (sectorPortals.js; flown through below: portalThrough)
  const sectorPortals = createSectorPortals(map, { small });
  // (and the great portals' framing shot, while the beam has the ship locked or the Rift has it: portalShotScene.js)
  const portalShot = createPortalShot({ parent: map, blend: (a, b, k) => blendView(a, b, k, _portalBlendOut), reduced });
  const pulls = createPulls(map, { model: () => state.model, note: (text) => (state.note = { text, until: wall() + 3 }), emit: (e) => (e.type === 'portal' && portalShot.through(e.id), emit(e)), through: (id) => (portalShot.through(id), cross(() => portalThrough(id), id)), reduced, tide: (s) => events.pull(s), wells: () => farWells(), stars: () => expanse.stars(), companions: () => expanse.solids() });
  // (the ship the page's jump takes through a great portal with it: lib/jumpShip.js)
  // (and the sky its metal reflects, for the overlay to make what it reflects again: hyperspace3d/rideLook.js; its lights it finds in the scene)
  // (through the Curve Rift, its portal as it shows, for the crossing to open its mouth right on it: sectorPortals.js's onScreen)
  const unsetJumpShip = setJumpShip(() => {
    if (!state.model || !flying() || onFoot()) return null;
    const portal =
      crossing?.id === 'rmportal'
        ? sectorPortals.crossing('rmportal', camera)
        : crossing?.id === 'starwars' && GATE_ID
        ? (planetOf[GATE_ID]?.crossing?.(camera) ?? planetOf[GATE_ID]?.onScreen?.(camera) ?? null)
        : null;
    return { object: state.model.pivot, engines: state.model.engines, kind: state.kind, look: { sky: T['sky-glow'] }, ...(portal ? { portal } : {}) };
  });
  // and Rick's portal gun's, fired from the cruiser in flight (gunPortal.js; flown through below: gunThrough)
  const gunPortal = createGunPortal(map);
  // (and the way out of a great portal, home from the galaxy or the Curve: the ship out of its mouth, the camera round it: emergeOutScene.js)
  const emergeShot = createEmergeShot({ parent: map, reduced, invalidate: () => ctx.invalidate() });
  const jumpDoor = createJumpDoor(map); // the crew’s departure, independent of a portal opened with P
  const jumpRun = createJumpRun({ length: LENGTH }); // a hyperspace ship’s launch before the page’s flash, and its drop out (jumpRun.js)
  let pendingArriveFx = null;
  let arriveCoast = null;
  const arrival = createArrivalHold();
  const arrivalCover = {}; // (lib/screenCover's owner: the map's long jumps)
  const underStill = createUnderStill(); // (the menu's still over the map, props.covered: stepped, not drawn, ./underStill.js)
  const stillCover = {}; // (and lib/screenCover's owner for it: a beat not drawn is not judged)
  let sized = false; // the drawing buffer sized again since the last beat (cleared: drawn even under the still)
  const syncJumpPause = () => jumpDoor.setPaused(props.frozen || !state.shown || document.hidden);
  let gunAt = -Infinity;
  let gunTake = null; // the open portal drawing the ship in (gunPull.js): { path, t }
  let approach = null; // E at a planet, flown in under the ship's own physics (landing/approach.js): its run
  const trenches = PLANETS.filter((p) => p.trench).map((p) => createTrench({ at: p.at, r: p.r, trench: p.trench }, { small }));
  for (const tr of trenches) map.add(tr.group);
  // and the Vault a short flight out of the home system, under its beacon, a phone hung inside it as its lock (phone.js)
  const phone = createPhone({ small, reduced });
  map.add(phone.group);
  // the supernovas, when the director sets one off
  const novae = createSupernovae({ small });
  map.add(novae.group);

  // The Sun lights the stations from one orbit away.
  const sun = buildSun(T);
  map.add(sun.group);
  // (the Sun is in the scene's light once: the key, lights() below, which comes from it, is shadowed, and falls
  // off with distance as lighting.js says. A second light stood here till 2026-12-16, a point light at the Sun,
  // orange, unshadowed and whole to the heliopause: 0.75 of the key again on every sunward face, and all of
  // that in every shadow the key cast. docs/decisions/2026-12-16-the-sun-is-in-the-scene-once.md)

  // each planet lit from its own star (lighting.js's sunFor, in the map's
  // axes; turned with the map into the world's each frame: lights())
  // (the worlds that go round their stars are where the shared clock has them before anything
  // is built round them: worldsNow.js. With motion reduced they stay where that finds them)
  const worldT0 = spaceTime(Date.now());
  const releaseWorlds = claimWorlds(); // (the clock is this scene's while it lives: a mini-map drawn beside it leaves it be)
  setWorldsTime(worldT0);
  const solar = createSolarBodies(map, { tier: device().detail, renderer, key: keyW, fix: keyFix, prepare: (o) => sendAndWarm(o) });
  const sunInMap = Object.fromEntries(BODIES.map((id) => [id, sunFor(id)]));
  // (and by how far it is from that star: its share of the key, systems.js; lights() keeps each)
  const worldLit = Object.fromEntries(BODIES.map((id) => [id, { value: 1 }]));
  const planets = [];
  for (const id of BODIES) {
    const p = buildPlanet(byId(id), T, { sun: new THREE.Vector3(...sunInMap[id]), tier, renderer, prepare: (root) => warm(root), key: keyW, spin: systemOf(id)?.spin ?? null, orientation: id === EARTH ? SOLAR_PLANETS[2].orientation : null, share: worldLit[id], fix: keyFix });
    p.group.position.set(...POSITIONS[id]);
    map.add(p.group);
    planets.push(p);
    await breathe();
  }
  const planetOf = Object.fromEntries(planets.map((p) => [p.id, p]));
  // landing at a home station: its bay, the way you land, the bay held while a ship's in it (homeLanding.js)
  const homeLand = createHomeLanding({ planetOf, store: remembered });
  let homeBack = null; // (back from a home station's page: takeBack's { id, way }, then its berth, till the launch out of it or the run in starts)
  // a world's own debris ring (Invincible's: planets.js's rockRing) is a rock field too, in the world's tilted, turning frame
  // (about where the world is now: it goes round its star, so the frame reads its place, not a copy)
  for (const p of planets) {
    if (!p.rockRing) continue;
    rockFields.push({ id: p.rockRing.id, grid: rockGrid(p.rockRing.rocks, 20), frame: worldRing(p.rockRing, p.group.position), field: p.rockRing });
    smashed.set(p.rockRing.id, new Map());
  }
  const goingRound = []; // (what goes round a world near the ship and is met, not flown through: orbitSolids, each frame)
  const GATE_ID = BODIES.find((id) => byId(id)?.portal) ?? null; // (the gate to the galaxy: a place, not a planet)
  // every place past where it's real drawn as a star instead, the galaxy's
  // way (farStars.js): from anywhere, the other worlds are stars; and the
  // endless space's stars and discs in the same draw (its slots and discs)
  const spaceBudget = universeBudget(device(), 0);
  // (a world's body, r, its colours and the way to its star, for its ball past where it's real: farStars.js's WORLD_HOLD;
  // only a body that's drawn: the Star Wars gate's sphere is hidden, and its ball far off was a black disc on the sky)
  const bodyOf = (id) => {
    const p = planetOf[id];
    return p && sunInMap[id] && !p.sign && p.body?.material?.visible !== false ? { r: p.radius, tones: tonesOf(p.body?.material), light: sunInMap[id] } : null;
  };
  const farStars = createFarStars(map, { places: FAR_STARS.map((p) => ({ ...p, ...bodyOf(p.id), group: planetOf[p.id]?.group ?? deep.groupOf(p.id) ?? null })).concat(solar.far), skyFar: SKY_FAR, slots: FAR_SLOTS, slotSize: spaceBudget.slotSize, discs: spaceBudget.discs });
  // the endless space (expanse/scene/expanse.js) round the camera, the site's own places kept clear; lane 4a's things drawn near
  const thingDrawers = createThingDrawers({ budget: () => spaceBudget, tier }); // (lane 4a's things drawn near; its black hole's lens: bend)
  // the black holes out in the generated universe near enough to be drawn, as wells (maw.js: the Maw's rules at their
  // own sizes), for what pulls the ship (pullScene.js). A well is made once a hole, and the list is one kept
  const wellsBy = new Map();
  const wellsNow = [];
  const farWells = () => {
    wellsNow.length = 0;
    for (const h of thingDrawers.holes()) {
      let w = wellsBy.get(h.id);
      if (!w) {
        if (wellsBy.size > 32) wellsBy.clear();
        wellsBy.set(h.id, (w = wellOf(h)));
      }
      wellsNow.push(w);
    }
    return wellsNow;
  };
  // and they light what's near them, as the Maw does (lighting.js's holeLight), as faded in as they're drawn:
  // what lights you is the endless space's stars and theirs (a light made once a hole, the list one kept)
  const holeLightsBy = new Map();
  const lightsNow = [];
  const lightsHere = () => {
    lightsNow.length = 0;
    for (const s of expanse.stars()) lightsNow.push(s);
    for (const h of thingDrawers.holes()) {
      let l = holeLightsBy.get(h.id);
      if (!l) {
        if (holeLightsBy.size > 32) holeLightsBy.clear();
        holeLightsBy.set(h.id, (l = holeLight(h)));
      }
      l.strength = HOLE_LIGHT.strength * h.k;
      lightsNow.push(l);
    }
    return lightsNow;
  };
  const spacePools = sectorPools(ctx.rt?.workers, spaceBudget);
  skyLead = leadAsk(spacePools);
  leadThunk.chunk = skyLead.chunk;
  // the planet powers (B in flight, through the attack sight) and the space physics they set off: the expanse's worlds go where it has them, and its suns
  // can be blown (a blue giant's supernova flashed across the sky as the map's own far ones are) (cataclysm/play.js; state and wall are declared further down)
  const planetPlay = createPlanetPlay({ parent: map, universe, tier, reduced, bodies: () => expanse.bodies(), stars: () => expanse.stars(), supernova: (at, o) => novae.explode(at, o), emit: (e) => emit(e), note: (text, s = 3) => (state.note = { text, until: wall() + s }), shake: (k) => { if (!reduced) state.shake = Math.max(state.shake, k); } });
  const mawEats = createMawEats(); // (the Maw, roaming, tears up the generated worlds it passes over, on the worlds' clock: mawEats.js)
  disturbed = mawEats.wrap(planetPlay.cosmos);
  const expanse = createExpanse(map, {
    disturb: disturbed,
    drawers: thingDrawers.drawers,
    universe,
    tier,
    workers: spacePools,
    far: farStars,
    budget: spaceBudget,
    stars: LIGHTS, // (the hand-made lights, lighting.js's: the generated stars lit beside them)
    space: spaceLightAt, // (and the light of space, which a world with no star shows by: rogues.js)
    drawNebula: expanseNebulae(deep.nebulae), // (its nebulae drawn by the map's one renderer: nebula/)
    prepare: (o) => sendAndWarm(o), dress: (look, o, build) => landing.dress(look, o, build), // (both declared further down)
    keyed: import.meta.env.DEV,
    onSector: (id) => {
      emit({ type: 'surveyClear' });
      const out = inExpanse(id) && id !== 'E:0,0';
      const charted = out ? chartSector(id) : null; // (charted whatever is said)
      // (the law's word on crossing the line, wantedNote's, and where a black hole threw you, stay up; the sector
      // before is kept with them, so an area crossed into under one is named at the next line)
      if (state.note?.keep && state.note.until > wall()) return;
      // (leaving a galaxy, or coming into one, is said first, a while longer: the sky's band going is what it is)
      const galaxy = out ? galaxyNote(id, state.sectorWas) : null;
      if (out) state.note = { text: galaxy ?? charted ?? regionNote(id, state.sectorWas) ?? id, until: wall() + (galaxy ? 5 : 3.5) };
      state.sectorWas = id; // (a major area is named once, crossing into it: regionOf.js)
    },
  });
  const landing = createSceneLanding({ map, renderer, hull: () => state.kind, workers: ctx.rt?.workers ?? null, tier, level: device().detail, keyWay: (into) => into.copy(key.position).sub(key.target.position).normalize(), keyLight: (into) => into.copy(key.color).multiplyScalar(key.intensity), sunOf: (id) => sunInMap[id] ?? lightInMap().toArray(), small, reduced, things: () => expanse.things(), ship: () => state.ship, setShip: (s) => (state.ship = s), busy: () => onFoot() || Boolean(state.crash), dropAuto: () => dropAuto(), invalidate: () => ctx.invalidate(), camera, emit: (e) => emit(e), note: (text, s = 3) => { if (approach?.mode !== 'crash') state.note = { text, until: wall() + s }; }, pocket: universe !== UNIVERSE, flyInto: (id, colour, outcome) => flyInto(id, colour, outcome), crash: (e) => { if (!state.crash) startCrash({ type: 'crash', ...e }); }, open: (id) => landingOpen(removed, id, state.clock), placeName: (id) => placeName(id), roar: (k) => { roar ??= entrySound(); roar.set(k); }, hush: () => quietRoar(), rumble: (k) => { if (!reduced) state.shake = Math.max(state.shake, k); }, prepare: (o) => sendAndWarm(o), model: () => state.model, begin: (id) => { approach = null; powers.cancel(); unique.clear(); hunters?.clear(); events.clear(); dropAuto(); state.dive = { id, start: performance.now(), generated: true }; }, end: () => { state.dive = null; } }); // (each thunk reads a name declared further down; E's run in ends as the air takes it, and going in hard says so itself, not to ease off the boost)
  const goneHere = goneRow({ sun: planetPlay.cosmos.sun, record: planetPlay.cosmos.record, eaten: mawEats.eaten }); // (a place gone for this visitor, left off the chart, the names and the aim: charted/gone.js)
  const charted = createSceneChart({ places: () => places, sectors: () => expanse.sectors(), workers: ctx.rt?.workers ?? null, universe, shared: universe === UNIVERSE, store: universeStore(), t: () => state.spaceT, isGone: goneHere, torn: (row) => (Array.isArray(row?.at) ? mawEats.until(row.at) : 0) }); // (the nav map's chart of them, and the places you know, less what's gone for this visitor: charted/sceneChart.js, charted/gone.js; places and state are declared further down)
  const oreLabel = createOreLabel({ record: () => props.record ?? null }); // (a scanned rich field's “· rich”: cargo/oreLabel.js)
  const places = createScenePlaces({ group: map, universe, expanse, workers: ctx.rt?.workers ?? null, startAt: props.startAt, toScreen: (...a) => toScreen(...a), prepare: (o) => sendSlicedAndWarm(o), emit: (e) => { charted.heard(e); emit(e); }, note: (text) => (state.note = { text, until: wall() + 3 }), device: device(), tags: () => props.tags?.current ?? null, onPick: (id) => navTo(id), frame: () => ({ w: size.w, h: size.h, rect: state.rectTo ?? state.rect, obstacles: labelBoxes }), named: (ids) => charted.named(ids), label: (r) => oreLabel.label(r), fieldAim: () => state.jumpToFields === true, isGone: goneHere, torn: (row) => (Array.isArray(row?.at) ? mawEats.until(row.at) : 0), hangarCap: () => (state.padSeen || state.touchSeen ? null : 'H') }); // (J aiming at a field: off, mining with it 169 a minute against combat's 41 at Mk I (4.1×), the course alone 156 (3.8×): the owner's call; the check sets it to look)
  // lane 4a's things in space played: E at one, a storm's drain, a pulsar's beam, a wormhole's throw (things/index.js)
  // the signatures and the pod (signatures/): the RV's lab, a military station's check, the cargo pod
  const crewHold = () => (props.market && state.kind ? props.market.hold(state.kind, state.core.hold) : null);
  const labTick = (dt) => {
    if (state.core?.signature !== 'rv' || !props.market || state.crash) return;
    state.labT = (state.labT ?? 0) + dt;
    if (state.labT < labEvery(state.tiers.reactor ?? 1)) return;
    state.labT = 0;
    const hold = crewHold();
    const r = hold && labStep(hold.lots);
    if (!r) return;
    hold.lots.splice(0, hold.lots.length, ...r.lots);
    props.market.changed();
    state.note = { text: SIGNS.lab(goodName(r.out, 1)), until: wall() + 2.5 };
  };
  // a far fight's shortage at the nearest system's station, said once a fight on the note line (market/shortage.js)
  let shortT = 0;
  let shortSaid = null;
  // and an event's shock at it (market/events.js's eventShock), said once the event's own line has gone
  let shockSaid = null;
  const shockHere = (id) => {
    if (!Object.hasOwn(EVENT_SHOCKS, id) || !props.market || !state.ship) return;
    const st = nearStation(expanse.nearestSystem([state.ship.x, state.ship.y, state.ship.z]));
    const s = st && eventShock({ market: props.market, id, stationId: st.id, t: Date.now() });
    if (s) shockSaid = { ...s, label: st.label };
  };
  const shortTick = (dt) => {
    if ((shortT += dt) < 2 || !props.market || !flying() || onFoot() || !state.ship) return;
    shortT = 0;
    if (shockSaid && !(state.note?.until > wall())) {
      if (shockSaid.until > Date.now()) state.note = { text: MARKET.shockNews(shockSaid.what, shockSaid.label, shockSaid.mul, minutesLeft(shockSaid.until, Date.now())), until: wall() + 4 };
      shockSaid = null;
      return;
    }
    const n = shortNews(expanse.nearestSystem([state.ship.x, state.ship.y, state.ship.z]), Date.now());
    if (!n || n.key === shortSaid) return;
    shortSaid = n.key;
    state.note = { text: MARKET.shortNews(n.label, n.mul, minutesLeft(n.until, Date.now())), until: wall() + 4 };
  };
  const tradeOf = (stationId) => {
    const cube = parseSpaceId(stationId);
    return placeMarket(stationId) ?? stationFor({ id: stationId, cube: cube ? [cube.sx, cube.sy, cube.sz] : [0, 0, 0] });
  };
  // what a check found in the open taken, and its fine out of the wallet (what the credits cover); the fine paid
  const seize = (hold, r) => {
    for (const g of r.seized) hold.remove(g.good, g.n);
    const wallet = props.wallet;
    const paid = wallet ? Math.min(r.fine, wallet.credits) : 0;
    if (paid) wallet.spend(paid);
    return paid;
  };
  const checkHold = (stationId) => {
    const hold = crewHold();
    if (!hold) return;
    const { type } = tradeOf(stationId);
    const r = inspect({ crew: state.kind, room: state.core.hold, lots: hold.lots, type });
    if (!r.seized.length) return;
    state.note = { text: SIGNS.seized(seize(hold, r)), until: wall() + 4 };
  };
  // a patrol of the traffic's law passing close scans the hold as a military dock does (signatures/'s
  // patrolScan), each ship once in a while; looked for once a second, only with contraband aboard
  const patrolled = new WeakMap(); // (a patrol ship → when it last scanned you)
  let patrolAt = 0;
  const patrolCheck = () => {
    if (!traffic || !state.ship || state.crash || onFoot() || state.clock < patrolAt) return;
    patrolAt = state.clock + 1;
    const hold = crewHold();
    if (!hold) return;
    const r = patrolScan({ crew: state.kind, room: state.core.hold, lots: hold.lots, near: traffic.near(state.ship, PATROL.reach), scanned: (ref) => patrolled.get(ref) ?? -Infinity, clock: state.clock });
    if (!r) return;
    patrolled.set(r.by, state.clock);
    state.note = { text: r.seized.length ? SIGNS.patrolSeized(seize(hold, r)) : SIGNS.patrolClean, until: wall() + 4 };
  };
  // the pod: dropped where the ship went down, drawn there as a cargo canister (cargo/pieces.js's, its lit
  // band its beacon; a flat-lit yellow diamond read as a placeholder), taken aboard with E close to
  const podMark = new THREE.Mesh(cargoShape('can').scale(1.5, 1.5, 1.5).rotateZ(0.35), cargoLook('can', tier));
  podMark.visible = false;
  podMark.name = 'cargo-pod';
  map.add(podMark);
  upgrade(podMark, 'canister', { tier, free: true }); // (Meshy's canister, on every tier: meshyProps.js)
  // (the space a pod goes down in: null for the shared universe, a pocket's seed and its name)
  const podHere = () => (universe === UNIVERSE ? null : String(universe));
  // (this crew's pod, in this space: the one a course, a mark or a tag is for)
  const podMine = () => {
    const pod = props.market?.pod();
    return pod && pod.crew === state.kind && podSpace(pod, podHere()) ? pod : null;
  };
  // (this crew's pod within reach, flying and not under way: its prompt, placePrompt's)
  const podReach = () => {
    const pod = podMine();
    return pod && state.ship && !state.auto && !state.jump && flying() && nearPod(pod, state.ship) ? pod : null;
  };
  const showPod = () => {
    const pod = props.market?.pod();
    podMark.visible = Boolean(pod && pod.crew === state.kind && podSpace(pod, podHere()));
    if (podMark.visible) podMark.position.set(...pod.at);
  };
  const podDrop = () => {
    const hold = crewHold();
    if (!hold || !state.ship) return;
    const lots = hold.lots.map((l) => ({ ...l, from: { ...l.from } }));
    const { pod, keep } = dropPod({ crew: state.kind, room: state.core.hold, lots, at: [state.ship.x, state.ship.y, state.ship.z], sector: sectorAt(state.ship.x, state.ship.y ?? 0, state.ship.z), t: Date.now(), space: podHere(), spaceName: props.pocketName ?? null });
    if (!pod) return;
    hold.lots.splice(0, hold.lots.length, ...keep);
    // (an insured hold: the insurer pays a share of what went into the pod, market/sinks.js, kept on it to repay if it's taken back)
    let back = 0;
    if (props.wallet && props.market.insuredOf(state.kind) > 0) {
      back = payout(props.market.claim(state.kind), holdWorth(pod.lots));
      if (back > 0) props.wallet.credit(back, 'insurance');
    }
    props.market.setPod(back > 0 ? { ...pod, claimed: back } : pod);
    if (back > 0) state.note = { text: HOLD.insuredPaid(back), until: wall() + 5 };
    showPod();
    emit({ type: 'pod', at: pod.at });
  };
  const podTake = () => {
    const pod = props.market?.pod();
    if (!pod || pod.crew !== state.kind || !nearPod(pod, state.ship)) return false;
    const hold = crewHold();
    const r = recoverInto(pod, hold);
    // (a pod taken back is no loss: the claim paid for it repaid as its goods come back, the credits first)
    const s = settlePod({ pod, lots: r.lots, left: r.pod, credits: props.wallet?.credits ?? 0 });
    if (s.repay > 0) props.wallet.spend(s.repay);
    for (const l of s.back) hold.remove(l.good, l.n);
    props.market.setPod(r.pod ? { ...r.pod, ...(s.claimed > 0 ? { claimed: s.claimed } : { claimed: 0 }) } : null);
    props.market.changed();
    showPod();
    const took = s.repay + s.back.reduce((n, l) => n + l.n * (GOODS[l.good]?.base ?? 0), 0);
    state.note = { text: r.got ? SIGNS.podTaken(r.got, Boolean(r.pod), took) : HOLD.full, until: wall() + 4 };
    return true;
  };
  // the explorer's record (props.record, made beside the wallet): a generated sector charted the first time
  // it's entered, the scan, and the data bank sold at a dock. Each says its note, or null
  const chartSector = (id) => {
    const cube = parseSectorKey(id);
    if (!props.record || !cube) return null;
    const area = areaOf(cube);
    const n = props.record.chart(cube, worthOf('sector', area.d, area.richness));
    return n ? EXPLORE.charted(id, n) : null;
  };
  const scanner = createScanner({ emit: (event) => (event.type === 'scan' && props.market?.see?.(event.stations ?? []), emit(event)), // (a rich lone rock the pulse graded is marked in the record, by the sweep, for the nav map: cargo/richFields.js; the stations it reached known as charted, market/store.js's see)
    note: (text, seconds) => {
    state.note = { text, until: wall() + seconds };
    ctx.invalidate();
  } });
  const scan = () => {
    if (!flying() || onFoot() || props.frozen || props.charting || state.view === 'map' || state.crash || state.jump || state.dive) return false;
    const pulsed = scanner.pulse({ ship: state.ship, core: state.core, record: props.record, loaded: expanse.sectors, t: state.spaceT, rowAt, areaOf, left: (id) => !props.market?.isEmpty?.(id) });
    if (pulsed) oreLabel.clear(); // (a field it scanned may say rich now)
    return pulsed;
  };
  // a busy market's docking fee (market/sinks.js), said after whatever the dock said already
  const chargeDock = (id) => {
    const wallet = props.wallet;
    const fee = dockFee(id, state.tiers);
    if (!wallet || !fee) return;
    const said = wallet.credits >= fee && wallet.spend(fee) ? HOLD.dockFee(fee) : HOLD.dockWaived();
    const before = state.note && state.note.until > wall() ? `${state.note.text} · ` : '';
    state.note = { text: `${before}${said}`, until: wall() + 4 };
  };
  const sellData = (stationId) => {
    const wallet = props.wallet;
    if (!props.record || !wallet || !(props.record.data > 0)) return;
    const research = tradeOf(stationId).type === 'research';
    const n = Math.round((props.record.payOut() * (research ? 1.5 : 1)) / EARN.data.credits);
    const got = wallet.earn('data', n);
    emit({ type: 'surveyClear' });
    if (got.credits) state.note = { text: EXPLORE.paid(got.credits), until: wall() + 4 };
  };
  // what mining and salvage break loose, gathered with the ship into the crew's hold (the market's:
  // props.market), the guns chipping ore off a rock, what a ship shot down sheds, and the hold's gauge (cargo/)
  const padAct = createPadAct(); // (the pad's X for E: cargo/padAct.js)
  const padChord = createChord(); // (LB held with B or X: lib/input/chord.js)
  const boostHold = createHoldToggle(); // (the boost, held or a toggle as the visitor's bindings say: lib/input/toggle.js)
  const cargo = createCargo({ reduced, spaceT: () => state.spaceT, find: (name) => map.getObjectByName(name), group: map, tier, mk: () => mkOf(state.tiers), shown: () => spaceBudget.thingKinds?.rocks, market: () => props.market, crew: () => state.kind, room: () => state.core?.hold ?? 0, areaOf, sectors: () => expanse.sectors().values(), work: (target, from) => thingPlay.work(target, from), gauge: () => props.cargo?.current ?? null, burst: (at, out) => pops.hit({ point: new THREE.Vector3(...at), normal: new THREE.Vector3(...(out ?? [0, 1, 0])), radius: 0.9 }) });
  const stow = cargo.stow;
  // (the hold's gauge follows the hold at once, whatever changed it: a sale or a dump at a dock, the works, an aid;
  // the market's own listener, as the menus' is, EconomyProvider.jsx; taken again when the page's market changes)
  let holdMarket = null;
  let holdOff = null;
  const stationSystemOf = stationSystems(expanse); // (a generated station's system, for its far fight's shortage: market/shortage.js)
  const followHold = () => {
    if ((props.market ?? null) === holdMarket) return;
    holdOff?.();
    holdMarket = props.market ?? null;
    holdMarket?.setSystems?.(stationSystemOf);
    holdOff = holdMarket?.on?.(() => cargo.gauge(flying() && !onFoot() && !state.crash && !state.jump && Boolean(props.market && state.kind))) ?? null;
  };
  followHold();
  const worked = new Map(); // (each planet's harvests, this visit)
  // a generated planet's harvest from its orbit into the hold (market/harvest.js: one economy, the
  // market's), counted a visit by its id as a field's presses are
  const reap = ({ traits, id, sector }) => {
    const market = props.market;
    if (!market || !state.kind) return null;
    const cube = [sector?.sx ?? 0, sector?.sy ?? 0, sector?.sz ?? 0];
    const press = worked.get(id) ?? 0;
    const r = harvest({ market, crew: state.kind, room: state.core.hold, traits, id, press, sector: cube, d: distanceOf(cube) });
    if (r.got.length) worked.set(id, press + 1);
    return r.said;
  };
  reap.ready = () => Boolean(props.market && state.kind);
  // the hull's wear (ships/repairs.js), the crew's, kept by the market beside its hold: told
  // hit by hit, so a dock's Repair shows a hit taken while its Market is open (a change draws
  // only what reads the wallet now, useWallet.js: nothing while you fly, the Market at a dock)
  const wearNow = () => (props.market && state.kind ? props.market.wearOf(state.kind) : 0);
  const wear = (by) => {
    if (props.market && state.kind) props.market.setWear(state.kind, wearAfter(wearNow(), by));
  };
  // a treasure cache opened (events/playSignals.js): its goods into the hold, now and then the area's rare
  const stowCache = (at, key) => {
    const market = props.market;
    if (!market || !state.kind || !at) return null;
    const cube = Array.isArray(at) ? sectorAt(at[0], at[1] ?? 0, at[2]) : sectorAt(at.x, at.y ?? 0, at.z);
    const area = areaOf(cube);
    const hold = market.hold(state.kind, state.core.hold);
    const got = cacheYield({ id: key, area, d: area.d })
      .map((g) => ({ ...g, n: hold.add(g.good, g.n, { sector: cube, pocket: null }) }))
      .filter((g) => g.n > 0);
    return got.length ? HOLD.stowed(got.map((g) => `${g.n} ${goodName(g.good, g.n).toLowerCase()}`).join(', ')) : HOLD.full;
  };
  // a trader's hail (events/playSignals.js): the station it points you to pays well for one good a while
  const dealHere = (st) => {
    const market = props.market;
    if (!market || !st?.id || !st.at) return null;
    const at = Array.isArray(st.at) ? st.at : [st.at.x, st.at.y ?? 0, st.at.z];
    const station = stationFor({ id: st.id, cube: sectorAt(at[0], at[1], at[2]) });
    const d = dealAt({ market, crew: state.kind, room: state.core?.hold ?? 0, station, t: Date.now() });
    return d ? MARKET.deal(GOODS[d.good].name, DEAL.minutes) : null;
  };
  // (the surveys' log: none in a private window, where the store throws)
  const localStore = () => {
    try {
      return typeof window !== 'undefined' ? window.localStorage : null;
    } catch {
      return null;
    }
  };
  const thingPlay = createThingPlay({ resting: (id) => Boolean(props.market?.isEmpty?.(id)), surface: (id, toward) => expanse.surface?.(id, toward) ?? null, sectors: () => expanse.sectors().values(), pay: (what, n) => pay(what, n), say: (text) => (state.note = { text, until: wall() + 3.5 }), travelling: () => Boolean(state.auto || state.jump), universe, reduced, stow, store: localStore(), reap, follow: (row, lead) => events.follow(row, lead), thrown: (row) => events.setCameFrom(row), trap: (row) => events.happen('derelict', state.ship, { force: true, at: row.at }), noteHeld: () => first.lineUp(), shown: () => spaceBudget.thingKinds?.rocks, cap: () => keyCap() });
  // and the big things, the Maw and the big stars, as landmarks on the sky, upright in the world (landmarks.js)
  const landmarks = createLandmarks(map, { skyFar: SKY_FAR });
  await breathe();
  const landmarkGroup = (id) => deep.groupOf(id);
  // the aim (aim.js): while flying, the star the nose is on (the way the
  // reticle is from the eye, the ship's nose out where its guns meet), in this
  // sector, not the place you're at; the page hears when it changes (its
  // Jump button), and J jumps to it
  const aimSight = new THREE.Vector3();
  const aimNose = [0, 0, 0];
  // (held steady, runtime/hud/steady.js: a star once the nose rests on it, not each one a turn sweeps past, so the
  // jump's mark and J agree on one name rather than reading out the sky; let go a moment after the nose leaves it)
  const aimSteady = createSteady();
  // (the places round the ship and the sky's own, the far stars and galaxies of mapSky.js, as one list: made again
  // only when either is)
  let aimNear = null;
  let aimSky = null;
  let aimAll = [];
  const aimList = (near, sky) => {
    if (near !== aimNear || sky !== aimSky) {
      aimNear = near;
      aimSky = sky;
      aimAll = sky.length ? [...near, ...sky] : near;
    }
    return aimAll;
  };
  // (what a light on the sky is called before its sector is made: a galaxy's name, where the star is the way into
  // one, or the system's own, read alone)
  const skyName = (id) => mapSky.nameOf(id) ?? leadSystem(universe, id)?.name ?? null;
  const aimAt = () => {
    const was = state.aim ?? null;
    const s = state.ship;
    let id = null;
    // (nor while a home bay's landing is filmed: the camera is off the ship, and its nose's star was marked on the bay's wall)
    if (s && flying() && !onFoot() && !state.crash && !state.dive && state.view !== 'map' && !props.frozen && !jumpCoversFlight(state.jump) && !(dock.phase && dock.filmed())) {
      const [nx, ny, nz] = noseOf(s);
      aimSight.set(s.x + nx * AIM.converge, s.y + ny * AIM.converge, s.z + nz * AIM.converge).sub(camLocal);
      if (aimSight.lengthSq() > 1e-6) aimSight.normalize().toArray(aimNose);
      const sector = mapSectorOf(s.x, s.y, s.z);
      const under = aimFrom([camLocal.x, camLocal.y, camLocal.z], aimNose, aimList(places.aimTargets(sector, state.at), mapSky.targets()), aimSteady.shown ?? was)?.id ?? null;
      id = aimSteady.step(performance.now() / 1000, under);
    } else aimSteady.reset();
    state.aim = id;
    if (id !== was) {
      // (the nose on where a star the Maw has torn up was: named so, and no jump to it, its place kept for when it re-forms)
      // (the page hears of no aim then, so its J slot and the touch screen's Jump button offer nothing: its tag and the prompt say why)
      state.aimTorn = id ? (aimAll.find((t) => t.id === id && t.torn)?.at ?? null) : null;
      emit(state.aimTorn ? { type: 'aim', id: null, name: null } : { type: 'aim', id, name: id ? (destinationById(id, places.look)?.name ?? skyName(id)) : null });
    }
  };
  // the light the nose is on, or a jump's coming round to, twinkles as a planet picked in the Star Wars galaxy
  // does (sky/twinkle.js): found by its id when that changes and its place kept, so a sky made again or a sector
  // let go doesn't move it; looked for again each second while nothing knows it yet
  // (a jump's star keeps it as the jump comes round, its ring filling as it does, aim.js's jumpLock, and flares as
  // the jump goes: sky/twinkle.js's lock and go, the owner's “improve the universe star animation for jumps and aim”)
  // Drawn on the page, in the tags' layer and at the screen's own pixels, never through the post: the owner's
  // “not blurry and not massive it should be a twinkle and look very hd”, 2026-12-07. A world or a wonder nearer
  // than the light, over its point, hides it, as a name is hidden (coveredAt)
  let lit = { id: null, light: null, at: 0 };
  const twinkle = createTwinkle({ box: () => props.tags?.current ?? null, toScreen: (...a) => toScreen(...a), frame: () => size, behind: (...a) => coveredAt(...a) });
  const twinkleCam = [0, 0, 0];
  const twinkleNow = { t: null, live: true, lock: null, go: false };
  const twinkleLight = (dt) => {
    const shown = flying() && !onFoot() && !state.crash && !state.dive && state.view !== 'map' && !props.frozen;
    const j = state.jump;
    const id = !shown ? null : j ? j.id : state.aimTorn ? null : (state.aim ?? null); // (no light where a torn star was)
    const now = performance.now() / 1000;
    if (id !== lit.id || (id && !lit.light && now - lit.at > 1)) lit = { id, light: id ? lightOf(id, { lists: [aimAll], mark: places.mark, tint: mapSky.tintOf }) : null, at: now };
    twinkleCam[0] = camLocal.x;
    twinkleCam[1] = camLocal.y;
    twinkleCam[2] = camLocal.z;
    // (held still for reduced motion, and at the quality floor, where the map is drawn only when asked)
    twinkleNow.live = !reduced && !state.low;
    twinkleNow.lock = shown && j?.phase === 'align' ? jumpLock(j, aligned(state.ship, j.dir)) : null;
    twinkleNow.go = Boolean(shown && j && j.phase !== 'align');
    twinkle.update(twinkleCam, lit.light, dt, twinkleNow);
  };
  // the wonders, and the star of the sky the nose is on, named as the generated places are: a tag each, its
  // name and how far (wonderTags.js, places/placeTags.js), handed to the places' tags with their own rows. One
  // list written over each frame; the star's row made once for it (its place, from the aim's own list)
  const tagsAlso = [];
  const tagFocus = [null, null, null];
  const tagCam = [0, 0, 0];
  let skyTag = { id: null, row: null, at: 0 };
  const skyRowOf = (id) => {
    for (const t of aimAll) {
      if (t.id !== id) continue;
      if (!t.gen) return null; // (a hand-made world or a wonder: its own name, its button or its tag)
      const name = destinationById(id, places.look)?.name ?? skyName(id);
      return name ? { id, name: t.torn ? CHART_WORDS.tornName(name) : name, at: [t.at[0], t.at[1], t.at[2]], reach: t.reach ?? 0 } : null;
    }
    return null;
  };
  const alsoTags = (going) => {
    tagsAlso.length = 0;
    const s = state.ship;
    if (!s || !flying() || onFoot()) return tagsAlso;
    tagFocus[0] = going;
    tagFocus[1] = state.aim ?? null;
    tagFocus[2] = state.sel ?? null;
    tagCam[0] = camLocal.x;
    tagCam[1] = camLocal.y;
    tagCam[2] = camLocal.z;
    wonderTags(tagsAlso, { sector: mapSectorOf(s.x, s.y, s.z), cam: tagCam, focus: tagFocus, named });
    const id = state.jump?.id ?? state.aim ?? null;
    const now = performance.now() / 1000;
    if (id !== skyTag.id || (id && !skyTag.row && now - skyTag.at > 1)) skyTag = { id, row: id ? skyRowOf(id) : null, at: now };
    if (skyTag.row) tagsAlso.push(skyTag.row);
    return tagsAlso;
  };
  // whose name shows (aim.js's nameShows): while flying, a place's only
  // where you look (within NAME_CONE of the nose), where it's real, picked
  // or where you're going; on foot, only near or picked; with no ship (or
  // the whole map in view), all
  // (asked for every name, every frame: the nose worked out once for the way it
  // points, and one record handed to nameShows, not one made for each name)
  const nameIn = { id: null, k: 1, near: false, station: false, picked: false, viewAll: false, onFoot: false, noseDot: -1, aimed: null };
  const nameNose = { h: NaN, p: NaN, b: NaN, at: null };
  const namedNose = (s) => {
    const p = s.pitch || 0;
    const b = s.bank || 0;
    if (nameNose.h !== s.heading || nameNose.p !== p || nameNose.b !== b) {
      nameNose.h = s.heading;
      nameNose.p = p;
      nameNose.b = b;
      nameNose.at = noseOf(s);
    }
    return nameNose.at;
  };
  const named = (id, at) => {
    let noseDot = -1;
    let dist = Infinity;
    const s = state.ship;
    if (s && at) {
      const dx = at[0] - s.x;
      const dy = at[1] - s.y;
      const dz = at[2] - s.z;
      dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (flying() && !onFoot()) {
        const n = namedNose(s);
        noseDot = (n[0] * dx + n[1] * dy + n[2] * dz) / (dist || 1);
      }
    }
    nameIn.k = farStars.kOf(id) ?? landmarks.kOf(id) ?? 1;
    // (on approach, not merely drawn as itself: aim.js's nameNear)
    nameIn.near = nameNear(dist, REACH[id] ?? 0, nameIn.k);
    nameIn.id = id; // (a far neighbourhood's worlds named by one: aim.js's crowded)
    nameIn.station = byId(id)?.kind === 'core';
    nameIn.picked = id === state.sel || id === state.aim || id === state.auto?.id || id === state.jump?.id;
    nameIn.viewAll = (!flying() && !onFoot()) || state.view === 'map';
    nameIn.onFoot = onFoot();
    nameIn.noseDot = noseDot;
    nameIn.aimed = state.jump?.id ?? state.aim ?? null; // (the nose on one: only it is named by the nose)
    return nameShows(nameIn);
  };
  // A mid-tier desktop can stream the sharper maps for one nearby planet
  // while keeping its lower-resolution maps across the rest of the sky.
  const near = createNearMaps({ small: smallDevice, maxTextureSize: renderer.capabilities?.maxTextureSize, resident: tier === 'mid' ? 1 : 2, upload: (ts) => uploadSlices(renderer, ts, { sliceMB: 8 }) });
  const crashFx = createCrash(map, { tier, flakes: true, warm: (o) => sendAndWarm(o) }); // (what a place throws up that is its own: crashFlavour.js)
  // through a planet's rings (ringScene.js): its ice, grit or notes off the hull, carried on round with it; the rattle, the shake and the drag of as much as was met
  // (the hull's velocity is the wall clock's, as the ship steps; the spray steps on the frame's, so on a slow frame it's catchUp times as much)
  const ringPasses = createRingPasses({ map, planets: () => planets, generated: () => expanse.rings(), spray: (i) => crashFx.spray({ ...i, point: new THREE.Vector3(...i.point), normal: new THREE.Vector3(...i.normal), velocity: new THREE.Vector3(...i.velocity).multiplyScalar(state.catchUp) }), carry: (d) => crashFx.carry(new THREE.Vector3(...d)), sound: (f, o) => ringSound(f, o), note: (text) => (state.note = { text, until: wall() + 3 }), nameOf: (id) => byId(id)?.label ?? null }); // (expanse, state and wall are declared further down, and making it calls none of its thunks)
  // out of the ship and on foot on a planet (footScene.js): its code
  // fetched as a planet you could land on comes near (nearby.js), and
  // until it's here nobody's on foot
  // (a shot's assist cone, aim.js's: the look's mode says a mouse, a drag or a finger)
  const footCone = () => coneFor({ coarse, mode: looker.mode });
  // (the landing's lights, dark, in the map from now: the warm-up makes the
  // lit shaders for them, so the landing code coming doesn't change the count)
  const footLights = reserveLights(map, { small, reduced });
  const footCode = createLazy(
    () => import('./footScene').then(({ createFoot }) => createFoot({ map, emit: (e) => emit(e), reduced, small, planetOf, renderer, shadowOf: () => key.shadow, prepare: (roots, alive) => prepareLanding(roots, alive), cone: () => footCone(), skills: () => state.fx, lights: footLights })),
    (f) => f.dispose(),
  );
  const foot = standIn(footCode, { props: { phase: null, id: null, debug: null, spots: null }, methods: { begin: () => (footCode.want(), false) } });
  // a station's dock (places/dockScene.js), loaded once you're parked by one:
  // E there runs the ship in through its mouth, the lift takes it down, and
  // you walk its rooms; the map hidden meanwhile, the ship lent from it
  const dockCode = createLazy(
    () => import('./places/dockScene').then(({ createDock }) => createDock({ scene, map, renderer, prepare: (roots, alive) => prepareLanding(roots, alive), tier, detail: device().detail, reduced, inside: { batch: renderer.extensions?.has?.('WEBGL_multi_draw') ?? false } })), // (the renderer for the hangar's reflections: places/insideLight.js)
    (d) => d.dispose(),
  );
  // aboard the Falcon (aboard/falconWalk.js): up out of its pilot's seat and walking the ship, back to the controls at the
  // seat; while you are aboard the dock's calls are its (aboard/walkRoute.js), so the walk's keys, look, thumbs and
  // prompt are the station walk's. The things worked aboard read the live ship (the engineering station recharges its
  // shields and mends its hull's wear) and the map's places (the RV's radio); P's view goes to the line on foot
  const falconWalk = createAboard({
    scene,
    map,
    renderer,
    tier,
    ship: {
      read: () => ({ shield: state.shield, wear: wearNow() }),
      mend: ({ shield = 0, wear: less = 0 }) => {
        state.shield = Math.min(100, state.shield + shield);
        if (less > 0 && props.market && state.kind) props.market.setWear(state.kind, Math.max(0, wearNow() - less));
      },
    },
    beacons: () => ({ ship: state.ship, places: planets.map((p) => ({ id: p.id, name: placeName(p.id), at: p.group.position.toArray() })) }),
    distance: formatDistance,
    onView: (view) => emit({ type: 'aboardView', view }),
  });
  const dock = routeDock(standIn(dockCode, { props: { phase: null } }), falconWalk);
  // (a press made while the dock's code comes is kept and answered as it arrives: places/pressHeld.js)
  const pressHeld = createPressHeld();
  const refusal = createRefusal(); // (a hull the bay has no pad for: one line, its why and the page, places/refusal.js)
  // the home system's six for the screen (homeMarks.js): projected through the camera, in the home system only (within
  // three times the six's own spread of Home); `homeTripped` once a trip or a park has happened this visit
  const homeSix = homePlaces(UNIVERSES);
  const markV = new THREE.Vector3();
  let homeReach = null;
  let homeTripped = false;
  let homeLeft = null; // (the home station just left: the one prompt then offers the next in the owner's order, nextHome.js, J13)
  let namesEl = null; // (and the page's element for their names, homeNames.js: handle.homeNames)
  let namesPick = null;
  const homeMarksNow = () => {
    const home = planetOf.home?.group.position;
    if (!home || !state.ship || onFoot()) return [];
    homeReach ??= 3 * Math.max(...homeSix.map((p) => planetOf[p.id]?.group.position.distanceTo(home) ?? 0));
    if (Math.hypot(state.ship.x - home.x, state.ship.y - home.y, state.ship.z - home.z) > homeReach) return [];
    const project = (at) => {
      const behind = markV.fromArray(at).applyMatrix4(camera.matrixWorldInverse).z >= 0;
      markV.fromArray(at).project(camera);
      return { x: markV.x, y: markV.y, behind };
    };
    const nose = namedNose(state.ship);
    // (each one's facts for the owner's rule, aim.js's nameShows, which homeMarks calls: only what it names is drawn)
    const facts = homeSix.filter((p) => planetOf[p.id]).map((p) => {
      const at = planetOf[p.id].group.position.toArray();
      const d = [at[0] - state.ship.x, at[1] - state.ship.y, at[2] - state.ship.z];
      const dist = Math.hypot(...d) || 1;
      return { ...p, at, reach: REACH[p.id] ?? 0, dist, noseDot: (nose[0] * d[0] + nose[1] * d[1] + nose[2] * d[2]) / dist };
    });
    return homeMarks(facts, { project, picked: state.auto?.id ?? state.jump?.id ?? null, at: state.at, viewAll: state.view === 'map' });
  };
  const homeFlyTo = () => {
    if (state.auto || state.at) homeTripped = true;
    if (state.auto) homeLeft = null; // (a trip of your own choosing: the offer goes)
    return flyOffer(homeMarksNow(), { at: state.at, tripped: homeTripped }) ?? (homeLeft && !state.at ? nextHome(homeSix, homeLeft) : null);
  };
  // E on the name aimed at, or at the start Home: the page flies there as the card's Dock does (pages/Universe.jsx)
  const flyPress = () => {
    if (onFoot() || !flying() || state.auto || state.jump || state.at) return false;
    const id = homeFlyTo();
    if (!id) return false;
    heard();
    homeTripped = true;
    emit({ type: 'flyTo', id });
    return true;
  };
  const holdPress = (kind, id) => {
    pressHeld.hold(kind, id);
    dockCode.want().then(() => {
      const h = pressHeld.held;
      if (!h) return;
      const a = pressHeld.answer((h.kind === 'home' ? homeLandable() : dockable())?.station.id ?? null);
      if (a) (a.kind === 'home' ? homePress : dockPress)();
      ctx.invalidate();
    });
    return true;
  };
  // (the picture is the dock's: a home bay's filmed shots, or its lift and rooms. No cluster, no hold's gauge)
  const docked = () => Boolean(dock.phase && (dock.filmed() || dock.hides()));
  // on foot: down on a planet (footScene.js), or in a station (the dock
  // hiding the map); either way the ship isn't flown. footOn is the
  // planet's alone, for what asks footScene itself
  const footOn = () => Boolean(foot.phase);
  const onFoot = () => footOn() || Boolean(dock.hides());
  // the other pilots whose crews are down on a planet now (the scene hands
  // the ones on yours to the foot scene): an ally or a party mate is `ally`
  // (mates.js), and `quip` is what one's just said (net.quip: quick chat)
  const guestsOnFoot = (now) => {
    const out = [];
    for (const p of net?.peers?.values() ?? []) if (!p.blocked && p.name && p.foot && now - p.foot.at < STALE_MS) out.push({ id: p.id, name: p.name, ally: isMate(p), quip: net.quip?.(p.id) ?? null, foot: p.foot, looks: p.looks ?? null });
    return out;
  };
  // everyone else out here (none with reduced motion), and the pops when a shot hits one
  const capitalLight = createCapitalLight(); // (a capital ship's hull lit to read in the dark: capitalLight.js)
  // (a built one: and a capital ship's stand-in, flown till its model comes, lit as the model will be; the
  // fleet's, and the ones made ahead for it)
  const buildTrafficShip = (kind) => capitalLight.standIn(kind, buildTraffic(kind));
  let restock = null; // (stockUp's, below: a ship made ahead was taken)
  const fleet = createFleet({ build: buildTrafficShip, dress: capitalLight.dress, taken: () => restock?.() }); // the ships that are models, shared
  // Parked/patrolling Star Destroyer flagship anchor after launching a character ship from its ventral bay (aboard/bayLaunch.js).
  const flagshipMesh = createFlagshipAnchor(map, { fleet });
  let flagship = null;
  let pendingBayLaunch = null;
  let pendingFlagshipDock = null;
  let pendingDeckRoom = null;
  let pendingWalkSpot = 'seat';
  let lastEscortAt = -Infinity;
  let tacticalTickAt = -Infinity;
  let tacticalSigWas = '';
  let flagshipHudAt = -Infinity;
  let flagshipNearWas = false;
  let flagshipDistWas = Infinity;
  let aboardRoomWas = null;
  let destroyerShot = 0;
  let flagshipShot = 0;
  let flagshipFireCooldown = 0;
  const roamPool = [];
  const roamOut = [];
  const roamHullOut = [];
  const roamTargetRows = ({ hullsOnly = false } = {}) => {
    const src = capitalRoam?.targets ?? [];
    roamOut.length = 0;
    roamHullOut.length = 0;
    for (let i = 0; i < src.length; i++) {
      const t = src[i];
      let row = roamPool[i];
      if (!row) row = roamPool[i] = { id: '', foeId: '', part: null, kind: '', name: '', capital: true, subsystem: false, weak: false, shielded: false, threat: 1, side: 'foe', at: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, size: 2, hp: 1, hpMax: 1, shield: 0, shieldMax: 0 };
      row.id = t.id;
      row.foeId = t.foeId;
      row.part = t.part ?? null;
      row.kind = t.kind;
      row.name = t.name;
      row.subsystem = Boolean(t.subsystem);
      row.weak = Boolean(t.weak);
      row.shielded = Boolean(t.shielded);
      row.at.x = t.x;
      row.at.y = t.y;
      row.at.z = t.z;
      row.vel.x = t.vx ?? 0;
      row.vel.y = t.vy ?? 0;
      row.vel.z = t.vz ?? 0;
      row.size = Math.max(1.5, (t.r ?? 1) * 2);
      row.hp = t.hp ?? 1;
      row.hpMax = t.hpMax ?? 1;
      row.shield = t.shield ?? 0;
      row.shieldMax = t.shieldMax ?? 0;
      roamOut.push(row);
      if (!row.subsystem) roamHullOut.push(row);
    }
    return hullsOnly ? roamHullOut : roamOut;
  };
  const outsideTactical = () =>
    projectTactical({
      ship: state.ship,
      shield: state.shield,
      bodies: PLANETS.map((p) => ({ id: p.id, kind: byId(p.id)?.kind, at: planetOf[p.id]?.group.position.toArray() ?? p.at, r: p.r })),
      hunters: [...(hunters?.targets ?? []), ...roamTargetRows({ hullsOnly: true })],
      wingmen: wingmen?.ships ?? [],
      bolts: hunters ? [...hunters.bolts()] : [],
    });
  // and their hit shapes, made from what the fleet draws: a shot meets the ship you see, not a ball round its middle (hitHulls.js)
  // (each hull made in a worker, lib/combat/hullBuilds.js: a capital ship's was a long task on the page's thread as a pack came in)
  const hullBuilds = createHullBuilds();
  const hitHulls = createHitHulls({ fleet, big: (kind) => Boolean(TRAFFIC_TYPES[kind]?.big) || kind in CAPITAL_LENGTH, capital: (kind) => kind in CAPITAL_LENGTH, build: hullBuilds.build });
  // every ship's engines alight with its throttle, yours, the traffic's and
  // the hunters', as one draw (engines.js)
  const { engines, exhaust } = createPlumes({ parent: map, small }); // (the cutscene’s ship wears the same: ./shipDress.js)
  const traffic = reduced ? null : createTraffic(map, { small, fleet, engines, hulls: hitHulls, wells: (x, y, z) => wellAt(x, y, z) }); // (black holes' pulls on it too: wellAt, declared further down, wellFall.js)
  const pops = createCrash(map, { tier });
  // a bolt meeting a ship that lives: a flash of real light on its plating, hot sparks and a scorch, in place of
  // a pop's fireball and plates; and every bolt in flight a light the pool may take (lib/three/fx/hitFx.js)
  const hitFx = createHitFx(map, { level: device().detail, bolts: () => boltsLit() });
  function* boltsLit() {
    for (const b of guns.bolts) if (b.on) yield { at: b.at, colour: b.look?.colour ?? '#ff4a3d' };
    if (hunters) yield* hunters.bolts();
    if (roamBolts) yield* roamBolts.bolts();
    if (powerBolts) yield* powerBolts.bolts();
    if (wingmen?.bolts) yield* wingmen.bolts();
  }
  const strike = (hh, normal, colour = null) => {
    hitFx.strike({ point: hh.at, normal, size: hh.size ?? 0.3, colour });
    scarOn({ on: hh.on ?? null, at: hh.at, normal }, (hh.size ?? 0.3) * 0.35, 8);
  };
  // the camera's shake and the hitstop (lib/three/feel.js): each place that
  // shakes still says its k (state.shake, the most of them), and the feel
  // takes it as trauma, decaying at 1.4 a second as the old shake did and as
  // far (0.09 at 1), position only; a crash and a kill stop the game a moment
  const feel = createFeel({ calm: reduced, offset: FLIGHT_FEEL.offset }); // (every map's: flightRig.js)
  feel.set({ decay: FLIGHT_FEEL.decay, roll: FLIGHT_FEEL.roll });
  const kick = createKick({ calm: reduced }), film = createFilm(), kickWay = new THREE.Vector3(); // (a hit's push of the camera toward it, and the lens's answer: lib/feel)
  const felt = createFelt({ reduced, pads: padsInUse, film, kick: (deg, at) => at === 'hit' && state.hitFromAt === state.clock && (map.localToWorld(kickWay.set(hitFrom.x, hitFrom.y, hitFrom.z)).applyMatrix4(camera.matrixWorldInverse), kick.add(kickWay.x, kickWay.y, deg)) }); // (what a fight feels like, from one table: lib/feel; the shake comes back for state.shake, a pad in use rumbles)
  // a bump (ship.js's force; a rock's below): on the hit law (lib/impact.js)
  // a puff where it touched and a nudge of the camera; its thud is Comms.jsx's
  const bumpLaw = createImpacts();
  const bumped = (force, point, normal) => {
    const r = bumpLaw.hit(force, 'bump');
    if (!r) return;
    if (point) pops.hit({ point, normal, radius: 0.08 + 0.22 * r.gain }); // (a rock's has its own, where it was)
    // (the law's 0.15 at full doesn't show at the chase's distance: the map's own shakes are a rock's 0.9, a laser's 0.3)
    state.shake = Math.max(state.shake, felt('glance', r.shake / 0.15));
  };
  // ?debug: the shake and the hitstop, the bumps' law, and on foot the
  // knocks' law and the jump's press, on sliders (lib/debugPanel)
  const titled = (name) => (g) => ({ ...g, name });
  // (the ship's lean, ship.js's spring: shared with the galaxy map, set here for both)
  const leanGroups = () => [{ name: 'lean', items: [['k', 'stiffness', 0, 300, 1], ['c', 'damping', 0, 40, 0.1]].map(([key, label, min, max, step]) => ({ key, label, type: 'range', min, max, step, get: () => LEAN[key], set: (v) => (LEAN[key] = v) })) }];
  const panel = debugOn() ? debugPanel({ title: 'The universe', id: 'universe', groups: [...bloomGroups(post.bloom), ...feelGroups(feel), ...leanGroups(), ...impactGroups(bumpLaw).map(titled('bumps')), ...foot.tune().map((g) => (g.name === 'hits' ? titled('knocks, on foot')(g) : g))] }) : null;
  // and what's shot down burns: a fireball, shards and (bigger than a
  // fighter) a ring, pooled (lib/three/explosions); just the pop on a weak
  // device, once the quality's been lowered, or from the pace's step 2
  const blasts = createExplosions({ parent: map, small });
  // (and every one is a shock the everyday traffic feels: traffic.js's population)
  const burn = (at, size, tint = null) => {
    traffic?.shock('blast', at, size);
    return blasts.burst(at, size, tint);
  };
  if (tier === 'low') blasts.setMode('pop');

  // heavy rounds (weapons.js): a glowing slug with a halo and a tail of
  // fire, homing on what the guns had locked when it went (rounds.js, the
  // galaxy's too)
  const rounds = createRounds(map, MISSILES);

  // the Citadel's siege (siege.js has the rules, citadelSiege.js draws it):
  // what's left of it is shared with everyone online, and comes back
  const CITADEL = wonderById('citadel');
  const citadelGeo = CITADEL ? citadelGeometry(CITADEL) : null;
  // (your siege id: this page's, or the save's from before a reload, kept with your shares so a reload counts once)
  const SIEGE_KEY = 'tp-citadel-siege';
  const siegeSaves = runtime().saves;
  const siege = createSiege({ id: [...globalThis.crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('') });
  siege.load(siegeSaves?.get(SIEGE_KEY, null), Date.now());
  const siegeView = citadelGeo ? createCitadelSiege({ parent: map, model: deep.groupOf('citadel'), geo: citadelGeo, small }) : null;
  const SOLIDS_OPEN = SOLIDS.filter((o) => o.id !== 'citadel' && !o.id.startsWith('citadel-')); // (with it gone, there's nothing there to hit)
  let holdSaid = null; // (the body it last said it holds off, and till when it won't say so again)
  let holdUntil = 0;
  let solidsNow = SOLIDS; // (the frame's, handed to step: the map's and the big ships moving through it, shipHits.js's solidsWith)
  let riftFrom = null; // (where the ship was before its last step: a rift takes a ship whose way went through it, riftRules.js)
  // The big ships' hulls: each as its own shapes at the pose it's drawn at
  // ({ id, prefix, hull, pose, reach }), and the ship kept out of them after
  // the step (lib/combat/keepOut.js): it slides along a Star Destroyer's
  // flank and passes under its wing, where the row of balls down its middle
  // stopped it in open space and let it through the plating.
  const NO_HULLS = [];
  const heldNow = [];
  const keepOuts = new Map();
  const keepOutMeet = (s, normal, opts) => {
    const m = glanceShip(s, normal, opts);
    if (!opts.pressed && m.into < SHIP.crash * 0.35) return { ...m, into: 0, ship: { ...m.ship, speed: s.speed, x: m.ship.x + normal[0] * 0.08, y: m.ship.y + normal[1] * 0.08, z: m.ship.z + normal[2] * 0.08 } };
    return m;
  };
  const flownLen = () => (state.kind && hullOf(state.kind) ? mapLength(state.kind) : SHIP.radius * 2 * Math.max(1, hullSize()));
  const keepOutFor = () => {
    const r = Math.round(Math.max(SHIP.radius, hullHalfBeam(state.kind, flownLen())) * 20) / 20;
    let fn = keepOuts.get(r);
    if (!fn) keepOuts.set(r, (fn = createKeepOut({ radius: r, crash: SHIP.crash, mass: SHIP.mass, velocity: shipVelocity, meet: keepOutMeet, quiet: GLANCE.quiet })));
    return fn;
  };
  const bigHulls = () => {
    heldNow.length = 0;
    const piece = pieces.shapes;
    if (piece) heldNow.push(piece);
    // (the freighters and cruisers on the lanes)
    traffic?.shapes(state.ship, 12, heldNow);
    return heldNow;
  };
  // (a solid that one of those hulls stands in for: it has the hull's id, or its ids start with the hull's `prefix`)
  const notHeld = (o) => !(typeof o.id === 'string' && heldNow.some((h) => o.id === h.id || (h.prefix && o.id.startsWith(h.prefix))));
  // The marks a shot leaves on a big ship's plating (lib/three/fx/hullScars.js):
  // where it struck, lying on the plating and riding with the ship, where a
  // pop alone is a ball of light in front of it. Made at the first hit.
  let hullScars = null;
  const scarOn = (h, size = 0.5, life = 4, shield = false) => {
    if (!h.on || !h.normal || reduced) return;
    try {
      hullScars ??= createHullScars({ texture: scarTexture(), scorch: true });
      hullScars.strike(h.on, h.at, h.normal, { size, life, shield });
    } catch {
      /* (no canvas to draw the mark on: the pop stands alone) */
    }
  };
  let siegeSt = siege.state();
  let siegeLook = 0; // when siegeSt was last read (for its countdowns)
  let siegeSent = 0; // when your word on it last went out
  let siegeOwed = false; // something of yours to tell, soon
  let siegeMine = false; // you've hit it this life (for the achievement)
  const still3 = new THREE.Vector3();
  const genTargets = citadelGeo ? citadelGeo.gens.map((p, i) => ({ id: `cit:g${i}`, siegePart: i, at: new THREE.Vector3(...p), vel: still3, size: citadelGeo.gen * 1.2, kind: 'generator', name: 'Shield generator', hp: 1, hpMax: 100 })) : [];
  const coreTarget = citadelGeo ? { id: 'cit:core', siegePart: CORE, at: new THREE.Vector3(), vel: still3, size: citadelGeo.core * 0.3, kind: 'citadel', name: 'Citadel core', hp: 1, hpMax: 100 } : null;
  const citadelMid = citadelGeo ? new THREE.Vector3(...citadelGeo.center) : null;
  // what of it the guns can lock on to, from where the ship is: the
  // generators still running, then (with the shield down) the core, at the
  // point of it nearest the ship
  const siegeTargets = (s) => {
    if (!citadelGeo || siegeSt.down) return [];
    const d = apart(s.x, s.y, s.z, citadelMid.x, citadelMid.y, citadelMid.z);
    if (d > SIEGE_NEAR) return [];
    const out = [];
    for (let i = 0; i < GENS; i++) {
      if (siegeSt.gens[i]) continue;
      genTargets[i].hp = Math.max(1, siegeSt.hp[i] * 100);
      out.push(genTargets[i]);
    }
    if (!siegeSt.shield) {
      coreTarget.at.set(s.x - citadelMid.x, s.y - citadelMid.y, s.z - citadelMid.z).setLength(citadelGeo.core).add(citadelMid);
      coreTarget.hp = Math.max(1, siegeSt.core * 100);
      out.push(coreTarget);
    }
    return out;
  };
  const readSiegeState = () => {
    siegeSt = siege.state(Date.now());
    siegeLook = performance.now();
  };
  // shaders made off the main thread before something is first drawn
  // (KHR_parallel_shader_compile), so nothing new stalls a frame: a ship
  // arriving, a loaded model, the cockpit
  // (drawn into the passes' buffer while they're on, so made for it)
  // (one pass for what can be drawn in one, renderer.js's singlePass, first:
  // that's part of the shader made; and for the map, the house look, which
  // house.follow puts on everything in it within half a second: put on
  // after, it made each of these shaders again)
  function warm(root, cam = camera, target = scene, onStep = null) {
    if (target === scene) house.adopt(root);
    // (paced by ./prepFrame.js: under the launch's cover, in the page's idle
    // moments and not just after a press, and gently, a couple of shaders
    // linked at a time, while something over it is being read, so the
    // welcome and the tour stay quick while the map is made behind them;
    // waited on, or uncovered, as fast as it goes)
    return precompile(renderer, singlePass(root), cam, target, post.on ? post.composer.readBuffer : undefined, { onStep, frame: () => prepFrame(), gentle: () => readingIn(document) });
  }
  // (a model that comes after the first frame: its pictures sent in slices as it comes, not synchronously on first draw)
  function sendAndWarm(o) {
    return uploadSlices(renderer, texturesUnder(o), { sliceMB: 8, sliceMs: 6, frame: () => prepFrame(), alive: () => !disposed }).then(() => (disposed ? undefined : warm(o)));
  }
  fleet.prepare = sendAndWarm; // (the fleet's models too: none is made before the first frame)
  // (the places' meshes: a station's model is drawn only once this has settled, places/stationLook.js, and
  // its full cut's maps are about 34 MB on the chip, so they go a slice a frame, 8 MB at most, then its shaders)
  const sendSlicedAndWarm = (o) => uploadSlices(renderer, texturesUnder(o), { sliceMB: 8, frame: () => prepFrame(), alive: () => !disposed }).then(() => (disposed ? undefined : warm(o)));
  cargo.warm(warm); // (loose cargo's shaders, made before the first spill: cargo/draw.js)
  // a landing (footScene's), readied before it's shown: the look on, its
  // pictures sent and its shaders made, a slice at a time behind the frames
  // (lib/three/gpuWork), all at once rather than a thing at a time
  const prepareLanding = (roots, alive) => {
    for (const root of roots) {
      house.adopt(root);
      singlePass(root);
    }
    return prepareScene({ renderer, roots, scene, camera, target: post.target, sliceMB: 8, alive: () => alive() && !disposed });
  };
  // who comes after you, what the director sets going, and its set pieces
  // (none of it with reduced motion)
  // whose space the ship's in (sides.js sideAt): the Rick and Morty sector's
  // hunters, traffic and goings-on are the Rick and Morty side's, whoever's
  // flying; out in a generated system, its holder's (events/holder.js); anywhere else the crew's own
  let holderNow = null; // (the events' step sets it: setHolder)
  const sideHere = () => sideAt(state.kind, state.ship ? mapSectorOf(state.ship.x, state.ship.y, state.ship.z) : 'main', holderNow);
  const FACTIONS_ALL = factionsOf(null);
  // how hard the fight is (the flight setting: difficulty.js), now
  const diff = () => difficultyOf(controls().difficulty);
  const wellAt = pullFrom(farWells); // (black holes' pulls, on every ship in a fight as on yours: wellFall.js)
  const escape = createEscape(); // (breaking free of one's grip, and how: escape.js)
  // the living cast (lane C, spaceCast.js): one ledger for this universe on
  // this page (the home one, or a pocket's word), handed to whatever here
  // notices people; who each hunter is, who got away and comes back
  const castLedger = createLedger({ universe: castWordOf(globalThis.location ?? {}) });
  const castSaid = spaceLines();
  const castSay = (c, text) => text && emit({ type: 'lines', lines: [['comms', text, null, { name: castLabel(c), color: '#e8a070' }]], urgent: true });
  const spaceCast = createSpaceCast({
    ledger: castLedger,
    kinds: kindsOf(null),
    place: () => placeNow()?.key ?? 'open',
    // one that got away is back: its name on the HUD, and a word about last time
    back: (c) => {
      state.note = { text: `${castLabel(c)} is back`, until: wall() + 4 };
      castSay(c, backLine(castSaid, c));
    },
  });
  const castFlush = () => castLedger.flush();
  const hunters = reduced ? null : createHunters(map, { small, fleet, solids: () => solidsNow, factions: FACTIONS_ALL, kinds: kindsOf(null), engines, hulls: hitHulls, graze: true, zones: true, wells: wellAt, cast: spaceCast, detail: device().detail, camera }); // (every side's: another pilot's hunters, whoever they are)
  if (hunters) hunters.difficulty = diff;
  const wingmen = hunters ? createWingmen(map, { fleet, solids: () => solidsNow, wells: wellAt }) : null; // (friends in a long fight)
  // a hit one ship took from another and lived (a wingman's bolt on a hunter,
  // a hunter's on an escort or the freighter): a flash on the plating it
  // landed on, a hair off it. Their fight's, not yours: nothing on the reticle
  const sparkAt = new THREE.Vector3();
  const shipSpark = (at, normal = null, size = 0.3) => {
    if (!at) return;
    const off = normal ? 0.03 : 0;
    sparkAt.set(at.x + (normal?.[0] ?? 0) * off, at.y + (normal?.[1] ?? 0) * off, at.z + (normal?.[2] ?? 0) * off);
    powerFlashes.at(sparkAt, { size: 0.22 + size * 0.55, life: 0.28, color: [2.8, 1.7, 0.7], bright: 1.1 });
  };
  const skirmishes = hunters ? createSkirmishes(map, { fleet, solids: () => solidsNow, hulls: hitHulls, graze: true, zones: true, spark: shipSpark, wells: wellAt }) : null; // (someone else's fight, out ahead)
  const farFights = createFarFights(map); // (and seen from afar, as flickering light: farFights.js)
  const npcMemory = {}; // what each character remembers of you this visit (npcRules.js)
  // your standing with the law, the ordinary ships and the pirates
  // (standing.js): what you've done, remembered across visits, read by the
  // director, the law's inspectors, the merchants, Hondo and the traffic
  const standing = createStanding({ storage: remembered });
  const LAW_NAME = { empire: 'The Empire', federation: 'The Federation', dea: 'The DEA' };
  // a level of it reached: the crew say so, and the HUD notes it (a level
  // lost: nothing said)
  const stood = (e) => {
    if (!e.level) return;
    const side = lawAt(state.kind, holderNow) ?? sideFor(state.kind);
    emit({ type: 'event', id: 'standing', sub: e.level, side: side?.id ?? null }); // (whose: a good level pays, for that universe)
    const who = { law: LAW_NAME[side?.law] ?? 'The law', civil: 'The ordinary ships', outlaw: 'The pirates' }[e.axis];
    const word = { wanted: 'count you an enemy', suspect: 'are watching you', trusted: 'trust you', feared: 'fear you', hero: 'call you a hero', friend: 'call you a friend' }[e.level];
    if (word) state.note = { text: `${who} ${word}`, until: wall() + 5 };
  };
  // something worth paying for (economy.js's EARN): the page earns it into
  // the wallet, for the universe you're in
  // (with the danger where the ship is: a fight pays more far out, economy.js's BY_DANGER)
  const dangerHere = () => (state.ship ? areaOf(sectorAt(state.ship.x, state.ship.y ?? 0, state.ship.z)).danger : 0);
  const pay = (what, n = 1) => {
    if (what) emit({ type: 'earn', what, n, side: sideHere()?.id ?? null, danger: dangerHere() });
  };
  // something you did: noted, and if it changed what you are, said; and
  // paid for, if it pays (`as`: what it pays as, when it's more than the
  // deed says, an ace for a hunter)
  const deed = (what, n = 1, as = deedToEarn(what)) => {
    for (const e of standing.note(what, n)) stood(e);
    pay(as, n);
    law?.crime(what, state.ship); // (and a crime, if it's one: wanted.js)
  };
  // the law's chase (wanted.js, law.js): stars and a price on your head for
  // a crime (never for a fight you didn't start), the sector's own, the
  // side's police sent by stars, bounty hunters by the bounty, paid off
  // out of the wallet where you land
  const wanted = createWanted({ storage: remembered });
  const lawSaid = (e) => wantedNote(e);
  // the sector the ship's in, for the law (jurisdiction.js): looked up four
  // times a second, not every frame
  let placeWas = null;
  let placeAt = -Infinity;
  const placeNow = () => {
    if (!state.ship) return placeWas;
    if (placeWas && state.clock - placeAt < 0.25) return placeWas;
    placeAt = state.clock;
    const j = jurisdictionAt(state.ship.x, state.ship.y ?? 0, state.ship.z);
    if (j.key !== placeWas?.key) placeWas = j;
    return placeWas;
  };
  // whose law is on you here: the holder's or the crew's (sides.js), and nobody's in a pirate haven
  const lawHere = () => (placeNow()?.lawless ? null : lawAt(state.kind, holderNow));
  const law = hunters
    ? createLaw({
        wanted,
        hunters,
        traffic,
        side: lawHere,
        place: placeNow,
        difficulty: diff,
        bounty: (tier, ship) => {
          events.happen('bounty', ship, { force: true, hold: true }); // (past the zone; after the arrival's minute, a big one and a full budget)
          if (tier >= 2) hunters.pack(pickFaction(lawAt(state.kind, holderNow) ?? sideFor(state.kind), 'bounty'), ship, { size: 1, ace: false });
        },
        say: lawSaid,
      })
    : null;
  // what the law's doing, on the HUD's note and from the crew (Comms: an
  // event, by what happened)
  const STAR = '★';
  const sectorName = (key) => inThe(jurisdictionOf(key)?.name ?? key);
  const wantedNote = (e) => {
    const note = (text, s = 4) => (state.note = { text, until: wall() + s, keep: true });
    if (e.type === 'wanted' && e.stars > e.was) {
      note(`Wanted ${STAR.repeat(e.stars)} in ${sectorName(wanted.sectorKey)}: ${priced(wanted.bounty)} on your head`);
      emit({ type: 'event', id: 'wanted', sub: e.stars });
    } else if (e.type === 'escaped') {
      // (over the sector's line: its law stays behind, its bounty stays posted)
      note(e.bounty ? `Out of ${sectorName(e.from)}: its law stays behind, ${priced(e.bounty)} still posted there` : `Out of ${sectorName(e.from)}: its law stays behind`, 5);
      emit({ type: 'event', id: 'wanted', sub: 'lost' });
    } else if (e.type === 'followed') note(`Your bounty is known in ${sectorName(e.key)} too: they’re still on you`, 5);
    else if (e.type === 'entered') note(`${priced(e.bounty)} on your head in ${sectorName(e.key)}: its patrols know you`, 5);
    else if (e.type === 'notice') note(e.reach === Infinity ? 'Most Wanted: your bounty is out in every sector' : 'Your bounty is out to the sectors next door', 5);
    else if (e.type === 'fined') note(e.left ? `Brought in: −${priced(e.amount)} off your bounty, ${priced(e.left)} still owed` : `Brought in: −${priced(e.amount)}, and your bounty is paid`, 5);
    else if (e.type === 'witness') note('A witness is running to the law: stop them, or get clear');
    else if (e.type === 'silenced') note('No witnesses left', 2.5);
    else if (e.type === 'search') {
      note('Out of sight: they’re searching for you');
      emit({ type: 'event', id: 'wanted', sub: 'search' });
    } else if (e.type === 'resighted') note('Spotted again', 2.5);
    else if (e.type === 'lost') {
      note(wanted.bounty ? `You lost them. The bounty stands: ${priced(wanted.bounty)}` : 'You lost them');
      emit({ type: 'event', id: 'wanted', sub: 'lost' });
    } else if (e.type === 'cops' && e.stars >= 3) note(`Police inbound ${STAR.repeat(e.stars)}: they’ll hold your drive down`, 3);
    else if (e.type === 'hunter') note(e.tier >= 3 ? 'The price on your head has every hunter out' : 'A bounty hunter has come for your bounty', 3.5);
    else if (e.type === 'paid') note(`Bounty paid off: −${priced(e.amount)}`);
    else if (e.type === 'owed') note(`A ${priced(e.bounty)} bounty on you: ${priced(e.need)} more to pay it off`, 4);
  };
  // what the nav map says of it (whereNow.js): the stars and the bounty
  // known in this sector, a haven's no law, and the biggest bounties posted elsewhere
  const lawWhere = () => {
    const here = placeNow();
    if (!here || (!wanted.sideId && !here.lawless)) return null;
    const elsewhere = wanted.notices().filter((n) => !n.known).slice(0, 3).map((n) => ({ key: n.key, name: sectorName(n.key), bounty: n.bounty }));
    return { stars: wanted.stars, bounty: wanted.bounty, lawless: Boolean(here.lawless), elsewhere };
  };
  const npcs = hunters ? createNpcs(map, { fleet, memory: npcMemory, hulls: hitHulls }) : null; // (the named characters: npcRules.js's brains)
  renderer.localClippingEnabled = true; // (the broken flagship's halves are cut by planes)
  let hunts = 0; // packs the director has sent this visit (the first is a small one)
  const SPOTTED_EVERY = 60; // seconds between the law's patrols reporting you (traffic.js's spotted)
  let spottedAt = -1e9;
  const pieces = createSetPieces(map, { small, fleet, solids: () => solidsNow, hulls: hitHulls, engines });
  // the odd things near the two great gates (oddityScene.js): what spills out of the Curve Rift's portal and the way home's, and what the crew say of it and of the fleet at the hyperspace gate
  const oddities = createOddityScene(map, { small, level: device().detail, make: (kind) => fleet.make(kind), emit: (e) => emit(e), burp: (id) => sectorPortals.burp(id), portals: (points) => pieces.portals(points), prepare: sendAndWarm });
  // the Federation's NX-5 Planet Remover, Rick's universe's (remover.js has
  // the rules, removerView.js draws it): one at a time, and the planets it's
  // removed (planet id → the clock it's back at)
  const removerView = createRemoverView(map, { small });
  let remover = null;
  const removed = {};
  const removerTarget = { id: 'nx5', at: new THREE.Vector3(), vel: new THREE.Vector3(), size: NX5_LEN * 0.12, kind: 'capital', name: 'NX-5 Planet Remover', hp: 100, hpMax: 100 };
  // what of it the guns can lock on to: its cannon, while it's charging
  const removerTargets = (s) => {
    if (!remover || (remover.phase !== 'arriving' && remover.phase !== 'charging')) return [];
    const bow = removerView.bow;
    if (apart(s.x, s.y, s.z, bow.x, bow.y, bow.z) > 900) return [];
    removerTarget.at.copy(bow);
    removerTarget.hp = Math.max(1, (hpLeft(remover) / REMOVER.hp) * 100);
    return [removerTarget];
  };
  const leviathans = createLeviathans(map, { small, prepare: sendAndWarm }); // (purrgil, or a Cromulon)
  const meteors = createMeteors(map, { small, tier, detail: device().detail }); // (a stream of rocks across your path)
  const mines = createMines(map, { small, tier }); // (a minefield across your way)
  // an open rift as a black hole: what it brings and what's near, drawn in (riftFeed.js; riftAte has what it ate)
  const riftFeed = createRiftFeed({ meteors, hunters, traffic, side: () => sideHere() ?? undefined, reduced });
  // what the director sets going, played (events/playExisting.js, with the escort, the eclipse and what's due a moment on, `play.later`; the far fights and the battle, playFar.js; the signals, playSignals.js; the waylay, the smuggler and the derelict, playFights.js; the storm front, the comet's pass and the tide, playSweeps.js), and every event with the director, what's round the ship and whose space it is (events/sceneEvents.js)
  const play = createExistingPlay({ group: map, hunters, traffic, pieces, leviathans, meteors, mines, novae, fleet, camera, burn, small, reduced, state: () => state, side: sideHere, emit: (e) => emit(e), hurt: (n) => hurt(n), deed, wall: () => wall(), travelling: (s) => travelling(s), leadOf: (s) => leadOf(s), hunts: () => hunts, hunted: () => (hunts += 1), litKey: () => litBy.key, onRemover: (s) => startRemover(s), onDestroyer: (ambush) => (capFight = { interdict: Boolean(ambush.interdict), said: new Set(), hurt: false }), remover: () => remover, places, stars: () => expanse.stars() });
  const far = createFarPlay({ skirmishes, group: map, fleet, hulls: hitHulls, spark: shipSpark, note: (text) => (state.note = { text, until: wall() + 4 }), hunters, pieces, leviathans, meteors, pops, burn, crashFx, deed, camLocal, expanse, side: sideHere, look: places.look, reduced, state: () => state, emit: (e) => emit(e), solids: () => solidsNow, spaceT: () => state.spaceT, gone: (at) => mawEats.eaten(at) || wellAt(at[0], at[1], at[2])?.k >= 1 }); // (no fight out burns where the Maw has torn, or past a black hole's point of no return: a pull's k is 1 there, maw.js's pullAt)
  const work = createWorkPlay({ group: map, fleet, reduced, prepare: sendAndWarm, spaceT: () => state.spaceT, note: (text) => (state.note = { text, until: wall() + 4 }) });
  const events = createSceneEvents({ capital: () => outsized(), play, players: [far, work, createSignalsPlay({ group: map, hunters, traffic, npcs, pieces, universe, burn, reduced, side: sideHere, emit: (e) => emit(e), deed, pay, note: (text) => (state.note = { text, until: wall() + 4 }), prepare: (o) => sendAndWarm(o), solids: () => solidsNow, pick: (id) => { if (state.auto || state.jump || props.selected) return false; state.sel = id; props.onPick?.(id); return true; }, setCameFrom: (o) => events.setCameFrom(o), stowCache, deal: dealHere, jumpCap: () => (state.padSeen ? PAD_CAPS.jump : state.touchSeen ? null : legends.keyCap('flight', 'jump')) }), createFightsPlay({ hunters, traffic, places, side: sideHere, state: () => state, emit: (e) => emit(e), note: (text) => (state.note = { text, until: wall() + 4 }), flash: (p) => crashFx.arrive({ point: new THREE.Vector3(p.x, p.y, p.z), kind: state.kind, heading: p.heading, size: jumpSize(state.tiers.hyperdrive ?? 1) }), spaceT: () => state.spaceT, solids: () => solidsNow, group: map, bolts: () => powerBolts, hurt: (n) => hurt(n), burn, deed, prepare: (o) => sendAndWarm(o), reduced }), createSweepsPlay({ group: map, pieces, meteors, traffic, reduced, state: () => state, side: sideHere, emit: (e) => emit(e), note: (text) => (state.note = { text, until: wall() + 4 }), prepare: (o) => sendAndWarm(o), solids: () => solidsNow }), createHerdsPlay({ group: map, small, reduced, emit: (e) => emit(e), note: (text) => (state.note = { text, until: wall() + 4 }), prepare: (o) => sendAndWarm(o), solids: () => solidsNow })], hunters, expanse, places, device: device(), small, state: () => state, side: sideHere, busyElse: (live) => Boolean(law?.busy) || Boolean(hunters?.active) || pieces.destroyerHere || Boolean(remover) || leviathans.holds(live) || meteors.count > 0 || mines.count > 0 || state.view === 'map' || Boolean(props.charting) || Boolean(state.held), setHolder: (h) => { holderNow = h; stockUp(); }, jumping: () => state.jump, atStation: () => Boolean(state.at && byId(state.at)?.kind === 'core'), inGate: () => state.at === 'starwars', hurtNow: () => state.hurtNow ?? 0, spaceT: () => state.spaceT, diff, standing, litKey: () => litBy.key, travelling: (s) => travelling(s), solids: () => solidsNow, hopping: () => Boolean(state.hop) });
  // back up out of a generated planet's flight with its sector still to come (arrival/start.js's `rise`): the ship
  // is put over that planet's air once it is in, climbing on, before the map is shown (`in`, which ready and
  // prepare wait on, RISE_WAIT at most); a sector that never comes, or a ship flown off meanwhile, jumps as any link
  // `id`: a ship over that planet's air, put there again on the map's first drawn frame, at that frame's time
  // (the map is made behind the flight, its clock still, while the planet goes round: unput, the ship is left where
  // the planet was when the map was made)
  const rising = { in: null, id: null };
  function riseTo(id) {
    const from = state.ship;
    const late = new Promise((done) => setTimeout(done, RISE_WAIT, null));
    rising.in = Promise.race([Promise.resolve(places.fetch(id)).catch(() => null), late]).then(() => {
      if (disposed) return;
      const pose = places.rise(id, spaceTime(reduced ? 0 : Date.now()));
      const s = state.ship;
      if (!pose || !s || !from || Math.hypot(s.x - from.x, s.y - from.y, s.z - from.z) > RISE_DRIFT) return void travel(id, 'hyper');
      state.ship = { ...spawn(null, pose), speed: pose.speed };
      snapCameraToShip(state.ship);
      state.carryFrom = state.worldT;
      rising.id = id;
      ctx.invalidate();
    });
  }
  const first = createFirstMinute({ saves: ctx.rt?.saves ?? null, shared: universe === UNIVERSE, places, traffic, events, charted, note: (text, secs) => (state.note = { text, until: wall() + secs }), invalidate: () => ctx.invalidate(), travel: (id, drive) => travel(id, drive), rise: (id) => riseTo(id), crew: (sector) => traffic?.setCrew(crewAt(state.kind, sector)), bodies: () => expanse.solids(), onFoot, frozen: () => props.frozen, here: () => places.here()?.id ?? null, shown: () => renderer.domElement.parentElement?.dataset.gl === 'on', wall: () => wall(), now: () => state.spaceT, worldT: () => state.worldT, view: () => ({ w: size.w, h: size.h, rect: state.rectTo ?? state.rect }) }); // (the first minute and the saves: arrival/firstMinute.js; state, size, wall and travel are declared further down, and making it calls none of its thunks)
  let leviathanSaidAt = -1e9; // the crew's last word about shooting one
  // the other pilots, once online (with reduced motion too: they're people)
  const pilots = createPilots(map, { T, colors: BOLT_COLOR, fleet: reduced ? null : fleet, kinds: HUNTER_KINDS, hulls: hitHulls, prepare: sendAndWarm });
  // every other small ship, to fly into (shipHits.js)
  // (your own body by the size the hull flown is drawn: a capital ship is met where it is, not as a fighter's ball)
  const shipHits = createShipHits({ radius: () => flownR(), sources: [() => hunters?.bodies, () => wingmen?.bodies, () => far.bodies, () => npcs?.count && npcs.bodies, () => pilots.bodies, () => traffic?.bodies(state.ship, 6 + wayNow)] });
  let wayNow = 0; // (how far the ship went this frame: a long frame's traffic is looked for along all of it)
  let rammedDownAt = -Infinity; // (a ram's last kill: the pack cleared by it gets the crew's ram line)
  const pilotRammedAt = new Map(); // (another pilot's id → when you last rammed them: shot down by it, said as a ram)
  let net = null;
  let netOff = null;

  // the planets' own models, each planet's as it comes near (nearby.js:
  // from the home system the fandoms' are a few pixels across, and
  // megabytes to fetch), their shaders made first, off the main thread, so
  // one coming into view doesn't stall a frame; and the landings' code
  // with the first planet you could land on
  const nearAsked = new Set();
  const nearLoading = new Set(); // (what's on its way, which prepare() and the poses wait for)
  const onModel = (id, model, spot) => {
    if (disposed) {
      disposeTree(model);
      return null;
    }
    // (its pictures sent too, a slice at a time, not as it's first drawn: the
    // landing's way, lib/three/gpuWork; and come in where the map's been
    // seen, it grows into its place rather than popping in, planets.js)
    return prepareLanding([model], () => true).then(() => {
      if (disposed || !planetOf[id]?.mount(model, spot, { grow: growsIn({ shown: warmed, reduced }), warm: (root) => warm(root) })) disposeTree(model);
      ctx.invalidate();
    });
  };
  // the planets near the camera now, asked for, and what's on its way:
  // what prepare() waits on (the frame loop asks as you fly)
  const nearNow = () => {
    camera.updateMatrixWorld();
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const bound = new THREE.Sphere();
    const half = Math.tan((camera.fov * Math.PI) / 360);
    for (const p of planets) {
      if (nearAsked.has(p.id)) continue;
      p.group.getWorldPosition(bound.center);
      bound.radius = p.radius * 2.6;
      if (nearEnough({ dist: camera.position.distanceTo(bound.center), r: p.radius, inView: frustum.intersectsSphere(bound), focal: size.h / 2 / half })) comeNear(p.id);
    }
    return Promise.all([...nearLoading]);
  };
  const comeNear = (id) => {
    nearAsked.add(id);
    const jobs = [];
    if (MODEL_PLANETS.includes(id)) jobs.push(loadModels(onModel, [id]));
    if (LANDABLE.some((p) => p.id === id)) jobs.push(footCode.want());
    const all = Promise.all(jobs).catch(() => {});
    nearLoading.add(all);
    all.then(() => nearLoading.delete(all));
  };

  const state = {
    worldT: worldT0, // (the hand-made worlds' clock: the shared one, held at the start with motion reduced, at a pose's own time while one is held)
    beside: null, // (the deep star's planet the ship is carried by, which no `at` names: worldCarry.js's beside, the save's place)
    spaceT: spaceTime(reduced ? 0 : Date.now()), arrived: null, pending: null, // (the shared clock, a trip's end, a trip waiting on its sector: trips.js)
    through: null, // a gate flown into (galaxy/gateway.js): the page's taking you through
    catchUp: 1, // (the ship's share of the wall clock a frame: handling.js's catchUp)
    yaw: 0,
    vel: 0, // radians per ms, after a flick
    sel: props.selected ?? null,
    then: null, // a trip on from the far side of a portal: { id, drive, name } (travel, portalThrough; name: a pilot's, flown to)
    hover: null,
    drag: null,
    flight: null,
    blend: null, // flying, the camera's way from one view to the next: { from, start, dur }
    cam: null, // the view the camera had last frame (in the map's own frame: viewOfPose)
    dive: null,
    low: false,
    rect: cover({ w: 1, h: 1 }),
    overview: null,
    pose: null,
    tLow: 0, // where the orbits stopped when quality went down
    yawTo: null, // where the map is turning to bring the picked place round to the front
    // flying
    kind: null, // the ship picked
    ship: null, // ship.js's numbers
    model: null,
    seat: remembered.get(SEAT_KEY) === 'cockpit' ? 'cockpit' : 'chase', // where you ride: behind the ship, or in its cockpit
    view: 'chase', // the seat, or 'map' (the whole map, keeping the ship)
    cabK: 0, // the swap between the seats' clock: 0 behind the ship, 1 in its cockpit (lib/flight/seatSwap.js)
    cabWant: 0, // and which of the two it's going to
    cabB: 1, // a late cockpit's blink in, 0 to 1 (1: none going)
    boardAt: null, // since when (ms) the seat has waited behind the ship for a cockpit still being built
    cabLean: 0, // the chase camera leaning in on the ship meanwhile, and on the way in: 0 to 1
    fovBase: FOV, // the lens, eased between the chase's and the cockpit's
    auto: null, // { id, park, od } while it flies itself somewhere (od: super speed's overdrive, 1 cruising); to another pilot, also { pilot (their id), name, drive, space, reaimAt } (pilotGoal.js)
    jump: null, // { id, park, at }: a jump to lightspeed under way (out at the place at `at`, wall()'s seconds)
    hyperAt: null, // when it last jumped, wall()'s seconds (the hyperdrive charges again: nav.js)
    odSaid: false, // the crew's said their piece about super speed
    note: null, // { text, until }: a word on the HUD a moment (why a jump didn't happen)
    at: null, // the universe it's at
    keys: {},
    stick: null, // { id, x, y, dx, dy, on }
    point: null, // { yaw, pitch, held, left }: what a mouse drag has left to turn the nose (controls.js's pointBy)
    boostBtn: false,
    boostOn: false, // (the boost in force this frame, held or toggled: lib/input/toggle.js)
    climbBtn: 0, // the phone's nose-up (1) or nose-down (−1) button, held
    strafeBtn: 0, // the touch screen's slide rocker: −1 held to slide left, 1 right (there while A and D is Strafe)
    fireBtn: false, // the phone's fire button, held
    autoFire: false, // assisted fire on (N, or the touch Auto button): the guns fire on their own while a shot would bend onto the lock (autoFire.js)
    boosting: false,
    boosts: 0,
    streak: 0,
    flown: false, // has anyone touched the controls yet
    shown: true,
    lastInput: performance.now(),
    idleSaid: false,
    side: 1, // which wing the X-wing fires from next
    loadout: STOCK_LOADOUT, // its paint job (outfit.js)
    stats: statsOf(null), // and what it does
    tiers: {}, // the crew's core systems, Mk I to V ({ system: tier }: ships/tiers.js's tiersOf, the page's)
    core: coreStats(null), // and what they do (ships/profiles.js's coreStats; setCores)
    flySpace: OPEN_SPACE, // where it flies: the open universe, at its pulse drive's tier (ship.js's pulsedSpace)
    fx: {}, // the skill tree's effects (hangar/skills's; setSkills)
    picks: null, // and the powers picked for each crew
    lastShot: 0,
    crash: null, // { age, id, … } while a crash plays out (startCrash)
    shake: 0,
    kick: 0, // the lens’s kick on impact, 1 fading to 0
    clock: 0, // seconds of frames
    shield: 100, // the ship's shields: hunters' lasers take them down, and they come back
    hitAt: -1e9,
    safeUntil: -1e9, // just back from being shot down or a crash: other pilots' hits don't count
    hurt: 0, // the red flash of a hit, 1 fading to 0
    starHeat: 0, // a star's heat on the ship, flown too near (starHeat.js's k): 0 … 1
    static: 0, // seconds of the HUD scrambling (a flare's shockwave, a spotlight)
    spotSaid: -Infinity, // when the crew last said so about a spotlight
    lowSaid: false,
    heat: 0, // trouble made lately (ships shot down): the director sends more hunters
    huntFor: 0, // seconds the hunters have been after you, this time
    wingAsked: false, // whether a wing's been asked for, this hunt
    skirmishAt: 50 + Math.random() * 40, // when the next skirmish may be (state.clock)
    npcAt: 70 + Math.random() * 50, // when the next character may come by (state.clock)
    npcLast: null, // who came by last (someone else next time)
    capitalWarm: null, // the capital ship last made ready to jump in (pieces.warm)
    skirmishHelped: 0, // hunters you've hit in this one
    saw: new Set(), // the wonders out in deep space you've come up on, and the places you've been
    // the hunters you've helped another pilot with (owner:hunter), paid
    // once each: down is only our guess, and a ghost of one can come back
    // and go down again
    helped: createPayLedger(),
    phoneNear: false, // at the phone in the Vault (phone.js)
    phoneIn: false, // flown right into it (it asks once, until you back off)
    deepSaid: false,
    trench: 0, // seconds down in the Death Star's trench
    trenchAt: -1e9,
    interdicted: false, // hunters have the pulse drive held down
    interdictAt: -1e9,
    flare: 1,
    // the guns (targeting.js)
    lock: null, // { id, out }: the hunter they're locked on to
    lockTarget: null, // and what it is this frame: { id, at, vel, size, kind }
    held: null, // (development: one of poses.js's fixed poses, the ship and the map held still to be measured; its camera's view, or null for the whole map)
    lead: null, // where to shoot to hit it: { x, y, z, t }
    hot: false, // the nose is near enough the lead that a shot bends onto it
    cycle: 0, // T was pressed: on to the next target (1), or Shift+T, back one (−1)
    hitMark: 0, // the reticle's flash as a shot lands, 1 fading to 0
    kills: 0, // the ships you've downed this flight (the cluster's count: a crew of your own starts it again)
    killMark: 0, // the reticle's kill X as one goes down, 1 fading to 0
    critMark: 0, // the reticle's amber flash as a shot lands on a weak spot (a cockpit: lib/combat/zones.js), 1 fading to 0
    zoneSaid: -1e9, // when the HUD last said what a hit on a part did (an engine, a wing)
    bias: [0, 0, 0], // the camera's lean toward the lock, eased (the map's own frame)
    pull: 0, // how hard the Maw has you (maw.js), 0 … 1
    pullSaid: false,
    camFrom: null, // { pos, quat, start, dur }: the camera easing over from where it was (onto your feet, or back behind the ship)
    landable: null, // the planet you could land on and step out onto, where you are
    landableFor: 0, // (how long it's been that: seconds)
    aheadAt: 0, // (the wall's seconds) when next to look ahead for the air you're about to fly into
  };
  // (let: a hidden tab's time is taken off it, so the belt, the spins and
  // the Twins' suns come back where they were left, not a leap further on)
  let t0 = performance.now();
  let engine = null;
  let well = null; // the Maw's hum, while it has you
  let scraper = null; // the rasp of scraping along something (scrapeSound.js), from the first scrape
  let roar = null; // the air roaring past, on the way in (sounds.js's entrySound)
  const quietRoar = () => {
    roar?.stop();
    roar = null;
  };
  let infall = null; // the fall into it, drawn

  // The open part of the canvas: the panel covers the right side on a
  // desktop and the bottom on a phone (or, put away, a corner or a slim
  // bar), the nav the top.
  // (the box it’s in now: the runtime’s host, which a page adopting the map moves)
  const panelEl = () => (ctx.rt.host ?? ctx.el).closest('.universe-page')?.querySelector('.universe-panel');
  const measure = (jump = false) => {
    const box = (ctx.rt.host ?? ctx.el).getBoundingClientRect();
    const panelAt = panelEl();
    if ((panelAt ?? null) !== watched) watchPanel(); // (a panel React made afresh: watched from now, not the one let go)
    const panel = panelAt?.getBoundingClientRect();
    // (sliding in from the edge, universe.css's [data-opening]: where it
    // lands, not where it is, so the view eases there once, not after it)
    // (its layout box, offsetLeft, has no transform in it; the computed
    // translate is a calc() of its own width)
    const parent = panelAt?.hasAttribute('data-opening') ? panelAt.offsetParent?.getBoundingClientRect() : null;
    const slid = parent ? panel.left - (parent.left + panelAt.offsetLeft) : 0;
    // (0 is a real answer: a phone on its side, flying, has no bar: thumbs.css)
    const navRead = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h'));
    const nav = Number.isFinite(navRead) ? navRead : 68;
    let side = 0;
    let sheet = 0;
    // (flying with a mouse and keys the panel lies over the map, as the HUD
    // does: the ship stays in the middle of the screen whether it's open or
    // put away, not pushed aside each time: universe.css's --panel-over)
    const over = panelAt ? getComputedStyle(panelAt.closest('.universe-page') ?? panelAt).getPropertyValue('--panel-over').trim() === '1' : false;
    if (panel && panel.width > 0) {
      // put away on a desktop, it's a bar up in the corner: the map has the width
      if (panel.width >= box.width * 0.75) sheet = Math.max(0, box.bottom - panel.top);
      else if (!over && !panelEl().hasAttribute('data-tucked')) side = Math.max(0, box.right - (panel.left - slid));
    }
    // a touch screen held upright: the thumbs' grid fills the foot of the
    // map (UniverseMap.jsx, thumbs.css), so the open part stops over it and
    // the ship flies above the buttons, not under them (no box on a desktop)
    if (box.height > box.width) {
      const thumbs = (ctx.rt.host ?? ctx.el).closest('.universe-page')?.querySelector('.universe-thumbs')?.getBoundingClientRect();
      if (thumbs?.height > 0) sheet = Math.max(sheet, box.bottom - thumbs.top + 12);
    }
    const aim = cover({ w: size.w, h: size.h, panel: side, sheet, top: Math.max(0, nav - box.top) });
    const was = state.rectTo;
    // the canvas itself resized (its picture already stretched), the first
    // measure, or reduced motion: straight there. Otherwise the open part
    // eases over in the frames (easeOpenPart), and a panel that changed
    // without moving it (a card's words, a desktop panel's height) costs nothing
    if (jump || reduced || !was) {
      state.rectTo = aim;
      openVel = null;
      frameOpen(aim);
    } else if (!sameOpen(aim, was)) {
      state.rectTo = aim;
      ctx.invalidate();
    }
  };
  // the camera framed on a part of the canvas: its lens shifted to its
  // centre, and the overview fitted inside it
  const frameOpen = (rect) => {
    state.rect = rect;
    state.overview = overviewPose(size, rect);
    camera.aspect = size.w / size.h;
    camera.setViewOffset(size.w, size.h, -rect.sx, -rect.sy, size.w, size.h);
    camera.updateProjectionMatrix();
  };
  let openVel = null; // the ease's speed (openPart.js), while it's moving
  // one step of the ease, at the start of a frame; frames asked for until it's there
  const easeOpenPart = (dt) => {
    const to = state.rectTo;
    if (!to || state.rect === to) return;
    const at = easeOpen(state.rect, openVel, to, dt);
    openVel = at.vel;
    frameOpen(at.done ? to : at.rect);
    if (!at.done) ctx.invalidate();
  };
  // the panel changes height on a phone (the sheet) without the canvas resizing
  const panelRO = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => size.w > 1 && (measure(), ctx.invalidate())) : null;
  let watched = null; // (the panel being watched)
  const watchPanel = () => {
    panelRO?.disconnect();
    watched = panelEl() ?? null;
    if (watched) panelRO?.observe(watched);
  };
  watchPanel();

  // A point in the map's own frame, in the turned one (the map's turn,
  // `yaw`, is applied to the planets, not the camera)
  const rotate = (x, z) => {
    const c = Math.cos(state.yaw);
    const s = Math.sin(state.yaw);
    return [x * c + z * s, -x * s + z * c];
  };

  // Flying, the camera works in views: { target, quat, dist } in the map's
  // own frame (so the map turning under it doesn't move it), the camera
  // `dist` back from `target` along the way `quat` looks. It rides with the
  // ship's own way round, rolls and all (`camQ`: easing after the ship, so
  // it swings round after it through a turn, a loop or a roll), and goes
  // from one view to the next (behind the ship, the cockpit, the whole map,
  // a crash) by easing the target, the distance and the way it looks
  // together, so it never flips over the top of a loop.
  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  const yawQ = new THREE.Quaternion();
  const lookM = new THREE.Matrix4();
  const shipQ = new THREE.Quaternion();
  const headQ = new THREE.Quaternion();
  const shipEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const camQ = new THREE.Quaternion();
  const followTurn = createChaseFollow(camQ);
  const cockpitFeel = createCockpitFeel();
  let cabPrevSpeed = 0;
  let camQOn = false; // (off: it's put straight onto the ship's, next frame)
  const snapCameraToShip = (ship = state.ship) => {
    camQOn = false;
    if (ship) {
      state.yaw = -ship.heading;
      cabPrevSpeed = ship.speed || 0;
    } else {
      cabPrevSpeed = 0;
    }
    state.bias.fill(0);
    cockpitFeel.reset();
  };
  const Z_AXIS = new THREE.Vector3(0, 0, 1);
  const camF = new THREE.Vector3();
  const camP = new THREE.Vector3();
  const camShip = new THREE.Vector3(); // (where the ship was as the camera last framed it: startCrash)
  const orientOf = (s, q) => q.setFromEuler(shipEuler.set(s.pitch || 0, s.heading, -(s.bank || 0), 'YXZ'));

  // a pose (flight.js's, in the turned frame) as a view
  const viewOfPose = (pose) => {
    const { position, target } = cameraFrom(pose);
    const t = new THREE.Vector3(...target);
    const quat = new THREE.Quaternion().setFromRotationMatrix(lookM.lookAt(camP.set(...position), t, Y_AXIS));
    yawQ.setFromAxisAngle(Y_AXIS, -state.yaw);
    return { target: t.applyQuaternion(yawQ), quat: quat.premultiply(yawQ), dist: pose.dist };
  };
  // and a view as near a pose as there is (for the things that start from
  // one: the dive into a planet, landing back on the overview)
  const poseOfView = (v) => {
    yawQ.setFromAxisAngle(Y_AXIS, state.yaw);
    const t = v.target.clone().applyQuaternion(yawQ);
    camF.set(0, 0, -1).applyQuaternion(v.quat).applyQuaternion(yawQ);
    return { target: t.toArray(), dist: v.dist, pitch: Math.asin(clamp(-camF.y, -0.999, 0.999)) };
  };
  const _chaseOut = { target: new THREE.Vector3(), quat: new THREE.Quaternion(), dist: 1 };
  const _cockpitOut = { target: new THREE.Vector3(), quat: new THREE.Quaternion(), dist: 1 };
  const _blendOut = { target: new THREE.Vector3(), quat: new THREE.Quaternion(), dist: 1 };
  const _portalBlendOut = { target: new THREE.Vector3(), quat: new THREE.Quaternion(), dist: 1 };
  const _retargetFrom = { target: new THREE.Vector3(), quat: new THREE.Quaternion(), dist: 1 };
  const blendView = (a, b, k, out = _blendOut) => {
    out.target.copy(a.target).lerp(b.target, k);
    out.quat.copy(a.quat).slerp(b.quat, k);
    const da = Math.max(1e-4, a.dist);
    const db = Math.max(1e-4, b.dist);
    out.dist = Math.exp(Math.log(da) + (Math.log(db) - Math.log(da)) * k);
    return out;
  };
  const applyView = (v) => {
    yawQ.setFromAxisAngle(Y_AXIS, state.yaw);
    camera.quaternion.copy(v.quat).premultiply(yawQ);
    camera.position.copy(v.target).applyQuaternion(yawQ).addScaledVector(camF.set(0, 0, -1).applyQuaternion(camera.quaternion), -v.dist);
    camera.updateMatrixWorld();
    lens(clamp(v.dist * 0.02, 0.06, 6)); // (close in behind the ship, further out the further off the view)
  };

  // The camera's own way round eases after the ship's (quickly in the
  // cockpit, where it's your head; as the settings say behind it). The map
  // turns with the way it looks, as far as it looks along the disc (so the
  // light stays where it was on the screen, and the whole map comes up the
  // way the ship was going)
  // (a great portal's jump fired, through the gate's mouth or the Rift's, or the gate flown into: the camera holds
  // where it is from that frame, its way round and the map's turn with it, under the overlay's opening mouth)
  const portalGone = () => flying() && (portalShot.hides || Boolean(state.through));
  const follow = (frameDt) => {
    if (portalGone()) return;
    const dt = frameDt * state.catchUp; // (after the ship, on its clock: a slow device's the wall clock's, handling.js)
    const s = state.ship;
    orientOf(s, shipQ);
    followTurn(shipQ, camFollowK(controls().camera, Boolean(state.cabWant)), dt, !camQOn || reduced);
    camQOn = true;
    if (state.view === 'map' || (state.crash && !state.crash.back)) return;
    camF.set(0, 0, -1).applyQuaternion(camQ);
    const level = camF.x * camF.x + camF.z * camF.z;
    const poleFade = smoothstep(0.01, 0.16, level);
    if (poleFade > 0) state.yaw += wrap(-Math.atan2(-camF.x, -camF.z) - state.yaw) * (1 - Math.exp(-dt * 8 * poleFade));
  };

  // Behind the ship and a little above it (above as the ship sees it:
  // upside down, the camera's upside down too), looking past it the way it
  // points, further back the faster it goes; sliding out the way it leans
  // into a turn, so you see where it's going, and leaning a little toward
  // whatever the guns are locked on
  // how many times the map's ship length (LENGTH) the hull flown is: its true length (scale.js's SHIP_SIZE, hulls.js)
  const hullSize = () => state.model?.size ?? 1;
  // your ship's body for a hit or a ram, by the hull flown: a fighter's SHIP.radius, as many times bigger as it is drawn
  const flownR = () => SHIP.radius * Math.max(1, hullSize());
  // (the ship the hunters' bolts aim at, with its body's size when it is bigger than a fighter's: hunterRules.js's hitR)
  const flownFor = (ship) => (ship && hullSize() > 1 ? { ...ship, hitR: flownR() } : ship);
  // A ship too big for any bay holds outside. A generated world can offer
  // the pilot a choice of descents from there (landing/sceneLanding.js).
  // what it says holding off a body: a station's dock, a world's landing (the map's or a generated one's), anything else
  const holdWords = (id, core, near) => HOLD_LINES[core ? 'dock' : LANDING_IDS.has(id) || near.some((b) => b.id === id) ? 'land' : 'in'];
  const outsized = () => !state.build && bayOf(state.kind) === 'none';
  const eyeOf = (k) => ({ ahead: EYE.ahead * k, up: EYE.up * k }); // (the pilot's seat, as far in for the hull's size)
  const chaseView = () =>
    // (leaning in on the ship from the frame V is pressed: seatSwap.js's stepLean; and back at the speed
    // eased, speedFeel's pace, so it never turns a corner as the ship's does: every map's, flightRig.js)
    // (and further off a bigger ship by its size, the model's own: scale.js's SHIP_SIZE)
    chaseViewOf(state.ship, camQ, { bias: state.bias, pace: speedFeel.look.pace, boost: speedFeel.look.boost, lean: state.cabLean, size: state.model?.size, ...state.model?.chase }, _chaseOut);

  // From the pilot's seat: the eye a little ahead of the ship's middle and
  // above it, looking along the nose, the horizon tilting a little more with
  // the lean of a turn
  const cockpitView = () => cockpitViewOf(state.ship, camQ, eyeOf(hullSize()), _cockpitOut);
  const cabFov = () => {
    const a = size.w / size.h;
    const vf = (2 * Math.atan(Math.tan((CAB_HFOV * Math.PI) / 360) / a) * 180) / Math.PI;
    return clamp(vf, CAB_VFOV[0], CAB_VFOV[1]);
  };

  const flying = () => Boolean(state.ship);
  // the whole map: the home system; out in deep space, the view pulls back
  // over the ship far enough to take in the sun (the way home) and the
  // places round it
  const mapPose = () => {
    const s = state.ship;
    const r = s ? Math.hypot(s.x, s.z) : 0;
    if (!state.overview || r < DEEP.system) return state.overview;
    const [wx, wz] = rotate(s.x * 0.55, s.z * 0.55);
    return { target: [wx, s.y * 0.5, wz], dist: clamp(r * 1.25, 700 * HOME_SPREAD * SUN_SCALE, 10500), pitch: 0.62 }; // (10,500: 7,000 before the spread to six, scale.js's SPREAD)
  };
  // the turn of the map that brings a place round to the front, nearest the
  // camera, with nothing between (the rest of the ring to its sides); a
  // station comes round a little past the front, so the sun in the middle
  // sits off to the left of it rather than right behind
  const frontYaw = (id) => {
    const [x, , z] = POSITIONS[id];
    const u = byId(id);
    // (a world: round so its sun's behind the camera, and it's seen lit, not
    // as a black disc; lighting.js)
    const a = u.kind !== 'core' && !u.portal ? dayYaw(sunInMap[id]) : Math.atan2(z, x) - Math.PI / 2 + (u.kind === 'core' ? 0.62 : 0);
    return state.yaw + Math.atan2(Math.sin(a - state.yaw), Math.cos(a - state.yaw));
  };

  // where the camera's going: with no ship, a pose (flight.js); flying, a view
  const goal = () => (state.sel ? focusPose(state.sel, state.yaw, size, state.rect) : state.overview);
  const flightView = () => {
    if (state.held?.view) return state.held.view;
    const whole = state.view === 'map' ? mapPose() : null;
    if (whole) return viewOfPose(whole);
    if (ride.gunner() && !state.crash) return ride.view(state.ship); // (in the pilot's gun station: ride/ride.js)
    if (state.crash && !state.crash.back) return state.crash.hold ? lossView(state.crash.hold, state.crash.age, state.crash.point) : state.crash.swallow || state.crash.shot ? viewOfPose(crashPose()) : crashView(); // (shot down: held on the wreck as it tumbles where it is, lib/feel/loss.js)
    // (between the seats, the camera is on its way from one to the other: both as they are this frame, so a
    // ship at speed takes the camera with it; lib/flight/seatSwap.js)
    // (the great portals' framing shot over either seat: portalShotScene.js)
    const k = state.cabK;
    if (k <= 0) return portalShot.view(emergeShot.view(chaseView(), state.ship)); // (and out of one, coming home: emergeOutScene.js)
    if (k >= 1) return portalShot.view(cockpitView());
    return portalShot.view(blendView(chaseView(), cockpitView(), state.cabWant ? seatTravel(k, 'cockpit') : 1 - seatTravel(1 - k, 'chase')));
  };

  const apply = (pose) => {
    const { position, target } = cameraFrom(pose);
    camera.position.set(...position);
    camera.lookAt(target[0], target[1], target[2]);
    camera.updateMatrixWorld();
    // the near plane: close in behind the ship (or the cockpit), further out
    // the further off the view is (so the depth holds up across the map)
    lens(flying() && state.view !== 'map' ? 0.06 : clamp(pose.dist * 0.02, 0.08, 6));
  };
  // drawn round the camera, every frame, and the near and far planes (relative.js)
  const { drawn, atDraw, lens, reach, FAR } = createRelativeDraw({ camera, map });
  atDraw(deep.atDraw); // (deep space's suns, where they are in the draw)

  // ── Where each planet is on screen: for the names and for picking ──
  const screen = planets.map((p) => ({ id: p.id, x: 0, y: 0, r: 0, z: -1 }));
  // and each of deep space's wonders (its reach, as a radius in px), for
  // picking one to fly to
  const sights = [...WONDERS, ...SOLAR_SOLIDS];
  const wscreen = sights.map((wd) => ({ id: wd.id, x: 0, y: 0, r: 0, z: -1 }));
  const hudPoint = new THREE.Vector3();
  const hudDepth = new THREE.Vector3();
  // a point in the map's space, on the canvas: x, y in px and z its depth in
  // front of the camera (behind it, the projection is mirrored)
  const toScreen = (x, y, z, out) => {
    map.localToWorld(hudPoint.set(x, y, z));
    out.z = -hudDepth.copy(hudPoint).applyMatrix4(camera.matrixWorldInverse).z;
    hudPoint.project(camera);
    out.x = ((hudPoint.x + 1) / 2) * size.w;
    out.y = ((1 - hudPoint.y) / 2) * size.h;
    return out;
  };
  // the stations' signs on screen, as boxes: { id, x0, y0, x1, y1, z }
  const signs = planets.filter((p) => p.sign).map((p) => ({ id: p.id, p, x0: 0, y0: 0, x1: 0, y1: 0, z: -1 }));
  const signOf = new Map(signs.map((sign) => [sign.id, sign.p.sign]));
  const corner = new THREE.Vector3();
  const CORNERS = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const shown = new WeakMap(); // the last placement written to each name
  const labelSizes = new WeakMap();
  const labelObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver((entries) => {
    for (const { target } of entries) labelSizes.set(target, { w: target.offsetWidth, h: target.offsetHeight });
    ctx.invalidate();
  }) : null;
  const sunLabelSpace = { x: 0, y: 0, z: 0, r: 0 };
  const labelSides = new Map();
  const labelBoxes = []; // signs and names that generated destinations must clear
  // the nose's reticle, where frame.js's fillFlight puts it (out along the nose where the guns meet), as a box no name may
  // cover (sceneLabels.js's noseClear): only while it's drawn, flying and not held by the autopilot
  const noseAt = [0, 0, 0];
  const noseSpot = { x: 0, y: 0, z: 0 };
  const noseBox = { x0: 0, y0: 0, x1: 0, y1: 0 };
  const noseKept = () => {
    const s = state.ship;
    if (!s || !flying() || onFoot() || state.view === 'map' || state.crash || state.dive || state.auto || props.frozen) return null;
    nose(s, noseAt);
    toScreen(s.x + noseAt[0] * AIM.converge, s.y + noseAt[1] * AIM.converge, s.z + noseAt[2] * AIM.converge, noseSpot);
    return noseSpot.z > 0 ? noseClear(noseSpot.x, noseSpot.y, noseBox) : null;
  };
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  let tanHalf = Math.tan((FOV * Math.PI) / 360); // follows the lens between seats
  // what's in view, for which places' own motion is worth working out
  const viewFrustum = new THREE.Frustum();
  const viewProj = new THREE.Matrix4();
  const placeBound = new THREE.Sphere();

  const locate = () => {
    planets.forEach((p, i) => {
      const s = screen[i];
      p.group.getWorldPosition(v);
      const z = -w.copy(v).applyMatrix4(camera.matrixWorldInverse).z;
      v.project(camera);
      s.x = ((v.x + 1) / 2) * size.w;
      s.y = ((1 - v.y) / 2) * size.h;
      s.z = z;
      s.r = z > 0 ? (p.radius / (z * tanHalf)) * (size.h / 2) : 0;
    });
    if (flying()) {
      sights.forEach((wd, i) => {
        const s = toScreen(wd.at[0], wd.at[1], wd.at[2], wscreen[i]);
        s.r = s.z > 0 ? (reachOf(wd) / (s.z * tanHalf)) * (size.h / 2) : 0;
      });
    }
    const overview = !flying() && !onFoot();
    for (const g of signs) {
      const m = g.p.sign;
      const [sw, sh] = m.userData.size;
      g.x0 = g.y0 = Infinity;
      g.x1 = g.y1 = -Infinity;
      m.getWorldPosition(w);
      g.z = -w.applyMatrix4(camera.matrixWorldInverse).z;
      for (const [cx, cy] of CORNERS) {
        corner.set((cx * sw) / 2, (cy * sh) / 2, 0);
        m.localToWorld(corner).project(camera);
        const px = ((corner.x + 1) / 2) * size.w;
        const py = ((1 - corner.y) / 2) * size.h;
        g.x0 = Math.min(g.x0, px);
        g.x1 = Math.max(g.x1, px);
        g.y0 = Math.min(g.y0, py);
        g.y1 = Math.max(g.y1, py);
      }
      // The printed sign takes over when you can read it up close. On the
      // overview its screen-space label does the job at any zoom or DPI.
      // In flight a station's sign shows on approach, or picked or aimed at: not across the whole home system
      // (the owner's rule, docs/health/RULES.md, 2026-12-15; aim.js's nameShows, the names' own).
      const asked = state.sel === g.id || state.aim?.id === g.id || g.z < (REACH[g.id] ?? 0) * SIGN_NEAR;
      m.visible = state.view !== 'map' && (overview ? state.sel === g.id && g.x1 - g.x0 >= 96 : asked);
    }
  };

  // on foot: a place below the horizon (behind the ground you stand on) has no name showing
  const underground = (id) => {
    const h = foot.horizon();
    if (!h) return false;
    const [x, y, z] = POSITIONS[id];
    const dx = x - h.at.x;
    const dy = y - h.at.y;
    const dz = z - h.at.z;
    return (dx * h.up.x + dy * h.up.y + dz * h.up.z) / (Math.hypot(dx, dy, dz) || 1) < -0.03;
  };
  const behindBody = (s) => screen.some((o) => o !== s && o.z > 0 && o.z < s.z && (o.x - s.x) ** 2 + (o.y - s.y) ** 2 < o.r ** 2 * 0.81);
  // (a point on the canvas `z` deep, under a world or a wonder of this sector nearer than it: the highlight's, as a
  // name's, since a mark on the page has no depth of its own)
  const covers = (o, x, y, z, id) => o.id !== id && o.z > 0 && o.z < z && (o.x - x) ** 2 + (o.y - y) ** 2 < o.r ** 2 * 0.81;
  const coveredAt = (x, y, z, id) => {
    const sector = state.ship ? mapSectorOf(state.ship.x, state.ship.y, state.ship.z) : 'main';
    if (screen.some((o) => SECTOR_OF[o.id] === sector && covers(o, x, y, z, id))) return true;
    return flying() && wscreen.some((o, i) => (sights[i].sector ?? 'main') === sector && covers(o, x, y, z, id));
  };
  const placeLabels = () => {
    const els = props.labels?.current;
    labelBoxes.length = 0;
    if (!els) return;
    const walking = onFoot();
    // (nor over a home bay's walls and doors while its landing is filmed: a name is not hidden by a wall)
    const hide = state.crash?.swallow || (walking && footOn() && foot.entry()) || Boolean(dock.phase && dock.filmed());
    const sector = state.ship ? mapSectorOf(state.ship.x, state.ship.y, state.ship.z) : 'main';
    // (the world the nose is on, or a jump's coming round to: its name marked, and clear of the highlight's ring
    // where the light twinkles, as a tag is: sky/twinkle.js's RING_CLEAR)
    const aimed = state.jump?.id ?? state.aim ?? null;
    const ringed = lit.light ? lit.id : null;
    const items = [];
    for (const s of screen) {
      const el = els[s.id];
      if (hide || SECTOR_OF[s.id] !== sector || s.z <= 0.3 || s.x < -s.r - 60 || s.x > size.w + s.r + 60 || s.y < -s.r - 60 || s.y > size.h + s.r + 60 || (walking && (s.id === foot.id || underground(s.id)))) continue;
      const sign = signOf.get(s.id);
      const focused = el?.matches(':focus-visible');
      const picked = s.id === state.sel || s.id === state.aim || s.id === state.auto?.id || s.id === state.jump?.id;
      const hot = s.id === state.hover;
      const label = Boolean(el && (!sign?.visible || focused) && (focused || hot || picked || (named(s.id, POSITIONS[s.id]) && !behindBody(s))));
      let dimensions = label ? labelSizes.get(el) : null;
      if (label && !dimensions) {
        dimensions = { w: el.offsetWidth, h: el.offsetHeight };
        labelSizes.set(el, dimensions);
        labelObserver?.observe(el);
      }
      const priority = focused ? 4 : hot ? 3 : picked ? 2 : sign ? 1 : 0;
      items.push({ id: s.id, x: s.x, y: s.y, r: s.id === ringed ? Math.max(s.r, RING_CLEAR) : s.r, w: dimensions?.w ?? 0, h: dimensions?.h ?? 0, station: Boolean(sign), label, priority, force: focused });
    }
    let sun = null;
    if (sector === 'main' && ((!flying() && !walking) || state.view === 'map')) {
      toScreen(...SUN.at, sunLabelSpace);
      if (sunLabelSpace.z > 0.3) {
        sunLabelSpace.r = (SUN.r / (sunLabelSpace.z * tanHalf)) * (size.h / 2);
        sun = sunLabelSpace;
      }
    }
    const visibleSigns = signs.filter((s) => s.p.sign.visible && s.z > 0.3);
    const noseOn = noseKept();
    const placed = layoutSceneLabels(items, { rect: state.rectTo ?? state.rect, signs: noseOn ? [...visibleSigns, noseOn] : visibleSigns, sun, previous: labelSides });
    labelBoxes.push(...visibleSigns);
    if (noseOn) labelBoxes.push(noseOn); // (and the tags keep off it too)
    labelSides.clear();
    for (const s of screen) {
      const el = els[s.id];
      if (!el) continue;
      const position = placed.get(s.id);
      let tf = '';
      if (position && !position.off) {
        const x0 = s.x + position.dx;
        const y0 = s.y + position.dy;
        labelSides.set(s.id, position.side);
        labelBoxes.push({ x0, y0, x1: x0 + position.w, y1: y0 + position.h });
        tf = `translate3d(${x0.toFixed(1)}px, ${y0.toFixed(1)}px, 0)`;
      }
      const flag = !position ? 'off' : position.off ? 'packed' : '';
      const aim = s.id === aimed && !walking;
      const was = shown.get(el);
      if (was && was.tf === tf && was.flag === flag && was.aim === aim) continue;
      if (was) {
        was.tf = tf;
        was.flag = flag;
        was.aim = aim;
      } else shown.set(el, { tf, flag, aim });
      if (tf) el.style.transform = tf;
      el.toggleAttribute('data-off', flag === 'off');
      el.toggleAttribute('data-packed', flag === 'packed');
      el.toggleAttribute('data-aim', aim);
    }
  };

  // the nearest sign under the point, if any
  const pickSign = (px, py) => {
    let best = null;
    for (const g of signs) if (g.p.sign.visible && g.z > 0.3 && px >= g.x0 && px <= g.x1 && py >= g.y0 && py <= g.y1 && (!best || g.z < best.z)) best = g;
    return best?.id ?? null;
  };
  let signHover = null;
  const setSignHover = (id) => {
    if (id === signHover) return;
    if (signHover) planetOf[signHover].setSignHover(false);
    signHover = id;
    if (id) planetOf[id].setSignHover(true);
    ctx.invalidate();
  };

  const pick = (px, py) => {
    let best = null;
    for (const s of screen) {
      if (s.z <= 0) continue;
      if (Math.hypot(px - s.x, py - s.y) <= Math.max(s.r * 1.3, 18) && (!best || s.z < best.z)) best = s;
    }
    return best?.id ?? null;
  };
  // a wonder out in deep space under the point (while flying: somewhere to
  // go), the nearest first; a big one close by only round its middle
  const pickWonder = (px, py) => {
    if (!flying()) return null;
    let best = null;
    for (const s of wscreen) if (s.z > 0.3 && Math.hypot(px - s.x, py - s.y) <= Math.max(Math.min(s.r, 160), 24) && (!best || s.z < best.z)) best = s;
    return best?.id ?? null;
  };
  // (from beside it alone: from further off a click on the Vault is a click on a wonder, and flies there)
  const pickPhone = (px, py) => !onFoot() && state.phoneNear && phone.pick(px, py, size, camera);
  // (a tap's projection, kept: the picks below; a target under the point, or
  // near it, is the sight's pickAt)
  const tapped = { x: 0, y: 0, z: 0 };

  // a trooper under the point, on foot (a click shoots at it)
  const pickTrooper = (px, py) => {
    const info = foot.info();
    let best = null;
    for (const c of info?.troops ?? []) {
      toScreen(c.at.x, c.at.y, c.at.z, tapped);
      if (tapped.z > 0.01 && Math.hypot(px - tapped.x, py - tapped.y) <= 34 && (!best || tapped.z < best.z)) best = { id: c.id, z: tapped.z };
    }
    return best?.id ?? null;
  };

  const paintStates = () => {
    // (a world's air brightens for the hover and the pick in the map's own view only: in flight nothing is drawn
    // brighter to be found, the owner's rule, docs/health/RULES.md, 2026-12-15)
    const mapView = (!flying() && !onFoot()) || state.view === 'map';
    for (const p of planets) p.setState({ hover: mapView && state.hover === p.id, selected: mapView && state.sel === p.id, dim: Boolean(state.sel) && state.sel !== p.id });
    const els = props.labels?.current;
    if (els) for (const [id, el] of Object.entries(els)) el?.toggleAttribute('data-hover', state.hover === id);
  };

  const setHover = (id) => {
    if (id === state.hover) return;
    state.hover = id;
    paintStates();
    ctx.invalidate();
  };

  const emit = (e) => {
    if (e.type === 'portal') {
      // A tractor-beam arrival and the hull crossing can land on the same frame.
      if (state.through === e.id || state.jump || state.held || crossing) return;
      state.through = e.id;
    }
    first.heard(e);
    if (e.type === 'kill') feel.hitstop(felt.pause('kill', bySize(e.size))); // (yours: a hunter, a pilot, a ship of the traffic; longer by its size: lib/feel)
    if (e.type === 'event') shockHere(e.id); // (a battle, an escort lost, a storm front, meteors: the nearest station's prices)
    props.onEvent?.(e);
  };

  // the camera eases from wherever it is to wherever it's going next (flying, `ease` the blend's
  // curve: easeOut's off at once, a crash's `gently` from rest and to rest)
  const retarget = (dur, ease = easeOut) => {
    if (flying()) {
      state.flight = null;
      if (reduced || !state.cam || !dur) {
        state.blend = null;
      } else {
        _retargetFrom.target.copy(state.cam.target);
        _retargetFrom.quat.copy(state.cam.quat);
        _retargetFrom.dist = state.cam.dist;
        state.blend = { from: _retargetFrom, start: performance.now(), dur, ease };
      }
      return;
    }
    state.flight = reduced || !state.pose ? null : startFlight(state.pose, performance.now(), dur);
  };

  const select = (id) => {
    if (id === state.sel) return;
    state.sel = id;
    if (onFoot()) {
      // (on foot, the panel just shows it: there's no flying off from here)
    } else if (flying()) {
      // the ship takes you there, by the drive picked (or, with reduced
      // motion, is simply there); unless it's on its way there already
      if (id && id !== state.at) {
        if (state.auto?.id !== id && state.jump?.id !== id) travel(id);
      } else if (!id && isPlace(state.auto?.id)) dropAuto(); // (a trip out to a wonder isn't the page's to stop)
    } else {
      state.yawTo = id ? frontYaw(id) : null;
      state.vel = 0;
      if (reduced && id) state.yaw = state.yawTo;
      retarget();
    }
    paintStates();
    ctx.invalidate();
  };

  // Off to a place (a station, a world or a wonder out in deep space), by
  // `drive` (nav.js's: the one picked on the nav map, unless it says):
  // hyperspeed jumps (once the hyperdrive's charged, and not while hunters
  // have it interdicted: then it goes on super speed instead, and says why),
  // super speed and cruising fly it there on the autopilot. With reduced
  // motion it's simply there. (A planet picked by the page comes through
  // select(), with its URL; a wonder clicked on the map comes straight here.)
  // False when it can't go: no ship, on foot, mid-crash or mid-jump.
  // (a jump keeps to the wall clock, not the frames': the site's jump plays
  // over the page in real time, and the ship has to be out under its flash
  // however slowly the frames come)
  const wall = () => performance.now() / 1000;
  let lastNow = 0; // (the frame before's, render's)
  const flightStep = { k: 1, hitch: false, typical: 0 }; // (clampFlightStep's, refilled each frame)
  let hitchHeld = 0; // frames left of a spike's hold: its step set no dive and no crash going (clampFlightStep)
  const PAD_POLL = 100; // ms: how often it looks at a controller plugged in, drawing nothing (a press is longer)
  const { travel, stopHops, continueHops, dropAuto, arriveAt, navTo, pilotGone, chasePilot, followPlace, outOfJump, endTrip } = createTrips({
    state, aspect: () => camera.aspect, crossing: () => crossing, props: () => props, emit, pilots, powers: () => powers, unique: () => unique,
    heard: () => heard(), retarget: (ms) => retarget(ms), invalidate: () => ctx.invalidate(), reduced, onFoot, wall,
    settle: () => {
      exhaust.clear();
      snapCameraToShip(state.ship);
    },
    resolve: (id) => places.resolve(id), fetch: (id) => places.fetch(id), missing: (id) => places.missing(id),
    pod: () => podMine(), // (a course to your cargo pod: trips.js's toPod)
    solids: () => solidsNow, // (what a jump's line comes off: lib/flight/jump.js's clearLine)
    range: () => rangeOf(state.core), // (the hyperdrive's reach into generated space, R2's sector more: explore/route.js, signatures/)
    // (the cruiser's portal gun: straight to a charted sector past the range, every few minutes)
    portal: (sector) => {
      if (state.core?.signature !== 'cruiser' || !props.record?.isCharted(sector) || !portalReady(state.portalGunAt, wall(), state.tiers.hyperdrive ?? 1)) return false;
      state.portalGunAt = wall();
      state.note = { text: SIGNS.portal, until: wall() + 3.5 };
      return true;
    },
  });
  emit({ type: 'scannerReady' });
  emit({ type: 'hopRoute', active: false }); // the HUD can outlive a rebuilt scene

  // ── The ship ──
  const heard = () => {
    // the first key or press: sound may start now
    if (!state.kind) return;
    audioContext();
    if (!engine) engine = shipEngine(state.kind);
  };

  // ── The cockpit view: the intro's cockpit, from the pilot's seat ──
  // (cockpit/vehicles builds it; its outside world isn't drawn here)
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const camIn = new THREE.PerspectiveCamera(60, 1, 0.02, 60);
  camIn.rotation.order = 'YXZ'; // the head turns, then nods
  let cab = null; // { kind, built, plan, look } once a cockpit is built
  let seat = seatLook(0, 0); // this frame's share of the swap between the seats (lib/flight/seatSwap.js)
  let seatLight = 1; // and the light it lets through (the exposure's multiplier)
  let seatHold = null; // (DEV: the swap's clock held at a reading, for a picture of any moment of it: __universeDebug.seatAt)
  // where you're looking from the seat, past the nose: the mouse out toward
  // an edge of the view turns your head that way (as far round as the
  // cockpit allows: Jesse beside you, Mr. White behind), and now and then
  // the head turns to the crew by itself (sitting down, arriving somewhere)
  const cabLook = { ty: 0, tp: 0, glanceAt: -1e9 };
  const cabFly = {}; // (the controls this frame: lib/flight/seatControls.js)
  let cabWanted = null; // the cockpit on its way ({ kind, key }: its crewKey)
  // (null where there's none: low, the node renderer; development: window.__tpNoLive keeps the painted one, for a before and after)
  const seatLive = import.meta.env.DEV && typeof window !== 'undefined' && window.__tpNoLive ? null : seatProbeLevel(tier, renderer);
  const seatSky = createSeatSky();
  // who's in it (cabs.js's cabCrew): you, as whoever you boarded as on foot
  // (Q's swap there), and beside you whoever the gunner aboard says they
  // played (the crew link's w), or, where they say no one, a second Rick
  // when they fly a cruiser of their own, else the other one; a change of
  // either, a new cockpit (cabFrame looks once a second)
  let playing = { kind: null, who: null };
  let gunnerKind = () => null; // (once the ride's made: the gunner's own ship's kind, from the room)
  let gunnerWho = () => null; // (and who they said they are)
  let soloQuiet = 0; // (seconds alone on the guns with no fight: a pack comes at SOLO_QUIET)
  let crewSeen = 0;
  const crewNow = (kind) => cabCrew(kind, { playing: playing.kind === kind ? playing.who : null, gunnerKind: gunnerKind(), gunnerWho: gunnerWho() });
  const dropCab = () => {
    post.overlay(null);
    cabLook.ty = 0;
    cabLook.tp = 0;
    cockpitFeel.reset();
    cabPrevSpeed = state.ship?.speed ?? 0;
    if (!cab) return;
    cab.rig?.dispose();
    cab.dispose();
    freeKit();
    cab = null;
  };
  const buildCab = async (kind) => {
    if (!kind || !CABS[kind]) return;
    const crew = crewNow(kind);
    const key = crewKey(kind, crew);
    if (cabWanted?.key === key || cab?.key === key) return;
    const request = { kind, key };
    cabWanted = request;
    const current = () => !disposed && cabWanted === request;
    try {
      const mod = await CABS[kind]();
      if (!current()) return;
      const cabin = await prepareFlightCabin({
        build: mod.build, kind, camera: camIn, warm, current,
        options: { renderer, tier, rich: tier === 'high' && !coarse, reduced, coarse, pilot: tier !== 'low', say: () => {}, crew },
        region: state.ship && spaceLightAt([state.ship.x, state.ship.y, state.ship.z]),
        // (the seat's live reflections: ./seatProbe.js, over the map's own environment)
        live: seatLive && { ...seatLive, outside: () => seatSky.set({ env: scene.environment, ship: state.ship }) },
      });
      if (!cabin) return;
      if (!current()) {
        cabin.dispose();
        return;
      }
      dropCab();
      const { built } = cabin;
      const share = built.restShare ?? REST_PITCH;
      cab = { ...cabin, kind, key, plan: cockpitPlan(kind), look: { yaw: 0, pitch: reduced ? (built.rest?.[1] ?? 0) * share : 0 }, toe: seatToe(built.eye, built.sight), rig: built.rig ? bindRig(built.rig, kind, { full: KEY_FULL }) : null, probe: cabin.live ? createSeatProbe(cabin.live, { shadows: renderer.shadowMap }) : null };
      cabLook.ty = 0;
      cabLook.tp = 0;
      cabLook.glanceAt = state.clock; // a look over at the crew, a moment after you sit down
      if (insideOf(kind) === 'walk') falconWalk.want(kind); // (the ship's inside built behind the seat, for E's stand up: aboard/falconWalk.js, by its kind: aboard/walks.js)
      // (already in the seat, the wait run out or the view come back to it: it comes in under a blink)
      state.cabB = seatLook(state.cabK, state.cabWant).inside ? 0 : 1;
      camIn.position.set(...built.eye);
      cabWanted = null;
      ctx.invalidate();
    } catch (err) {
      if (import.meta.env.DEV) console.error('[universe] cockpit', err);
      if (cabWanted === request) cabWanted = null;
    }
  };
  const cabReady = () => Boolean(cab && cab.kind === state.kind);
  // where you ride: behind the ship, or in its cockpit (kept between visits)
  // (the swap itself is the frame's, on seatSwap.js's clock: no blend from
  // where the camera was, which a ship at speed leaves behind)
  const setSeat = (seat) => {
    if (seat === state.seat || !hasCab(state.kind)) return; // (a ship with no cockpit, the Star Destroyer: V is not answered, and the seat remembered is left as it was: cabs.js)
    state.seat = seat;
    remembered.set(SEAT_KEY, seat);
    if (flying() && state.view !== 'map') state.view = seat;
    if (seat === 'cockpit') buildCab(state.kind);
    else {
      cabLook.ty = 0;
      cabLook.tp = 0;
      if (cab) {
        cab.look.yaw = 0;
        cab.look.pitch = 0;
      }
      cockpitFeel.reset();
    }
    ctx.invalidate();
  };
  // the cockpit each frame it's shown: the same lens as the world's, a
  // little head (into the turn, toward the lock), its own life
  const cabFrame = (dt, t) => {
    if (state.clock - crewSeen > 1) {
      crewSeen = state.clock;
      if (crewKey(state.kind, crewNow(state.kind)) !== cab.key) buildCab(state.kind);
    }
    const s = state.ship;
    const look = cab.look;
    // (rotateY's positive is a look to the left: the way a left turn goes,
    // and the other way from something off to the right)
    let wantYaw = 0;
    if (state.lockTarget) {
      // (where it is as the ship sees it, whichever way up it is)
      const at = state.lockTarget.at;
      camP.set(at.x - s.x, at.y - s.y, at.z - s.z).applyQuaternion(orientOf(s, headQ).invert());
      wantYaw += clamp(Math.atan2(-camP.x, -camP.z) * 0.2, -0.16, 0.16);
    }
    // looking about: your own look, or else the glance over at the crew
    // (out, a moment there, and back)
    let ty = cabLook.ty;
    if (import.meta.env.DEV && typeof window.__CABYAW__ === 'number') ty = window.__CABYAW__;
    const since = state.clock - cabLook.glanceAt;
    const glance = reduced || ty ? 0 : (cab.built.glance ?? 0) * (smoothstep(1.2, 2.2, since) - smoothstep(3.6, 4.8, since));
    wantYaw += ty + glance;
    const settleEase = 1 - seat.settle;
    const k = 1 - Math.exp(-dt * 4);
    look.yaw += (wantYaw * settleEase - look.yaw) * k;
    // (the cockpit's own resting look down, a share of it flying (its own `restShare`, or REST_PITCH) and all of it, or that share where it's more, looking about: lib/flight/seatControls.js)
    const rest = cab.built.rest?.[1] ?? 0;
    const share = cab.built.restShare ?? REST_PITCH;
    look.pitch += ((cabLook.tp + rest * (ty || glance ? Math.max(1, share) : share)) * settleEase - look.pitch) * k;
    camIn.projectionMatrix.copy(camera.projectionMatrix);
    camIn.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    const sway = reduced || feelSettings().shake === 0 ? 0 : 1;
    // (the cabin turned so its sight, the glass the pilot flies through, is on the nose: seatControls.js's seatToe)
    camIn.rotation.set(
      look.pitch + cockpitFeel.out.pitch + cab.toe[1] + sway * Math.sin(t * 0.7) * 0.003,
      look.yaw + cockpitFeel.out.yaw + cab.toe[0] + sway * Math.sin(t * 0.43) * 0.004,
      0,
    );
    // (the controls as the ship is flying, your hands with them; then your eyes where the pilot's are, where
    // the cockpit has one, and a little up and back of that as you sit down: seatSwap.js's settle)
    cab.built.update(dt, t, { launching: false, t: 0, phase: null, throttle: 0, plan: cab.plan, look, fly: seatControls(s, SHIP, cabFly) });
    // the cabin lit by the star you see through its glass, its lamps red with the shields low
    const seatLit = shipLight({ key: lightNow.key, keyColour: key.color, keyIntensity: key.intensity, fill: lightNow.fill, fillColour: fill.color, fillIntensity: fill.intensity, yaw: state.yaw }, s);
    cab.rig?.apply({
      ...seatLit,
      shield: state.shield,
      boost: state.boosting ? 1 : 0,
      hit: state.clock - state.hitAt,
      jump: state.jump ? 1 : 0,
      t,
      dt,
    });
    // and what its metal and glass reflect, taken again a face a frame when the light's moved (./seatProbe.js)
    const got = cab.probe?.step({ sky: seatSky, cabin: cab.scene, eye: camIn.position, key: seatLit.key.dir, at: state.clock, env: scene.environment, ship: s });
    if (got) cab.scene.environment = got;
    if (cab.built.eyeAt) cab.built.eyeAt(camIn.position);
    else camIn.position.set(...cab.built.eye);
    camIn.position.x += cockpitFeel.out.x;
    camIn.position.y += SIT.up * seat.settle + cockpitFeel.out.y;
    camIn.position.z += SIT.back * seat.settle + cockpitFeel.out.z;
    camIn.updateMatrixWorld();
  };

  // ── Two to a ship (ride/ride.js): seated by the crew pack, a gunner rides the
  // pilot's ship from its gun station, its bolts the scene's own and said to
  // the room; the pilot's ship wears the turret the gunner turns ──
  const ride = createRide({
    renderer,
    tier,
    env: () => scene.environment,
    reduced,
    coarse,
    canvas,
    note: (text) => (state.note = { text, until: wall() + 3 }),
    act: (name, ...args) => net?.x?.act('crew', name, ...args) ?? false,
    fire: (at, dir, id, speed, kind) => {
      const w = WEAPONS[id] ?? WEAPONS.blaster;
      shotAt.set(at[0], at[1], at[2]);
      guns.fire(shotAt, [dir], speed, { life: AIM.life * w.life, punch: w.punch, damage: w.damage, scale: w.scale, look: shotLook(kind, id) });
      showBolts();
      net?.shot(shotAt, [dir[0] * speed, dir[1] * speed, dir[2] * speed], w.code);
      emit({ type: 'fire', weapon: id });
    },
  });
  gunnerKind = () => {
    const id = ride.gunnerId();
    return id ? (net?.snapshot().peers.find((p) => p.id === id)?.kind ?? null) : null;
  };
  gunnerWho = () => ride.gunnerWho();

  // The paint job the ship wears (outfit.js, paint.js), on its hull, in its
  // engines' glow and exhaust and in its shots (the factory's is each
  // ship's own).
  let dressed = null; // (the ship as ./shipDress.js dressed it, which paints it and fits it again)
  const coat = () => paintById(state.loadout.paint);
  const dress = () => {
    if (!state.kind) return;
    dressed?.paint(state.loadout, state.tiers); // (on the hull and in the exhaust: ./shipDress.js)
    const heavy = arsenalOf(state.kind).heavy;
    rounds.setColor(heavy);
  };
  // What the ship does, from the skills and its tiers: the core (its tiers on its own Mk I) and the space it flies at
  // its pulse drive's tier made again with the stats
  const restat = () => {
    state.core = coreStats(state.kind, state.tiers);
    state.flySpace = pulsedSpace(OPEN_SPACE, state.core.pulse);
    state.stats = statsOf(state.kind, state.fx, state.core);
  };
  // The crew's tiers (the page's, from the wallet): only its numbers change
  const tiersKey = (t) => JSON.stringify(t ?? {});
  const setCores = (raw) => {
    const next = raw && typeof raw === 'object' ? raw : {};
    if (tiersKey(next) === tiersKey(state.tiers)) return;
    const showed = (t) => `${(t.hold ?? 1) >= SHOWS_FROM.hold ? t.hold : 0}|${(t.scanner ?? 1) >= SHOWS_FROM.scanner ? t.scanner : 0}`;
    const reshow = showed(next) !== showed(state.tiers);
    state.tiers = next;
    if (reshow) refit(); // (a cargo pod or a dish to put on, or to grow)
    else restat();
    exhaust.paint(coat().glow, state.tiers.engines);
  };
  const refit = () => {
    restat();
    if (!state.kind || !state.model) return;
    dressed.outfit(state.tiers); // (the tiers that show: ./shipDress.js)
  };
  const setLoadout = (raw) => {
    const next = readLoadout(raw);
    const was = state.loadout;
    state.loadout = next;
    if (next.paint !== was.paint) dress();
    ctx.invalidate();
  };
  // the wardrobe's new looks: the cruiser's crew in their seats sat down
  // again in them, the cruiser as it is
  const onLooks = (e) => {
    if (!disposed) state.model?.setLooks?.(readLooks(e.detail));
  };
  window.addEventListener('tp:looks', onLooks);

  // The skill tree's effects and the powers picked for each crew (the page's,
  // hangar/skills's useSkills): the ship's numbers, its guns and its powers
  // made again when either changes (the line picked and
  // the rounds left carry over, and the same crew keeps its charge)
  const skillsKey = (fx, picks) => JSON.stringify([fx ?? {}, picks ?? null]);
  let skillsAt = skillsKey(state.fx, state.picks);
  const crewSkills = (kind) => ({ fx: state.fx, picks: picksFor(kind, state.picks, state.fx.carry) });
  const setSkills = (fx, picks) => {
    if (fx === state.fx && picks === state.picks) return;
    const key = skillsKey(fx, picks);
    state.fx = fx ?? {};
    state.picks = picks ?? null;
    if (key === skillsAt) return;
    skillsAt = key;
    restat();
    armory?.refit(state.fx);
    powers.setCrew(state.kind, crewSkills(state.kind));
  };

  // the ship's own model on its way, mounted once it's in (what the first
  // frame waits on, a while: prepare, below)
  let shipIn = null;
  let veil = null; // (the stand-in hidden while its model comes: ./shipSwap.js)
  let shipSwitchedMidFlight = false;
  // a readied model mounted over its stand-in (./shipDress.js mounts it, if
  // that’s still the ship), and the map’s own as it comes in
  const putOn = (kind, model, made, standInAt) => {
    const cruiser = kind === 'cruiser';
    if (disposed || state.model !== model) return; // (let go since ./shipDress.js mounted it, a promise ago)
    performance.mark?.('universe:ship-full', { detail: kind });
    // (the ship shown as it's mounted, its stand-in never seen: ./shipSwap.js)
    veil?.lift('mounted');
    veil = null;
    shipMounted(kind);
    // (and its cockpit's code asked for in an idle moment, now the ship's in: the first V then waits on the
    // cockpit's building alone, not on a download before it)
    idle(() => !disposed && state.kind === kind && CABS[kind]?.().catch(() => {}));
    const wasSwitch = shipSwitchedMidFlight;
    shipSwitchedMidFlight = false;
    // (come in where the map was seen a while without it, or after switching ships mid-flight: under a soft flare
    // of the bloom, not a bare pop; none under the cockpit or behind the Hangar: ./shipSwap.js)
    const flare = swapFlare({
      shown: !document.hidden && (ctx.rt.host ?? ctx.el)?.closest?.('[data-gl]')?.dataset.gl === 'on',
      seenMs: wasSwitch ? Math.max(SEEN_MS, performance.now() - standInAt) : performance.now() - standInAt,
      reduced,
      covered: Boolean(foreground()) || 'covered' in document.documentElement.dataset,
      frozen: Boolean(props.frozen),
    });
    if (flare) state.flare = Math.max(state.flare, flare);
    if (cruiser) seatCrew = made.seated;
    ctx.invalidate();
  };
  // The ship the cockpit seats you in on a replay (tp:board; the map flies
  // the one it was until the flash, pages/Universe): its stand-in built and
  // its model readied behind the cockpit, in that stand-in's paint, so at the
  // flash setShip takes the two and only the mount is left, which the
  // cockpit's white waits on (lib/shipReady). One a seat: a new seat drops it.
  let ahead = null; // { kind, model, made }
  const dropAhead = () => {
    const a = ahead;
    ahead = null;
    if (!a) return;
    a.made.then((r) => r?.made && goneShip(r.made));
    a.model.dispose();
    disposeTree(a.model.group, { keepShared: true });
  };
  const onBoard = (e) => {
    const kind = e.detail?.ship;
    if (disposed || typeof kind !== 'string' || !state.kind || kind === state.kind || ahead?.kind === kind || !hasModel(kind)) return;
    dropAhead();
    const model = buildShip(kind, T);
    precompile(renderer, model.group, camera, scene, post.on ? post.composer.readBuffer : undefined);
    const a = { kind, model, made: null };
    ahead = a;
    a.made = readyShip({ kind, model, take: takeShip, prepare: sendAndWarm, wanted: () => !disposed && (ahead === a || state.model === model) });
  };
  window.addEventListener('tp:board', onBoard);
  const cancelJump = () => {
    stopHops();
    pendingArriveFx = null;
    arriveCoast = null;
    if (!state.jump) return;
    const { id } = state.jump;
    state.jump = state.then = null;
    jumpDoor.clear();
    jumpRun.clear();
    emit({ type: 'arrived', id, done: false });
  };
  const setShip = (kind) => {
    if (kind === state.kind) return;
    const plan = planShipSwitch({
      fromKind: state.kind,
      toKind: kind,
      seat: state.seat,
      walkAboard: falconWalk.hides(),
      deckAboard: Boolean(dock.phase && !falconWalk.hides()),
    });
    const launchingFromBay = Boolean(pendingBayLaunch && pendingBayLaunch.kind === kind);
    const dockingFlagship = Boolean(pendingFlagshipDock && kind === 'destroyer' && flagship);
    walkWanted = false;
    pendingWalkSpot = 'seat';
    if (footOn()) foot.end();
    if (plan.leaveWalk || falconWalk.hides()) {
      falconWalk.leave();
      emit({ type: 'foot', id: 'off' });
    }
    if (dock.phase) dock.abort(); // (a ship changed while it's lent to the dock: given back first)
    if (plan.releasePointerLock) letGo(document);
    aboardRoomWas = null;
    seatCrew = null;
    cancelJump();
    engine?.stop();
    engine = null;
    well?.stop();
    well = null;
    scraper?.stop();
    scraper = null;
    quietRoar();
    veil?.drop();
    veil = null;
    if (state.model) {
      exhaust.mount(null, null);
      hullScars?.clear(state.model.pivot); // (the marks on it go with it, before its tree is disposed of: their plate and paint are the marks' own)
      map.remove(state.model.group);
      dressed.dispose(); // (and its model, if it’s still to come, never mounted)
      disposeTree(state.model.group, { keepShared: true }); // (not what it shares with the kept cast: the cruiser's next return would send it all again)
      state.model = null;
      dressed = null;
    }
    const was = state.kind;
    swapFlight(state, kind, speedFeel);
    state.kind = kind;
    shipPending(kind); // (the cockpit's flash holds its white on it: lib/shipReady)
    powers.setCrew(kind, crewSkills(kind));
    state.kills = 0;
    traffic?.setCrew(crewAt(kind, mapSectorOf(state.ship?.x ?? 0, 0, state.ship?.z ?? 0)));
    if (!launchingFromBay && !dockingFlagship) {
      hunters?.clear();
      meteors.clear();
      mines.clear();
      events.clear();
      wingmen?.clear();
      skirmishes?.clear();
      npcs?.clear();
    }
    dropCab();
    cabWanted = null;
    if (kind && seatFor(kind, state.seat) === 'cockpit') buildCab(kind);
    stockUp(); // (the hunters this ship's side meets)
    state.auto = state.arrived = state.pending = null;
    state.flown = false;
    if (!kind) {
      refit();
      state.ship = null;
      state.at = null;
      state.yaw = overviewYaw(size, state.rect);
      retarget();
      return;
    }
    // (the one the cockpit seated you in, readied behind it at tp:board: its
    // stand-in and its model, dressed and warmed already, so only the mount's left)
    const readied = ahead?.kind === kind ? ahead : null;
    if (!readied) dropAhead();
    ahead = null;
    // the ship dressed as the cutscene’s is (./shipDress.js): its stand-in
    // (or the one readied), put in the map as it’s built, its plumes, the
    // tiers that show and its paint; then the map’s own
    let standInAt = 0;
    dressed = dressShip({
      kind,
      T,
      loadout: state.loadout,
      tiers: state.tiers,
      exhaust,
      take: takeShip,
      prepare: sendAndWarm,
      ahead: readied,
      place: (model) => {
        map.add(model.group);
        performance.mark?.('universe:ship-stand-in', { detail: kind }); // (scripts/ship-load-check.mjs: from the stand-in going in)
        standInAt = performance.now();
      },
    });
    // (its own model to come: the stand-in veiled till it's on, ./shipSwap.js;
    // only a model that never comes lets the stand-in show)
    if (hasModel(kind)) {
      const model = dressed.model;
      veil = veilShip(model, {
        ...(kind === 'destroyer' && { ms: 90000 }),
        later: (fn, ms) =>
          setTimeout(() => {
            if (disposed || state.model !== model) return;
            fn();
            standInAt = performance.now();
            performance.mark?.('universe:ship-shown', { detail: `${kind} stand-in` }); // (scripts/ship-load-check.mjs)
            ctx.invalidate();
          }, ms),
      });
    }
    state.model = dressed.model;
    restat();
    rounds.setColor(arsenalOf(kind).heavy);
    // its shaders (and its exhaust's) made now, off the main thread, not on
    // its first frame: it may be set under the intro's cockpit, before the
    // flash (pages/Universe's tp:board)
    for (const root of [state.model.group, ...exhaust.meshes, exhaust.sparks.mesh]) precompile(renderer, root, camera, scene, post.on ? post.composer.readBuffer : undefined);
    if (!hasModel(kind)) {
      shipMounted(kind);
    } else {
      // its model, made ahead (./shipLoad.js: the page asked for it as soon
      // as it knew the ship), or made now: in its paint, its pictures sent
      // and its shaders made before it's mounted, never on the frame it's
      // first seen (dressShip’s ready, which mounts it); then put on (putOn)
      const model = state.model;
      shipIn = dressed.ready.then((r) => {
        // (none to come, or it failed: the stand-in is the ship, shown now)
        if (!r?.made && state.model === model) {
          veil?.lift('none');
          veil = null;
        }
        if (r?.none) return void (state.model === model && shipMounted(kind));
        if (r?.made) putOn(kind, model, r.made, standInAt);
      });
    }
    // (made again after its context was lost, the same ship: flown on from where it was, at its speed and on
    // its heading, not put back at its spawn under the loading page: runtime.js's lost(), useWorld's
    // recoverState; its seat is the visitor's controls', as it was, and the camera comes up behind it)
    const kept = !state.ship && recoverState?.kind === kind && recoverState.ship ? recoverState : null;
    recoverState = null;
    if (kept) {
      state.ship = { ...spawn(null, kept.ship), ...kept.ship };
      snapCameraToShip(state.ship);
      state.at = null;
      traffic?.setCrew(crewAt(kind, mapSectorOf(state.ship.x, state.ship.y, state.ship.z))); // (its sector's, as the first minute's started() sets)
      state.carryFrom = state.worldT;
    }
    if (!state.ship) {
      const start = first.start({ sel: state.sel, link: props.startAt, risen: Boolean(props.risen) });
      state.ship = spawn(state.sel, start); // (a pick, a link, where you left off, the arrival: arrival/start.js)
      if (!state.sel && start.speed > 0) state.ship.speed = start.speed; // (back up out of a planet's flight, climbing on: arrival/rise.js)
      if (start.rose) rising.id = props.startAt; // (and put there again as the map is first drawn: riseTo's `rising`)
      const out = emergeShot.begin(state.sel); // (come home through a great portal: in its mouth, nose out, emergeOutScene.js)
      if (out) state.ship = { ...state.ship, ...out };
      snapCameraToShip(state.ship);
      state.at = state.sel && orbiting(state.ship, null) === state.sel ? state.sel : null;
      // (back from a home station's page: out of the bay you went in by, the ship in its mouth till the dock comes; or in again, to walk it)
      homeBack = takeBack();
      first.started(state.ship);
      state.carryFrom = state.worldT; // (placed where the worlds are at this time: carried from it on the first frame, worldCarry.js's since)
    }
    if (launchingFromBay && pendingBayLaunch) {
      const launch = pendingBayLaunch;
      pendingBayLaunch = null;
      flagship = launch.flagship;
      flagshipMesh.place(flagship);
      state.ship = { ...spawn(null, launch.pose), ...launch.pose };
      state.at = null;
      snapCameraToShip(state.ship);
      handOff(900);
      flagshipNearWas = true;
      emit({ type: 'flagship', active: true, near: true, distance: 0 });
    } else if (dockingFlagship && pendingFlagshipDock && flagship) {
      const wantInside = pendingFlagshipDock.goInside;
      pendingFlagshipDock = null;
      state.ship = { ...spawn(null, flagship), x: flagship.x, y: flagship.y, z: flagship.z, heading: flagship.heading, pitch: 0, bank: 0, speed: 0 };
      flagship = null;
      flagshipMesh.clear();
      flagshipNearWas = false;
      snapCameraToShip(state.ship);
      handOff(700);
      emit({ type: 'flagship', active: false, near: false, distance: Infinity });
      if (wantInside === 'bridge') setTimeout(() => !disposed && state.kind === 'destroyer' && openBridgeFromFlight('bridge'), 0);
      else if (wantInside) setTimeout(() => !disposed && state.kind === 'destroyer' && belowPress(), 0);
    } else if (kind === 'destroyer' && flagship) {
      flagship = null;
      flagshipMesh.clear();
      flagshipNearWas = false;
      flagshipDistWas = Infinity;
      emit({ type: 'flagship', active: false, near: false, distance: Infinity });
    }
    const switchedMidFlight = Boolean(was && kind && was !== kind && !launchingFromBay && !dockingFlagship);
    shipSwitchedMidFlight = switchedMidFlight;
    if (switchedMidFlight && state.ship) {
      handOff(700);
      snapCameraToShip(state.ship);
    }
    state.view = seatFor(kind, state.seat);
    if (!was) retarget(state.pose ? 1600 : 0);
    if (state.pose && engine === null && navigator.userActivation?.hasBeenActive) heard();
  };

  // A pack of hunters comes in four or five at once, and a built ship takes
  // a few milliseconds to make: made then, they'd stall the fight's first
  // frames. So a few of the ones your side meets (sides.js's `ahead`) are made ahead,
  // one at a time while the page has nothing else to do.
  const idle = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 60));
  // A ship taken from the stock is made again the same way (`again`, the
  // fleet's `taken`): a fight's second pack was built in its first frames.
  const stockedFor = new Set();
  let warmed = false; // (none made ahead before the map's own shaders are)
  let refilling = false;
  const stockUp = (again = false) => {
    if (reduced || !warmed) return;
    const side = sideHere();
    if (!side || (again ? refilling || !stockedFor.has(side.id) : stockedFor.has(side.id))) return;
    stockedFor.add(side.id);
    if (again) refilling = true;
    const want = Object.entries(AHEAD_OF(side));
    const next = () => {
      const job = disposed ? null : want.find(([k, n]) => fleet.stocked(k) < n && !fleet.loaded(k) && fleet.builds(k));
      if (!job) {
        if (again) refilling = false;
        return;
      }
      const model = buildTrafficShip(job[0]);
      singlePass(model.group); // (as the ones made with the map were: the same shaders)
      fleet.stock(job[0], model);
      idle(next);
    };
    idle(next);
  };
  restock = () => stockUp(true);

  // What J and M do, for a key or a controller's press: the jump to the star the
  // nose is on (aim.js), else to the place picked if it's not where you are, or
  // the nav map to pick one (stopping a route's hops first); the nav map (the
  // page opens it), or from the whole map in 3D, back to the ship
  const jumpKey = () => {
    if (stopHops()) return;
    // (nothing to jump to where the Maw has torn a star up, till it re-forms)
    if (state.aim && state.aimTorn) return void (state.note = { text: CHART_WORDS.torn(mawEats.until(state.aimTorn)), until: wall() + 3 });
    const to = state.aim ?? (state.sel && state.sel !== state.at ? state.sel : null);
    if (to) travel(to, 'hyper');
    else emit({ type: 'map' });
  };
  const mapKey = () => {
    if (state.view === 'map') {
      state.view = state.seat;
      retarget(900);
      ctx.invalidate();
    } else emit({ type: 'map' });
  };
  // a controller's press (controls.js's PAD_PRESSES), as its key
  const flightSocial = createFlightSocial();
  const detachSocial = flightSocial.attach(window);
  const pilotRadio = createPilotRadio(flightSocial);
  let radioHint = null;
  let radioInFocus = false, radioReplyUntil = -Infinity;
  let padBefore = null;
  let padRead = null; // (the frame's reading: fly() reads it, steering() flies on it)
  const padOut = [];
  // the target button, a key's (T), a pad's (RB) or the touch Target button's: a tap the next target, held what's on you
  // (lane 2, slice 4: targeting.js's onYou)
  const targetSays = (k) => {
    heard();
    state.cycle = k === 'hold' ? 'threat' : 1;
    ctx.invalidate();
  };
  const targetKey = createTargetButton(targetSays);
  // the way home out of a pocket of space, held GATE_HOLD seconds as the galaxy's gate home is (the hands' design); a tap says to hold it
  const jettisonKey = createHoldButton(GATE_HOLD, (says) => {
    if (says === 'hold') handle.jettison();
    else if (says === 'tap') state.note = { text: `Hold ${legends.keyCap('flight', 'jettison')} to jettison`, until: wall() + 3 };
  });
  const homeKey = createHoldButton(GATE_HOLD, (says) => {
    const way = wayHome();
    if (says === 'hold' && way) travel(way);
    else if (says === 'tap' && way) state.note = { text: `Hold ${legends.keyCap('flight', 'home')} to go home`, until: wall() + 3 };
  });
  const touchTarget = createTargetButton(targetSays);
  const rbHold = targetMem();
  const padDo = (does) => {
    heard();
    if (does === 'prevTarget' || does === 'nextTarget') {
      state.cycle = does === 'prevTarget' ? -1 : 1;
      ctx.invalidate();
    } else if (does === 'weapon') pickWeapon('next');
    else if (does === 'power') power('primary');
    else if (does === 'ultimate') power('ultimate');
    else if (does === 'planetPower') planetPower();
    else if (does === 'jump') jumpKey();
    else if (does === 'scan') scan();
    else if (does === 'seat') vKey();
    else if (does === 'map') mapKey();
    else if (does === 'countermeasure') triggerCountermeasure();
    else if (does === 'subtarget') triggerSubtarget(1);
    else if (does === 'wingOrder') triggerWingOrder();
  };

  const takeover = () => {
    const cut = emergeShot.take(); // (the way out of a great portal cut short: on to the chase view)
    if (cut) retarget(cut);
    arriveCoast = null;
    stopHops();
    approach = null; // (E's run in: the pilot has the stick again)
    if (dock.owns()) dock.stick(); // (and a dock's run in, before its field: dockStates.js)
    state.lastInput = performance.now();
    // (the stick calls off a jump that's still coming round onto its place:
    // the trip's dropped, as the autopilot's is, so a tour ends here)
    if (state.jump?.phase === 'align' && jumpPhase(state.jump, { aligned: 0, age: 0, input: true }) === 'cancel') {
      cancelJump();
    }
    if (!state.flown) {
      state.flown = true;
      emit({ type: 'launch' });
    }
    state.pending = null; // (and a trip still waiting on its sector)
    if (state.auto) {
      // the pilot has the stick now (and the page hears the trip's off: a tour or a trip on through the gate ends here)
      const id = state.auto.id;
      state.auto = state.arrived = null;
      emit({ type: 'arrived', id, done: false });
    }
    if (state.view === 'map') {
      state.view = state.seat;
      retarget(700);
    }
  };

  // the visitor's flying settings (controls.js), as the page last passed them
  const controls = () => props.controls ?? CONTROL_DEFAULTS;
  // the player's targeting (lib/combat/flight/sight.js); foeBuf: every foe, ungated, for its find
  const sight = createSight(state);
  // the ordnance line's missile lock (lib/combat/flight/ordnance.js): gathered on the guns' lock while the heavy line
  // is in hand, a round homing on a full one only; its tone's beat
  state.missile = createMissileLock();
  const missileTone = { next: 0 };
  const warnMem = { next: 0 }; // (a missile on you: the warning's beat)
  const LOCK_QUIET = { beep: 0, held: false };
  const foeBuf = [];
  const friends = createFriends(); // (the friends a tap may lock: lane 2, slice 3)
  // (the frame's fight, as steps, worked out before the sight: the scene steps its targets after it, adventure(), so
  // the lead is taken from where this frame's fight will carry the lock, a hunter's slowed by Force Focus: sight.js's ahead)
  const sightStep = { n: 1, each: 0 };
  const sightIn = { speed: AIM.bolt, life: AIM.life, help: () => powers.aim(controls()), tracks: (t) => Boolean(hunters?.targets.includes(t)) || performance.now() - state.lastShot < TRACK_AFTER_SHOT, ahead: (t) => sightStep.n * sightStep.each * (hunters?.targets.includes(t) ? powers.mods.slow : 1), foes: foeBuf, device: () => aimHand({ pad: padInUse(), coarse }) }; // (the help is the aiming hand's: targeting.js's ASSIST_BY)
  // (the fine aim, controls.js: the arrows eased in, so a tap nudges the nose; and what a mouse drag has left to turn)
  const keyEase = { turn: 0, climb: 0 };
  const pointOut = { turn: 0, climb: 0 };
  // (the throttle set, the flight settings' Set it: controls.js's setThrottle; let go of with the stick)
  const throttleSet = throttleMem();
  let hoverAim = null;
  const combatLive = () => Boolean(hunters?.active || pieces?.destroyerHere || capitalRoam?.count > 0 || (state.lockTarget && sideToYou(state.lockTarget) !== 'friend') || state.clock - (state.hitFromAt ?? -Infinity) < 8 || performance.now() - (state.lastShot ?? -Infinity) < 4000);
  const combatCanAim = () => flying() && !onFoot() && !state.auto && !state.jump && !state.pending && !state.crash && state.view !== 'map' && !props.frozen && combatLive();
  const handsOff = () => {
    keyEase.turn = keyEase.climb = 0;
    state.point = null;
    hoverAim = null;
    state.mouseFire = false;
    throttleOff(throttleSet);
  };
  const steering = (dt) => {
    const c = controls();
    // (a controller, as the keys are: controls.js's padAxes; only while it's in use, so one left untouched lets the map rest)
    const raw = padRead ?? readPad(); // (the frame's reading, fly()'s)
    const pad = (state.pad = padActive(raw) ? padAxes(raw, c) : null);
    // (X does what E does, on the press, docking too: cargo/padAct.js; a pad in use, the prompt says X)
    if (pad) (state.padSeen = true), (state.touchSeen = false), setPadInUse(true);
    if (padAct.pressed(raw) && !onFoot()) {
      if (dock.owns()) homeSwitch(); // (landing at a home station: the way switched)
      else if (capitalOffer) landCapital(capitalOffer.id, raw.lt || raw.ltv > 0.15 ? 'setdown' : 'hover');
      else if (state.at) homePress(); // (a home station's bay)
      else if (!dockPress() && !belowPress()) thingPlay.press(state); // (E's order: a station's bay first, then below at its hatch)
    }
    const boost = (state.boostOn = boostHold.step(state.keys.boost || state.boostBtn || pad?.boost, hands.boost.toggle));
    const input = steerInput({ keys: state.keys, ease: keyEase, point: state.point, pointOut, ship: state.ship, climb: state.climbBtn, strafe: state.strafeBtn, pad, padRaw: raw, throttle: throttleSet, boost, stick: state.stick, mods: powers.mods, c, dt });
    if (hoverAim?.active && combatCanAim() && !state.point && !state.stick && !pad && !input.turn && !input.climb && !input.roll) {
      input.turn = hoverAim.turn;
      input.climb = hoverAim.climb;
      input.roll = hoverAim.roll;
    }
    return input;
  };

  // The crews' ship powers on G and X (powers.js, the galaxy's too: shipPowers.js
  // the cards, powerFx.js the drawing), played against the hunters after you,
  // someone else's fight, never another pilot,
  // traffic or the Citadel. The scene hands it what it needs of its own: a
  // power's shot is a bolt's into those three (powerStrike), what it took
  // down is played as the guns' (powerScored), and a portal's way out puts
  // the ship there (powerTeleport); the quad guns' bolts and a blast's flash
  // are the galaxy's effects (galaxy/shared/fx.js), drawn in the map's own
  // look, not the 2017 game's.
  const powerBolts = createBolts(map, { count: 48 });
  const powerFlashes = createFlashes(map, { count: 24, look: null });
  // the other side's capital ships, while you fly one (capitalRoam.js): their own models, their bolts the galaxy's
  const roamBolts = reduced ? null : createBolts(map, { count: 64 });
  // the Star Destroyer flown here holds the one ship of her hull, the bridge's (ships/flownHelm.js): made when first flown
  let flownHelm = null;
  const capitalRoam = reduced ? null : createCapitalRoam({ parent: map, load: (kind) => loadFoe(kind), side: (side) => foeSide(undefined, { side }), bolts: roamBolts, colourOf: (fire) => LASER[fire] ?? LASER.rebel, prepare: sendAndWarm });
  // (Force Focus's look, mixed into the map's own as finish() writes it: powerSeams.js)
  const powerLook = { aberration: 0, exposure: 1 };
  const ownLook = { aberration: 0, exposure: 1 };
  const mixedLook = { aberration: 0, exposure: 1 };
  const powerPost = { aberration: (v) => (powerLook.aberration = v), exposure: (v) => (powerLook.exposure = v) };
  const powerStrike = (from, to, punch, { vel = null, by = null } = {}) => {
    const hh = hunters?.hit(from, to, punch) ?? farHit(from, to, punch);
    if (!hh) return null;
    state.hitMark = 1;
    hunterShot(hh, vel ? popDir.set(-vel[0], 3, -vel[2]).normalize() : popDir.set(0, 1, 0), false, by);
    return hh;
  };
  const powerScored = (hit, { src = 'hunters', by = null } = {}) => {
    state.hitMark = 1;
    if (src === 'extra') return hit;
    hunterShot(hit, popDir.set(0, 1, 0), false, by);
    return hit;
  };
  const extraFrom = new THREE.Vector3();
  const extraTo = new THREE.Vector3();
  const extraStrike = (t, origin, punch) => {
    if (!t?.at || !capitalRoam) return null;
    extraFrom.set(origin.x, origin.y, origin.z);
    extraTo.set(t.at.x, t.at.y, t.at.z);
    const dx = extraTo.x - extraFrom.x;
    const dy = extraTo.y - extraFrom.y;
    const dz = extraTo.z - extraFrom.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    extraTo.set(t.at.x + (dx / d) * 6, t.at.y + (dy / d) * 6, t.at.z + (dz / d) * 6);
    return roamHits(extraFrom, extraTo, { punch, v: [dx / d, dy / d, dz / d] });
  };
  const powerTeleport = (pose) => {
    exhaust.clear();
    state.ship = { ...state.ship, ...pose, rate: 0, tipRate: 0, rollRate: 0 };
    snapCameraToShip(state.ship);
  };
  // (the room a portal's way out needs: the map's solids as this frame has them; no wall at the edge and none above or below, the universe goes on)
  Object.defineProperty(state, 'space', { get: () => ({ solids: solidsNow, edge: Infinity }) });
  const powers = createGalaxyPowers({ parent: map, reduced, hunters, war: null, bolts: powerBolts, flashes: powerFlashes, crashFx, pops, post: powerPost, state, emit, controls, strike: (...a) => powerStrike(...a), scored: (...a) => powerScored(...a), extraTargets: () => roamTargetRows({ hullsOnly: true }), extraStrike, teleport: (pose) => powerTeleport(pose), refuse: (id) => heldBySeat(id, ride.seated()) }); // (no AI Chewie on the quad guns with a player on them: ride/rideRules.js)
  // a fight's aids used in the fight: the Cargo tab's, 4 and 5, L3 and R3, and the touch chips (aidPlay.js; only what
  // market/aids.js's applyAid says is applied, an aid spent only where it works)
  const aidPlay = createAidPlay({ state, hold: () => crewHold(), arms: () => arms(), live: () => flying() && !onFoot() && !state.crash && !state.dive && !state.jump && !props.frozen && !ride.gunner() && state.view !== 'map', onFoot: () => onFoot(), hunting: () => Boolean(hunters?.active), docked: () => Boolean(state.at && byId(state.at)?.kind === 'core'), emit, note: (text) => (state.note = { text, until: wall() + 3 }), invalidate: () => ctx.invalidate() });
  // the skill tree's four ship weapons (uniqueArms.js): fired as the guns are, played out beside the powers
  const unique = createUniqueArms({ parent: map, reduced, foes: () => sight.foes, bolts: powerBolts, flashes: powerFlashes, state, emit, strike: (from, to, shot) => guns.strike(from, to, shot, UNIQUE_HITS) });
  // the big one charged by what the guns hit (a power's own hits, `by` it, charge nothing)
  const charge = (hh) => powers.gain(chargeFor(hh, { ace: FACTIONS_ALL[hh.faction]?.ace === hh.kind }), `hunters:${hh.id}`);
  // G or X: on, if a power may be played now (in flight only), and whether it went
  const power = (slot) => {
    if (!canPower({ flying: flying(), onFoot: onFoot(), crash: state.crash, dive: state.dive, jump: state.jump, frozen: props.frozen, view: state.view, phoneNear: state.phoneNear && !state.landable && (!state.at || state.at === PHONE.id) })) return false;
    const r = powers.press(slot);
    if (r.ok) takeover();
    return r.ok;
  };
  // the planet power (B, or its tile): the same moments as the crew's own
  const planetPower = () => {
    if (!canPower({ flying: flying(), onFoot: onFoot(), crash: state.crash, dive: state.dive, jump: state.jump, frozen: props.frozen, view: state.view, phoneNear: false })) return false;
    const r = planetPlay.press();
    if (r.ok) takeover();
    return r.ok;
  };

  // a shot from the nose (the X-wing's from each wingtip in turn): along
  // the nose, bent onto the lead point when the guns are locked on and the
  // nose is near enough to it (targeting.js, as much as the aim-assist
  // setting allows); held, the guns keep firing at the ship's own pace
  // each ship's guns (weapons.js): the blaster, and its secondary and
  // ordnance (stock: the spread and the heavy rack; or the unique the skill
  // tree has opened on that line), R or 1 2 3 to change
  let armory = null;
  const arms = () => {
    if (!armory || armory.kind !== state.kind) armory = Object.assign(createArmory(state.kind, state.fx), { kind: state.kind });
    return armory;
  };
  const shotAt = new THREE.Vector3();
  const gun = { gap: 0, punch: 1 }; // (the guns' delay, and the punch a quicker part gives past the quickest they may fire, as pace writes them)
  const jitter = () => Math.random() * 2 - 1;
  // a heavy round away, homing on whatever the guns have locked
  const launch = (at, d, speed, w, g) => {
    rounds.launch(at, d, speed, { life: AIM.life * w.life, punch: shotPunch(w, g, gun), damage: w.damage, homing: w.homing, targetId: homingId(state.missile, state.lockTarget && sideToYou(state.lockTarget) !== 'friend' ? state.lockTarget.id : null), look: shotLook(state.kind, arms().id) }); // (on a full missile lock only, never on a friend)
    state.kick = Math.max(state.kick, 0.4);
  };

  // a shot from the nose (the X-wing's from each wingtip in turn): along
  // the nose, bent onto the lead point when the guns are locked on and the
  // nose is near enough to it (targeting.js, as much as the aim-assist
  // setting allows); held, the guns keep firing at the ship's own pace,
  // each weapon at its own multiple of it
  const fire = () => {
    const s = state.ship;
    const now = performance.now();
    const g = state.stats;
    if (!s || props.frozen || state.crash) return;
    const arm = arms();
    pace(CADENCE[state.kind] ?? 0.18, g.cadence, FASTEST, gun);
    gun.gap *= struck.worn().cadence; // (hurt guns fire slower: shipDamage.js)
    if (!arm.ready(now, gun.gap)) {
      if (arm.weapon.heavy && arm.ammo < 1 && now - (state.dryAt ?? 0) > 700) {
        state.dryAt = now;
        emit({ type: 'dry' });
      }
      return;
    }
    arm.fired(now);
    const w = arm.weapon;
    state.lastShot = now;
    traffic?.shock('shots', s); // (the everyday ships near hear it, and the timid turn away)
    state.lastInput = now;
    const q3 = fromAngles(s.heading, s.pitch || 0, s.bank || 0);
    const ahead = rotVec(q3, [0, 0, -1]);
    const right = rotVec(q3, [1, 0, 0]);
    const assistLevel = powers.aim(controls()).assist;
    let v;
    if (state.kind === 'destroyer') {
      const capSpec = capitalShotSpec(w);
      const muzzles = selectDestroyerMuzzles(s, state.lead ?? state.lockTarget?.at ?? null, w.line, destroyerShot++);
      const speed = capSpec.speed + Math.max(0, s.speed);
      const look = shotLook(state.kind, arm.id, { paint: coat() });
      const flashCol = w.line === 'secondary' ? [0.45, 2.2, 5.2] : [0.55, 4.5, 0.9];
      if (w.unique || w.heavy) {
        const m0 = muzzles[0]?.at ?? s;
        shotAt.set(m0.x, m0.y, m0.z);
        const dir = sight.aim(convergeFrom(shotAt, s, CAPITAL_AIM.converge, ahead), shotAt, assistLevel);
        v = [dir[0] * speed, dir[1] * speed, dir[2] * speed];
        if (w.unique) v = unique.fire(arm.id, shotAt, dir, speed, w, shotPunch({ ...w, punch: capSpec.punch }, g, gun));
        else launch(shotAt, dir, speed, { ...w, punch: capSpec.punch }, g);
      } else {
        for (const m of muzzles) {
          shotAt.set(m.at.x, m.at.y, m.at.z);
          const dir = sight.aim(convergeFrom(shotAt, s, CAPITAL_AIM.converge, ahead), shotAt, assistLevel);
          v = [dir[0] * speed, dir[1] * speed, dir[2] * speed];
          guns.fire(shotAt, fan(dir, w.count, w.cone, jitter), speed, { life: capSpec.life, punch: shotPunch({ ...w, punch: capSpec.punch }, g, gun), damage: w.damage, scale: g.bolt * capSpec.scale, look });
          powerFlashes.at(shotAt, { size: w.line === 'secondary' ? 1.2 : 1.5, color: flashCol, life: 0.2, bright: 1.35 });
        }
        showBolts();
      }
    } else {
      // from the ship's own guns rotated through its full 3D orientation (no flat-XZ wingtip offset when banked)
      const mouth = muzzleOf(state.kind);
      const side = mouth.out ? (state.side = -state.side) * mouth.out : 0;
      shotAt.set(s.x + ahead[0] * mouth.ahead + right[0] * side, s.y + ahead[1] * mouth.ahead + right[1] * side, s.z + ahead[2] * mouth.ahead + right[2] * side);
      // through the point the mark is on, whichever mouth it leaves (targeting.js's convergeFrom); then bent onto the
      // lead from where it leaves, the muzzle, not the ship's middle, so it meets the lead (Force Focus's help onto the game's ships only)
      const dir = sight.aim(convergeFrom(shotAt, s, AIM.converge, ahead), shotAt, assistLevel);
      const speed = AIM.bolt * w.speed + Math.max(0, s.speed);
      v = [dir[0] * speed, dir[1] * speed, dir[2] * speed];
      if (w.unique) v = unique.fire(arm.id, shotAt, dir, speed, w, shotPunch(w, g, gun));
      else if (w.heavy) launch(shotAt, dir, speed, w, g);
      else {
        guns.fire(shotAt, fan(dir, w.count, w.cone, jitter), speed, { life: AIM.life * w.life, punch: shotPunch(w, g, gun), damage: w.damage, scale: g.bolt * w.scale, look: shotLook(state.kind, arm.id, { paint: coat() }) });
        showBolts(); // (keys and touch fire between frames)
      }
    }
    net?.shot(shotAt, v, w.code);
    emit({ type: 'fire', weapon: arm.id });
    ctx.invalidate();
  };
  // assisted fire (autoFire.js): on while a shot now would bend all the way onto a locked foe, the sight's `hot`
  const autoWants = () => state.autoFire && autoFireWants({ on: true, locked: Boolean(state.lockTarget), friend: Boolean(state.lockTarget) && sideToYou(state.lockTarget) === 'friend', inReach: sight.inReach(), hot: state.hot });
  // N, or the touch Auto button: assisted fire on or off, said in words
  const toggleAutoFire = () => {
    state.autoFire = !state.autoFire;
    state.note = { text: state.autoFire ? 'Auto-fire on' : 'Auto-fire off', until: wall() + 2 };
    ctx.invalidate();
  };
  const muzzleAt = { x: 0, y: 0, z: 0 };
  const cmVel = { x: 0, y: 0, z: 0 };
  const triggerCountermeasure = () => {
    if (!hunters || !flying() || onFoot() || state.crash) return;
    const res = hunters.deployCountermeasure(state.ship, flareVelocity(state.ship, cmVel));
    if (res.spoofed.length) state.shakenUntil = state.clock + SHAKEN_FOR;
    state.note = { text: countermeasureNote(res, hunters.countermeasures), until: wall() + 2 };
    ctx.invalidate();
  };
  const triggerSubtarget = (dir = 1) => {
    if (!flying() || onFoot()) return;
    const parts = [...(pieces?.destroyerHere ? pieces.targets : []), ...roamTargetRows().filter((t) => t.subsystem), ...siegeTargets(state.ship), ...removerTargets(state.ship)];
    const picked = sight.cycleSubtarget(parts, dir);
    if (picked && state.shown && !document.hidden) lockSound();
    state.note = { text: subtargetNote(picked), until: wall() + 2 };
    ctx.invalidate();
  };
  const triggerWingOrder = () => {
    if (!flying() || onFoot()) return;
    if (!wingmen?.active) {
      state.note = { text: 'No wingmen on wing', until: wall() + 2 };
      ctx.invalidate();
      return;
    }
    const next = nextWingOrder(wingmen.tactic?.kind ?? null, state.lockTarget);
    wingmen.order(next.kind, next.targetId);
    state.note = { text: next.label, until: wall() + 2 };
    ctx.invalidate();
  };
  // change weapons: R (Shift+R back), 1 2 3, or the phone's button
  const pickWeapon = (i) => {
    const arm = arms();
    if (i === 'next' || i === 'back') arm.cycle(i === 'back' ? -1 : 1);
    else if (!arm.select(i)) return;
    emit({ type: 'weapon', id: arm.id, name: arm.name });
    ctx.invalidate();
  };

  // a shot's step (from → to) into the Citadel: its generators, its shield
  // while that's up, then its core (siege.js). → where it hit, or null
  const sFrom = [0, 0, 0];
  const sTo = [0, 0, 0];
  const siegePoint = new THREE.Vector3();
  // a shot's step (from → to) into the NX-5: where it struck, or null
  const removerHit = (from, to, punch) => {
    if (!remover) return null;
    sFrom[0] = from.x;
    sFrom[1] = from.y;
    sFrom[2] = from.z;
    sTo[0] = to.x;
    sTo[1] = to.y;
    sTo[2] = to.z;
    let first = null;
    for (const sp of removerView.spheres()) {
      const k = segmentSphere(sFrom, sTo, sp.c, sp.r);
      if (k !== null && (first === null || k < first)) first = k;
    }
    if (first === null) return null;
    const ev = hitRemover(remover, punch);
    if (!ev) return null;
    const point = from.clone().lerp(to, first);
    removerView.hit();
    state.hitMark = 1;
    pops.hit({ point, normal: popDir.copy(from).sub(to).normalize(), radius: 0.4 });
    if (ev === 'destroyed') {
      removerView.down();
      pops.hit({ point: removerView.bow.clone(), normal: popDir.set(0, 1, 0), radius: NX5_LEN * 0.3 });
      emit({ type: 'event', id: 'removerDown' });
      state.heat += 1;
      state.shake = Math.max(state.shake, felt('blastNear', 0.89));
    }
    return point;
  };
  const siegeHit = (from, to, punch, heavy) => {
    if (!citadelGeo || siegeSt.down) return null;
    if (apart(to.x, to.y, to.z, citadelMid.x, citadelMid.y, citadelMid.z) > citadelGeo.shield + 40) return null;
    sFrom[0] = from.x;
    sFrom[1] = from.y;
    sFrom[2] = from.z;
    sTo[0] = to.x;
    sTo[1] = to.y;
    sTo[2] = to.z;
    let part = null;
    let first = Infinity;
    for (let i = 0; i < GENS; i++) {
      if (siegeSt.gens[i]) continue;
      const k = segmentSphere(sFrom, sTo, citadelGeo.gens[i], citadelGeo.gen);
      if (k !== null && k < first) {
        first = k;
        part = i;
      }
    }
    const k = segmentSphere(sFrom, sTo, citadelGeo.center, siegeSt.shield ? citadelGeo.shield : citadelGeo.core);
    if (k !== null && k < first) {
      first = k;
      part = siegeSt.shield ? 'shield' : CORE;
    }
    if (part === null) return null;
    siegePoint.copy(from).lerp(to, first);
    const ev = siege.strike(part, punch, heavy, Date.now());
    readSiegeState();
    if (!ev) return siegePoint;
    if (ev.type === 'shielded') {
      siegeView?.shieldHit(siegePoint);
      emit({ type: 'siege', what: 'shielded' });
    } else if (ev.type === 'deflected') {
      pops.hit({ point: siegePoint, normal: popDir.copy(siegePoint).sub(citadelMid).normalize(), radius: 0.3 });
      emit({ type: 'siege', what: 'deflected' });
    } else {
      // it took it: tell everyone soon, and the Council of Ricks takes notice.
      // Only your own strike pays (here, a generator or the core): another
      // pilot's arrives through the net and pays them.
      if (!siegeMine) {
        siegeMine = true;
        state.heat += 2;
        events.director.soon('council');
      }
      siegeOwed = true;
      state.hitMark = 1;
      if (typeof ev.part === 'number' && ev.part < GENS) siegeView?.genHit(ev.part);
      if (ev.type === 'gen') {
        pops.hit({ point: new THREE.Vector3(...citadelGeo.gens[ev.part]), normal: popDir.copy(siegePoint).sub(citadelMid).normalize(), radius: citadelGeo.gen * 1.2 });
        state.shake = Math.max(state.shake, felt('blastNear', 0.44));
        emit({ type: 'siege', what: 'gen', left: ev.left, near: true });
        pay('siegePart');
      } else if (ev.type === 'down') {
        siegeDown(true);
        pay('siegePart'); // (the core is the siege's last part, and pays like one)
      }
      else pops.hit({ point: siegePoint, normal: popDir.copy(siegePoint).sub(citadelMid).normalize(), radius: heavy ? 0.8 : 0.2 });
    }
    return siegePoint;
  };
  // it's gone up (yours, or news of it)
  const siegeDown = (mine) => {
    readSiegeState();
    siegeOwed = true;
    const near = Boolean(state.ship) && apart(state.ship.x, state.ship.y, state.ship.z, citadelMid.x, citadelMid.y, citadelMid.z) < 1600;
    if (near && !reduced) {
      state.shake = Math.max(state.shake, felt('blastNear', 1));
      state.flare = Math.max(state.flare, 3);
      state.kick = 1;
    }
    if (mine && near) state.killMark = 1; // (the Citadel down, yours: the reticle's kill X)
    emit({ type: 'siege', what: 'down', mine: mine || siegeMine, near });
  };
  const popDir = new THREE.Vector3();
  // (your shots on the ship's clock too, as the fight they're fired into: the frame's steps, fightSteps)
  const shotStep = { n: 1, each: 0 };
  const moveBolts = (dt) => {
    fightSteps(dt, state.catchUp, shotStep);
    let any = false;
    for (let i = 0; i < shotStep.n; i++) any = guns.step(shotStep.each, BOLT_HITS);
    showBolts();
    return any;
  };
  // what a hit on each kind of ship does (a shot's, or a ram's: shipsHit),
  // written once: a hunter (or a skirmish's, a character),
  // another pilot or the hunters after them, and the traffic
  // (`ram`: a ram's, said as one)
  // where on a fighter your bolt landed (lib/combat/zones.js, through the
  // hunt's hit): its cockpit flashes the reticle amber; its engine or a wing,
  // if it lived, the HUD says what that did, now and then (so it's learnt,
  // not read every shot)
  const ZONE_NOTES = { engine: 'Engine hit: it’s limping', wing: 'Wing hit: thrown off its line' };
  const zoneShot = (hh) => {
    if (hh.crit) state.critMark = 1;
    const text = hh.down ? null : hh.crit ? 'Cockpit hit: double damage' : ZONE_NOTES[hh.zone];
    if (!text || state.clock - state.zoneSaid < 8) return;
    state.zoneSaid = state.clock;
    state.note = { text, until: wall() + 1.6 };
  };
  const hunterShot = (hh, normal, ram = false, by = null) => {
    if (!by) charge(hh);
    // (yours: the cast remembers who you hit, from how far and from where, and who you shot down)
    if (!by && state.ship && hh.hunter) {
      const v = hh.hunter.vel;
      const dx = state.ship.x - hh.at.x;
      const dz = state.ship.z - hh.at.z;
      spaceCast.hit(hh.id, { d: Math.hypot(dx, (state.ship.y ?? 0) - hh.at.y, dz), behind: v.x * dx + v.z * dz < 0, ram });
      if (hh.down) spaceCast.downed(hh.id);
    }
    if (hh.down) pops.hit({ point: hh.at, normal, radius: hh.size * 1.8 });
    else strike(hh, normal);
    if (hh.down) burn(hh.at, hh.size);
    if (hh.down) {
      state.kills += 1;
      state.killMark = 1;
      emit({ type: 'kill', kind: hh.kind, size: hh.size, hunter: true, ...(ram ? { ram } : null) });
      state.heat += 1;
      killed(hh);
      cargo.wreck(hh.at, `${hh.kind}:${state.kills}:${Math.round(state.clock * 10)}`); // (what it carried, now and then: cargo/work.js's DROP)
      state.shake = Math.max(state.shake, felt('kill', 0));
    }
  };
  const pilotShot = (ph, punch, damage, normal, ram = false) => {
    if (ph.down) pops.hit({ point: ph.at, normal, radius: ph.size * 1.8 });
    else strike(ph, normal);
    if (ph.down) burn(ph.at, ph.size);
    if (ph.hunter) {
      net?.hunterHit(ph.id, ph.hunter, punch);
      powers.gain(ph.down ? 'kill' : 'hit', `pilots:${ph.id}:${ph.hunter}`); // (the big one charges off another pilot's hunters too, as the galaxy's does)
      if (ph.down) {
        state.kills += 1;
        state.killMark = 1;
        emit({ type: 'kill', kind: ph.kind, size: ph.size, hunter: true, ...(ram ? { ram } : null) });
        if (state.helped.once(`${ph.id}:${ph.hunter}`)) pay('hunterHelped'); // (one shot off someone else's tail)
        state.shake = Math.max(state.shake, felt('kill', 0));
      }
    } else net?.hit(ph.id, damage);
  };
  const trafficShot = (h, normal, ram = false) => {
    pops.hit({ point: h.at, normal, radius: h.glance ? 0.25 : h.size * 1.6 });
    if (!h.glance) burn(h.at, h.size);
    if (!h.glance) {
      state.killMark = 1; // (the reticle's kill X: traffic too, lane 2's slice 7)
      emit({ type: 'kill', kind: h.kind, size: h.size, ...(ram ? { ram } : null) });
      state.heat += h.civil ? 1.5 : 1;
      deed(h.outlaw ? 'killPirate' : h.civil ? 'killCivil' : 'killPatrol'); // (an outlaw: a runner the law's after, events/playFights.js)
    }
  };
  const leviathanShot = () => {
    if (state.clock - leviathanSaidAt < 20) return;
    leviathanSaidAt = state.clock;
    emit({ type: 'event', id: 'leviathanHit' });
  };

  // a shot into one of the hunters in someone else's fight (a skirmish's, a battle's: events/playFar.js's strike, counted as help), or a character who's after you (Evil Morty)
  const farHit = (from, to, punch) => far.strike(from, to, punch) ?? (npcs?.count ? npcs.hit(from, to, punch) : null);

  // a hunter shot down: what it does to your standing (one of the law's,
  // a pirate on someone else, or a character who turned on you)
  const killed = (hh) => {
    if (!hh.faction) return;
    // (one of the police the law sent: a crime, and it pays nothing; the law's
    // own fighters that came for you are a hunter like any other: law.js)
    if (law?.killed(hh.faction, state.ship)) {
      for (const e of standing.note('killHunter')) stood(e);
      return;
    }
    const pays = hunterEarn(FACTIONS_ALL, hh); // (its faction's ace pays more)
    if (FACTIONS_ALL[hh.faction]?.role === 'pirates' || hh.prey) deed('killPirate', 1, pays);
    else deed('killHunter', 1, pays);
  };

  // a shot into the director's capital ship (setpieces.js, capitalRules.js):
  // the reticle flashes for a hit on a part; a splash off its shield gets a
  // word from the crew, once
  const capitalHit = (from, to, punch) => {
    if (!pieces.destroyerHere) return null;
    const r = pieces.hit(from, to, punch);
    if (!r) return null;
    if (r.type === 'part' || r.type === 'bridge') {
      state.hitMark = 1;
      if (r.down) state.killMark = 1; // (a shield part or the bridge gone: the reticle's kill X, lane 2's slice 7)
      if (capFight) capFight.hurt = true;
    } else if (r.type === 'shielded') capitalSay('shielded');
    return r;
  };
  // what the crew say of the fight with it, once each a visit
  const capitalSay = (sub) => {
    if (!capFight || capFight.said.has(sub)) return;
    capFight.said.add(sub);
    emit({ type: 'event', id: 'capital', sub });
  };

  // the heavy rounds: steered onto what they were locked on to, and off
  // with a bang at the first thing they meet (or right by their target)
  const boom = (m, point, big = false) => {
    m.visible = false;
    pops.hit({ point, normal: popDir.set(-m.userData.v[0], 3, -m.userData.v[2]).normalize(), radius: big ? 1.6 : 1 });
    state.shake = Math.max(state.shake, felt('blastNear', big ? 0.56 : 0.22));
    state.flare = Math.max(state.flare, 1.4);
    emit({ type: 'boom', big });
  };
  // What a shot meets on its step, in the order the bolts meet them (each
  // source the test and what the hit does; null when it doesn't take it):
  // a bolt's (guns.step), a heavy round's (missileHit) and the skill tree's
  // arms' (UNIQUE_HITS, through guns.strike). A round blasts where it hits (`round`, set while
  // missileHit asks; boom spends it).
  let round = null;
  const shotNormal = (shot) => popDir.set(-shot.v[0], 3, -shot.v[2]).normalize();
  // off the plating it met, the way that plating faces, where the hit was on a hull
  const hitNormal = (h, shot) => (h.normal ? (h.normal.isVector3 ? h.normal : popDir.set(h.normal[0], h.normal[1], h.normal[2])) : shotNormal(shot));
  const heardHits = (from, to) => {
    if (npcs?.count && !round) npcWorld.stims.push({ type: 'shot', at: { x: from.x, y: from.y, z: from.z }, aim: { x: to.x, y: to.y, z: to.z }, radius: 160, from: 'you', loudness: 1 });
    return null;
  };
  // into someone: a pop (the big ships just take it); a hunter: down, or
  // (the tougher ones) a hit that sparks off it
  const foeHits = (test) => (from, to, shot) => {
    const hh = test(from, to, shot);
    if (!hh) return null;
    state.hitMark = 1; // the reticle flashes
    zoneShot(hh);
    hunterShot(hh, hitNormal(hh, shot));
    if (round) boom(round, hh.at, hh.down);
    return hh;
  };
  const hunterHits = foeHits((from, to, shot) => hunters?.hit(from, to, shot.punch ?? 1)); // (looked up at each hit)
  const farHits = foeHits((from, to, shot) => farHit(from, to, shot.punch ?? 1));
  // another pilot: they're told, and it comes off their shields
  // (or one of the hunters after them: it's theirs, so they're told that too)
  const pilotHits = (from, to, shot) => {
    const ph = pilots.hit(from, to, shot.punch ?? 1);
    if (!ph) return null;
    state.hitMark = 1;
    pilotShot(ph, shot.punch ?? 1, shot.damage, hitNormal(ph, shot));
    if (round) boom(round, ph.at, Boolean(ph.down));
    return ph;
  };
  // the Citadel (its shield, a generator, its core)
  const citadelHits = (from, to, shot) => {
    const at = citadelGeo && siegeHit(from, to, shot.punch ?? 1, shot.heavy);
    if (!at) return null;
    if (round) boom(round, at.clone(), true);
    return at;
  };
  // the capital ship: a shield part or its bridge (down, or a hit that
  // sparks off it), or its hull (a splash off its shield, or a spark)
  const capitalHits = (from, to, shot) => {
    const ch = capitalHit(from, to, shot.punch ?? 1);
    if (!ch) return null;
    pops.hit({ point: ch.at, normal: ch.normal ?? shotNormal(shot), radius: ch.down ? ch.size * 1.8 : ch.type === 'shielded' ? 0.45 : 0.2 }); // (off the plating it met, the way that plating faces)
    if (round) boom(round, ch.at, ch.down || ch.type === 'shielded');
    return ch;
  };
  // the NX-5
  const removerHits = (from, to, shot) => {
    const at = remover && removerHit(from, to, shot.punch ?? 1);
    if (!at) return null;
    if (round) boom(round, at, true);
    return at;
  };
  const trafficHits = (from, to, shot) => {
    const h = traffic?.hit(from, to) ?? null;
    if (!h) return null;
    trafficShot(h, hitNormal(h, shot));
    if (h.glance) scarOn(h, Math.min(0.7, 0.25 + h.size * 0.06)); // (a big one takes it: the plating it met glows a while)
    if (round) boom(round, h.at, !h.glance);
    return h;
  };
  const leviathanHits = (from, to) => {
    if (!leviathans.hit(from, to)) return null;
    if (round) boom(round, round.position.clone());
    leviathanShot();
    return true;
  };
  // an event's own (a waking derelict: its pop, its burst and its deed are its player's, events/playFights.js)
  const eventHits = (from, to, shot) => {
    const h = events.hit(from, to, shot.punch ?? 1);
    if (h) state.hitMark = 1;
    if (h && round) boom(round, h.at, h.down);
    return h;
  };
  const rockHits = (from, to, shot) => {
    const mh = meteors.hit(from, to) ?? mines.hit(from, to);
    if (!mh) return null;
    pops.hit({ point: mh.at, normal: shotNormal(shot), radius: mh.size * 1.6 });
    state.hitMark = 1;
    if (round) boom(round, mh.at);
    return mh;
  };
  // a rock of a field or the lattice: a spark where it met it, and every few hits a piece of ore broken loose (cargo/)
  const oreHits = (from, to, shot) => {
    const h = cargo.hit(from, to);
    if (!h) return null;
    pops.hit({ point: new THREE.Vector3(...h.at), normal: shotNormal(shot), radius: h.size });
    if (h.broke) state.note = { text: h.broke, until: wall() + 3 };
    return h;
  };
  // the other side's capital ships after you (capitalRoam.js): shield ripples, crit sparks, dome blasts and fireballs
  const roamHits = (from, to, shot) => {
    const r = capitalRoam?.hit(from, to, shot.punch ?? 1);
    if (!r) return null;
    state.hitMark = 1;
    if (r.crit) state.critMark = 1;
    if (r.down) state.killMark = 1;
    const n = shotNormal(shot);
    if (r.shielded) {
      hitFx.strike({ point: r.at, normal: n, size: 1.1, colour: [0.45, 0.85, 1.0], shield: true });
      pops.hit({ point: r.at, normal: n, radius: 0.45 });
    } else if (r.partDestroyed) {
      hitFx.strike({ point: r.at, normal: n, size: 1.8, colour: [1.0, 0.68, 0.28], shield: false });
      pops.hit({ point: r.at, normal: n, radius: Math.max(1.2, r.size * 1.4) });
      burn(r.at, Math.max(1.4, r.size * 1.6));
      emit({ type: 'boom', big: true });
      state.note = { text: `${r.part.replace('-', ' ')} destroyed`, until: wall() + 3 };
    } else {
      hitFx.strike({ point: r.at, normal: n, size: r.crit ? 1.4 : 0.85, colour: r.crit ? [1.0, 0.72, 0.3] : null, shield: false });
      pops.hit({ point: r.at, normal: n, radius: r.crit ? 0.8 : 0.32 });
    }
    if (round) boom(round, r.at, Boolean(r.down || r.partDestroyed));
    return r;
  };
  const BOLT_HITS = [heardHits, hunterHits, farHits, pilotHits, citadelHits, capitalHits, roamHits, removerHits, trafficHits, leviathanHits, eventHits, rockHits, oreHits];
  const UNIQUE_HITS = BOLT_HITS.filter((s) => s !== heardHits && s !== pilotHits && s !== trafficHits); // (pilots: the arsenal spec; traffic: lane 4's)
  // a round's step (rounds.js flies it): true when it's spent
  const missileHit = (m, from, to) => {
    round = m;
    const hit = guns.strike(from, to, m.userData, BOLT_HITS); // (its userData: a heavy shot)
    round = null;
    return Boolean(hit);
  };
  const missileGone = (m) => boom(m, m.position.clone());
  const moveMissiles = (dt) => {
    fightSteps(dt, state.catchUp, shotStep);
    let any = false;
    for (let i = 0; i < shotStep.n; i++) any = rounds.fly(shotStep.each, missileHit, missileGone, sight.find);
    return any;
  };

  // the Citadel's state while you're near it; written only when something
  // in it changes, which is told by its numbers (each frame's string to
  // compare was garbage at 60 a second)
  const siegeWas = { show: false, phase: '', n: -1, kind: null };
  const placeSiege = () => {
    const sl = props.siege?.current;
    if (!sl || !citadelGeo) return;
    const s = state.ship;
    const d = s ? apart(s.x, s.y, s.z, citadelMid.x, citadelMid.y, citadelMid.z) : Infinity;
    const show = Boolean(flying() && !onFoot() && !props.frozen && (d < 900 || (siegeSt.down && d < 3000)));
    // (the line's one number in each phase: the seconds to the rebuild, the
    // generators left, the core's percent, and the ship whose heavy rounds it names)
    const phase = siegeSt.down ? 'down' : siegeSt.shield ? 'shield' : 'core';
    const n = phase === 'down' ? Math.ceil(siegeSt.rebuildIn / 1000) : phase === 'shield' ? siegeSt.gensLeft : Math.max(1, Math.round(siegeSt.core * 100));
    const kind = phase === 'core' ? state.kind : null;
    if (show === siegeWas.show && (!show || (phase === siegeWas.phase && n === siegeWas.n && kind === siegeWas.kind))) return;
    Object.assign(siegeWas, { show, phase, n, kind });
    sl.toggleAttribute('data-on', show);
    if (!show) return;
    let text;
    if (phase === 'down') text = `Destroyed · the Ricks rebuild it in ${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
    else if (phase === 'shield') text = `Shield up · ${n} of ${GENS} generators running · knock them out`;
    else text = `Shield down · core ${n}% · ${arsenalOf(kind).names[2].toLowerCase()} only (3)`;
    sl.dataset.phase = phase;
    const line = sl.querySelector('.universe-siege-state');
    if (line) line.textContent = text;
  };

  // the height gauge: where the ship is between the floor and the ceiling,
  // shown while you fly it (brighter while it climbs or dives): filled into
  // the HUD's record (flightHud.js writes it)
  const altPart = { on: false, alt: 0, moving: false };
  const fillAlt = () => {
    const on = flying() && !onFoot() && state.view !== 'map' && !state.crash && !state.dive && !props.frozen;
    altPart.on = on;
    if (on) {
      const s = state.ship;
      altPart.alt = clamp(s.y / SHIP.ceiling, -1, 1);
      altPart.moving = Math.abs(s.vy || 0) > 0.4;
    }
    frame.alt = altPart;
  };

  const placeStick = () => {
    const el = props.stick?.current;
    if (!el) return;
    const st = state.stick;
    if (!st?.on) {
      el.removeAttribute('data-on');
      return;
    }
    el.setAttribute('data-on', '');
    el.style.transform = `translate3d(${st.x}px, ${st.y}px, 0)`;
    const k = Math.min(1, (Math.hypot(st.dx, st.dy) * controls().drag) / STICK);
    const a = Math.atan2(st.dy, st.dx);
    el.style.setProperty('--kx', `${(Math.cos(a) * k * 28).toFixed(1)}px`);
    el.style.setProperty('--ky', `${(Math.sin(a) * k * 28).toFixed(1)}px`);
  };

  // ── The HUD: the gun line, the lock, the lead and the way to go ──
  // (the kit's flight overlay, runtime/hud/flight: frame.js's record filled
  // here each frame from hudIn, flightHud.js writing it where the page put
  // its markup; the distances in the nav map's measure, ship-lengths, so
  // the two agree: nav.js)
  const frame = createFrame();
  const flightPath = createFlightPath();
  const sightLayer = createSightLayer({ parent: map, camera }); // (the pick's mark drawn in the picture, placed by the HUD's writer)
  const flightHud = createFlightHud({ distText, layer: sightLayer }); // (the map's units, as the galaxy's: one unit for both)
  const hudIn = { on: false, gun: false, foot: false, ship: null, hot: false, hit: false, kill: false, static: false, rect: null, tanHalf: 1, h: 1, lock: null, lockName: '', lockText: null, bracket: undefined, lead: null, life: AIM.life, missile: null, reduced: false, incoming: null, shaken: false, hitSide: null, cands: [], mates: null, to: null, goal: null, navMin: 34, navMax: 260 };
  const toIn = { id: null, name: '', at: null }; // (the pilot flown to, among the mates' arrows)
  const podTag = { at: { x: 0, y: 0, z: 0 }, name: '' }; // (your cargo pod's tag in flight: frame.js's pod)
  const navIn = { at: null, reach: 0, way: false, name: '', text: null }; // (the way to go in flight)
  const footBack = { at: [0, 0, 0], reach: 0, way: false, name: '', text: '', dist: 0 }; // (on foot, the way back to the ship)
  // where you're going: the autopilot's goal, or the picked place you're not yet at; nothing unasked (a wonder
  // ahead was shown as a waypoint with nothing picked: the owner's rule, docs/health/RULES.md, 2026-12-15,
  // "Nothing is drawn to be found")
  const navGoal = () => {
    const id = state.auto?.id ?? (state.sel && state.sel !== state.at ? state.sel : null);
    return id ? { id, way: false } : null;
  };
  // the goal as the HUD draws it: where it is and how big round it, or
  // null where there's nothing to point at
  const navGoalFor = (s) => {
    const goal = navGoal(s);
    if (!goal) return null;
    // (another pilot: the diamond's on them, their name as its text)
    const mate = pilotId(goal.id) ? pilots.pose(pilotId(goal.id)) : null;
    const place = !mate && isPlace(goal.id) ? byId(goal.id) : null;
    const gm = !mate && !place ? places.mark(goal.id, state.auto?.place?.dest ?? state.jump?.place?.dest) : null; // (a generated place: where it is now)
    const wd = place || mate || gm ? null : sights.find((o) => o.id === goal.id);
    const at = mate ? [mate.x, mate.y, mate.z] : place ? POSITIONS[goal.id] : gm ? gm.at : wd?.at;
    if (!at) return null;
    navIn.at = at;
    // (the Citadel gone, the diamond is round where its core was, not round the empty reach of its arms)
    navIn.reach = mate ? 0.5 : place ? REACH[goal.id] : gm ? gm.reach : wd.id === 'citadel' && siegeSt.down && citadelGeo ? citadelGeo.core * 0.5 : reachOf(wd);
    navIn.way = goal.way;
    navIn.name = mate ? mate.name : place ? place.label : gm ? gm.name : wd.name;
    return navIn;
  };
  let footReticle = null; // (the on-foot crosshair's last state: placeFootHud)
  const placeHud = () => {
    const root = props.hud?.current ?? null;
    if (!root) return flightHud.place(null, frame);
    if (footOn()) return placeFootHud(root);
    if (dock.hides()) return flightHud.place(null, frame); // (in a station: no flight HUD, nothing to aim)
    if (footReticle?.shown) {
      footReticle = reticleState(footReticle, {});
      emit({ type: 'reticle', state: footReticle });
    }
    const s = state.ship;
    // (nor while a home bay's landing or launch is filmed: the camera is the dock's, off the ship, and the sights
    // and the far places' marks were laid over the bay's walls and doors)
    const filmed = Boolean(dock.phase && dock.filmed());
    const on = flying() && state.view !== 'map' && !state.crash && !state.dive && !props.frozen && !ride.gunner() && !filmed; // (a gunner's HUD is its own: ride/GunnerHud.jsx)
    const v = hudIn;
    v.on = on;
    // (the gun line: not while it flies itself)
    v.gun = !state.auto;
    v.course = on && v.gun && !state.jump && !powers.mods.ghost ? flightPath.read(s, solidsNow, state.clock, notHeld) : null;
    v.foot = false;
    v.ship = s;
    v.hot = state.hot;
    v.hit = state.hitMark > 0;
    v.kill = state.killMark > 0;
    v.crit = state.critMark > 0;
    v.static = state.static > 0;
    v.rect = state.rect;
    v.tanHalf = tanHalf;
    v.h = size.h;
    const t = on ? state.lockTarget : null;
    v.lock = t;
    v.lockName = t ? (t.name ?? NAMES[t.kind] ?? t.kind) : '';
    v.lockText = null;
    v.bracket = undefined;
    v.lead = state.lead;
    v.quality = sight.quality(); // (how far the lead is trusted: the pip's two halves, runtime/hud/flight)
    v.life = sightIn.life;
    v.missile = state.missile;
    v.incoming = state.incoming ?? null;
    v.shaken = state.clock < (state.shakenUntil ?? -1);
    hitIn.from = state.hitFromAt == null ? null : hitFrom;
    hitIn.age = state.clock - (state.hitFromAt ?? 0);
    v.hitSide = hitIn;
    v.reduced = reduced;
    // (the ones coming at you that you can't see: any target on you, hunter, a character, a pilot whose shots have been landing)
    v.cands = sight.cands;
    // (your allies off the screen, and the pilot you're flying to, ally or not)
    v.mates = pilots.count ? pilots.mates : null;
    // (your cargo pod, where you went down: a tag, or an arrow at the edge, with how far: one record kept)
    const pod = on ? podMine() : null;
    if (pod && state.ship) {
      podTag.at.x = pod.at[0];
      podTag.at.y = pod.at[1];
      podTag.at.z = pod.at[2];
      podTag.name = HOLD.podTag(tagDist(Math.hypot(pod.at[0] - state.ship.x, pod.at[1] - state.ship.y, pod.at[2] - state.ship.z)));
      v.pod = podTag;
    } else v.pod = null;
    v.to = null;
    if (on && pilots.count && state.auto?.pilot) {
      const at = pilots.at(state.auto.pilot);
      if (at) {
        toIn.id = state.auto.pilot;
        toIn.name = state.auto.name ?? '';
        toIn.at = at;
        v.to = toIn;
      }
    }
    v.goal = on ? navGoalFor(s) : null;
    v.navMin = 34;
    // (no bigger than a quarter of the frame's height: close in, the place itself shows the way)
    v.navMax = Math.min(260, size.h * 0.25);
    v.reach = AIM.converge; // (the mark where the guns meet: targeting.js's aimPoint)
    v.lost = Boolean(state.crash); // (your ship lost: the fight's down, presence.js)
    fillFlight(frame, v, toScreen);
    flightHud.place(root, frame);
  };

  // ── A home station's bay met off its mouth: its hull, drawn by homeBay.js, met here (homeBays.js's bayMeets).
  // Under the crash's speed a bump off it, its speed knocked off; past it a crash into the station, at the wall ──
  const HOME_BAYS = ORDER.filter((id) => byId(id)?.kind === 'core');
  const BAY_BALL = 0.6; // (the crash's ball behind the wall: small, so its point is the wall's)
  const bayHit = (from) => {
    const ship = state.ship;
    if (!from || !ship) return;
    for (const id of HOME_BAYS) {
      const p = planetOf[id];
      if (!p?.bay) continue;
      const c = p.group.position;
      if (Math.hypot(ship.x - c.x, ship.y - c.y, ship.z - c.z) > byId(id).size * 3) continue;
      const hit = bayMeets(p.bay.mouth(), [from.x, from.y, from.z], [ship.x, ship.y, ship.z]);
      if (!hit) continue;
      const speed = Math.abs(ship.speed || 0);
      const [nx, ny, nz] = hit.normal;
      if (speed > SHIP.crash) {
        startCrash({ type: 'crash', id, speed, own: { at: [hit.at[0] - nx * BAY_BALL, hit.at[1] - ny * BAY_BALL, hit.at[2] - nz * BAY_BALL], r: BAY_BALL } });
        return;
      }
      // (back off the wall where it met it, slowed)
      state.ship = { ...ship, x: hit.at[0] + nx * SHIP.radius, y: hit.at[1] + ny * SHIP.radius, z: hit.at[2] + nz * SHIP.radius, speed: ship.speed * 0.35, vy: 0 };
      bumped(speed * SHIP.mass, new THREE.Vector3(...hit.at), new THREE.Vector3(...hit.normal));
      return;
    }
  };
  // ── A crash: into something too fast ──
  const startCrash = (e) => {
    approach = null; // (into the ground at the end of E's run in, or anything else first)
    cancelJump();
    podDrop(); // (a crash loses the hold as a shot down does: to a pod where it went)
    powers.cancel();
    unique.clear();
    guns.clear(); // (what's in flight goes with you: it can't score once you're down)
    rounds.clear();
    const s = state.ship;
    // (into a black hole out in the generated universe: its well is what it went into, maw.js's)
    const well = e.swallowed ? (e.well ?? MAW) : null;
    // (a plunge's body, the landing's, should the frame's solids have none for it: e.ball)
    const met = well?.far ? { at: well.at, r: well.shadow } : (solidsNow.find((o) => o.id === e.id) ?? SOLIDS.find((o) => o.id === e.id) ?? e.ball);
    const solid = e.own ?? met; // (a home station's bay, met off its mouth: the hit's own ball, at its wall, homeBays.js's bayMeets)
    // a generated body or a rogue (sceneLanding.js's crashOf): a giant goes down into its clouds, in its colour; anything else takes its crater
    const gen = landing.crashOf(e.id);
    const center = new THREE.Vector3(...solid.at);
    const from = new THREE.Vector3(s.x, s.y, s.z);
    const normal = from.clone().sub(center).normalize();
    // into a wonder, it's a crash of its own kind
    const wonder = wonderById(e.id) ?? (e.id.includes('-') ? wonderById(e.id.split('-')[0]) : null);
    // (a wonder with a world of its own, the Citadel, crashes under its own name)
    const kind = !wonder || (wonder.id !== e.id && !solid.part) ? (gen?.giant ? 'giant' : null) : wonder.kind === 'star' || wonder.kind === 'pulsar' || wonder.kind === 'binary' || wonder.kind === 'graveyard' ? 'star' : wonder.kind.endsWith('giant') || wonder.kind === 'rogue' ? 'giant' : wonder.world ? wonder.id : null;
    const swallow = Boolean(e.swallowed);
    state.crash = {
      age: 0, // seconds of frames since the hit (a hidden tab pauses it)
      id: e.id,
      sun: e.id === 'sun' || kind === 'star',
      kind,
      world: wonder?.world ?? null,
      page: wonder?.page ?? null, // (the Citadel: its own world, inside)
      colour: kind === 'giant' ? (wonder?.color ?? wonder?.colors?.[0] ?? gen?.colour ?? null) : null, // (the rogue's: its auroras, not its near-black rock)
      // what it throws up that is its own (crashFlavour.js): the Office's paper, Mount Doom's embers, a generated body's rock or ice
      flavour: swallow || wonder ? null : (flavourOf(e.id) ?? (gen ? bodyFlavour({ giant: gen.giant, colour: gen.colour }) : null)),
      solid, // what it went into, its place kept moving (a generated body's goes on round its star): where it comes back out from
      gen: Boolean(gen),
      surface: planetOf[e.id]?.surface ?? gen?.surface ?? null, // (the mesh the shockwave and the crater are laid over)
      swallow, // into the black hole: the fall, then on through to what's beyond it
      well, // (whose fall it is: the Maw's, or a generated black hole's)
      exit: null, // (a generated one's far side, once it's found: farSide.js)
      fall: swallow ? startFall([s.x, s.y, s.z], camLocal.toArray(), well) : null, // (maw.js)
      fell: null, // where the ship is in it (fallAt)
      yaw: 0, // the way the camera looks at it, while it falls (below)
      from,
      // where the ship was last drawn: it goes on in from there. (The step puts a ship that ran into a
      // body on its surface along the line from its middle, which at the boost, at a slant, or with a
      // moon coming round at it, can be a good way back toward the camera: from there it leapt.)
      drawn: state.model ? state.model.group.position.clone() : from.clone(),
      into: normal.clone().negate(),
      normal,
      radius: solid.r,
      point: center.clone().addScaledVector(normal, solid.r), // where it goes in
      fwd: forward(s.heading),
      speed: e.speed,
      spin: [3 + Math.random() * 5, 2 + Math.random() * 4],
      impact: false,
      asked: false, // has the page been told (props.onCrash)
      through: false, // and gone on into the place's page
      back: false,
    };
    // (the spot it went in, held on the body's surface: a generated one goes on round its star and turns
    // while the crash plays, and the ship going in, the impact and the camera go on with the spot: crashMoved)
    if (e.own) state.crash.surface = null; // (a bay's wall has no surface to lay them over)
    const surf = state.crash.surface;
    if (surf) state.crash.spot = surf.worldToLocal(map.localToWorld(state.crash.point.clone()));
    // (the way the camera looked at it from, out from where it went in: crashView leans toward it)
    if (state.cam) state.crash.seen = new THREE.Vector3(0, 0, 1).applyQuaternion(state.cam.quat).multiplyScalar(state.cam.dist).add(state.cam.target).sub(state.crash.point).normalize();
    // (into a big ship: the crew's crash line, and back out from where its middle was)
    if (solid.ship) Object.assign(state.crash, { kind: 'ship', ship: true, centre: [...solid.at] });
    state.auto = state.arrived = state.pending = null;
    state.boosting = false;
    speedFeel.reset();
    state.interdicted = false;
    exhaust.clear();
    engine?.set({ speed: 0, boost: false, on: false });
    if (swallow) {
      // pulled well back, to watch it go down (maw.js says from where)
      const [vx, , vz] = state.crash.fall.view;
      state.crash.yaw = -headingTo(-vx, -vz);
      state.view = 'chase'; // (from outside, whichever seat you were in)
      hunters?.clear();
      meteors.clear();
      mines.clear();
      events.clear();
      wingmen?.clear();
      skirmishes?.clear();
      npcs?.clear();
      infall?.dispose();
      infall = createInfall(map, { color: exhaust.colour, shadow: well.shadow, at: well.at });
      infall.start();
      if (well.far) {
        // nothing comes out of one whole: the hull badly worn (ships/repairs.js). And where it comes out is asked
        // for now, a sector the pool makes while the fall plays: the nearest other black hole's
        wear({ down: true });
        const c = state.crash;
        const far = farSide(universe, sectorAt(well.at[0], well.at[1], well.at[2]));
        if (far)
          places
            .fetch(far.id)
            .then((dest) => {
              const row = dest?.src?.row;
              if (state.crash === c && row?.kind === 'hole') c.exit = { well: wellOf({ id: dest.id, at: dest.at, r: row.body, axis: row.axis }), name: dest.name, sectors: far.sectors };
            })
            .catch(() => {});
      }
      retarget(reduced ? 0 : 1700);
      emit({ type: 'crash', id: e.id, swallowed: true }); // (said as the fall begins: there's no impact to wait for)
    } else {
      // the camera pulls back to watch it, from rest (off at once, it whipped round). From the view it
      // last drew, moved on with the ship's step since: a plunge's last step is taken the frame it
      // hits, and with the camera a frame behind, the ship dropped away from it
      if (state.cam) state.cam = { ...state.cam, target: state.cam.target.clone().add(state.crash.drawn).sub(camShip) };
      retarget(CRASH_CAM.out, gently);
    }
  };
  // ── Shot down: the hunters' lasers (or another pilot's, `by`) took the
  // last of the shields ──
  const startDestroyed = (by = null, rammed = false) => {
    cancelJump();
    wear({ down: true }); // (shot down: the hull badly worn, till it's repaired)
    powers.cancel();
    unique.clear();
    guns.clear(); // (what's in flight goes with you: it can't score once you're down)
    rounds.clear();
    const s = state.ship;
    const from = new THREE.Vector3(s.x, s.y, s.z);
    state.crash = {
      age: 0,
      id: 'shot',
      shot: true,
      sun: false,
      from,
      into: new THREE.Vector3(), // it tumbles where it is
      normal: new THREE.Vector3(0, 1, 0),
      radius: 0.35,
      point: from.clone(),
      fwd: forward(s.heading),
      speed: s.speed,
      spin: [6 + Math.random() * 6, 4 + Math.random() * 5],
      impact: false,
      asked: false,
      through: false,
      back: false,
    };
    state.crash.hold = lossHold(chaseView(), { reduced }); // (the loss: the camera lets go of the seat for the wreck, the clock at half a moment: lib/feel/loss.js)
    const slow = felt.lossSlow();
    feel.slow(slow.scale, slow.ms);
    state.auto = state.arrived = state.pending = null;
    state.boosting = false;
    speedFeel.reset();
    exhaust.clear();
    // (a hunter whose bolt was the last to hit you, just now, downed you: it remembers, and says so)
    if (state.hitBy != null && state.clock - state.hitAt < 1) {
      const c = spaceCast.downedYou(state.hitBy);
      if (c) castSay(c, downLine(castSaid, c));
    }
    hunters?.clear();
    meteors.clear();
    mines.clear();
    events.clear();
    wingmen?.clear();
    skirmishes?.clear();
    // (a character whose bolt was the last to hit you, just now, downed you: it remembers, and comes back surer)
    if (state.hitByNpc && state.clock - state.hitByNpc.at < 1) downedYou(npcMemory, state.hitByNpc.id);
    state.hitByNpc = null;
    npcs?.clear();
    engine?.set({ speed: 0, boost: false, on: false });
    if (by) net?.down(by, rammed); // everyone hears who got you
    law?.down(props.wallet ?? null); // (the chase is over; brought down with the law on you, it takes what it can of the bounty)
    podDrop();
    emit({ type: 'destroyed' });
    retarget(650);
  };

  // a laser into the shields: down they go (shot down at nothing left).
  // `by`: the pilot whose shot it was, if it was one (`rammed`: their ram)
  // where a laser that hit you lands: on your own plating, nearest the bolt
  // (ownHull.js; the hit itself is the hunters' rule). A flash there, and a
  // mark that rides the ship: a ripple off the shields while they hold, a
  // scorch once they're low
  // (and what a hunter's shot does: the bucket, that mark, the shake, the ion hold, who hit you; struck.js, the
  // galaxy's too since lane 2's slice 6)
  const struck = createStruck({ parent: map, flashes: powerFlashes, reduced, state, reaches: false, light: (o) => hitFx.strike(o), hurt: (n, from, kind) => hurt(n, null, false, from, kind), note: (text) => (state.note = { text, until: wall() + 2 }), scars: () => (hullScars ??= createHullScars({ texture: scarTexture(), scorch: true })) });
  const struckOn = struck.mark;
  const sliver = createSliver(); // (one saved sliver a fight, director.js's: in place of the director's old calm)
  // (the last hit's side: where it came from, kept, and when; frame.js draws the arc for incoming.js's HIT_ARC)
  const hitFrom = { x: 0, y: 0, z: 0 };
  const hitIn = { from: null, age: 0 };
  const hitFromOf = (p) => {
    if (!p) return;
    hitFrom.x = p.x;
    hitFrom.y = p.y;
    hitFrom.z = p.z;
    state.hitFromAt = state.clock;
  };
  const hurt = (damage, by = null, rammed = false, from = null, kind = 'fighter') => {
    if (state.crash || !state.ship) return;
    if (!by && powers.mods.ghost) return; // (Never tell me the odds: nothing of the game's lands)
    if (by && state.clock < state.safeUntil) return;
    // where it came from, for the HUD's arc round the reticle (lane 2, slice 7): the point it's said to, else the pilot's
    const met = from ?? (by ? pilots.at(by) : null);
    hitFromOf(met);
    const before = state.shield;
    const held = holdsOne(state.kind);
    if (held) {
      // (the Destroyer flown holds the one ship: a hit on her is her systems' and hull sections', ships/flownHits.js)
      const h = (flownHelm ??= createFlownHelm()).holder;
      strikeHer(h, { pose: state.ship, from: met ? [met.x, met.y, met.z] : [state.ship.x, state.ship.y, state.ship.z + 1], kind });
      state.shield = shieldOf(h);
      wear({ damage: Math.max(0, before - state.shield) });
    } else {
      const loss = damage * state.stats.armor * (by ? 1 : state.stats.armorGame); // (less, with plating fitted; and the skill tree's against the game's own)
      state.shield = by ? Math.max(0, state.shield - loss) : sliver.take(state.shield, loss); // (another pilot's hit gets no sliver)
      wear({ damage: before - state.shield }); // (the hull a little worn by it: ships/repairs.js)
      // (and, the shields low, the system that faced it, whoever's shot it was: a hunter's, another pilot's, a
      // turbolaser's, a character's bolt, a rock: struck.js, lib/combat/flight/shipDamage.js)
      struck.reach(met, before - state.shield);
    }
    state.hurtNow = (state.hurtNow ?? 0) + damage; // (the director's intensity: what you've taken this frame)
    state.hitAt = state.clock;
    state.hurt = 1;
    state.shake = Math.max(state.shake, felt(state.shield < THROUGH ? 'hullStruck' : 'shieldsStruck', 0.43)); // (the shields hold it till THROUGH, the rules' line)
    emit({ type: 'laser' });
    if (state.shield < 35 && !state.lowSaid) {
      state.lowSaid = true;
      emit({ type: 'shields' });
    }
    if (held ? lostOf(flownHelm.holder) : state.shield <= 0) startDestroyed(by, rammed);
  };
  // A star flown too near (starHeat.js): its heat off the shields a little a
  // frame, none back while it lasts, the glare up and the ship shaking; the
  // hull worn by it five at a time, not every frame (the market's store)
  const burning = (h, dt) => {
    state.starHeat = h?.k ?? 0;
    if (!h || state.crash || state.clock < state.safeUntil || powers.mods.ghost) {
      if (!h) state.heatSaid = 0;
      if (state.heatWorn) wear({ damage: state.heatWorn });
      state.heatWorn = 0;
      return;
    }
    const before = state.shield;
    state.shield = Math.max(0, state.shield - burnOf(h.k, dt) * state.stats.armor * state.stats.armorGame);
    state.heatWorn = (state.heatWorn ?? 0) + before - state.shield;
    if (state.heatWorn >= 5 || state.shield <= 0) (wear({ damage: state.heatWorn }), (state.heatWorn = 0));
    state.hitAt = state.clock;
    state.hurt = Math.max(state.hurt, h.k * 0.45);
    state.flare = Math.max(state.flare, 1 + h.k * 0.8);
    state.shake = Math.max(state.shake, felt('hullStruck', h.k * 0.5));
    const say = h.k > STAR_HEAT.deep ? 2 : 1; // (once coming in, once more when it's the hull; up while it burns)
    if (say > (state.heatSaid ?? 0)) {
      state.heatSaid = say;
      state.note = { text: say === 2 ? HEAT_WORDS.deep : HEAT_WORDS.near, until: wall() + 4, heat: true };
    } else if (state.note?.heat) state.note.until = Math.max(state.note.until, wall() + 1);
    if (state.shield < 35 && !state.lowSaid) {
      state.lowSaid = true;
      emit({ type: 'shields' });
    }
    if (state.shield <= 0) startDestroyed();
  };

  // The ship's way this frame, from `from` to `to`, swept against the rock
  // fields it comes near (each in its own frame: the belt and the rim turn,
  // the streams drift). The first rock it meets is smashed (gone a while);
  // at the boost or under that's a bump, faster it's off the shields, more
  // the faster and the bigger the rock, and the ship's knocked back down
  // under the pulse drive.
  let rockCool = -1e9;
  let rockSaidAt = -1e9;
  const rockMap = new THREE.Vector3();
  const rockShip = new THREE.Vector3();
  const rockVel = [0, 0, 0];
  const rocksHit = (from, to, t, dt) => {
    for (const f of rockFields) {
      const gone = smashed.get(f.id);
      for (const [i, back] of gone) {
        if (state.clock < back) continue;
        gone.delete(i);
        if (!f.frame?.culled?.(i)) f.field.show(i);
      }
    }
    let hit = null;
    for (const f of rockFields) {
      let a;
      let b;
      if (f.frame) {
        if (!f.frame.near(from, to)) continue;
        a = f.frame.local(from, t);
        b = f.frame.local(to, t);
      } else if (f.ring) {
        if (!nearRing(from, to, f.ring)) continue;
        a = toBelt(from, t * f.spin);
        b = toBelt(to, t * f.spin);
      } else {
        const d = DEBRIS_DRIFT(t);
        a = { x: from.x - d.x, y: from.y - d.y, z: from.z - d.z };
        b = { x: to.x - d.x, y: to.y - d.y, z: to.z - d.z };
        if (!nearBox(a, b, f.box)) continue;
      }
      const gone = smashed.get(f.id);
      const h = sweep(f.grid, a, b, SHIP.radius, f.frame?.culled ? { has: (i) => gone.has(i) || f.frame.culled(i) } : gone);
      if (h && (!hit || h.t < hit.t)) hit = { ...h, f };
    }
    if (!hit) return;
    const { f } = hit;
    const o = f.grid.rocks[hit.i];
    const speed = Math.abs(to.speed);
    // at the boost or under, a rock bigger than the ship is a solid it glances off, as off a
    // world (handling.js's glanceShip): told once as it meets it, and pressed
    // against it (mining at its face, say) it's neither a bump nor a cost
    if (speed <= ROCK_HIT.fast && o.r >= ROCK_HIT.breaks) {
      rockMeet(f, o, `${f.id}:${hit.i}`, from, t, dt);
      return;
    }
    // (a small rock at the boost or under breaks with a bump, as every rock once did; not at a crawl)
    if (state.clock < rockCool || speed < 2) return;
    f.field.hide(hit.i);
    smashed.get(f.id).set(hit.i, state.clock + ROCK_HIT.gone);
    rockCool = state.clock + ROCK_HIT.cool;
    // where the rock is on the map, and the ship as it met it
    if (f.frame) {
      const m = f.frame.back(o, t);
      rockMap.set(m.x, m.y, m.z);
    } else if (f.ring) {
      const m = toBelt(o, -t * f.spin);
      rockMap.set(m.x, m.y, m.z);
    } else {
      const d = DEBRIS_DRIFT(t);
      rockMap.set(o.x + d.x, o.y + d.y, o.z + d.z);
    }
    rockShip.set(from.x + (to.x - from.x) * hit.t, from.y + (to.y - from.y) * hit.t, from.z + (to.z - from.z) * hit.t);
    pops.hit({ point: rockMap.clone(), normal: popDir.copy(rockShip).sub(rockMap).normalize(), radius: o.r * 1.6 });
    const damage = rockDamage(speed, o.r);
    if (damage <= 0) {
      // (as hard as the law's full at the speed a rock starts to hurt)
      const force = (speed / ROCK_HIT.fast) * bumpLaw.values().full;
      bumped(force);
      emit({ type: 'bump', id: 'rock', hard: false, speed, force });
      return;
    }
    // past the boost, the rock is also met as a body (lib/combat/flight/debris.js through impact.js, the crash
    // design's §1), as a ram is: the shields pay the rock's law (rockDamage) as before; the system the contact faced
    // takes the crash's share whatever they hold (its mass by its size, a scrape or a square hit, how fast they
    // close); your way after it is the crash's, and a blow off your middle turns you (not with motion reduced)
    flightVelocity(to, rockVel);
    const crash = rockCrash(to, rockVel, { at: [rockMap.x, rockMap.y, rockMap.z], r: o.r }, [rockShip.x, rockShip.y, rockShip.z], SHIP.radius);
    if (state.clock >= state.safeUntil) hurt(damage, null, false, rockMap, 'rock');
    if (!state.ship || state.crash) return;
    if (!holdsOne(state.kind) && crash && crash.kind !== 'none' && state.clock >= state.safeUntil) struck.crash(rockShip, crash.damage);
    state.shake = Math.max(state.shake, felt('crash', 1));
    state.flare = Math.max(state.flare, 1.6);
    const after = crash && crash.kind !== 'none' ? speedAfter(state.ship, state.ship.speed, crash.vel, SHIP.boost) : Math.sign(state.ship.speed || 1) * Math.max(SHIP.boost, speed * ROCK_HIT.slow);
    state.ship = { ...state.ship, speed: after };
    if (crash && !reduced) state.ship = { ...state.ship, rate: (state.ship.rate || 0) + crash.yaw, rollRate: (state.ship.rollRate || 0) + crash.roll };
    state.note = { text: `Hit a rock at speed: shields −${Math.round(damage)}`, until: wall() + 2.5 };
    if (state.clock - rockSaidAt > 8) {
      rockSaidAt = state.clock;
      emit({ type: 'event', id: 'rock' });
    }
  };

  // A rock met at the boost or under: the ship put against its face, out
  // along the line from its middle (in the field's own frame, the belt's
  // turning, the debris's drift or a world's ring's, and back to the map's), and glanced off it
  const rockAt = new THREE.Vector3();
  const rockOut = new THREE.Vector3();
  const rockMeet = (f, o, key, from, t, dt) => {
    const s = state.ship;
    const local = (p) => (f.frame ? f.frame.local(p, t) : f.ring ? toBelt(p, t * f.spin) : ((d) => ({ x: p.x - d.x, y: p.y - d.y, z: p.z - d.z }))(DEBRIS_DRIFT(t)));
    const back = (p) => (f.frame ? f.frame.back(p, t) : f.ring ? toBelt(p, -t * f.spin) : ((d) => ({ x: p.x + d.x, y: p.y + d.y, z: p.z + d.z }))(DEBRIS_DRIFT(t)));
    const me = local(s);
    const dx = me.x - o.x;
    const dy = me.y - o.y;
    const dz = me.z - o.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    const reach = o.r + SHIP.radius;
    const mid = back(o);
    const on = back({ x: o.x + (dx / d) * reach, y: o.y + (dy / d) * reach, z: o.z + (dz / d) * reach });
    rockAt.set(on.x, on.y, on.z);
    rockOut.set(on.x - mid.x, on.y - mid.y, on.z - mid.z).normalize();
    const pressed = from.touch === key;
    const m = glanceShip({ ...s, x: on.x, y: on.y, z: on.z }, rockOut.toArray(), { pressed, dt });
    state.ship = { ...m.ship, touch: key };
    if (pressed || m.into <= GLANCE.quiet) return;
    const force = m.into * SHIP.mass;
    bumped(force, rockAt.clone(), rockOut.clone());
    emit({ type: 'bump', id: 'rock', hard: m.into > SHIP.crash * 0.55, speed: m.into, force });
  };

  // The ship's way this frame swept against every other small ship
  // (shipHits.js; the big ones are solids, in the step): a glance pushes it
  // off with a soft bump, a ram takes the shields (not just back from a
  // crash) and the other ship takes the hit as from a shot, through the same
  // path a shot's takes (hunterShot, pilotShot, trafficShot). The other
  // ship's knocked off its line where its system can be (body.push: the
  // hunters, the wingmen); another pilot's told (client.js's ram), and takes
  // it off their own shields (onNet's 'rammed')
  const shipsHit = (from, to, dt) => {
    wayNow = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    const h = shipHits.sweep(from, to, dt, state.clock);
    if (!h) return;
    const { body, outcome } = h;
    state.ship = { ...state.ship, x: h.touch.x, y: h.touch.y, z: h.touch.z, speed: keptSpeed(state.ship.speed, outcome.keep, SHIP.boost) };
    body.push?.(h.push);
    if (outcome.kind === 'glance') {
      state.shake = Math.max(state.shake, felt('glance', 0.42));
      emit({ type: 'bump', id: body.kind, hard: false });
      return;
    }
    pops.hit({ point: new THREE.Vector3(h.at.x, h.at.y, h.at.z), normal: popDir.set(h.normal.x, h.normal.y, h.normal.z), radius: 0.3 });
    // (where the two met: a flash of real light on both platings and hot sparks (hitFx.js), and a scorch left on
    // your own where it touched (hullScars.js), as a shot's hit leaves one)
    hitFx.strike({ point: h.at, normal: h.normal, size: outcome.wreck ? 0.6 : 0.4 });
    if (state.model?.group) scarOn({ on: state.model.group, at: h.at, normal: h.normal }, outcome.wreck ? 0.22 : 0.15, 12);
    if (state.clock >= state.safeUntil) hurt(outcome.damage, null, false, h.at, 'ram');
    if (!state.ship || state.crash) return; // (that was the last of the shields)
    // the crash as a body's (shipHits.js, lib/combat/flight/impact.js): the system it struck takes its share
    // whatever the shields hold, and the ship is spun by a blow off its middle (not with motion reduced)
    if (!holdsOne(state.kind) && state.clock >= state.safeUntil) struck.crash(h.at, h.crash.damage);
    if (!reduced) state.ship = { ...state.ship, rate: (state.ship.rate || 0) + h.crash.yaw, rollRate: (state.ship.rollRate || 0) + h.crash.roll };
    if (!reduced) {
      state.shake = Math.max(state.shake, felt('crash', 1));
      state.kick = Math.max(state.kick, 0.6);
    }
    state.flare = Math.max(state.flare, 1.6);
    state.note = { text: ramNote(NAMES[body.kind] ?? body.kind, outcome.damage), until: wall() + 2.5 };
    emit({ type: 'bump', id: body.kind, hard: true });
    if (body.key.startsWith('p:')) {
      net?.ram(body.id, h.into);
      pilotRammedAt.set(body.id, state.clock);
      return;
    }
    // (a fighter met head on is destroyed outright, through the path a shot's kill takes: contact.js's wreck)
    const r = body.hit(outcome.wreck ? WRECKED : outcome.punch, from, to);
    if (!r) return;
    const normal = popDir.set(h.normal.x, h.normal.y, h.normal.z);
    if (body.key.startsWith('t:') ? !r.glance : r.down) rammedDownAt = state.clock;
    if (body.key.startsWith('t:')) trafficShot(r, normal, true);
    else if (body.key.startsWith('g:')) pilotShot(r, outcome.punch, outcome.damage, normal, true);
    else if (body.key.startsWith('sk:')) hunterShot(far.helped(r), normal, true);
    else hunterShot(r, normal, true);
  };
  // another pilot flew into you (client.js believed it: ramCounts): the
  // law's ram as you'd take one flying into them, their ship the size
  // pilots.js draws it, your speed knocked back
  const rammedBy = (e) => {
    if (!state.ship || state.crash || state.view === 'map') return;
    const o = contact(e.into, PILOT_SIZE);
    if (o.kind !== 'ram') return;
    state.ship = { ...state.ship, speed: keptSpeed(state.ship.speed, o.keep, SHIP.boost) };
    if (e.at) pops.hit({ point: new THREE.Vector3((e.at.x + state.ship.x) / 2, (e.at.y + state.ship.y) / 2, (e.at.z + state.ship.z) / 2), normal: popDir.set(state.ship.x - e.at.x, state.ship.y - e.at.y, state.ship.z - e.at.z).normalize(), radius: 0.3 });
    hurt(o.damage, e.from, true, e.at ?? null, 'ram');
    if (!state.ship || state.crash) return;
    if (!reduced) {
      state.shake = Math.max(state.shake, felt('crash', 1));
      state.kick = Math.max(state.kick, 0.6);
    }
    state.flare = Math.max(state.flare, 1.6);
    const who = net?.peers?.get(e.from)?.name;
    state.note = { text: `Rammed by ${who || 'another pilot'}: shields −${Math.round(o.damage)}`, until: wall() + 2.5 };
    emit({ type: 'bump', id: 'pilot', hard: true });
  };

  // what the link to the other pilots reports: their hits on you, and
  // someone going down (a pop where they were; yours, if it was your shot)
  const onNet = (e) => {
    if (e.type === 'siege') {
      // another pilot's word on the Citadel: behind (an older life of it)? tell them how it is
      if (e.msg.e < siege.epoch) {
        siegeOwed = true;
        return;
      }
      const near = Boolean(state.ship) && apart(state.ship.x, state.ship.y, state.ship.z, citadelMid?.x ?? 0, citadelMid?.y ?? 0, citadelMid?.z ?? 0) < 1600;
      for (const ev of siege.receive(e.from, e.msg, Date.now())) {
        readSiegeState();
        if (ev.type === 'gen') emit({ type: 'siege', what: 'gen', left: ev.left, near });
        else if (ev.type === 'down') siegeDown(false);
        else if (ev.type === 'rebuilt') {
          siegeMine = false;
          emit({ type: 'siege', what: 'rebuilt', near });
        }
      }
      return;
    }
    if (e.type === 'hit') hurt(e.damage, e.from);
    else if (e.type === 'rammed') rammedBy(e);
    else if (e.type === 'hunterHit') {
      // another pilot's bolt into one of the hunters after you
      const r = hunters?.damage(e.id, e.damage);
      if (r) {
        pops.hit({ point: r.at, normal: new THREE.Vector3(0, 1, 0), radius: r.down ? r.size * 1.8 : 0.2 });
        if (r.down) burn(r.at, r.size);
        if (r.down) net?.helped?.(e.from, NAMES[r.kind] ?? 'hunter');
      }
    } else if (e.type === 'downed') {
      const at = pilots.at(e.id);
      if (at) pops.hit({ point: at, normal: new THREE.Vector3(0, 1, 0), radius: 0.55 });
      if (e.by && e.by === net?.selfId) {
        const ram = state.clock - (pilotRammedAt.get(e.id) ?? -Infinity) <= GUARD.killWindow / 1000; // (yours by your ram: said as one)
        state.killMark = 1; // (the reticle's kill X: a pilot too, as the galaxy's)
        emit({ type: 'kill', kind: 'pilot', ...(ram ? { ram } : null) });
        pay('killPilot');
        state.shake = Math.max(state.shake, felt('kill', 0));
      }
    }
    ctx.invalidate();
  };
  const setNet = (client) => {
    if (client === net) return;
    netOff?.();
    net = client ?? null;
    netOff = net?.on(onNet) ?? null;
  };

  // whose universe each ship flies in: the crew's side (sides.js)
  const TRENCHED = SOLIDS.filter((o) => o.band); // what has a trench to fly down
  // what the hunters report
  const onHunters = (e) => {
    if (e.type === 'swallowed') state.note = { text: SIGNS.swallowed(NAMES[e.kind]), until: wall() + 3 };
    else if (e.type === 'fled') spaceCast.fled(e); // (it got away: home with cause, to come back another time)
    else if (e.type === 'hunted') {
      // (ace: the kind of the faction's ace, when it came along, for its own line)
      const ace = FACTIONS_ALL[e.faction]?.ace;
      if (!e.prey) emit({ type: 'hunted', faction: e.faction, ace: ace && e.kinds.includes(ace) ? ace : null });
      // dropped in ahead of you on the way somewhere: they hold the pulse
      // drive down while they're on you (a jolt as it cuts)
      if (e.interdict && !state.interdicted && state.ship) {
        state.interdicted = true;
        state.interdictAt = state.clock;
        if (!reduced) {
          state.flare = Math.max(state.flare, 1.8);
          state.shake = Math.max(state.shake, felt('blastNear', 0.56));
          state.kick = 1;
        }
        emit({ type: 'interdicted', faction: e.faction });
      }
    } else if (e.type === 'laser') {
      if (outsized() && e.from && state.ship && !hullContains(state.kind, flownLen(), state.ship, e.from, e.bomb ? 1.2 : 0.35)) return;
      const taken = struck.laser(e, diff().damage); // (struck.js: the bucket, the mark, the shake, the ion hold, who hit you)
      if (e.by != null && taken > 0) spaceCast.hitYou(e.by); // (the cast notes who hit you: spaceCast.js)
    } else if (e.type === 'shot') emit(e); // (its cannon's sound: Comms.jsx)
    // (a missile after you: the HUD's own warning shows while it is, with what to do, lib/combat/flight/incoming.js; and
    // once a hard turn has thrown it off, the word that it worked)
    else if (e.type === 'shaken') state.shakenUntil = state.clock + SHAKEN_FOR; // (the HUD's warning says so a moment: frame.js)
    else if (e.type === 'rammed') burn(new THREE.Vector3(e.at.x, e.at.y, e.at.z), e.size * 2.2);
    else if (e.type === 'spotlit') {
      // pinned in a spotlight: the HUD whites out a moment, and the lock with it
      state.static = Math.max(state.static, 1.5);
      if (state.clock - state.spotSaid > 20) {
        state.spotSaid = state.clock;
        emit({ type: 'event', id: 'spotlit' });
      }
    }
    else if (e.type === 'stage') {
      // an ace hurt into its next stage (hunterRules.js): the crew say so (by
      // who), and whoever it calls in comes
      emit({ type: 'event', id: 'stage', sub: e.kind });
      if (e.summon && state.ship && !state.crash) {
        hunters.pack(e.summon, state.ship, { size: 2, ace: false, heat: state.heat });
        hunts += 1;
      }
    } else if (e.type === 'escaped' || e.type === 'cleared') {
      if (e.rescued) deed('rescued');
      // (the last of them rammed down: the crew's ram line for it)
      emit(e.rescued ? { type: 'event', id: 'rescued' } : e.type === 'cleared' && state.clock - rammedDownAt <= RAM_CLEARED ? { ...e, ram: true } : e);
      // the Star Destroyer's fighters gone: another wave, or it jumps away
      // (capitalRules.js decides; its events below); the roadblock's helicopter climbs off
      if (pieces.destroyerHere && !hunters.active) pieces.cleared();
      else if (pieces.chopperHere && !hunters.active) pieces.leave();
    }
  };

  // what the director sets going (events/playExisting.js plays it)
  // on the way somewhere (out in the open at speed), a pack comes in ahead
  // of you and interdicts you: an ambush (laid where you'll be once they've
  // pulled the drive down, not where you are: at the pulse drive's speed
  // that's a few hundred units on)
  const travelling = (s) => openness(s.x, s.y, s.z) > 0.5 && Math.abs(s.speed) > 40;
  const leadOf = (s) => holdReach(s, { ramp: INTERDICT_IN, solids: siegeSt.down ? SOLIDS_OPEN : SOLIDS, space: state.flySpace });
  // the Planet Remover, the director's (the player asks): false if there's no planet for it, or one's here
  const removerFrom = new THREE.Vector3(); // (where its planet was as it was last put beside it: moveWorlds carries it on)
  const removerGone = new THREE.Vector3();
  const startRemover = (ship) => {
    if (remover) return false;
    // over the planet you're at, or the nearest one near enough to see it
    let pick = null;
    for (const pid of ORDER) {
      const u = byId(pid);
      if (u.kind === 'core') continue;
      const [px, py, pz] = POSITIONS[pid];
      const d = apart(ship.x, ship.y, ship.z, px, py, pz);
      if (d < u.size * 5 && (!pick || d < pick.d)) pick = { id: pid, d, size: u.size };
    }
    if (!pick || removed[pick.id]) return false;
    const c = new THREE.Vector3(...POSITIONS[pick.id]);
    // beside it, round from you a little, its nose on it
    const out = new THREE.Vector3(ship.x - c.x, 0, ship.z - c.z);
    if (out.lengthSq() < 1e-6) out.set(1, 0, 0);
    out.normalize().applyAxisAngle(Y_AXIS, (Math.random() < 0.5 ? -1 : 1) * 0.6);
    const at = c.clone().addScaledVector(out, pick.size + NX5_LEN * 1.15).add(new THREE.Vector3(0, pick.size * 0.22, 0));
    remover = newRemover(pick.id);
    removerFrom.copy(c);
    removerView.start(at, c);
    emit({ type: 'event', id: 'remover' });
    return true;
  };

  // The light round a black hole, traced (holeLens.js, post.js's hole()): its shadow, its disk and the sky
  // bent round it, worked out from each pixel's ray, from any side, falling in after the ship too. One hole: the
  // Maw's, or out in the generated universe the one the camera's nearest (things/gargantuans.js's, faded in with
  // it). Near, the trace draws it and its meshes fade out (all but the jets, which the trace bends as it does the
  // sky); far off, past holeTrace.js's TRACE.far shadows, the meshes draw it alone
  const lensAt = new THREE.Vector3();
  const lensView = new THREE.Vector3();
  const lensN = new THREE.Vector3();
  const lensU = new THREE.Vector3();
  const lensFar = { at: new THREE.Vector3(), r: 0, disk: 0 };
  const MAW_N = new THREE.Vector3(...DISK_N);
  const TRACE_STEPS = TRACE.steps[tier] ?? TRACE.steps.mid;
  let tracedFar = null; // (the generated hole whose meshes the trace has faded, to give them back)
  const bend = () => {
    const far = reduced ? null : thingDrawers.lens();
    const L = far ? lensFar : deep.lens?.();
    let take = 0;
    if (L && !reduced) {
      if (far) {
        lensFar.at.set(far.at[0], far.at[1], far.at[2]);
        lensFar.r = far.r;
        lensFar.disk = far.disk;
        lensN.set(far.axis[0], far.axis[1], far.axis[2]).normalize();
      } else lensN.copy(MAW_N);
      map.localToWorld(lensAt.copy(L.at));
      const d = lensAt.distanceTo(camera.position);
      const disk = traceDisk(L.r, L.disk);
      lensView.copy(lensAt).applyMatrix4(camera.matrixWorldInverse);
      // (none behind the camera unless it's in among it: nothing it bends would be in view)
      if (lensView.z < 0 || d < disk.bound * L.r) take = traceTake(d / L.r) * (far ? far.k : 1);
      if (take > 0) {
        // its disk's plane in the world, and a way along it held with it, so its gas turns with the disk, not the view
        lensU.crossVectors(lensN, Math.abs(lensN.z) < 0.9 ? Z_AXIS : Y_AXIS).normalize().transformDirection(map.matrixWorld);
        lensN.transformDirection(map.matrixWorld);
        const glint = state.crash?.swallow ? (infall?.glint ?? null) : null;
        const drawn = post.hole({ camera, at: lensAt, n: lensN, u: lensU, r: L.r, ...disk, mix: take, steps: TRACE_STEPS, time: state.spaceT, glint });
        if (!drawn) take = 0;
      }
    }
    if (!take) post.hole(null);
    // the meshes give way to it: the Maw's (deepspace.js) or the generated one's (gargantuans.js)
    const farId = far && take ? far.id : null;
    if (tracedFar && tracedFar !== farId) thingDrawers.traced(tracedFar, 0);
    if (farId) thingDrawers.traced(farId, take);
    tracedFar = farId;
    deep.traced?.(far ? 0 : take, landmarks.kOf('maw'));
    infall?.ringShown(!take);
  };

  // the flight cluster (the HUD kit's, as the galaxy has it): the shields in
  // a ship and the line picked, your health on foot (clusterView.js says
  // when each shows), the speed and the kills; the records are filled into
  // the HUD's each frame (flightHud.js writes them), nothing made
  const abilitiesWriter = createAbilitiesWriter(); // (on foot, on a touch screen: the abilities' buttons in the thumbs)
  const clusterNow = { flying: false, onFoot: false, view: '', crash: false, dive: false, frozen: false, filmed: false, shield: 100, footInfo: null, armory: null };
  const clusterOut = clusterView(clusterNow);
  // the law's strip (UniverseMap's): its stars, what it's doing (wanted, a
  // witness's report on its way, searching, or just the bounty), the bounty
  // (written when its numbers move: the word's kind and its seconds, not a
  // string made each frame to compare)
  const wantedWas = { on: null, stars: -1, word: '', secs: -1, bounty: -1 };
  const wantedPart = { on: false, stars: 0, word: '', search: false, bounty: 0 }; // (the HUD's record of it: flightHud.js writes it)
  const fillWanted = () => {
    frame.wanted = wantedPart;
    const r = wanted.report;
    const on = Boolean(flying() && !onFoot() && state.view !== 'map' && !state.crash && !props.frozen && (wanted.stars > 0 || wanted.bounty > 0 || Boolean(r)));
    const kind = wanted.stars ? (wanted.phase === 'search' ? 'search' : 'wanted') : r ? 'witness' : 'bounty';
    const secs = kind === 'search' ? Math.ceil(wanted.searchLeft) : kind === 'witness' ? Math.ceil(r.left) : 0;
    const was = wantedWas;
    if (on === was.on && wanted.stars === was.stars && kind === was.word && secs === was.secs && wanted.bounty === was.bounty) return;
    Object.assign(was, { on, stars: wanted.stars, word: kind, secs, bounty: wanted.bounty });
    // (the words made only when what they say has moved)
    wantedPart.word = kind === 'search' ? `Searching ${secs}s` : kind === 'wanted' ? 'Wanted' : kind === 'witness' ? `Witness ${secs}s` : 'Bounty';
    wantedPart.on = on;
    wantedPart.search = wanted.phase === 'search';
    wantedPart.stars = wanted.stars;
    wantedPart.bounty = wanted.bounty;
  };
  const speedPart = { v: 0, top: SHIP.boost, boosting: false, set: null, nudging: false };
  const fillCluster = () => {
    // (on foot, it's your health: while there's trouble about or you're hurt)
    const c = clusterNow;
    c.flying = flying();
    c.onFoot = onFoot();
    c.view = state.view;
    c.crash = state.crash;
    c.dive = state.dive;
    c.frozen = props.frozen;
    c.filmed = docked(); // (a home bay's shots and its lift: the picture is the dock's, the ship flies itself)
    c.shield = state.shield;
    c.footInfo = c.onFoot && foot.phase === 'walk' ? foot.info() : null;
    c.armory = state.kind ? arms() : null;
    frame.cluster = clusterView(c, clusterOut);
    // (in a ship: the speed against the boost's top, and the kills; on foot, neither)
    const s = c.flying && !c.onFoot ? state.ship : null;
    if (s) {
      readSpeed(speedPart, s, { held: state.boostOn, tune: state.auto ? null : state.stats, hull: state.build ? null : hullFlight(state.kind) }); // (against its own boost's, as the galaxy's: speedLook.js)
      // (the speed the throttle's set to, its mark on the bar: only with the flight settings' Set it)
      speedPart.set = controls().throttle === 'set' ? throttleSet.set * cruiseOf(state.stats, state.build ? null : hullFlight(state.kind)) : null;
      speedPart.nudging = speedPart.set !== null && throttleSet.nudging; // (the touch stick moving it: the readout says SET)
    }
    frame.speed = s ? speedPart : null;
    frame.kills = s ? state.kills : null;
    frame.autoFire = Boolean(s && state.autoFire); // (assisted fire on: the AUTO lamp)
    frame.damage = s ? (flownHelm && holdsOne(state.kind) ? panelOf(flownHelm.holder) : struck.damage()) : null; // (the four systems' lamps: runtime/hud/flight; the Destroyer's, her one ship's)
    if (c.footInfo && props.abilities?.current) abilitiesWriter.place(props.abilities.current, c.footInfo.abilities);
  };
  // the radar, as the galaxy's (lib/combat/flight/radar.js gathers, the HUD
  // draws): its contacts at most 20 times a second, the foes the sight
  // knows, a pilot whose shots have been landing, your allies, the wing,
  // and the way to go
  const radar = createRadar();
  const radarPart = { points: null, range: 0, dpr: 1 }; // (a tick's picture, for flightHud.js to draw)
  let radarLock = null; // (the lock's id this tick)
  // (a neutral, a rock or a pack after someone else, as a neutral: its own ring, never a hostile's dot; targeting.js's sideOf)
  const addHostile = (c) => radar.add(c.id, sideToYou(c) === 'neutral' ? 'neutral' : c.threat ? 'threat' : 'hostile', c.at, c.id === radarLock);
  const fillRadar = () => {
    frame.radar = null; // (between ticks: the picture drawn last stays)
    if (!flying() || onFoot() || state.crash || state.dive || props.frozen || state.view === 'map') return;
    if (!radar.due(state.clock, radarHz(tier))) return; // (half as often on a low tier: radar.js)
    radarLock = state.lockTarget?.id ?? null;
    radar.start(state.ship);
    for (const c of sight.foes) addHostile(c);
    if (pilots.count) {
      for (const c of pilots.targets) if (c.threat) addHostile(c);
      for (const c of pilots.mates) radar.add(c.id, 'ally', c.at);
    }
    if (wingmen?.active) for (const w of wingmen.ships) if (w.alive) radar.add(w.id, 'ally', w.pos); // (the rules' own records, as the galaxy's)
    if (hudIn.goal) radar.add('nav', 'goal', hudIn.goal.at); // (the way to go, as the last frame's HUD had it)
    radarPart.range = radar.range;
    radarPart.points = radar.points(radarPart.range);
    radarPart.dpr = Math.min(2, window.devicePixelRatio || 1);
    frame.radar = radarPart;
  };

  // friends in a long fight (wingmen.js): once a hunt has dragged on, or
  // the shields are low in one, a wing comes up from behind you (once a
  // hunt, more often than not: X-wings for Luke and Han, Birdperson for
  // Rick, either for Walt and Jesse), and what it hits is put on the hunters
  const WING_CALL = { after: 14, low: 55, lowAfter: 5, chance: 0.7 };
  const wingTargets = []; // (the hunters after you, not pirates on someone else: reused)
  const wingFrom = new THREE.Vector3();
  const wingTo = new THREE.Vector3();
  const helpFrom = (dt, t, live, draw = true) => {
    wingTargets.length = 0;
    if (live) {
      for (const o of hunters.targets) if (!o.prey) wingTargets.push(o);
      for (const c of roamTargetRows({ hullsOnly: true })) wingTargets.push(c);
    }
    const fighting = Boolean(live && (hunters.active || capitalRoam?.count > 0));
    sliver.update(dt, fighting || Boolean(npcs?.targets.length)); // (a fight over, its sliver back)
    state.huntFor = fighting ? state.huntFor + dt : 0;
    if (!fighting) state.wingAsked = false; // (a wing still flying off from the last fight comes back of itself if another starts)
    if (fighting && !state.wingAsked && !wingmen.active && (state.huntFor > WING_CALL.after || (state.shield < WING_CALL.low && state.huntFor > WING_CALL.lowAfter))) {
      state.wingAsked = true;
      const many = wingTargets.length;
      if (many >= 2 && Math.random() < WING_CALL.chance) {
        const kind = wingOf(sideFor(state.kind));
        if (kind) wingmen.join(kind, live, many >= 4 ? 3 : 2);
      }
    }
    const r = wingmen.update(dt, t, live, wingTargets, { grudge: state.hitBy ?? null }, draw);
    for (const h of r.hits) {
      if (typeof h.id === 'string' && h.id.startsWith('cr:')) {
        const nx = h.normal?.x ?? 0;
        const ny = h.normal?.y ?? 1;
        const nz = h.normal?.z ?? 0;
        wingFrom.set(h.at.x + nx * 3, h.at.y + ny * 3, h.at.z + nz * 3);
        wingTo.set(h.at.x - nx * 4, h.at.y - ny * 4, h.at.z - nz * 4);
        roamHits(wingFrom, wingTo, { punch: h.damage, v: [-nx, -ny, -nz] });
        continue;
      }
      // (only a kill goes off: there's one burst for the whole map, and
      // the wing's hits mustn't cut short your own)
      const got = hunters.damage(h.id, h.damage);
      if (got?.down) {
        pops.hit({ point: got.at, normal: popDir.set(0, 1, 0), radius: got.size * 1.8 });
        burn(got.at, got.size);
      } else if (got) shipSpark(h.at, h.normal, got.size); // (one that takes it: a flash where the bolt landed on its hull, wingRules.js's `at`)
    }
    for (const e of r.events) {
      if (e.type === 'joined') emit({ type: 'event', id: 'wingmen', sub: e.kind });
      else if (e.type === 'leaving' && live) emit({ type: 'event', id: 'wingmenGone' });
      else if (e.type === 'swallowed') state.note = { text: SIGNS.swallowed(NAMES[e.kind]), until: wall() + 3 }; // (one of the wing over a black hole's edge, as a hunter: wellFall.js)
    }
  };

  // the named characters (npcs/index.js, npcRules.js): now and then, while
  // nothing's after you, one of your side's comes by on their own (Saul to a
  // station with a deal, Mike alongside with word of what's coming, Evil
  // Morty for a duel); what they say, the crew's comms say, their shots land
  // where they hit, and one that's the wing's or the hunt's is handed over
  const NPC_EVERY = [85, 150]; // seconds between them
  // (each where it is now: a world that goes round its star takes its place with it, worldsNow.js)
  const STATIONS = PLANETS.map(npcStation);
  const npcWorld = { you: null, hunters: [], stations: STATIONS, get solids() { return solidsNow; }, next: null, heat: 0, shield: 100, stims: [] }; // (stims: your shots this frame, heard by the characters, and dodged by a nemesis they're aimed at)
  const meet = (dt, t, live) => {
    const side = sideHere();
    if (live && side && !npcs.count && state.clock > state.npcAt && !hunters.count && !skirmishes?.active && !pieces.destroyerHere && !leviathans.busy && state.view !== 'map') {
      state.npcAt = state.clock + NPC_EVERY[0] + Math.random() * (NPC_EVERY[1] - NPC_EVERY[0]);
      const who = visitorsOf(side.id).filter((c) => c.id !== state.npcLast);
      const npc = who[Math.floor(Math.random() * who.length)] ?? visitorsOf(side.id)[0];
      if (addVisitor(npcs, npc, live, events.life()?.ports ?? PLANETS, state.spaceT, solidsNow, events.spot) !== null) state.npcLast = npc.id;
    }
    npcWorld.you = live;
    npcWorld.spaceT = state.spaceT;
    npcWorld.hunters = live ? hunters.targets : [];
    npcWorld.heat = state.heat;
    npcWorld.shield = state.shield;
    npcWorld.damage = diff().damage; // (the level's, for a character's bolts as for the hunters')
    npcWorld.pressure = diff().pressure;
    npcWorld.wanted = law ? law.known : standing.wanted; // (an inspector's scan finds a bounty that's known here, not what you've shot down)
    npcWorld.feared = standing.feared;
    npcWorld.friend = standing.friend;
    // (what's coming next, picked now, only while there's someone to tell you)
    npcWorld.next = live && npcs.live.some((m) => !m.route && tells(m.npc.brain)) ? events.director.foretell(side) : null;
    const npcEvents = npcs.update(dt, t, npcWorld);
    npcWorld.stims.length = 0;
    for (const e of npcEvents) {
      const id = npcs.live.find((m) => m.n === e.n)?.npc.id ?? e.id;
      if (e.type === 'say') {
        emit({ type: 'npc', id: e.id, key: e.key });
        if (e.key === 'clean') deed('clean');
      } else if (e.type === 'offer') emit({ type: 'npc', id, key: 'offer', part: offerFor()?.name ?? null });
      else if (e.type === 'tip') {
        emit({ type: 'npc', id, key: 'tip', sub: e.next?.id ?? null });
        if (npcs.live.find((m) => m.n === e.n)?.npc.brain === 'trickster') deed('paidToll'); // (you held still for a pirate)
      } else if (e.type === 'laser') {
        state.hitByNpc = { id, at: state.clock }; // (first: if this is the one that downs you, it remembers, startDestroyed)
        hurt(e.damage, null, false, e.from); // (a character's bolt that met you: npcRules.js, the level's damage in it)
      }
      else if (e.type === 'shot' && e.hit && e.at !== 'you') {
        const got = hunters.damage(e.at, e.damage);
        if (got?.down) {
          pops.hit({ point: got.at, normal: popDir.set(0, 1, 0), radius: got.size * 1.8 });
          burn(got.at, got.size);
        }
      } else if (e.type === 'delegate' && live) {
        // (the wing or the hunt flies this one: Birdperson, Fett)
        if (e.via === 'wing') wingmen?.join(e.kind, live, 1);
        else hunters.pack(e.faction, live, { size: 1 });
        npcs.remove(e.n);
      } else if ((e.type === 'busted' || e.type === 'calls') && live && !state.crash) {
        // the law (or a pirate) calling its friends in on you, or a nemesis
        // bringing some: a pack of its faction, in behind you
        const f = FACTIONS_ALL[e.faction] ? e.faction : (pickFaction(side, 'hunt') ?? 'empire');
        hunters.pack(f, live, { size: e.size ?? (e.type === 'calls' ? 2 : 3), ace: false, heat: state.heat });
        hunts += 1;
        // (and your standing: with the law, by why; with the pirates, for angering one of theirs)
        if (e.type === 'busted') {
          if (FACTIONS_ALL[f]?.role === 'pirates') deed('angeredPirates');
          else deed(e.why === 'run' ? 'ran' : e.why === 'shot' ? 'shotLaw' : 'busted');
        }
      }
    }
  };
  // a paint job the hangar sells that this ship isn't wearing (a merchant's offer)
  const offerFor = () => {
    const open = PAINTS.filter((p) => p.id !== STOCK && !p.achievement && p.id !== state.loadout?.paint);
    const p = open[Math.floor(Math.random() * open.length)];
    return p ? { name: `${p.name} paint job` } : null;
  };

  // the fight with the director's capital ship (capitalRules.js's events,
  // through setpieces.js): its fighters out of its belly (and a second wave
  // if the first is seen off while its shields stand), its turbolasers at
  // you, its shield parts going, its bridge open, it running or going up
  let capFight = null; // { interdict, said, hurt } while one's here
  const capAt = new THREE.Vector3(); // (where it last blew)
  let capBlast = 1; // (and how big: the last of it is a few of those)
  const roamEvent = (e) => {
    if (e.type === 'hit') {
      hurt(e.damage, null, false, e.from, 'heavy'); // (a heavy bolt of theirs on your hull)
      state.shake = Math.max(state.shake, felt('hullStruck', 0.5));
    } else if (e.type === 'arrive') {
      state.note = { text: 'Enemy capital ship closing to fire', until: wall() + 4 };
    } else if (e.type === 'muzzle') {
      const at = new THREE.Vector3(e.at.x, e.at.y, e.at.z);
      const col = Array.isArray(e.colour) ? e.colour : [3.2, 1.1, 0.5];
      powerFlashes.at(at, { size: Math.max(0.65, e.size ?? 1.2), life: 0.24, color: [col[0] * 2.4, col[1] * 2.4, col[2] * 2.4], bright: 1.4 });
      emit({ type: 'shot', volley: true, faction: 'rebel' });
    } else if (e.type === 'blast') {
      const at = new THREE.Vector3(e.at.x, e.at.y, e.at.z);
      const sz = Math.max(1.2, e.size ?? 2.2);
      pops.hit({ point: at, normal: popDir.set(0, 1, 0), radius: sz * 1.4 });
      burn(at, sz * 1.5);
      emit({ type: 'boom', big: true });
      state.shake = Math.max(state.shake, felt('blastNear', 0.22));
    } else if (e.type === 'down') {
      const at = new THREE.Vector3(e.at.x, e.at.y, e.at.z);
      pops.hit({ point: at, normal: popDir.set(0, 1, 0), radius: e.size * 0.55 });
      burn(at, e.size * 0.8);
      emit({ type: 'boom', big: true });
      state.shake = Math.max(state.shake, felt('blastNear', 0.36));
      state.heat += 2;
      emit({ type: 'kill', kind: e.kind });
    }
  };
  const capitalEvent = (e, live) => {
    const side = sideHere();
    if (e.type === 'launch') {
      if (live && !state.crash && side) hunters.pack(pickFaction(side, 'capital') ?? 'empire', live, { from: new THREE.Vector3(...e.from), size: e.wave > 1 ? 4 : 3, ace: Math.random() < 0.35, interdict: Boolean(capFight?.interdict) });
      if (e.wave > 1) capitalSay('wave');
    } else if (e.type === 'volley') {
      emit({ type: 'shot', volley: true, faction: side ? pickFaction(side, 'capital') : null }); // (its turbolasers, if it's a Star Wars side's: recordings.js's capitalFire)
      capitalSay('fired');
    } else if (e.type === 'hit') {
      if (!live) return;
      hurt(e.damage, null, false, e.from, 'heavy'); // (a turbolaser's bolt: capitalRules.js, where it met you)
      state.shake = Math.max(state.shake, felt('hullStruck', 0.64));
    } else if (e.type === 'part') {
      if (e.left > 0) capitalSay('dome');
      deed('capitalHurt');
    } else if (e.type === 'open') capitalSay('open');
    else if (e.type === 'dying') {
      capitalSay('bridge');
      state.shake = Math.max(state.shake, felt('blastNear', 0.44));
    } else if (e.type === 'blast') {
      capAt.set(...e.at);
      capBlast = e.size;
      pops.hit({ point: capAt, normal: popDir.set(0, 1, 0), radius: e.size * 1.6 });
      burn(capAt, e.size * 1.5); // (a fireball where its hull goes, lib/three/explosions: the set pieces' own blast is only its light)
      emit({ type: 'boom', big: e.size > 1.2 });
      state.shake = Math.max(state.shake, felt('blastNear', 0.17));
    } else if (e.type === 'dead') {
      burn(capAt, capBlast * 4); // (the last of it, where its last blast was)
      state.heat += 4;
      deed('capitalKill');
      state.flare = Math.max(state.flare, 2.4);
      if (!reduced) {
        state.shake = Math.max(state.shake, felt('blastNear', 1));
        state.kick = 1;
      }
      emit({ type: 'boom', big: true });
      emit({ type: 'event', id: 'capital', sub: 'dead' });
      capFight = null;
    } else if (e.type === 'leaving') {
      emit({ type: 'event', id: 'leave' }); // (the jump's sound)
      if (e.reason === 'fled') emit({ type: 'event', id: 'capital', sub: 'fled' });
      else if (capFight?.hurt) emit({ type: 'event', id: 'capital', sub: 'gone' });
    } else if (e.type === 'gone') capFight = null;
  };

  // everything that goes on round you while you fly: the hunters, the
  // director and its set pieces, your shields, the wonders you come up on
  const fightStep = { n: 1, each: 0 }; // (the frame's fight, as steps: fightSteps)
  const adventure = (dt, t) => {
    state.clock += dt;
    standing.side(lawAt(state.kind, holderNow)?.id ?? sideOf(state.kind));
    for (const e of standing.tick(dt)) stood(e);
    const live = flying() && !onFoot() && !state.crash && !state.dive && !props.frozen && (!ride.gunner() || ride.solo()) ? state.ship : null; // (a gunner has no ship of their own to be after; alone, the one their pilot flies is: ride/gunnerPilot.js)
    // (held where they are while the menu's up, frozen: given no ship, a pack takes it as the prey gone and breaks off,
    // so a fight would end, and its lock with it, at every look at the menu)
    // (the fight round the ship on the ship's clock: a slow device's frame the wall clock's, in short steps, handling.js's fightSteps)
    fightSteps(dt, state.catchUp, fightStep);
    if (hunters && !props.frozen) for (let i = 0; i < fightStep.n; i++) for (const e of hunters.update(fightStep.each * powers.mods.slow, t, flownFor(powers.shipFor(live)), i === fightStep.n - 1)) onHunters(e); // (drawn on the last)
    // (the other side's capital ships while you fly one, or after launching from your flagship, and what they did: capitalRoam.js)
    if (capitalRoam && !props.frozen) {
      const stepDt = dt * state.catchUp;
      for (const e of capitalRoam.update(stepDt, { flying: Boolean(live) && (outsized() || Boolean(flagship)) && state.view !== 'map', kind: state.kind, ship: live, radius: flownR() })) roamEvent(e);
      roamBolts.update(stepDt);
    }
    powers.frame(dt, live);
    unique.frame(dt);
    if (law) law.step(dt, live, { heat: state.heat });
    else (wanted.side(lawHere()?.id ?? null), wanted.sector(placeNow()));
    if (wingmen) for (let i = 0; i < fightStep.n; i++) helpFrom(fightStep.each, t, live, i === fightStep.n - 1);
    farFights.update(dt, state.fights, camera); // (what the far play has burning: events/playFar.js, in events.update)
    if (npcs) meet(dt * state.catchUp, t, live); // (the named characters on the ship's clock too: a slow frame's wall clock, so nobody lurches against you, handling.js)
    // (the capital ship that may jump in here, its model and hit shapes made ahead: setpieces.js)
    const capitalKind = sideHere()?.capitalShip ?? null;
    if (capitalKind !== state.capitalWarm) pieces.warm((state.capitalWarm = capitalKind));
    let busy = pieces.update(dt, t, camera, live);
    for (const e of pieces.drain()) capitalEvent(e, live);
    for (const e of riftFeed.update(dt, pieces.riftNow, live)) riftAte(e, live);
    // the NX-5: charging, firing on its planet, going up, leaving; and the
    // planets it's removed, back when their minute's up
    if (remover) {
      const e = stepRemover(remover, dt);
      if (e === 'fired') {
        const id = remover.planet;
        removed[id] = state.clock + REMOVER.gone;
        removerView.fire(new THREE.Vector3(...POSITIONS[id]));
        removerView.scar(id, planetOf[id].group, byId(id).size);
        emit({ type: 'event', id: 'removerFired' });
        if (!reduced) {
          state.shake = Math.max(state.shake, felt('blastNear', 0.89));
          state.flare = Math.max(state.flare, 1.6);
        }
      } else if (e === 'left') {
        if (remover.firedAt !== null) removerView.leave();
        remover = null;
      }
    }
    for (const id of Object.keys(removed)) {
      if (state.clock < removed[id]) continue;
      delete removed[id];
      removerView.unscar(id);
    }
    removerView.update(remover, dt, t);
    busy = removerView.busy || busy;
    busy = leviathans.update(dt * state.catchUp, t, camera) || busy;
    if (meteors.count) {
      busy = true;
      for (const e of meteors.update(dt, live)) {
        pops.hit({ point: e.at, normal: popDir.set(0, 1, 0), radius: e.size * 1.6 });
        if (state.clock >= state.safeUntil) hurt(e.damage, null, false, e.at, 'rock'); // (just back: not even the rocks count)
        state.shake = Math.max(state.shake, felt('blastNear', 0.44));
      }
    }
    // the minefield: a mine set off (by you flying close, or a bolt) goes up,
    // and its neighbours with it; what reaches you comes off the shields
    if (mines.count) busy = true;
    for (const e of mines.update(dt, live)) {
      burn(e.at, e.size * 4);
      pops.hit({ point: e.at, normal: popDir.set(0, 1, 0), radius: e.size * 3 }); // (and on a low tier, where a blast is only this)
      if (e.damage > 0 && state.clock >= state.safeUntil) hurt(e.damage, null, false, e.at, 'missile');
      if (e.damage > 0) state.shake = Math.max(state.shake, felt('blastNear', 1 / 3 + e.damage / 54));
    }
    // every event along its way (events/sceneEvents.js: the escort and the eclipse among them)
    if (events.update(dt * state.catchUp, t, live)) busy = true;
    if (live) {
      // shields come back once you've been out of trouble a while
      thingPlay.update(state, dt, state.spaceT);
      // loose cargo drifting, drawn in by the tractor flown slowly (by hand or the autopilot), taken aboard
      const aboard = flying() && !onFoot() && !state.crash && !state.jump;
      cargo.step(dt, { ship: aboard ? state.ship : null, pull: aboard && Math.abs(state.ship.speed ?? 0) <= DRIFT.pullBelow, show: aboard && Boolean(props.market && state.kind) && !docked(), t: state.clock, band: aboard ? thingPlay.band() : null, spaceT: state.spaceT });
      if (cargo.loose() || thingPlay.band()) busy = true;
      // (slower on a worn hull, till it's repaired at a dock: ships/repairs.js)
      // (a dock's repair, which takes the hull's wear off: the systems whole with it)
      const worn = wearNow();
      if (worn < (state.wornWas ?? worn)) {
        struck.repair();
        if (flownHelm && holdsOne(state.kind)) {
          flownHelm.holder.end({ how: 'lost', why: 'repair', t: flownHelm.now });
          flownHelm.holder.begin();
          state.shield = shieldOf(flownHelm.holder);
        }
      }
      state.wornWas = worn;
      struck.mend(dt, state.core?.signature === 'xwing' ? 1.5 : 1); // (the crew bring the systems back, left alone; Artoo quicker)
      if (!holdsOne(state.kind)) {
        if (state.clock - state.hitAt > state.stats.delay && state.shield < 100) state.shield = Math.min(100, state.shield + dt * 12 * state.stats.regen * diff().regen * regenOf(wearNow()) * struck.worn().regen);
        // (the X-wing's R2 patches them under fire: signatures/)
        else if (state.core?.signature === 'xwing' && state.shield > 0 && state.shield < 100) state.shield = Math.min(100, state.shield + dt * r2Patch({ tier: state.tiers.shields ?? 1, since: state.clock - state.hitAt, clock: state.clock }));
      }
      labTick(dt);
      shortTick(dt);
      patrolCheck();
      if (state.shield > 70) state.lowSaid = false;
      state.heat = Math.max(0, state.heat - dt / 45);
      // what's round the ship and whose space it is, and the director (none with reduced motion): events/sceneEvents.js
      events.step(dt, live);
      state.hurtNow = 0;
      // the drive comes back once they're off you (or have had their go)
      if (hunters && state.interdicted && (!hunters.active || state.clock - state.interdictAt > INTERDICT)) state.interdicted = false;
      for (const l of [...play.later]) {
        if (state.clock < l.at) continue;
        play.later.splice(play.later.indexOf(l), 1);
        l.run();
      }
      // out into deep space (not while the first minute's line is up, nor at the arrival over the home system), and coming up on its wonders
      if (!state.deepSaid && !first.deepHeld(live) && openness(live.x, live.y, live.z) > 0.6) {
        state.deepSaid = true;
        emit({ type: 'event', id: 'deep' });
      }
      for (const w of WONDERS) {
        if (state.saw.has(w.id) || apart(live.x, live.y, live.z, w.at[0], w.at[1], w.at[2]) > reachOf(w) * 1.6 + 250) continue;
        state.saw.add(w.id);
        emit({ type: 'wonder', id: w.id });
      }
      // the phone in the Vault: at it, the prompt says so (and G or E asks for
      // its password); flown right up to the skin, it asks by itself, once
      const toPhone = apart(live.x, live.y, live.z, PHONE.at[0], PHONE.at[1], PHONE.at[2]);
      const nearPhone = toPhone < PHONE.reach * (state.phoneNear ? 1.3 : 1);
      if (nearPhone !== state.phoneNear) {
        state.phoneNear = nearPhone;
        emit({ type: 'phone', what: nearPhone ? 'near' : 'far' });
      }
      if (toPhone < PHONE.touch && !state.phoneIn && !state.auto && !state.jump) {
        state.phoneIn = true;
        // (brought to rest as it asks: the Vault's skin is solid, and a ship left coasting under the dialog met it at a crash's speed)
        state.ship = { ...state.ship, speed: 0, vy: 0, lift: 0, rate: 0, tipRate: 0, rollRate: 0 };
        emit({ type: 'phone', what: 'open' });
      } else if (toPhone > PHONE.reach * 0.6) state.phoneIn = false;
      // down in the Death Star's trench a moment: the trench run (with Luke
      // or Han, Vader comes down it after you), now and then
      const ds = TRENCHED.find((o) => Math.abs(live.y - o.at[1]) < o.band.half && apart(live.x, live.y, live.z, o.at[0], o.at[1], o.at[2]) < o.r - 0.4);
      state.trench = ds ? state.trench + dt : 0;
      if (state.trench > 1.2 && state.clock - state.trenchAt > 120) {
        state.trenchAt = state.clock;
        emit({ type: 'event', id: 'trench' });
        if (hunters && sideFor(state.kind)?.id === 'starwars' && !hunters.active) hunters.pack('empire', live, { size: 3, ace: true });
      }
    } else {
      play.later.length = 0;
      state.interdicted = false;
    }
    if (state.hurt > 0) {
      state.hurt = Math.max(0, state.hurt - dt * 2.2);
      busy = true;
    }
    film.hold(fightState() === 'critical' ? criticalVignette() : 0), post.vignette(film.step(dt).vignette); // (a hit's answer is the lens's, no red: lib/feel/film.js)
    // the HUD scrambled a while (a flare's shockwave through the ship)
    if (state.static > 0) {
      state.static = Math.max(0, state.static - dt);
      busy = true;
    }
    fillCluster();
    fillRadar();
    if (live && (state.kind === 'destroyer' || flagship) && wall() - tacticalTickAt > 0.5) {
      tacticalTickAt = wall();
      const escortActive = wingmen?.ships ? wingmen.ships.filter((w) => w.alive).length : 0;
      const wingOrder = wingmen?.tactic?.kind ?? null;
      const lock = state.lockTarget;
      const lockName = lock?.name ?? null;
      const lockSub = Boolean(lock?.subsystem);
      const hasSubtargets = Boolean(roamTargetRows().some((r) => r.subsystem) || pieces?.destroyerHere);
      const hostiles = (hunters?.targets?.length ?? 0) + (capitalRoam?.count ?? 0);
      const coolSec = Math.max(0, Math.ceil(6 - (state.clock - lastEscortAt)));
      const sig = `fly|${hostiles}|${escortActive}|${coolSec}|${wingOrder ?? ''}|${lockName ?? ''}|${lockSub ? 1 : 0}|${hasSubtargets ? 1 : 0}`;
      if (sig !== tacticalSigWas) {
        tacticalSigWas = sig;
        emit({ type: 'tactical', tactical: outsideTactical(), escortActive, escortLastAt: lastEscortAt, now: state.clock, wingOrder, lockName, lockSub, hasSubtargets });
      }
    }
    powers.place(props.powers?.current ?? null, flying() && !onFoot() && !state.crash && !state.dive && !state.jump && !props.frozen && state.view !== 'map');
    aidPlay.place(props.aids?.current ?? null); // (the touch chips, an aid aboard in a fight: aidPlay.js)
    fillWanted();
    return busy || Boolean(hunters?.count) || play.later.length > 0;
  };

  // the camera during a crash: back and up from the impact, so you see the
  // ship go in and the shockwave run out over the planet
  const crashPose = () => {
    const c = state.crash;
    if (c.swallow) {
      // well off and nearly level with the disk (maw.js), the whole of the
      // hole in view while the ship goes down it; then in after it: its
      // shadow grows steadily over the screen (as one over the distance)
      // till it's all of it, and on in through it
      const w = c.well;
      const [wx, wz] = rotate(w.at[0], w.at[2]);
      return { target: [wx, w.at[1], wz], dist: fallWatch(w, c.age), pitch: Math.asin(clamp(c.fall.view[1], -0.95, 0.95)) };
    }
    const [wx, wz] = rotate(c.point.x, c.point.z);
    return { target: [wx, c.point.y, wz], dist: c.radius * 1.4 + 2.6, pitch: 0.42 };
  };
  // the camera on an impact: over the spot it hit, well up off the surface and leaning toward where it
  // watched from, so the crater and the shockwave run out across the face toward it, not edge-on at
  // the limb; drifting slowly round the spot as it plays, and going on round with the body
  const crashUp = new THREE.Vector3();
  const crashAt = new THREE.Vector3();
  const crashEye = new THREE.Vector3();
  const crashView = () => {
    const c = state.crash;
    const at = crashAt.copy(crashMoved(c)).add(c.point);
    // (out of the surface at the spot as it is now: the body turns under it)
    const n = c.surface ? crashEye.copy(at).sub(map.worldToLocal(c.surface.getWorldPosition(crashUp))).normalize() : crashEye.copy(c.normal);
    // (up off the ground at about 45° toward where it watched from, so the smoke is seen standing up off it)
    const out = crashUp.copy(n).multiplyScalar(0.9);
    if (c.seen) out.add(c.seen);
    out.normalize().applyAxisAngle(n, (reduced ? 0 : 0.07) * c.age);
    // (in close enough that the column of smoke stands up into the frame, and on a giant the fire and the
    // cloud it throws up fill it, the wave running off its edges)
    const dist = Math.min(c.radius * 1.1 + 2, 4.5 + c.radius * 0.12);
    crashEye.copy(at).addScaledVector(out, dist);
    const quat = new THREE.Quaternion().setFromRotationMatrix(lookM.lookAt(crashEye, at, Math.abs(out.y) > 0.97 ? Z_AXIS : Y_AXIS));
    return { target: at.clone(), quat, dist };
  };
  // how far the spot a crash went into has gone on since it began, the body going round and turning
  // (none for what stands still)
  const crashShift = new THREE.Vector3();
  const crashMoved = (c) => {
    if (!c.spot || !c.surface) return crashShift.set(0, 0, 0);
    return map.worldToLocal(c.surface.localToWorld(crashShift.copy(c.spot))).sub(c.point);
  };
  // the fall into the black hole (maw.js): round and down its disk, faster
  // and faster, nose first and drawn out thin (spaghetti, as Rick says),
  // rolling as it goes; then held at the edge of the shadow, shrinking as
  // its light fades, and gone. No impact and nothing thrown out: nothing
  // comes back out of it. The camera pulls back to watch (crashPose)
  const NOSE = new THREE.Vector3(0, 0, -1);
  const along = new THREE.Vector3();
  const swallowing = (dt) => {
    const c = state.crash;
    const m = state.model;
    const s = fallAt(c.fall, reduced ? MAW.horizon : c.age);
    c.fell = s;
    // the camera comes round to where it watches from. The map turns about
    // its middle, far off, so where the camera's flying from turns with it
    // (or the view would swing off into empty space)
    const turn = state.view !== 'map' ? wrap(c.yaw - state.yaw) * clamp01(dt * 1.6) : 0;
    if (Math.abs(turn) > 1e-6) {
      state.yaw += turn;
      const f = state.flight;
      if (f) {
        const [x, y, z] = f.from.target;
        const [cs, sn] = [Math.cos(turn), Math.sin(turn)];
        f.from = { ...f.from, target: [x * cs + z * sn, y, -x * sn + z * cs] };
      }
    }
    if (!s.gone) {
      m.group.position.set(...s.at);
      m.group.quaternion.setFromUnitVectors(NOSE, along.set(...s.dir));
      m.pivot.rotation.z += dt * (1.2 + s.stretch * 9);
      const fade = s.held ? s.glow : 1;
      const thin = (1 - s.stretch * 0.85) * fade;
      m.group.scale.set(thin, thin, (1 + s.stretch * 8) * fade);
    } else if (!c.impact) {
      c.impact = true;
      m.group.visible = false;
      m.group.scale.setScalar(1);
      m.group.quaternion.identity();
      m.pivot.rotation.set(0, 0, 0);
    }
  };
  const crashing = (dt) => {
    const c = state.crash;
    c.age += dt;
    const age = c.age;
    const m = state.model;
    const T = c.swallow ? FALL : c.kind === 'giant' ? DIVE : CRASH;
    exhaust.set(0, 0, 0);
    m.setThrottle(0);
    state.model?.drive(dt, {});
    if (c.swallow) swallowing(dt);
    else if (age < T.impact) {
      // on into it, tumbling, a little way under the surface (into a giant,
      // down into the clouds)
      const k = age / T.impact;
      const depth = k * k * (c.kind === 'giant' ? SHIP.radius + 2.5 : SHIP.radius + 0.25);
      // (from where it was drawn onto where it hit, quickly at first, as it was going)
      m.group.position.lerpVectors(c.drawn ?? c.from, c.from, 1 - (1 - k) * (1 - k)).addScaledVector(c.into, depth).add(crashMoved(c)); // (shot down: where it is)
      m.group.position.x += c.fwd[0] * k * 0.1;
      m.group.position.z += c.fwd[1] * k * 0.1;
      m.pivot.rotation.x += dt * c.spin[0];
      m.pivot.rotation.z += dt * c.spin[1];
    } else if (!c.impact) {
      c.impact = true;
      m.group.visible = false;
      const hitAt = crashMoved(c).clone().add(c.point);
      crashFx.hit({ point: hitAt, normal: c.normal, body: c.surface ?? null, radius: c.radius, sun: c.sun, colour: c.colour, gas: c.kind === 'giant', flavour: c.ship ? null : c.flavour });
      // (and your ship goes up as theirs do, into the shockwave)
      if (!c.sun) burn(hitAt, LENGTH * 2);
      state.shake = reduced ? 0 : c.kind === 'giant' ? 1.4 : 1;
      // (the bloom's kick: the sun's a white-out, as it should be; a crash's a flash over its own fire, not over the whole screen)
      state.flare = reduced ? 1 : c.sun ? 2.6 : 1.4;
      feel.hitstop(HITSTOP.crash);
      if (!c.shot) emit({ type: 'crash', id: c.id, kind: c.kind ?? undefined, speed: c.speed, loud: crashLoud(c.speed) }); // (shot down said so as it began)
    }
    if (age >= (c.swallow && reduced ? 0.3 : T.through) && !c.asked && !c.sun && !c.shot && !c.well?.far && (isPlace(c.id) || c.world || c.swallow)) {
      // the shockwave running out over the surface (or the ship gone into
      // the black hole): the page takes it from here, if it's going on into
      // the place's page (a wonder with a world of its own, the Citadel,
      // takes you into that), or on through to what's beyond the hole
      c.asked = true;
      c.through = Boolean(props.onCrash?.(c.world ?? c.id, c.page, c.speed));
    }
    if (c.through) return true; // the camera holds on the crater till the page goes
    if (age >= T.back && !c.back) {
      // back again: parked off the planet on the side it hit (well clear of the sun)
      c.back = true;
      let at;
      if (c.shot) {
        // shot down: back at the nearest place, shields up again
        const near = ORDER.reduce((a, b) => (Math.hypot(...POSITIONS[a].map((v, i) => v - c.from.getComponent(i))) <= Math.hypot(...POSITIONS[b].map((v, i) => v - c.from.getComponent(i))) ? a : b));
        at = parkAt(near, [c.from.x, c.from.z]);
        arms().reload();
      } else if (c.sun || !isPlace(c.id)) {
        // the sun (or a star), or a wonder out in deep space: back out the way it went in, facing away
        // (a generated body: its own, where it's gone on to round its star since the hit, landing.ball, and out past its air)
        const solid = c.ship ? { at: c.centre, r: c.radius } : (SOLIDS.find((o) => o.id === c.id) ?? (c.gen ? landing.ball(c.id) : null) ?? c.solid ?? { at: SUN.at, r: SUN.r });
        const out = c.from.clone().sub(new THREE.Vector3(...solid.at));
        if (c.id === 'sun') out.y = 0;
        out.normalize();
        const edge = c.sun ? hotEdge(solid.r) : solid.r; // (a star's out past its heat: starHeat.js)
        const r = c.gen ? Math.max(edge + 12, airTop(solid) + ENTRY.clear) : edge + 12;
        at = { x: solid.at[0] + out.x * r, y: c.id === 'sun' ? SHIP.height : solid.at[1] + out.y * r, z: solid.at[2] + out.z * r, heading: headingTo(out.x, out.z) };
      } else at = parkAt(c.id, [c.from.x, c.from.z]);
      state.ship = { ...state.ship, x: at.x, y: at.y, z: at.z, heading: at.heading, speed: 0, vy: 0, lift: 0, pitch: 0, bank: 0, rate: 0, tipRate: 0, rollRate: 0, lean: 0, edge: false };
      // (put beside the body where it is now, so carried with it from now: from the hit, the first frame
      // flown after carried it on by the whole crash's worth of the body's going round at once)
      state.carryT = state.spaceT;
      snapCameraToShip(state.ship);
      if (c.swallow) {
        // (the page didn't take it on through: back out past the Maw's reach. Out in the generated universe a black
        // hole throws it out of the nearest other one, past that one's reach on the side it fell in from; or, with
        // no other found in time, back out of its own)
        const w = c.exit?.well ?? c.well;
        const out = new THREE.Vector3(c.from.x - c.well.at[0], 0, c.from.z - c.well.at[2]);
        if (out.lengthSq() < 1e-6) out.set(1, 0, 0);
        out.normalize();
        at = { x: w.at[0] + out.x * (w.reach + 10), y: w.at[1], z: w.at[2] + out.z * (w.reach + 10), heading: headingTo(out.x, out.z) };
        Object.assign(state.ship, at);
        snapCameraToShip(state.ship);
        if (c.well.far) state.note = { text: c.exit ? THINGS.farSide(c.exit.name, c.exit.sectors) : THINGS.spatOut, until: wall() + 6, keep: true };
        infall?.clear();
        state.view = state.seat;
        m.group.scale.setScalar(1);
        m.group.quaternion.identity();
      }
      state.shield = 100;
      struck.repair(); // (a new ship: its systems whole)
      if (flownHelm && holdsOne(state.kind)) {
        flownHelm.holder.end({ how: 'lost', why: 'sections', t: flownHelm.now });
        flownHelm.holder.begin();
      }
      state.lowSaid = false;
      m.group.visible = true;
      m.pivot.rotation.set(0, 0, 0);
      crashFx.arrive({ point: new THREE.Vector3(at.x, state.ship.y, at.z), kind: state.kind, heading: at.heading });
      emit({ type: 'respawn' });
      const pod = props.market?.pod();
      if (pod?.crew === state.kind) state.note = { text: SIGNS.podLeft(podSpace(pod, podHere()) ? null : (pod.spaceName ?? (pod.space ? 'a pocket universe' : 'the universe')), keyCap()), until: wall() + 6, keep: true }; // (kept over a sector's word as the ship comes back: scene's onSector)
      retarget(CRASH_CAM.back, gently);
    }
    if (c.back) {
      // coming out of the portal, or out of hyperspace (long, then snapping to size), carried with a
      // moving body it's put beside, as the flight carries it (fly)
      const k = clamp01((age - T.back) / (T.done - T.back));
      if (!state.held) (state.ship = places.carry(state.ship, state.carryT ?? state.spaceT, state.spaceT)), (state.carryT = state.spaceT);
      const s = state.ship;
      m.group.position.set(s.x, s.y, s.z);
      m.group.rotation.set(s.pitch || 0, s.heading, -(s.bank || 0), 'YXZ');
      const grow = 1 - (1 - k) ** 3;
      m.group.scale.set(grow, grow, state.kind === 'cruiser' ? grow : grow * (1 + (1 - k) * 5));
    }
    if (age >= T.done) {
      state.crash = null;
      state.safeUntil = state.clock + SAFE;
      m.group.scale.setScalar(1);
      m.group.visible = true;
      state.lastInput = performance.now();
    }
    return true;
  };

  // what an open rift took (riftFeed.js): a flare across its mouth, and for
  // one torn apart at its lip a fireball there (its pieces are the meteors')
  const riftAte = (e, live) => {
    pieces.riftGulp(e.type === 'torn' ? 1 : Math.min(1, 0.3 + e.size * 0.4));
    if (e.type !== 'torn') return;
    const at = new THREE.Vector3(...e.at);
    burn(at, e.size * (e.what === 'moon' ? 3 : 2.2));
    pops.hit({ point: at, normal: popDir.set(0, 1, 0), radius: e.size * 2 });
    emit({ type: 'boom', big: e.size > 1 });
    state.flare = Math.max(state.flare, 1.3);
    if (live && Math.hypot(live.x - e.at[0], live.y - e.at[1], live.z - e.at[2]) < 90) state.shake = Math.max(state.shake, felt('blastNear', 0.28));
  };

  // into the rift: out of it somewhere else on the map (as a jump comes
  // out: parked there, the hunters left behind, a flash where it comes out)
  const riftThrough = () => {
    const s = state.ship;
    const ours = events.riftExit(s); // (out past the core: a generated system round you, parked as lane 3 parks it)
    const exit = ours ? ours.exit : riftExit(state.at, Math.random, mapSectorOf(s.x, s.y, s.z), state.saw); // (out in the sector it opened in, somewhere you haven't been)
    const park = ours ? ours.park : parkFor(exit, [s.x, s.z]);
    pieces.closeRift();
    riftFrom = null;
    if (!park) return;
    dropAuto();
    arriveAt(park);
    hunters?.clear();
    meteors.clear();
    mines.clear();
    events.clear();
    wingmen?.clear();
    skirmishes?.clear();
    npcs?.clear();
    state.interdicted = false;
    state.safeUntil = state.clock + SAFE;
    state.flare = Math.max(state.flare, 2.4);
    crashFx.arrive({ point: new THREE.Vector3(park.x, park.y, park.z), kind: state.kind, heading: park.heading });
    // (out at a wonder, nothing's picked: the panel goes back to the map's; at a place, arriving picks it)
    if (!isPlace(exit) && state.sel) {
      state.sel = null;
      props.onPick?.(null);
    }
    if (exit) emit({ type: 'event', id: 'rifted' }); // (a wormhole's throw has no exit: its own lines were said as it threw you, and it's no rift's achievement)
    if (exit) emit({ type: 'rifted', id: exit });
  };

  // into a portal (portals.js): out by its far end, in the other sector,
  // going on the way it went in at half the speed, a green flash where it
  // comes out, the hunters and the traffic left behind. A trip to the portal
  // is done there (the page takes a trip on through it on from here); a
  // trip anywhere else that went through it is dropped. Into the Curve Rift
  // (or the gun's portal from home) the ship isn't put anywhere: it's held at
  // the way in, and the page goes to the Curve ('curve')
  // The way home from a pocket of space, for the HUD's mark and U (nav.js's wayHome: in the Curve, its portal home); none on foot
  const wayHome = () => (onFoot() ? null : wayHomeOf(state.ship));
  const portalThrough = (id, out = curveHold(state.ship, id) ?? transit(state.ship, id)) => {
    if (!out) return;
    portalShot.drop(); // (out the far side: the chase view's back, under the jump's flash)
    const then = state.then;
    stopHops();
    state.then = null;
    state.arrived = state.pending = null;
    if (state.auto) {
      const going = state.auto.id;
      state.auto = null;
      if (!(then && going === id)) emit({ type: 'arrived', id: going, done: going === id });
    }
    exhaust.clear();
    state.ship = out.ship;
    if (out.curve) {
      // onto the Curve, its own universe: the ship held at the way in, and the
      // page goes there at the crossing's peak (pages/Universe.jsx; curve/wayIn.js:
      // `then`, where a trip through it goes on to, else the gun's world, else the Citadel)
      const at = then?.id ?? out.world;
      emit({ type: 'curve', through: id, ...(at ? { then: at } : {}) });
      return;
    }
    hunters?.clear();
    meteors.clear();
    wingmen?.clear();
    skirmishes?.clear();
    npcs?.clear();
    events.clear();
    traffic?.clear();
    traffic?.setCrew(crewAt(state.kind, out.sector)); // (the sector's own traffic: sides.js)
    stockUp();
    state.interdicted = false;
    state.safeUntil = state.clock + SAFE;
    state.flare = Math.max(state.flare, 2.4);
    snapCameraToShip(state.ship);
    crashFx.arrive({ point: new THREE.Vector3(out.ship.x, out.ship.y, out.ship.z), kind: 'cruiser', heading: out.ship.heading }); // (a portal, whatever the ship)
    state.note = { text: `Through the portal: ${SECTORS[out.sector].name}`, until: wall() + 3.5 };
    emit({ type: 'sector', id: out.sector, through: id, ...(then ? { then: then.id } : {}) }); // (`then`: where a trip through it goes on to, for the Curve's way in, curve/wayIn.js)
    // (on to where the trip was going: the jump's charging now, so at super speed)
    if (then && !travel(then.id, then.drive === 'hyper' ? 'super' : then.drive) && pilotId(then.id)) pilotGone(then.id, then.name); // (a pilot gone while it went through)
  };

  // into a Rick portal (the gun's, or a sector's): the page plays his portal
  // jump over the map from where the goo fills the view (gunPortal.js's
  // CROSS), and the ship's out the other side under its flash, when the page
  // says (crossNow) or CROSS.most seconds on if it never does (CROSS.held
  // once the page says its overlay has the jump: crossHold; still loading or
  // slow to start, it always says in the end). Till then it flies on into
  // the goo, and nothing else takes it through anything
  // The Curve Rift's own crossing is a ride: the page's 3D jump in the
  // show's green, the ship through it with it (`ride`, jumps/styles.js), however it's gone into;
  // and told the page only once the camera has dived in after the ship, the map's own portal
  // filling the view (portalShotScene.js's dive: the owner, “just use the map one”; RIFT_DIVE.most
  // seconds at most, the frames slow), so the page's crossing opens inside it; CROSS.most counted
  // from then
  let crossing = null; // { go, id, until, tellBy, told }
  const cross = (go, id = null) => {
    if (crossing) return;
    const dive = id === 'rmportal' && !reduced;
    crossing = { go, id, until: Infinity, tellBy: wall() + (dive ? RIFT_DIVE.most : 0), told: false };
    // (the shot holds where it is from here, however the ship went in: flown into the Rift's drawn goo
    // before its pull had it through, the pulls let go for the crossing and the shot swung back to the
    // chase view under the overlay's opening mouth, the map's portal sliding out from under it)
    if (id) portalShot.through(id, dive ? { lip: sectorPortals.lip(id) } : {});
    if (!dive) tellCrossing();
  };
  const tellCrossing = () => {
    if (!crossing || crossing.told) return;
    crossing.told = true;
    crossing.until = wall() + CROSS.most; // (Infinity till now: nothing takes it through before the page is told)
    emit({ type: 'crossing', from: CROSS.from, ...(crossing.id === 'rmportal' ? { ride: 'rift' } : {}) });
  };
  const crossHold = () => {
    if (crossing) crossing.until = Math.max(crossing.until, wall() + CROSS.held);
  };
  const crossNow = () => {
    const c = crossing;
    crossing = null;
    gunTake = null;
    // (shot down, landed or gone off to the map since: nothing to take through)
    if (c && state.ship && flying() && !onFoot() && !state.crash) c.go();
  };

  // E at a planet with air to fly into, flying: in under the ship's own physics (landing/approach.js), slowly
  // into its air at a speed a landing allows, where the dive takes it on into the world as a ship flown in by
  // hand is taken, or, going faster than that, the engines flat out with the planet's pull into the ground,
  // the crash, and on into its page from there. False where it can't (the page's way in takes it: a station,
  // the gate, less motion, the whole map's view, a planet the NX-5 removed)
  const goIn = (id) => {
    const p = LANDABLE.find((o) => o.id === id);
    if (!p || reduced || !flying() || onFoot() || state.crash || state.dive || state.jump || state.held || crossing || gunTake || props.frozen || state.view === 'map') return false;
    if (!landingOpen(removed, id, state.clock)) return false;
    const run = approachOf(state.ship, p);
    if (!run) return false;
    heard();
    dropAuto();
    handsOff();
    approach = run;
    ctx.invalidate();
    return true;
  };

  // Rick's portal gun (P, or the HUD's Portal button): in any ship, flying
  // (Rick's cruiser, or whoever's got hold of one: crews.js has how), a
  // portal splats open ahead on the way it's going (gunPortal.js), on Rick's
  // dimension from anywhere at home, on home from there. False if it can't
  // be fired now (on foot, mid-jump, too soon)
  const portalGun = () => {
    if (!state.kind || !flying() || onFoot() || state.crash || state.jump || state.held || crossing || gunTake || state.view === 'map') return false;
    if (state.clock - gunAt < GUN.cool || !gunPortal.fire(state.ship)) return false;
    gunAt = state.clock;
    heard();
    const home = sectorOf(state.ship.x, state.ship.y, state.ship.z) !== 'rickmorty';
    emit({ type: 'event', id: 'portalgun', sub: home ? 'out' : 'home' });
    ctx.invalidate();
    return true;
  };
  // through it: out by the far end of the sector portal it's the other end
  // of, facing what's worth seeing there (the Citadel, or the C-137 planet)
  const gunThrough = () => {
    const { via, out } = gunTransit(state.ship);
    gunPortal.shut();
    if (!out) return;
    portalThrough(via, out);
    if (out.label) state.note = { text: `Through the portal: ${out.label}, in Rick’s dimension`, until: wall() + 4 };
    emit({ type: 'event', id: 'gunThrough', sub: out.curve ? 'rickmorty' : out.sector }); // (the crew's lines for it, by where it goes: crews.js)
  };

  // what the page is told of a hyperspace jump: how long its tunnel holds
  // for how far it goes (lib/flight/jump.js's lengthOf), and how hard a hole had it, strained (jumps/strain.js)
  const jumpSaid = (j) => {
    const s = state.ship;
    const far = Math.hypot(j.park.x - s.x, (j.park.y ?? 0) - s.y, j.park.z - s.z);
    return { type: 'jump', id: j.id, kind: state.kind, seconds: lengthOf(far), strain: j.strained ? j.k : 0 };
  };

  // the overlay's way out begun: the ship out of it now (jumpRun.js's drop), not on a guess at its clock
  const triggerArrive = () => {
    if (!pendingArriveFx || !state.ship) return;
    const fx = pendingArriveFx;
    pendingArriveFx = null;
    const hull = state.build ? null : hullFlight(state.kind);
    const cruise = hull?.cruise ?? SHIP.cruise;
    const boost = hull?.boost ?? SHIP.boost;
    const localBoost = state.flySpace?.boostAt?.(state.ship.x, state.ship.y, state.ship.z, boost) ?? boost;
    const speed = Math.min(cruise * 1.8, localBoost);
    state.ship = { ...state.ship, speed, vy: noseOf(state.ship)[1] * speed };
    arriveCoast = { t: 0, dur: 0.65, speed };
    fx.point.set(state.ship.x, state.ship.y, state.ship.z);
    crashFx.arrive(fx);
  };
  const comeOut = () => {
    if (state.jump !== null) return;
    jumpRun.dropNow();
    triggerArrive();
  };

  const finishJump = (j) => {
    if (disposed || state.jump !== j) return;
    jumpDoor.clear();
    state.jump = null;
    const park = events.outOfJump(j, outOfJump(j)); // (behind a pilot as they are now, at a place where it is now; a waylaid jump short of it, events/playFights.js)
    arriveAt(park);
    // Make the destination sky behind the jump, then let the tunnel clear.
    mapSky.jumpTo([park.x, park.y, park.z], { done: () => (jumpRun.dropAfter(clearAfter(0, HOLD_AT)), emit({ type: 'sky' })) }); // (the tunnel's held for it: the drop waits on)
    hunters?.clear();
    meteors.clear();
    mines.clear();
    events.clear({ jumped: true }); // (a hail held over the hops kept: sceneEvents.js's HOPS_HOLD)
    wingmen?.clear();
    skirmishes?.clear();
    npcs?.clear();
    state.interdicted = false;
    state.safeUntil = state.clock + SAFE;
    pendingArriveFx = !j.flight && j.clears ? { point: new THREE.Vector3(park.x, park.y, park.z), kind: state.kind, heading: park.heading, size: jumpSize(state.tiers.hyperdrive ?? 1) } : null;
    // (out drawn long as the tunnel opens, snapping to size; out of a crew's door, coasting onto its park: jumpRun.js)
    if (j.clears) jumpRun.dropIn(j.clears - wall(), { glide: Boolean(j.flight), first: state.cabK >= 0.5, length: (state.model?.size ?? 1) * LENGTH });
    else jumpRun.clear();
    emit(events.afterJump(j, park)); // (the jump's, or a waylay's: the pirates in after the clears, and the trip cut short)
    ctx.invalidate();
  };

  let capitalOffer = null; // the offer seen on the HUD
  let capitalNear = null; // this frame’s, from the same bodies the ship holds off
  const canChoose = () => outsized() && dressed?.mounted && flying() && !onFoot() && !state.held && !state.crash && !state.dive && !state.jump && !state.auto && !approach && !gunTake && !crossing && !props.frozen && !props.charting && !dock.phase && !ride.gunner() && state.view !== 'map';
  const landCapital = (id, mode) => {
    if (!capitalOffer || id !== capitalOffer.id || !canChoose() || !landing.capital(id, mode)) return false;
    heard();
    handsOff();
    ctx.invalidate();
    return true;
  };

  const flagFrom = new THREE.Vector3();
  const flagTo = new THREE.Vector3();
  const fly = (dt, t) => {
    if (walkWanted && falconWalk.ready(state.kind)) {
      // (V asked to go inside before the inside was built: in now)
      walkWanted = false;
      walkIn(pendingWalkSpot);
    }
    if (flagship && state.kind !== 'destroyer') {
      flagship = flagshipPatrolStep(flagship, dt);
      flagshipMesh.update(flagship, t);
      flagshipFireCooldown -= dt;
      if (flagshipFireCooldown <= 0 && !props.frozen && isTieLaunchCraft(state.kind)) {
        let best = null;
        let bestD = 140;
        let bestIsRoam = false;
        for (const h of hunters?.targets ?? []) {
          if (h.prey) continue;
          const d = apart(flagship.x, flagship.y ?? 0, flagship.z, h.at.x, h.at.y, h.at.z);
          if (d < bestD) { best = h; bestD = d; bestIsRoam = false; }
        }
        for (const c of roamTargetRows({ hullsOnly: true })) {
          const d = apart(flagship.x, flagship.y ?? 0, flagship.z, c.at.x, c.at.y, c.at.z);
          if (d < bestD) { best = c; bestD = d; bestIsRoam = true; }
        }
        if (best) {
          flagshipFireCooldown = 1.8;
          const m = selectDestroyerMuzzles(flagship, best.at, 'primary', flagshipShot++)[0];
          if (m) {
            flagFrom.set(m.at.x, m.at.y, m.at.z);
            flagTo.set(best.at.x, best.at.y, best.at.z);
            powerFlashes.at(flagFrom, { size: 1.4, color: [0.55, 4.5, 0.9], life: 0.2, bright: 1.35 });
            const targetRef = best;
            const isRoam = bestIsRoam;
            const origin = { x: flagFrom.x, y: flagFrom.y, z: flagFrom.z };
            powerBolts.fire(flagFrom, flagTo, {
              color: [0.24, 1.0, 0.35],
              speed: 145,
              width: 0.28,
              length: 9.5,
              onHit: () => {
                if (isRoam) extraStrike(targetRef, origin, 3.2);
                else {
                  const got = hunters?.damage(targetRef.id, 3.2);
                  if (got?.down) {
                    pops.hit({ point: got.at, normal: popDir.set(0, 1, 0), radius: got.size * 1.8 });
                    burn(got.at, got.size);
                  } else if (got) shipSpark(got.at, popDir.set(0, 1, 0), got.size);
                }
              },
            });
          }
        }
      }
      const dockInfo = canDockFlagship(state.ship, flagship, state.kind);
      const distMoved = Math.abs(dockInfo.distance - flagshipDistWas) >= 8;
      if (dockInfo.near !== flagshipNearWas || (distMoved && wall() - flagshipHudAt > 1.0)) {
        flagshipNearWas = dockInfo.near;
        flagshipDistWas = dockInfo.distance;
        flagshipHudAt = wall();
        emit({ type: 'flagship', active: true, near: dockInfo.near, distance: dockInfo.distance });
      }
    }
    if (crossing && !crossing.told && (portalShot.dived || wall() >= crossing.tellBy)) tellCrossing(); // (dived in, or long enough)
    if (crossing && wall() >= crossing.until) crossNow();
    if (state.crash) return (gunTake = null), dock.abort(), crashing(dt);
    if (gunTake && state.jump) gunTake = null; // (a jump asked for while it drew the ship in has it)
    // (a station's dock flying the ship in through its mouth, or out of it: dockRun.js; it owns the motion as the portal's pull does)
    const docking = Boolean(dock.owns()) || emergeShot.on; // (and the way out of a great portal, emergeOutScene.js: flown out as the dock's launch is)
    if (approach && (state.jump || state.auto)) approach = null; // (and of E's run in, a jump or a trip asked for since)
    if (first.portalDue(state)) gunThrough(); // (out of the cockpit through Rick's portal: in his dimension, once it flies)
    let input;
    // coming round onto the jump (aim.js's jumpPhase): pointing true (or
    // long enough), it spools up and the page plays the jump
    if (state.jump?.phase === 'align') {
      const j = state.jump;
      j.age += dt;
      const well = j.strained ? 0 : (pulls.maw?.k ?? 0);
      if (jumpPhase(j, { aligned: aligned(state.ship, j.dir), age: j.age, input: false }) === 'spool' && strainFor(well) > 0) {
        // in a black hole's grip, the drive strains against it first, its pull still on you (escape.js)
        Object.assign(j, { phase: 'strain', strained: true, k: well, age: 0 });
        state.note = { text: SIGNS.strain, until: wall() + strainFor(well) };
      } else if (j.phase === 'align' && jumpPhase(j, { aligned: aligned(state.ship, j.dir), age: j.age, input: false }) === 'spool') {
        if (j.strained && !reduced) (state.flare = Math.max(state.flare, 2.8)), (state.kick = 1); // (torn out of it)
        state.blend = null;
        j.phase = 'spool';
        state.hyperAt = wall();
        j.flight = jumpDoor.fire(state.kind, state.ship, solidsNow);
        if (j.flight) {
          j.age = 0;
          emit({ type: 'jumpShot', kind: state.kind });
        } else if (reduced) {
          j.at = wall() + HYPER.flash;
          emit(jumpSaid(j));
        } else {
          // the launch, from the seat you're in, shorter the faster it's
          // going already (lib/flight/jump.js); the page's jump joins at
          // its flash once it's played, below
          const hull = state.build ? null : hullFlight(state.kind);
          j.phase = 'launch';
          jumpRun.start(state.ship, j.dir, {
            length: (state.model?.size ?? 1) * LENGTH,
            pace: paceOf({ speed: state.ship.speed, cruise: hull?.cruise ?? SHIP.cruise, boost: hull?.boost ?? SHIP.boost, top: (state.flySpace.pulse ?? SHIP.pulse) * OVERDRIVE }),
            first: state.cabK >= 0.5,
          });
        }
      }
    }
    if (state.jump?.phase === 'strain' && (state.jump.age += dt) >= strainFor(state.jump.k)) state.jump.phase = 'align';
    if (state.jump?.phase === 'launch' && jumpRun.done) {
      // gone up the line: the page's jump joins a breath before its flash,
      // and the ship's out at the far end under it (or a moment on, if the page never says)
      const j = state.jump;
      const said = jumpSaid(j);
      j.phase = 'spool';
      j.at = wall() + HYPER.flash;
      j.clears = wall() + clearAfter(said.seconds, JOIN) + OUT_LATE; // (when the page's tunnel opens on the far end: the ship drops out then, as it says)
      emit({ ...said, from: JOIN, onPeak: () => finishJump(j), onExit: comeOut });
    }
    const j = state.jump;
    if (j?.flight) {
      j.age = jumpDoor.age;
      const from = CREW_JUMP.from(j.age);
      if (from !== null && j.at === Infinity) {
        // Fly into the opening as the overlay takes over. Change the scene
        // only when its flash covers the destination.
        // (the ship comes out of the far mouth as the overlay says it opens,
        // or a moment after it should have, if it never does)
        const said = jumpSaid(j);
        j.at = wall() + CREW_JUMP.wait;
        if (!reduced) j.clears = wall() + clearAfter(said.seconds, from) + OUT_LATE;
        emit({ ...said, from, onPeak: () => finishJump(j), onExit: comeOut });
      }
    }
    if (j?.phase === 'spool' && wall() >= j.at) finishJump(j);
    if (!state.jump && pieces.riftAt && pieces.riftInside(state.ship, riftFrom)) riftThrough();
    if (!state.jump) (chasePilot(), followPlace());
    // the big ships moving through (the capital, the sector fleet, the big traffic), and what goes round a world (the Stones): solids for the step, and for the autopilot to steer round
    if (!state.held) state.ship = places.carry(state.ship, state.carryT ?? state.spaceT, state.spaceT), (state.carryT = state.spaceT);
    const moving = solidsWith(NO_SHIPS, pieces.solids, work.solids, traffic?.solids(state.ship, 12), expanse.solids(), places.solids(), orbitSolids(planets, state.ship, goingRound));
    // a controller, read once a flying frame: the rest of its buttons on their press, as their keys (Start
    // is the poll's, below), on a trip or a jump too (↑ stops a route's hops, → the nav map), and its sticks
    // taking a trip, or a jump still coming round, off the autopilot, as the keys do
    padRead = readPad();
    // (the LB chord: B with LB held the big power, X the planet's; LB's tap the last target, on its release: lib/input/chord.js)
    const chordNow = padChord.step(padRead);
    padRead = chordNow.reading;
    const canHail = !state.jump && !state.auto && !approach && !docking && !gunTake && !state.held && !crossing && !state.at && state.view !== 'map' && !document.hidden && document.hasFocus();
    const radio = pilotRadio.step(padRead, npcs?.live ?? [], state.ship, solidsNow, canHail);
    radioHint = radio.hint;
    radioInFocus = radio.owns;
    if (radio.message) {
      radioReplyUntil = wall() + 2.5;
      state.note = { text: radio.message, until: radioReplyUntil };
    }
    if (radio.owns && padRead) {
      if (!radio.desktop) {
        state.padSeen = true;
        state.touchSeen = false;
        setPadInUse(true);
      }
      padRead = { ...padRead, a: false, x: false, y: false, lt: false, ltv: 0, rt: false, rtv: 0 };
    }
    for (const does of padPresses(padRead, padBefore, padOut)) if (does !== 'menu') padDo(does);
    for (const does of chordNow.says) padDo(does);
    // (RB: a tap the next target, on its release; held, what's on you: controls.js's holdTap)
    const rbSays = holdTap(rbHold, Boolean(padRead?.rb), dt);
    if (rbSays) targetSays(rbSays);
    aidPlay.pads(padRead, padBefore); // (L3 a shield cell, R3 an ammo pack: aidPlay.js)
    padBefore = padRead;
    if ((state.auto || state.jump?.phase === 'align' || approach || docking) && padSticks(padRead)) takeover();
    if (state.jump || state.auto || gunTake || approach || docking) handsOff(); // (not the hand's flying: the keys start again after it, and no drag is left over)
    if (state.jump?.phase === 'align') {
      const hull = state.build ? null : hullFlight(state.kind);
      input = { ...alignInput({ speed: state.ship.speed, cruise: hull?.cruise ?? SHIP.cruise, aligned: aligned(state.ship, state.jump.dir) }), ...steerToward(state.ship, state.jump.dir), tune: state.stats }; // (coming round onto it: hull cruise, upgrades, and natural banking, lib/flight/jump.js)
    }
    else if (state.jump) input = { throttle: 1, boost: true }; // (spooling up: straight on, flat out)
    else if (approach) input = { throttle: approach.mode === 'crash' ? 1 : 0.6, boost: approach.mode === 'crash' }; // (E's run in: the engines as it flies them, flat out going in hard)
    else if (emergeShot.on) input = emergeShot.input; // (out of a great portal's mouth: lit coming out, cold held in it)
    else if (state.auto) {
      const od = state.interdicted ? 1 : (state.auto.od ?? 1);
      const a = autopilot(state.ship, state.auto.id, state.auto.park, state.auto.space ?? state.flySpace, od, null, moving, state.build ? null : hullFlight(state.kind));
      input = a.input;
      if (a.done && !portalShot.owns) endTrip(state.auto.id); // (a trip into a great portal ends through it: the page's jump)
      // the crew's word on super speed, the first time it's past the pulse drive
      if (od > 1 && !state.odSaid && state.ship.speed > SHIP.pulse * 1.2) {
        state.odSaid = true;
        emit({ type: 'event', id: 'overdrive' });
      }
    } else {
      input = steering(dt);
      if (state.dive) return true; // the controller started a descent from the hold
      input.tune = state.stats; // (what's fitted; the autopilot flies it as it came, so it stops where it means to)
      if (emergeShot.coast > 0) {
        if (input.throttle !== 0 || input.boost) emergeShot.stopCoast();
        else input.throttle = emergeShot.coast;
      }
      // the nose follows the lock (sight.nudge: a nudge toward the lead,
      // as much as the lock-tracking setting allows, giving way to the
      // stick); not in the whole-map view, where there's no lock to see
      const f = state.view !== 'map' ? sight.friction(state.ship, undefined, powers.aim(controls()).assist) : 1;
      input.turn *= f;
      input.climb *= f;
      const n = state.view !== 'map' ? sight.nudge(state.ship, input, powers.aim(controls()).track) : null;
      if (n) {
        input.turn = clamp(input.turn + n.turn, -1, 1);
        input.climb = clamp(input.climb + n.climb, -1, 1);
      }
    }
    // the pulse drive held down by hunters, pulled down over INTERDICT_IN
    const pack = state.interdicted ? clamp((state.clock - state.interdictAt) / INTERDICT_IN, 0, 1) : 0;
    input.interdicted = pack * pack * (3 - 2 * pack);
    // an ion hit: no boost and no pulse drive till it wears off
    if (struck.ionHeld()) {
      input.boost = false;
      input.interdicted = 1;
    }
    // battle damage: the ship flies on what its systems have left (struck.js, or the Destroyer's one ship: ships/flownHits.js)
    input.worn = holdsOne(state.kind) ? wornOf((flownHelm ??= createFlownHelm()).holder) : struck.worn();
    if (!input.worn.boost) input.boost = false;
    if (state.keys.fire || state.fireBtn || state.pad?.fire || state.mouseFire || autoWants()) fire(); // (the trigger held: at the guns' own pace; or assisted fire's, on a locked foe the sight is hot on)
    const before = state.ship;
    solidsNow = solidsWith(siegeSt.down ? SOLIDS_OPEN : SOLIDS, moving);
    // (a big ship with shapes of its own is met on them, after the step: the balls it keeps for the autopilot and the hunters to steer round are left out of the step)
    // (the Destroyer's wheel and throttle a course order to the one ship, her turns its motion: ships/flownHelm.js)
    const aligning = state.jump?.phase === 'align';
    const rawHull = state.build ? null : hullFlight(state.kind);
    const alignHull = aligning && rawHull?.capital
      ? { ...rawHull, helm: null, turn: Math.max(rawHull.turn, 1.5 / Math.max(0.3, state.stats?.core?.agility ?? 1)), roll: Math.max(rawHull.roll, 1.8 / Math.max(0.3, state.stats?.core?.agility ?? 1)) }
      : null;
    const held1 = !aligning && input && !state.build && holdsOne(state.kind) && rawHull?.helm ? (flownHelm ??= createFlownHelm()).drive(input, dt * state.catchUp, { agility: helmAgility(input, rawHull.helm) }) : null;
    if (held1 && !state.crash) {
      state.shield = shieldOf(flownHelm.holder);
      if (state.shield > 70) state.lowSaid = false;
    }
    const drive = input && !state.build ? { ...input, ...(alignHull ? { hull: alignHull } : { hull: hullFlight(state.kind) }), ...(held1 && { helmMotion: held1.motion, throttle: held1.throttle, strafe: held1.strafe, hover: held1.hover }) } : input;
    const flight = state.jump?.flight;
    const held = flight || jumpRun.launching || gunTake || approach || docking || state.dive || state.crash || powers.mods.ghost ? NO_HULLS : bigHulls();
    const ran = approach && !flight && !jumpRun.launching ? approachStep(approach, state.ship, dt * state.catchUp) : null; // (E's run in owns the motion, as the portal's pull does)
    const { ship: steppedFree, events: stepEvents } = flight
      ? { ship: jumpDoor.pose(state.jump.age), events: [] }
      : jumpRun.launching
      ? { ship: jumpRun.step(dt * state.catchUp), events: [] } // (on the wall clock, as the page's jump it hands over to is)
      : ran
      ? ran
      : docking
      ? { ship: emergeShot.on ? emergeShot.ship(state.ship, dt * state.catchUp, rawHull?.cruise ?? SHIP.cruise) : (dock.shipStep(dt, input) ?? state.ship), events: [] }
      : gunTake
      ? { ship: gunPullAt(gunTake.path, (gunTake.t += dt)), events: [] }
      : portalShot.owns
      ? { ship: state.ship, events: [] } // (a great portal's haul has it: pull.js moves it, into the mouth, bumping nothing)
      : step(state.ship, drive, dt * state.catchUp, held.length ? solidsNow.filter(notHeld) : solidsNow, state.flySpace); // (the wall clock's time on a slow device: handling.js; flown on its own hull's numbers, hulls.js, a garage build on the map's)
    const steppedRaw = held.length ? keepOutFor()(state.ship, steppedFree, held, stepEvents, dt * state.catchUp) : steppedFree;
    if (state.point) state.point = pointStep(state.point, steppedRaw, dt * state.catchUp); // (a drag's aim, less what it turned)
    const stepped = powers.afterStep(steppedRaw, dt); // (Han's corkscrew: its sidestep)
    // what pulls it (pullScene.js: the Maw, the Maelstrom's beam, the Rift's grab); held at a pose, nothing: every frame measured the same
    const jumping = state.jump && state.jump.phase !== 'align' && state.jump.phase !== 'strain'; // (coming round onto a jump, or straining to, it still has you)
    // finishJump parks the ship under the preceding jump's overlay. Start the Rift's draw once the drop-out is visible and complete.
    const came = state.arrived?.id === 'rmportal' && jumpRun.dropping ? null : state.arrived;
    const ship = pulls.step(stepped, { boost: Boolean(input.boost), throttle: state.jump ? 0 : input.throttle, dt: dt * state.catchUp, now: state.clock, off: state.held || Boolean(jumping || crossing || gunTake || approach || docking), trip: state.auto?.id ?? null, came, onward: Boolean(state.then) });
    if (!state.held) {
      state.ship = ship;
      if (arriveCoast) {
        if (state.jump || state.auto || state.crash || docking || gunTake || approach || input.throttle !== 0 || input.boost) {
          arriveCoast = null;
        } else {
          arriveCoast.t += dt * state.catchUp;
          const k = clamp01(arriveCoast.t / arriveCoast.dur);
          const v = Math.min(state.ship.speed, arriveCoast.speed * (1 - k) * (1 - k));
          state.ship = { ...state.ship, speed: v, vy: noseOf(state.ship)[1] * v };
          if (k >= 1) arriveCoast = null;
        }
      }
    }
    if (!state.held && outsized() && state.model) {
      const near = landing.near();
      const h = holdStation(state.ship, [...solidsNow.filter((o) => !o.ship && o.r > 0).map((o) => ({ id: o.id, at: o.at, r: o.r, air: LANDING_IDS.has(o.id) ? airTop(o) : o.r })), ...near], state.model.length ?? 0); // (the map's own, and the Expanse's generated bodies near: sceneLanding.js)
      if (h.body) {
        state.ship = h.ship;
        if (state.auto?.id === h.body) endTrip(state.auto.id); // (a trip there ends where it holds)
      }
      if (canChoose()) capitalNear = landing.capitalOffer(near);
      if (h.body && !capitalNear && (holdSaid !== h.body || wall() > holdUntil)) {
        holdSaid = h.body;
        holdUntil = wall() + 8;
        const core = byId(h.body)?.kind === 'core';
        state.note = { text: holdWords(h.body, core, near), until: wall() + 4 };
      }
    }
    portalShot.step({ pull: pulls.state, ship: state.ship, dt: dt * state.catchUp, aspect: size.w / size.h, fov: FOV, height: size.h });
    // an open rift draws a ship flown near it toward its mouth, gently (riftRules.js: the boost gets away); not on a trip
    const drawn = state.held || state.jump || state.auto || crossing || gunTake || approach || docking ? null : pieces.riftDrift(state.ship, dt);
    if (drawn && (drawn[0] || drawn[1] || drawn[2])) state.ship = { ...state.ship, x: state.ship.x + drawn[0], y: state.ship.y + drawn[1], z: state.ship.z + drawn[2] };
    riftFrom = before;
    state.pull = pulls.k;
    if (!reduced && pulls.shake) state.shake = Math.max(state.shake, pulls.shake * 0.6); // (the gate's gravity shaking the ship harder as it nears the eye: gravityWell.js)
    burning(pulls.heat, dt);
    // into a rock (rockHits.js): a bump at the boost or under, the shields
    // past it
    if (!state.jump && !state.held && !gunTake && !approach && !docking) rocksHit(before, ship, t, dt * state.catchUp);
    // into a home station's bay off its mouth, or flown into its tunnel and on into its walls (places/homeBays.js)
    if (!state.jump && !state.held && !gunTake && !approach && !docking && !state.crash && !powers.mods.ghost) bayHit(before);
    // scraping along something it's up against (a world, a station, a hull,
    // a rock: the ship's `touch`): its rasp, louder the faster it slides, and
    // a little shake; its first touch is the bump's own jolt (handling.js's glance)
    const scrape = scrapeK(state.ship, SHIP.cruise);
    if (scrape && !scraper && engine) scraper = scrapeSound();
    scraper?.set(scrape);
    if (scrape && !reduced && Math.abs(state.ship.speed) > 0.3) state.shake = Math.max(state.shake, SCRAPE_SHAKE);
    // (met a solid this frame at a crash's speed: the air it crossed on the way in has the first word, so a dive at the
    // boost, or a slow frame's, into a body's air goes in rather than to the map's crash; entry.js's segment from
    // `before`, sceneLanding.js. The step stops it against the solid within the frame; the air went first)
    // (held a frame or two after a lag spike, hitchHeld: the step that came of it sets no dive and no crash going)
    if (!hitchHeld && !outsized() && !state.jump && !state.auto && !state.held && stepEvents.some((e) => e.type === 'crash' && !byId(e.id)?.portal) && landing.air(state.ship, before)) return true;
    for (const e of stepEvents) {
      // into a gate (the way into a galaxy far, far away): not a crash nor a
      // bump, but through (the page jumps you to lightspeed)
      if ((e.type === 'crash' || e.type === 'bump') && byId(e.id)?.portal) {
        emit({ type: 'portal', id: e.id });
        continue;
      }
      if (e.type === 'bump' && e.at) bumped(e.force, new THREE.Vector3(...e.at), new THREE.Vector3(...e.normal));
      if (e.type !== 'crash') emit(e);
      else if (!state.crash && !hitchHeld) startCrash(e);
    }
    if (state.crash) return true;
    // into another ship (shipHits.js): a glance, or a ram; a ghost (a power's) goes through, as in the galaxy
    if (!hitchHeld && !state.jump && !state.held && !state.dive && !gunTake && !approach && !docking && state.view !== 'map' && !powers.mods.ghost) shipsHit(before, state.ship, dt);
    if (state.crash) return true;
    // through a planet's rings (ringScene.js): the share of it met shakes the camera and drags the ship as much
    if (!state.jump && !state.held && !gunTake && !docking) {
      const ring = ringPasses.step([before.x, before.y, before.z], [state.ship.x, state.ship.y, state.ship.z], { dt: dt * state.catchUp, clock: state.clock });
      if (ring) {
        if (!reduced) state.shake = Math.max(state.shake, ring.pass.shake);
        if (!state.auto) state.ship = { ...state.ship, speed: state.ship.speed * (1 - ring.pass.drag) };
      }
    }
    // E's run in given up (a glide its air didn't take, landing/approach.js): the page's own way in, as E's was
    if (ran?.over === 'late' && !hitchHeld) {
      approach = null;
      props.onLand?.();
    }
    // Rick's portal open ahead, and the ship heading in: it takes the ship
    // (gunPull.js), and the page's jump starts as its goo fills the view
    if (gunTake && !crossing && gunTake.t >= pullHand(gunTake.path)) cross(gunThrough);
    else if (!state.jump && !state.held && !crossing && !gunTake && !docking) {
      const into = portalHit(before, state.ship);
      if (into) cross(() => portalThrough(into), into);
      else if (gunPortal.spot && gunCatch(state.ship, gunPortal.spot, gunPortal.age)) gunTake = { path: gunPull(state.ship, gunPortal.spot), t: 0 };
      else if (gunPortal.spot && gunHit(before, state.ship, gunPortal.spot, gunPortal.age)) cross(gunThrough);
    }
    if (!hitchHeld && !outsized() && !state.jump && !state.auto && landing.air(state.ship)) return true; // (into a planet's air, not while the autopilot's taking it somewhere: sceneLanding.js)
    if (pulls.maw) {
      if (!state.pullSaid && pulls.maw.k > 0.3) {
        state.pullSaid = true;
        emit({ type: 'pulled' });
      }
      // the hum of it, and the ship shaking in its grip
      if (!well && engine) well = wellSound();
      well?.set(pulls.maw.k);
      if (!reduced) state.shake = Math.max(state.shake, Math.max(0, pulls.maw.k - 0.2) * 0.55);
      // past the point of no return: the fall
      if (!hitchHeld && captured(ship.x, ship.y, ship.z, pulls.maw.well)) {
        startCrash({ id: pulls.maw.well.id, swallowed: true, speed: ship.speed, well: pulls.maw.well });
        return true;
      }
    } else {
      state.pullSaid = false;
      well?.set(0);
    }
    // breaking free of its grip, and how: said, and felt (escape.js); a jump straining against it, felt too
    const freed = escape.step(state.jump ? null : pulls.maw, [ship.x, ship.y, ship.z], dt * state.catchUp); // (the ship's own time: handling.js)
    if (freed) (state.note = { text: SIGNS.escaped[freed.kind], until: wall() + 3 }), emit({ type: 'breakFree', kind: freed.kind });
    const esc = state.jump?.phase === 'strain' ? strainFeel(state.jump.k, state.jump.age) : escape.feel();
    if (esc.fling && !state.held) state.ship = { ...state.ship, x: state.ship.x + esc.way[0] * esc.fling * dt, y: state.ship.y + esc.way[1] * esc.fling * dt, z: state.ship.z + esc.way[2] * esc.fling * dt };
    state.escFov = reduced ? 0 : esc.fov;
    if (!reduced) (state.shake = Math.max(state.shake, esc.shake)), (state.flare = Math.max(state.flare, esc.flare));

    // a burst of speed, super speed and the drop back out (lib/flight/speedFeel.js:
    // its streak is the boost's, as it always was, for the engines and the crew)
    const look = feelSpeed(speedFeel, state.ship, drive, { pulse: state.flySpace.pulse ?? SHIP.pulse, dt: dt * state.catchUp, reduced, velocity: travelVelocity });
    if (look.lit) emit({ type: 'boost', first: state.boosts++ === 0 });
    feltBy(look, state);

    // at a universe: arriving, and leaving
    const target = state.auto?.id;
    const now = orbiting(ship, state.at, state.arrived);
    // (not on the way into a great portal's mouth: nothing docks, and no place's panel comes up over the shot)
    if (now !== state.at && !portalShot.owns && (!target || now === target || now === null)) {
      const left = state.at;
      state.at = now;
      if (left) emit({ type: 'depart', id: left }); // (the page's market on a place's card goes with it)
      if (left) homeLeft = homeSix.some((p) => p.id === left) ? left : null;
      if (now) {
        if (state.sel !== now) {
          state.sel = now;
          props.onPick?.(now);
        }
        emit({ type: 'arrive', id: now });
        // (a hand-made place that keeps a market: the data bank sold, the hold checked, as at a station's dock)
        if (placeMarket(now)) (sellData(now), checkHold(now), chargeDock(now));
        // (the spacedock at the projects station: the Shipyard's door, once an approach)
        if (now === 'projects' && !onFoot()) state.note = { text: 'Dock at the shipyard (H)', until: wall() + 3 };
        law?.arrive(props.wallet ?? null); // (a bounty on your head paid off here, out of the wallet)
        state.saw.add(now); // (been here: a rift takes you somewhere else)
        pulseId = now;
        pulse.start(POSITIONS[now], byId(now), camLocal.toArray());
        cabLook.glanceAt = state.clock; // the crew have their say: a look over at them
      } else if (left && state.sel === left && !target) {
        state.sel = null;
        props.onPick?.(null);
      }
      paintStates();
    }

    // the guns: what they're locked on to (a tick as they pick one up),
    // where to shoot to hit it, and whether the nose is near enough to it
    // that a shot bends onto it
    const siegeCands = [...siegeTargets(ship), ...removerTargets(ship)];
    // (the rocks only while nobody's after you: a hunter's the thing to lock on to)
    const rocks = (meteors.count || mines.count) && !hunters?.active ? [...meteors.targets, ...mines.targets] : [];
    // (someone else's fight's hunters, while nothing's after you: yours come first; and the events' own, a battle's second fight and a waking derelict)
    const farCands = [...(skirmishes?.active && !hunters?.active ? skirmishes.targets : []), ...(npcs?.targets ?? []), ...events.targets];
    const roamCands = roamTargetRows();
    const capitalCands = pieces.destroyerHere || roamCands.length ? [...(pieces.destroyerHere ? pieces.targets : []), ...roamCands] : []; // (capital hulls, shield domes, bridge & reactor)
    let cands = pilots.count || siegeCands.length || rocks.length || farCands.length || capitalCands.length ? [...(hunters?.targets ?? []), ...farCands, ...capitalCands, ...pilots.targets, ...siegeCands, ...rocks] : (hunters?.targets ?? []);
    // (your friends, an ally pilot and your wing: for a tap to lock and read, never the guns' own pick nor any help
    // onto them, lib/combat/flight/friends.js; in the lock's list only, never the foes' a shot looks through)
    friends.start();
    if (pilots.count) for (const m of pilots.mates) friends.add(`f:p:${m.id}`, m.at, null, 0.3, null, m.name);
    if (wingmen?.active) for (const w of wingmen.ships) if (w.alive) friends.add(`f:w:${w.id}`, w.pos, w.vel, w.type?.size, w.kind, 'Wingman');
    friends.done();
    if (friends.list.length) cands = [...cands, ...friends.list];
    foeBuf.length = 0; // (every foe, ungated, for the sight's find)
    for (const c of hunters?.targets ?? []) if (!c.prey) foeBuf.push(c);
    foeBuf.push(...(skirmishes?.active ? skirmishes.targets : []), ...(npcs?.targets ?? []), ...events.targets, ...capitalCands, ...siegeCands);
    if (meteors.count || mines.count) foeBuf.push(...meteors.targets, ...mines.targets);
    shotReach(arms().weapon, ship, sightIn); // (the line picked: its shot's speed and life)
    if (state.kind === 'destroyer') {
      const capSpec = capitalShotSpec(arms().weapon);
      sightIn.speed = capSpec.speed + Math.max(0, ship.speed);
      sightIn.life = capSpec.life;
      sightIn.range = CAPITAL_AIM.range;
      sightIn.cone = CAPITAL_AIM.cone;
      sightIn.hold = CAPITAL_AIM.hold;
      sightIn.converge = CAPITAL_AIM.converge;
      sightIn.reach = { full: CAPITAL_AIM.reachFull, none: CAPITAL_AIM.reachNone };
      const m0 = selectDestroyerMuzzles(ship, state.lockTarget?.at ?? null, arms().weapon.line, destroyerShot)[0]?.at;
      if (m0) {
        muzzleAt.x = m0.x;
        muzzleAt.y = m0.y;
        muzzleAt.z = m0.z;
        sightIn.muzzle = muzzleAt;
      } else sightIn.muzzle = nextMuzzle(ship, muzzleOf(state.kind), -state.side, muzzleAt);
    } else {
      sightIn.range = undefined;
      sightIn.cone = undefined;
      sightIn.hold = undefined;
      sightIn.converge = undefined;
      sightIn.reach = undefined;
      sightIn.muzzle = nextMuzzle(ship, muzzleOf(state.kind), -state.side, muzzleAt);
    }
    sightIn.quiet = state.view === 'map'; // (no lock drawn there, no tick)
    if (sight.update(ship, cands, dt, sightIn) && state.shown && !document.hidden) lockSound();
    stepLauncher(state.missile, ship, arms().weapon, state.lockTarget, dt);
    state.missile.flew = true;
    missileLockSound(toneStep(state.missile, missileTone, dt), !state.shown || document.hidden || state.view === 'map');
    // a missile on you (lane 2, slice 6; lib/combat/flight/incoming.js): the nearest, for the HUD's mark and its warning,
    // and the warning's beat, quicker as it closes
    state.incoming = nearestOf(hunters?.incoming, ship);
    const warnHz = warnStep(warnMem, state.incoming ? state.incoming.dist : null, dt);
    if (warnHz && state.shown && !document.hidden) missileWarnSound(warnHz);
    // and the camera leans a little toward the lock (eased, so a lock coming
    // or going doesn't jolt it)
    sight.lean(state.bias, ship, dt, reduced);

    // the model on the ship's pose, leaning into a turn and dipping its nose with the throttle; its engines on the stick (flightRig.js, every map's)
    const m = state.model;
    poseShip(m, ship, drive, { t, dt: dt * state.catchUp, reduced, roll: powers.roll });
    const wasStretch = jumpRun.look.stretch;
    jumpRun.stepDrop(dt * state.catchUp, { first: state.cabK >= 0.5 });
    if (pendingArriveFx && (!jumpRun.dropping || jumpRun.look.stretch < wasStretch - 1e-6)) triggerArrive();
    jumpRun.shape(m.group, noseOf(ship)); // (drawn out going into the jump and coming out of it: jumpRun.js)
    if (jumpRun.look.shake > 0 && !reduced) state.shake = Math.max(state.shake, jumpRun.look.shake);
    driveShip(m, exhaust, engine, ship, drive, { held: Boolean(state.held), dt: dt * state.catchUp, streak: state.streak, warp: speedFeel.look.warp, on: state.shown && !props.frozen && !document.hidden });
    // sitting still a good while: the crew notice
    if (!state.idleSaid && !state.auto && Math.abs(ship.speed) < 0.05 && state.shown && !document.hidden && performance.now() - state.lastInput > IDLE) {
      state.idleSaid = true;
      emit({ type: 'idle' });
    }
    return Boolean(
      state.auto ||
        pulls.maw ||
        m.modules?.easing || // (a part just fitted, swinging into place)
        input.throttle ||
        input.turn ||
        input.climb ||
        input.roll || input.strafe || input.hover ||
        Math.abs(ship.speed) > 0.01 || Math.abs(ship.side || 0) > 0.01 || Math.abs(ship.lift || 0) > 0.01 ||
        Math.abs(ship.vy) > 0.01 ||
        Math.abs(ship.rate || 0) > 0.002 ||
        Math.abs(ship.tipRate || 0) > 0.002 ||
        Math.abs(ship.rollRate || 0) > 0.002 ||
        Math.abs(ship.lean || 0) > 0.002 ||
        state.streak > 0.01 ||
        speedFeel.look.warp > 0.01 ||
        state.lock ||
        camQ.angleTo(shipQ) > 0.002 ||
        apart(state.bias[0], state.bias[1], state.bias[2], 0, 0, 0) > 0.001,
    );
  };

  // ── On foot: down onto a planet, out of the ship, and back in ──
  const camWas = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
  const _handShip = new THREE.Vector3();
  const _handOff0 = new THREE.Vector3();
  const _handOff1 = new THREE.Vector3();
  const _handDir0 = new THREE.Vector3();
  const _handDir1 = new THREE.Vector3();
  const _camFromBuf = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), rel: new THREE.Vector3(), hasRel: false, start: 0, dur: 1 };
  // the camera eases over from where it is now (`dur` ms), ship-relative in log-space distance when flying
  const handOff = (dur) => {
    if (reduced) return;
    _camFromBuf.pos.copy(camera.position);
    _camFromBuf.quat.copy(camera.quaternion);
    if (flying() && !onFoot() && !dock.hides() && state.ship) {
      map.localToWorld(_handShip.set(state.ship.x, state.ship.y, state.ship.z));
      _camFromBuf.rel.subVectors(camera.position, _handShip);
      _camFromBuf.hasRel = true;
    } else {
      _camFromBuf.hasRel = false;
    }
    _camFromBuf.start = performance.now();
    _camFromBuf.dur = dur;
    state.camFrom = _camFromBuf;
  };
  const easeCamera = (now) => {
    const c = state.camFrom;
    if (!c) return;
    const k = clamp01((now - c.start) / c.dur);
    const e = k * k * (3 - 2 * k);
    if (c.hasRel && flying() && !onFoot() && !dock.hides() && state.ship) {
      map.localToWorld(_handShip.set(state.ship.x, state.ship.y, state.ship.z));
      _handOff1.subVectors(camera.position, _handShip);
      const d0 = _handOff0.copy(c.rel).length();
      const d1 = _handOff1.length();
      if (d0 > 1e-4 && d1 > 1e-4) {
        _handDir0.copy(_handOff0).multiplyScalar(1 / d0);
        _handDir1.copy(_handOff1).multiplyScalar(1 / d1);
        const dot = clamp(_handDir0.dot(_handDir1), -1, 1);
        const omega = Math.acos(dot);
        if (omega > 1e-4 && omega < Math.PI - 1e-4) {
          const sinO = Math.sin(omega);
          const w0 = Math.sin((1 - e) * omega) / sinO;
          const w1 = Math.sin(e * omega) / sinO;
          _handOff0.copy(_handDir0).multiplyScalar(w0).addScaledVector(_handDir1, w1);
        } else {
          _handOff0.lerpVectors(_handDir0, _handDir1, e);
          if (_handOff0.lengthSq() > 1e-8) _handOff0.normalize();
        }
        const dist = Math.exp(Math.log(d0) + (Math.log(d1) - Math.log(d0)) * e);
        camera.position.copy(_handShip).addScaledVector(_handOff0, dist);
      } else {
        camera.position.lerpVectors(c.pos, camera.position, e);
      }
    } else {
      camera.position.lerpVectors(c.pos, camera.position, e);
    }
    camWas.quat.copy(camera.quaternion);
    camera.quaternion.slerpQuaternions(c.quat, camWas.quat, e);
    camera.updateMatrixWorld();
    if (k >= 1) state.camFrom = null;
  };
  // the key light's way, in the map's space (it's day where it falls)
  const lightInMap = () => LIGHT.clone().applyAxisAngle(Y_AXIS, -state.yaw);
  // anyone already down on planet `id`, to come down beside (an ally
  // first): their ship's spot and kind, or null
  const friendOn = (id) => {
    const down = guestsOnFoot(performance.now()).filter((g) => g.foot.planet === id);
    const friend = down.find((g) => g.ally) ?? down[0] ?? null;
    return friend && { ...friend.foot.ship, kind: friend.foot.kind };
  };
  // Down onto a planet, and out they get. Flown down into its air (`entry`,
  // entry.js's entering(): where it went in, how fast and which way), the
  // ship flies on down through it onto the ground; without one (the dev
  // hooks' way, and the landing checks'), it's set down from where it is
  const startFoot = ({ id = state.landable, entry = null } = {}) => {
    if (outsized()) return false; // A capital ship lands only at a generated world through landCapital.
    if (!flying() || onFoot() || state.crash || state.dive || props.frozen || !state.model) return false;
    powers.cancel(); // (a power is the ship's: out of it, whatever's on stops)
    unique.clear();
    if (!id) {
      emit({ type: 'foot', id: 'nowhere' });
      return false;
    }
    if (!landingOpen(removed, id, state.clock)) {
      state.note = { text: `${placeName(id)} has been removed. Give it a minute.`, until: wall() + 3 };
      return false;
    }
    handOff(entry ? 600 : 1400);
    // (anyone already down on this planet: come down beside them)
    const near = friendOn(id);
    // (and you step out as whoever flew it down)
    if (!foot.begin({ id, ship: state.ship, model: state.model, kind: state.kind, light: sunInMap[id] ?? lightInMap().toArray(), near, entry, who: playing.kind === state.kind ? playing.who : null })) return false;
    dropAuto();
    landing.forget();
    if (entry) {
      // the air roaring past, as loud as the burn (footFrame)
      quietRoar();
      roar = entrySound();
      // (the ship that flies on is footScene's now: the flying numbers wait
      // out of the air over where it went in, still, so however the landing
      // ends, even without the take-off, it isn't left heading back into it)
      const p = LANDABLE.find((o) => o.id === id);
      const up = airTop(p) + ENTRY.clear + 0.6;
      const [nx, ny, nz] = entry.n;
      state.ship = { ...state.ship, x: p.at[0] + nx * up, y: p.at[1] + ny * up, z: p.at[2] + nz * up, speed: 0, vy: 0, lift: 0, rate: 0, tipRate: 0, rollRate: 0, pitch: 0, bank: 0, heading: Math.hypot(nx, nz) > 0.05 ? headingTo(nx, nz) : state.ship.heading };
    }
    state.streak = 0;
    state.boosting = false;
    speedFeel.reset();
    state.lock = null;
    state.lockTarget = null;
    state.lead = null;
    exhaust.clear();
    engine?.set({ speed: 0, boost: false, on: false });
    emit({ type: 'foot', id: 'land' });
    ctx.invalidate();
    return true;
  };
  // Flown down into a planet's air (the landing's dive, behind its white-out:
  // landing/sceneLanding.js): on into its world, the way E and the panel's
  // button go (the page fades, in `colour`, the cloud the dive came down
  // through), not a landing beside the ship first. The ship's stopped where
  // it is, so the next frame isn't another way in, nor on into the ground
  // (outcome: 'crash' come in too fast for a world that brings the crash down itself, landing/sceneLanding.js)
  const flyInto = (id, colour = null, outcome = 'smooth') => {
    if (outsized()) return false; // Fandom worlds still keep it outside.
    const to = flownInto(id);
    if (!to || !props.onOpen) return false;
    dropAuto();
    landing.forget();
    const entrySpeed = flightVelocity(state.ship, travelVelocity);
    state.ship = { ...state.ship, speed: 0, vy: 0, lift: 0, rate: 0, tipRate: 0, rollRate: 0 };
    state.streak = 0;
    state.boosting = false;
    speedFeel.reset();
    engine?.set({ speed: 0, boost: false, on: false });
    props.onOpen(to, { colour, entrySpeed, outcome });
    return true;
  };
  // what a planet's landing is called, as the panel's Land button has it (Middle-earth, not The Lord of the Rings)
  const placeName = (id) => byId(id).place ?? byId(id).label;
  // up and away: flying again from where the ship rose to (out past the
  // planet's air, its nose away from it: footScene's liftFrame)
  const endFoot = (done) => {
    engines.setAir(0); // (back in space: the plume is a vacuum's)
    quietRoar();
    handOff(1200);
    const m = state.model;
    state.ship = { ...state.ship, x: done.x, y: done.y, z: done.z, heading: done.heading, speed: 0, vy: 0, lift: 0, rate: 0, tipRate: 0, rollRate: 0, lean: 0, pitch: 0, bank: 0, edge: false };
    foot.end();
    seated(true);
    m.group.quaternion.identity();
    m.group.rotation.set(0, done.heading, 0);
    m.pivot.rotation.set(0, 0, 0);
    m.group.scale.setScalar(1);
    m.park?.(false);
    state.view = state.seat;
    if (state.seat === 'cockpit') buildCab(state.kind);
    state.lastInput = performance.now();
    emit({ type: 'foot', id: 'off' });
  };
  // Rick and Morty in the cruiser's seats, or not (they're out walking)
  let seatCrew = null;
  const seated = (on) => seatCrew?.(on);
  // (the keys, the touch stick and a controller: footInput.js's; the controller's X and Y on their press, the handle's)
  let landingPerson = null;
  let focusedResident = null;
  let residentDesktop = false;
  let landingReply = null;
  let footPad = null;
  const footPresses = [];
  const footInput = () => {
    const raw = readPad();
    const available = !props.frozen && !document.hidden && document.hasFocus();
    landingPerson = foot.phase === 'walk' ? foot.nearbyResident() : null;
    const choice = flightSocial.step(raw, landingPerson?.id, available && foot.phase === 'walk');
    focusedResident = choice.target;
    residentDesktop = choice.desktop;
    if (choice.action) {
      const reply = foot.speakTo(choice.target, choice.action);
      if (reply) landingReply = { ...reply, id: choice.target, until: wall() + 4.5 };
    }
    if (landingReply && (landingReply.id !== landingPerson?.id || wall() >= landingReply.until)) landingReply = null;
    const pad = available && !choice.owns && padActive(raw) ? raw : null;
    if (available && padActive(raw)) (state.padSeen = true), (state.touchSeen = false), setPadInUse(true);
    if (available && !choice.owns) for (const does of padPresses(raw, footPad, footPresses, FOOT_PRESSES)) handle[does]();
    footPad = raw;
    return footInputOf({ keys: state.keys, stick: state.stick, stickMax: STICK, run: state.boostBtn, jump: state.climbBtn > 0, pad });
  };
  const footFrame = (dt, t) => {
    const was = foot.phase;
    const input = footInput();
    foot.update(dt, t, props.frozen ? {} : input);
    if (was !== 'walk' && foot.phase === 'walk' && state.kind === 'cruiser') seated(false);
    if (foot.phase === 'board' && state.kind === 'cruiser') seated(true);
    const m = state.model;
    m.update(t);
    m.group.visible = true;
    m.park?.(foot.phase !== 'land' && foot.phase !== 'lift');
    const lifting = foot.phase === 'land' || foot.phase === 'lift';
    // (the flame as hard as the landing burns it: footScene.js's burn, what lights the ground under it)
    const burn = lifting ? Math.max(0.25, foot.burn?.() ?? 0.25) : 0;
    exhaust.set(burn, 0, lifting ? 1 : 0);
    // (down in a world's air, the plume is the air's: a rocket's diamonds, a tight jet; an airless one's is space's)
    engines.setAir(lifting && !byId(foot.id)?.airless ? 1 : 0);
    m.setThrottle(burn);
    engine?.set({ speed: foot.phase === 'land' || foot.phase === 'lift' ? SHIP.cruise * 0.6 : 0, boost: false, on: state.shown && !props.frozen && !document.hidden && (foot.phase === 'land' || foot.phase === 'lift') });
    foot.day(sunInMap[foot.id] ? footSun.set(...sunInMap[foot.id]) : lightInMap());
    // on the way in through the air: shaken by the burn and the clouds (not
    // with reduced motion), the roar as loud as the burn
    const entry = foot.entry();
    if (entry) {
      if (!reduced) state.shake = Math.max(state.shake, entry.fx.shake * 0.75);
      roar?.set(props.frozen || document.hidden ? 0 : Math.min(1, entry.fx.burn + entry.fx.cloud * 0.45));
    } else if (roar) quietRoar();
    const info = foot.info();
    if (info && info.hurt > 0.95) state.shake = Math.max(state.shake, felt('hitOnYou', 0.16));
    if (info) state.hurt = Math.max(state.hurt, info.hurt * 0.8);
    const done = foot.takeoff();
    if (done) endFoot(done);
    return true;
  };
  const camLook = new THREE.Vector3();
  const footCamera = (dt) => {
    const v = foot.view(dt);
    if (!v) return;
    // (only the map's own turn is wanted: the frame's already brought it up to date)
    map.updateWorldMatrix(true, false);
    map.localToWorld(camera.position.copy(v.pos));
    camera.up.copy(v.up).transformDirection(map.matrixWorld);
    camera.lookAt(map.localToWorld(camLook.copy(v.look)));
    camera.up.set(0, 1, 0);
    camera.updateMatrixWorld();
    lens(0.004);
    reach(foot.far() ?? FAR);
  };
  // in a station (places/dockScene.js): the lift, its rooms, the rise; the
  // ship lent to it with its engines quiet, walked about on foot's keys
  const dockFrame = (dt) => {
    let tactical = null;
    if (ownDecks() && state.ship) {
      // Keep the outside fight gently evolving while you stand at the command deck holotable.
      const ghostShip = { ...state.ship, ghost: true };
      if (dt > 0 && !props.frozen) {
        if (hunters?.active) hunters.update(dt, state.clock, ghostShip, false);
        if (wingmen?.active) wingmen.update(dt, state.clock, ghostShip, hunters?.targets ?? [], {}, false);
      }
      tactical = outsideTactical();
      if (wall() - tacticalTickAt > 0.5) {
        tacticalTickAt = wall();
        const escortActive = wingmen?.ships ? wingmen.ships.filter((w) => w.alive).length : 0;
        const coolSec = Math.max(0, Math.ceil(18 - (state.clock - lastEscortAt)));
        const sig = `${tactical?.threat ?? 'calm'}|${tactical?.hostileCount ?? 0}|${tactical?.allyCount ?? 0}|${escortActive}|${coolSec}`;
        if (sig !== tacticalSigWas) {
          tacticalSigWas = sig;
          emit({ type: 'tactical', tactical, escortActive, escortLastAt: lastEscortAt, now: state.clock });
        }
      }
    }
    dock.frame(dt, props.frozen ? {} : footInput(), tactical);
    const info = dock.info();
    if (info && (falconWalk.hides() || ownDecks()) && info.room && info.room !== aboardRoomWas) {
      aboardRoomWas = info.room;
      emit({ type: 'aboardRoom', room: info.room, roomName: info.roomName ?? info.room });
    }
    exhaust.set(0, 0, 0);
    state.model?.setThrottle(0);
    engine?.set({ speed: 0, boost: false, on: false });
    return true;
  };
  // the dock's camera: in the station's own space (the map hidden), or the
  // launch's shot outside the mouth, in the map's
  const dockCamera = (v) => {
    if (v.map) {
      map.updateWorldMatrix(true, false);
      map.localToWorld(camera.position.set(...v.pos));
      camera.lookAt(map.localToWorld(camLook.set(...v.look)));
    } else {
      camera.position.set(...v.pos);
      camera.up.set(...v.up);
      camera.lookAt(camLook.set(...v.look));
      camera.up.set(0, 1, 0);
    }
    camera.updateMatrixWorld();
    lens(v.map ? 0.02 : 0.05);
    reach(v.map ? FAR : 600);
  };
  // the station you're parked by, where it has a bay to dock in (scenePlaces.js's berth)
  const dockable = () => {
    if (outsized()) return null; // (it holds station outside: holdOff.js)
    if (!flying() || onFoot() || state.crash || state.dive || state.jump || state.auto || approach || gunTake || crossing || props.frozen || state.at || dock.phase || ride.gunner() || state.view === 'map') return null;
    const id = places.docked();
    return id ? places.berth(id) : null;
  };
  // In a walkable ship’s pilot’s seat, settled in and flying free: E stands you up to walk the ship (aboard/falconWalk.js).
  const standable = () => Boolean(flying() && !onFoot() && state.view === 'cockpit' && insideOf(state.kind) === 'walk' && cab?.kind === state.kind && state.cabK >= 1 && !state.crash && !state.dive && !state.jump && !state.auto && !dock.phase && !ride.gunner() && !props.frozen);
  const starAboard = new THREE.Vector3();
  const standUp = (spot = 'seat') => {
    if (!standable()) return false;
    heard();
    const q = state.model?.group?.getWorldQuaternion(new THREE.Quaternion());
    starAboard.copy(key.position).sub(key.target.position).normalize();
    if (q) starAboard.applyQuaternion(q.invert());
    if (!falconWalk.start({ star: starAboard.toArray(), kind: state.kind, spot })) {
      state.note = { text: WALK_WORDS.standing, until: wall() + 2 };
      return true;
    }
    state.ship = { ...state.ship, speed: 0 };
    return true;
  };
  // V, flying a walkable ship (Falcon or RV): straight up on your feet inside her (insideOf.js), the seat
  // taken first, so E at it is back at the controls. An inside still building is waited for (walkWanted, frame).
  const walkable = () => Boolean(flying() && !onFoot() && insideOf(state.kind) === 'walk' && state.view !== 'map' && !state.crash && !state.dive && !state.jump && !state.auto && !dock.phase && !ride.gunner() && !props.frozen);
  let walkWanted = false;
  const walkIn = (spot = 'seat') => {
    if (!walkable()) return false;
    pendingWalkSpot = spot || 'seat';
    falconWalk.want(state.kind);
    if (state.seat !== 'cockpit') setSeat('cockpit');
    const q = state.model?.group?.getWorldQuaternion(new THREE.Quaternion());
    starAboard.copy(key.position).sub(key.target.position).normalize();
    if (q) starAboard.applyQuaternion(q.invert());
    if (!falconWalk.start({ star: starAboard.toArray(), kind: state.kind, spot: pendingWalkSpot })) {
      walkWanted = true;
      state.note = { text: WALK_WORDS.standing, until: wall() + 2 };
      return true;
    }
    walkWanted = false;
    state.ship = { ...state.ship, speed: 0 };
    return true;
  };
  // V: inside your ship and back out (insideOf.js's vPress): the Falcon and RV walked, the Destroyer's bridge by pooled tour,
  // the cockpit of a ship too small to stand in; from inside, back behind the ship
  const ownDecks = () => dock.hides() && dock.info()?.station?.type === 'ship';
  const openBridgeFromFlight = (start = 'bridge') => {
    if (!state.ship) return false;
    setOutside(outsideHere({ ship: state.ship, sun: SUN.at, bodies: PLANETS.map((p) => ({ id: p.id, at: planetOf[p.id]?.group.position.toArray() ?? p.at, r: p.r, swatch: byId(p.id)?.swatch, air: byId(p.id)?.air?.colour })) }));
    letGo(document);
    emit({ type: 'shipLift', start });
    return true;
  };
  const launchEscortNow = (wingId = 'tie') => {
    const carrier = state.kind === 'destroyer' ? state.ship : flagship;
    if (!carrier || !wingmen) return false;
    const activeCount = wingmen.ships ? wingmen.ships.filter((w) => w.alive).length : 0;
    const order = escortOrderState({ activeCount, lastLaunchAt: lastEscortAt, now: state.clock, wingId });
    if (!order.ready) {
      if (order.reason === 'cooldown') state.note = { text: `Ventral bay cycling (${Math.ceil(order.remaining)} s)`, until: wall() + 2 };
      else if (order.reason === 'cap') state.note = { text: 'All Imperial escort wings airborne', until: wall() + 2 };
      ctx.invalidate();
      return false;
    }
    heard();
    wingmen.join(order.wing.id, carrier, order.count, { fromBay: true, stay: 120, tour: Infinity });
    lastEscortAt = state.clock;
    state.note = { text: `Scrambling ${order.count} ${order.wing.label.toLowerCase()} from ventral bay`, until: wall() + 3 };
    emit({ type: 'tactical', tactical: outsideTactical(), escortActive: activeCount + order.count, escortLastAt: lastEscortAt, now: state.clock, wingOrder: wingmen.tactic?.kind ?? null });
    ctx.invalidate();
    return true;
  };
  const launchFromBayNow = (targetKind) => {
    if (!state.ship || state.kind !== 'destroyer' || !canLaunchKind(targetKind)) return false;
    const snap = createFlagshipState(state.ship);
    const pose = ventralLaunchPose(snap, targetKind);
    if (!snap || !pose) return false;
    heard();
    pendingBayLaunch = { kind: targetKind, pose, flagship: snap };
    letGo(document);
    if (dock.phase) dock.abort();
    emit({ type: 'launchShip', kind: targetKind });
    ctx.invalidate();
    return true;
  };
  const vKey = () => {
    const does = vPress({ kind: state.kind, seat: state.seat, aboard: falconWalk.hides() || ownDecks() });
    if (does === 'out') {
      walkWanted = false;
      aboardRoomWas = null;
      letGo(document);
      if (falconWalk.hides()) {
        falconWalk.leave();
        setSeat('chase');
        return true;
      }
      return dock.leave();
    }
    if (does === 'walk') return walkIn();
    if (does === 'decks') return openBridgeFromFlight('bridge');
    if (does === 'cockpit' || does === 'chase') setSeat(does);
    return Boolean(does);
  };
  // E there: the dock runs the ship in (its code fetched as you parked; a
  // press before it has come says so, and the next goes in)
  const dockPress = () => {
    const b = dockable();
    if (!b) return false;
    if (!dockCode.value) return holdPress('dock', b.station.id);
    if (!dock.start({ station: b.station, mouth: b.mouth, ship: state.ship, model: state.model, kind: state.kind })) return false;
    handOff(700);
    powers.cancel();
    dropAuto();
    state.lock = null;
    state.lockTarget = null;
    emit({ type: 'berth', what: 'in', id: b.station.id });
    return true;
  };
  // a home station you're at (the site's own pages): E lands in its bay, the way you'll go in asked as the ship runs
  // in (places/homeBays.js); less motion, or a gunner's seat, and the page's own way in as before
  const homeLandable = () => {
    if (outsized()) return null;
    if (reduced || !flying() || onFoot() || state.crash || state.dive || state.jump || state.auto || approach || gunTake || crossing || props.frozen || dock.phase || ride.gunner() || state.view === 'map') return null;
    return state.at ? homeLand.berth(state.at) : null;
  };
  let homeAgain = false; // (in again from its page, to walk it: the way chosen there, so no chip and no switching it; till the next E)
  let homeEntrySpeed = null; // (how fast the ship was flying as its run in began: the page's arrival flies in at it, pages/Universe.jsx)
  const homePress = () => {
    const b = homeLandable();
    if (!b) return false;
    homeAgain = false;
    if (!dockCode.value) return holdPress('home', b.station.id);
    // (a hull the station's own hangar has no pad for does not come in: it holds off, and says why)
    const tooBig = dock.refuses(b.station, state.kind);
    if (tooBig) {
      if (refusal.press(b.station.id) === 'page') props.onLand?.();
      else state.note = { text: refusal.prompt(b.station.id, tooBig, STATION_ACTS.page), until: wall() + 4 };
      return true;
    }
    const entrySpeed = state.ship?.speed ?? null;
    if (!dock.start({ station: b.station, mouth: b.mouth, ship: state.ship, model: state.model, kind: state.kind, way: homeLand.way, moves: homeLand.moves(b.station.id) })) return false;
    homeEntrySpeed = entrySpeed;
    handOff(900); // (the camera eased over from behind the ship to the run in's own shot, the bay ahead: dockRun.js's approachView)
    homeLand.hold(b.station.id);
    powers.cancel();
    dropAuto();
    state.lock = null;
    state.lockTarget = null;
    heard();
    emit({ type: 'berth', what: 'in', id: b.station.id });
    homeWayTold(b.station);
    return true;
  };
  // the way, as the ship runs in: E, a pad's X, or the chip's own buttons switch it (and the dock reads it at the field)
  const homeWayTold = (station = dock.info()?.station) => station && emit({ type: 'homeWay', on: true, way: homeLand.way, id: station.id, name: station.name, colour: station.colour });
  const homeSwitch = (w = null) => {
    const d = dock.phase === 'runIn' ? dock.info() : null;
    if (!d?.home || homeAgain) return false;
    const way = w ? homeLand.pick(w) : homeLand.flip();
    dock.way(way);
    homeWayTold(d.station);
    heard();
    ctx.invalidate();
    return true;
  };
  // flown into a home station's mouth by hand, nose in: it lands, as E would (places/homeBays.js's fliesIn),
  // where before the bay swung round under you; its code fetched as you came to the station
  const homeFlyIn = () => {
    if (!dockCode.value || !state.ship) return;
    const b = homeLandable();
    if (b && fliesIn(b.mouth, state.ship, noseOf(state.ship))) homePress();
  };
  // a home station's bay as the dock has it (dockStates.js's bayAt): its doors and its lamps (homeBay.js),
  // its word on the HUD, and its sounds as each stage starts, the klaxon again while its lamps go round
  const BAY_SHUT = Object.freeze({ shut: 1, air: 1, alarm: false });
  const BAY_ALARM = Object.freeze({ shut: 0, air: 1, alarm: true });
  let bayWas = null; // { id, stage, air }: as last told
  let klaxonAt = -1e9;
  const homeFilm = () => {
    const d = dock.phase ? dock.info() : null;
    const id = d?.home ?? null;
    // (come in hard, past the mouth, skidding: the bay's lamps go round and its klaxon, its doors still open)
    const rough = d && d.phase === 'runIn' && d.entry && d.entry !== 'slow' && (d.skid || d.shake > 0);
    const bay = d?.bay ?? (rough ? BAY_ALARM : null);
    const t = state.clock;
    if (bayWas?.id && bayWas.id !== id) planetOf[bayWas.id]?.bay?.film(null);
    // (down in it, and on the way back up: shut)
    if (id) planetOf[id]?.bay?.film(bay ?? (d.phase === 'lift' || d.phase === 'inside' || d.phase === 'rise' ? BAY_SHUT : null), t);
    const stage = bay?.stage ?? null;
    const was = bayWas?.stage ?? null;
    if (stage !== was) {
      if (stage === 'shutting' || stage === 'opening') bayDoorSound(stage === 'shutting');
      if (stage === 'pressurising' || stage === 'venting') bayAirSound(stage === 'pressurising');
      if (stage === 'pressurised' || stage === 'open') bayClearSound();
    }
    const told = stage !== was || (bay && Math.abs(bay.air - bayWas.air) >= 0.04);
    // (and how it came in or went out, when not gently: bayEntry.js's)
    // (the way in said on the way in, the way out on the way out: a crash landing is not said again over the
    // launch that follows it)
    const landing = d?.phase === 'runIn' || d?.phase === 'seal' ? (d.entry !== 'slow' ? (d.entry ?? null) : null) : d?.burst ? 'burst' : null;
    if (told && stage) emit({ type: 'homeBay', on: true, stage, air: bay.air, alarm: bay.alarm, name: d.station.name, colour: d.station.colour, landing });
    else if (told) emit({ type: 'homeBay', on: false });
    if (bay?.alarm && t - klaxonAt > 1.15) {
      klaxonAt = t;
      bayKlaxon();
    }
    bayWas = !id ? null : told || !bayWas ? { id, stage, air: bay?.air ?? 0 } : { ...bayWas, id };
  };
  // a ship come into a bay hard, or going out between its doors (places/bayEntry.js): the camera shaken, the
  // rasp of it the step's own (scrapeK, its touch). The sparks off the deck and the doors are the dock's own
  // (places/bayFx.js, carried with the bay): a hit's burst every few frames was a row of explosions each larger
  // than the ship, left behind it as the bay went on round the sun
  const dockFx = () => {
    const d = dock.phase && dock.owns() ? dock.info() : null;
    if (!d || reduced) return;
    if (d.shake > 0) state.shake = Math.max(state.shake, d.shake);
  };
  // back from a page: the ship in the bay's mouth, nose out, and once the dock's code is in, its launch; or, to walk
  // the station (the card's other way back), a little out from the mouth facing in, and once the code's in, the run in
  // as E there runs it, on into the lift and the rooms
  const HOME_AGAIN_OUT = 2; // mouths' radii out: inside its field (dockRun.js's RUN.field), so the stick can't take it back
  const homeOut = () => {
    const { id, way } = homeBack;
    const b = homeLand.outOf(id);
    if (!b || !state.ship) return void (homeBack = null);
    const f = b.mouth.face;
    if (way === 'walk') {
      const out = b.mouth.r * HOME_AGAIN_OUT;
      state.ship = { ...state.ship, x: b.mouth.at[0] + f[0] * out, y: b.mouth.at[1], z: b.mouth.at[2] + f[2] * out, heading: headingTo(-f[0], -f[2]), pitch: 0, bank: 0, speed: 0 };
    } else state.ship = { ...state.ship, x: b.mouth.at[0] - f[0] * 0.5, y: b.mouth.at[1], z: b.mouth.at[2] - f[2] * 0.5, heading: headingTo(f[0], f[2]), pitch: 0, bank: 0, speed: 0 };
    homeBack = { ...b, way };
    dockCode.want();
  };
  const homeLaunch = () => {
    if (!homeBack?.station || !dockCode.value || !state.ship || dock.phase) return;
    const b = homeBack;
    homeBack = null;
    const moves = homeLand.moves(b.station.id);
    if (b.way !== 'walk') {
      if (!dock.launchFrom({ station: b.station, mouth: b.mouth, ship: state.ship, model: state.model, kind: state.kind, moves })) homeLand.hold(null);
      else handOff(700);
      return;
    }
    if (!dock.start({ station: b.station, mouth: b.mouth, ship: state.ship, model: state.model, kind: state.kind, way: 'walk', moves })) return void homeLand.hold(null);
    handOff(700);
    homeLand.hold(b.station.id);
    homeAgain = true;
    emit({ type: 'berth', what: 'in', id: b.station.id });
  };
  // your lead's picture, for the page (places/leadShot.js): taken as they stop at the screen, the camera's way in to it after
  let leadShot = null;
  const shootHome = () => {
    if (leadShot || !post.on) return;
    const who = dock.lead();
    if (!who) return;
    leadShot = import('./places/leadShot')
      .then(({ shootLead }) => shootLead({ renderer, scene, who, like: post.composer.readBuffer }))
      .catch(() => null);
  };

  // L, flying a ship with decks of its own (aboard/): down from the bridge by turbolift to walk them, the ship
  // left where it flies; back up by the same lift (the dock's own board, E at its door)
  const belowable = () => {
    if (!flying() || onFoot() || state.crash || state.dive || state.jump || state.auto || approach || gunTake || crossing || props.frozen || state.at || dock.phase || ride.gunner() || state.view === 'map') return null;
    return aboardOf(state.kind);
  };
  const belowPress = () => {
    const station = belowable();
    if (!station) return false;
    if (!dockCode.value) {
      dockCode.want();
      state.note = { text: ABOARD_WORDS.wait, until: wall() + 2 };
      return true;
    }
    if (!dock.aboard({ station, model: state.model, kind: state.kind })) return false;
    powers.cancel();
    dropAuto();
    state.lock = null;
    state.lockTarget = null;
    emit({ type: 'berth', what: 'in', id: station.id });
    return true;
  };

  // the page told of the dock's phases: out on foot in its rooms (the
  // station's name, the walking keys), back in the ship as it goes up, and
  // the camera eased back behind the ship once it flies again
  let dockWas = null;
  let homeStepping = false;
  const dockChanged = () => {
    if (!dockCode.value && (places.docked() || (state.at && homeLand.berth(state.at)) || aboardOf(state.kind) || wantsDockCode({ going: state.auto?.id, jumping: state.jump?.id, aimed: state.aim, at: state.at, station: (id) => byId(id)?.kind === 'core' }))) dockCode.want(); // (parked by a station, or one picked, aimed at or jumped to: its code fetched before E, places/pressHeld.js; or flying a ship with decks, before L)
    if (homeBack && !homeBack.station && state.ship) homeOut();
    if (homeBack?.station) homeLaunch();
    const info0 = dock.phase === 'inside' && dock.info();
    if (info0?.home && info0.stepping) shootHome();
    // (the page's pill off while you're already on your way to the screen)
    const stepping = Boolean(info0?.home && info0.stepping);
    if (stepping !== homeStepping) emit({ type: 'homeStep', on: (homeStepping = stepping) });
    const now = dock.phase;
    if (now === dockWas) return;
    const was = dockWas;
    dockWas = now;
    const info = dock.info();
    if (was === 'runIn' && info?.station?.type === 'home') emit({ type: 'homeWay', on: false });
    if (now === 'page') {
      const st = info.station;
      const go = (picture) => emit({ type: 'homePage', id: st.home, to: st.to, place: st.name, colour: st.colour, from: info.from, entrySpeed: info.from === 'runIn' ? homeEntrySpeed : null, kind: state.kind, picture: picture ?? null, screen: screenUrl(st.home, tier, document.documentElement.dataset.mode) });
      // (the picture's own wait, at most a moment: the page never held for it)
      if (leadShot && info.from === 'inside') Promise.race([leadShot, new Promise((r) => setTimeout(r, 400))]).then(go);
      else go(null);
      leadShot = null;
    }
    if (now === 'inside') {
      if (pendingDeckRoom && info?.station?.type === 'ship') {
        dock.put({ room: pendingDeckRoom });
        pendingDeckRoom = null;
      }
      const afterPut = dock.info();
      const isAboard = afterPut?.station?.type === 'ship' || falconWalk.hides();
      aboardRoomWas = afterPut?.room ?? null;
      emit({
        type: 'foot',
        id: 'out',
        where: 'station',
        home: afterPut?.station?.type === 'home' ? afterPut.station.home : null,
        colour: afterPut?.station?.colour ?? null,
        aboard: isAboard,
        // (walking a ship from its seat, the way back is that seat's, not a turbolift's: aboard/walks.js's `back`; with
        // the view P is on, for what P says)
        back: falconWalk.hides() && walkOf(falconWalk.kind())?.back ? { ...walkOf(falconWalk.kind()).back, view: falconWalk.mode() } : null,
        room: afterPut?.room ?? null,
        roomName: afterPut?.roomName ?? null,
      });
      emit({ type: 'foot', id: 'arrive', title: afterPut?.station?.name ?? '', sub: afterPut?.roomName ?? '' });
    }
    // (off your feet without a word into the page: “back in the ship” is for the lift up)
    if (was === 'inside') {
      aboardRoomWas = null;
      emit({ type: 'foot', id: now === 'page' ? 'off' : 'in' });
    }
    // (the cruiser's crew out of their seats while their lead walks the station, as on a landing: not
    // Rick seated and walking at once, and the seats' figures, outlined, not drawn under the glass)
    if (state.kind === 'cruiser' && (now === 'inside' || was === 'inside')) seated(now !== 'inside');
    if (was === 'rise' && info?.failed) state.note = { text: info.station?.type === 'ship' ? ABOARD_WORDS.failed : DOCK_WORDS.failed, until: wall() + 3 };
    if (!now) {
      homeLand.hold(null);
      leadShot = null;
      if (was === 'launch' || was === 'runIn') handOff(1200);
      state.lastInput = performance.now();
      emit({ type: 'berth', what: 'out' });
    }
    ctx.invalidate();
  };
  // a stall, the exchange's board or a service you're at, walking a station (places/spots.js): its dialog, the
  // page's (UniverseMap.jsx's StallDialog, the walk held while it's up), with the station's place for its
  // market; the outfitter the Hangar's Shipyard, the page's ('yard', as a dock that opens it)
  const openSpot = () => {
    const d = dock.phase === 'inside' ? dock.info() : null;
    if (!d?.spot) return false;
    if (d.spot.kind === 'shipLift') {
      // (her windows below show where she is: the sun and the world biggest in her sky, ships/whereSheIs.js; the lift clears it on leaving)
      setOutside(outsideHere({ ship: state.ship, sun: SUN.at, bodies: PLANETS.map((p) => ({ id: p.id, at: planetOf[p.id]?.group.position.toArray() ?? p.at, r: p.r, swatch: byId(p.id)?.swatch, air: byId(p.id)?.air?.colour })) }));
      emit({ type: 'shipLift', start: 'hangar' });
      return true;
    }
    if (d.spot.kind === 'commandHolo') {
      letGo(document);
      emit({ type: 'commandHolo', tactical: outsideTactical() });
      return true;
    }
    // (a home station's: an exhibit's card, or the screen, the way on into the page)
    if (d.home) {
      if (d.spot.kind === 'page') return dock.page();
      // (a thing to use, places/homeDo.js: the station's own scene answers, and the page acts on what it says)
      if (d.spot.kind === 'use') return (emit({ type: 'homeUse', id: d.home, ...dock.use() }), true);
      // (someone in the station: their next line, over the HUD's bubble; homeFolk.js's say has them talk)
      if (d.spot.kind === 'talk') {
        emit({ type: 'homeSay', id: d.spot.id, ...d.spot.say() });
        return true;
      }
      emit({ type: 'homeCard', id: d.home, slot: d.spot.slot });
      return true;
    }
    const dest = places.resolve(d.station.id) ?? { id: d.station.id, name: d.station.name };
    if (d.spot.kind === 'yard') {
      emit({ type: 'yard', id: d.station.id, dest });
      return true;
    }
    // (a stall's vendor, by the station and your standing with its ordinary ships, market/haggle.js; the bar's
    // keeper by the station's family; the exchange's board and the other services none)
    const vendor = d.spot.kind === 'stall' ? vendorAt(d.station, standing.value('civil')) : d.spot.kind === 'bar' ? { kind: 'barkeep', family: d.station.family ?? 'own' } : null;
    emit({ type: 'stall', spot: d.spot, dest, vendor, look: d.station.family ?? 'own' });
    return true;
  };
  // the dock's keys while you're in: E or G by the ship gets back in it, or at a stall opens it; P or V out
  // of your eyes, the rest walk
  const dockKey = (e, key, onControl) => {
    if (key === 'e' || key === 'g' || (key === 'enter' && !onControl)) {
      e.preventDefault();
      if (!e.repeat && (dock.board() || openSpot())) heard();
      return;
    }
    if (key === 'v' && (falconWalk.hides() || ownDecks())) {
      // (aboard your own ship: V is back outside, behind it, insideOf.js)
      e.preventDefault();
      if (!e.repeat && vKey()) heard();
      return;
    }
    if (key === 'p' || key === 'v') {
      e.preventDefault();
      if (!e.repeat) dock.first();
      return;
    }
    // (aboard your own ship, a lead with a lightsaber: F lights it and then swings it, R puts it out)
    if (key === 'f' && dock.armed?.()) {
      e.preventDefault();
      if (!e.repeat && dock.strike()) heard();
      return;
    }
    if (key === 'r' && dock.armed?.()?.lit) {
      e.preventDefault();
      if (!e.repeat && dock.sheathe()) heard();
      return;
    }
    // (a home station's: R walks you to its screen, and on through it into the page; I and O are the flight menu's)
    if (key === 'r' && dock.info()?.home) {
      e.preventDefault();
      if (!e.repeat && dock.page()) heard();
      return;
    }
    const k = FOOT_KEYS[key];
    if (!k || e.defaultPrevented) return;
    e.preventDefault();
    held.add(key);
    state.keys[k] = true;
    state.lastInput = performance.now();
    ctx.invalidate();
  };
  // the HUD on foot: the sights where the gun points, brackets on the
  // trooper it's on, the way back to the ship, and your health in the
  // shields' bar
  // (the crosshair on foot is the kit's Reticle, in the middle where the
  // camera's ray goes (footAim.js): the page draws it from 'reticle', sent
  // only when it changes: footReticle, kept with placeHud)
  const placeFootHud = (root) => {
    const info = foot.info();
    const on = Boolean(info) && foot.phase === 'walk' && !props.frozen;
    const ret = reticleState(footReticle, { gun: on && info.gun, hitAt: on && info.landed != null ? -info.landed : null, now: 0, lock: on && info.locked }); // (landed: ms ago)
    if (ret !== footReticle) {
      footReticle = ret;
      emit({ type: 'reticle', state: ret });
    }
    const lock = on ? info.lock : null;
    const v = hudIn;
    v.on = on;
    v.gun = false;
    v.foot = true;
    v.ship = null;
    v.hot = true;
    v.hit = false;
    v.kill = false;
    v.static = state.static > 0;
    v.rect = state.rect;
    v.tanHalf = tanHalf;
    v.h = size.h;
    v.lock = lock;
    v.lockName = lock ? (TROOPS[lock.kind]?.name ?? lock.kind) : '';
    v.lockText = lock ? `${Math.round(lock.dist)} m` : null;
    v.bracket = FOOT_LOCK;
    v.lead = null;
    v.mates = null;
    v.to = null;
    const back = on && info.ship.dist > 30 ? info.ship : null;
    if (back) {
      footBack.at[0] = back.at.x;
      footBack.at[1] = back.at.y;
      footBack.at[2] = back.at.z;
      footBack.name = SHIP_NAMES[state.kind] ?? 'The ship';
      footBack.text = `${Math.round(back.dist)} m`;
      footBack.dist = back.dist;
    }
    v.goal = back ? footBack : null;
    v.navMin = 40;
    v.navMax = 40;
    fillFlight(frame, v, toScreen);
    flightHud.place(root, frame);
  };
  // G at a landing's door (footScene's door()): into the planet's page
  const intoDoor = () => {
    const d = foot.door();
    if (!d) return false;
    props.onOpen?.(d.id);
    return true;
  };
  // the way into the planet's world while the crew are down on it (wayin.js):
  // the HUD's button and Enter, there the whole time, not only at the door
  const wayInNow = () => (footOn() ? wayIn({ id: foot.id, phase: foot.phase, frozen: props.frozen, crashing: Boolean(state.crash) }) : null);
  const intoWorld = () => {
    const w = wayInNow();
    if (!w) return false;
    props.onOpen?.(w.id);
    return true;
  };
  let enterWas = null;
  const placeEnter = () => {
    const el = props.enter?.current;
    if (!el) return;
    const label = wayInNow()?.label ?? '';
    if (label === enterWas) return;
    enterWas = label;
    el.hidden = !label;
    const text = el.querySelector('.universe-wayin-label');
    if (text) text.textContent = label;
  };
  // the line over the map: what G does here
  // the key the player holds, the last used: a pad's X, the keys' E; on a touch screen none (null), the prompt
  // being the button there (universe.css hides its cap on a coarse pointer) and the line said once a note
  const keyCap = () => (state.padSeen ? PAD_ACT.cap : state.touchSeen ? null : 'E');
  let promptWas = null;
  let standOffered = false; // (the prompt says E stands you up: the key does that, whatever else E does here)
  let figureSaid = null; // the line of whoever's near, said or waiting its turn (lib/speech.js)
  const placePrompt = () => {
    const el = props.prompt?.current;
    if (!el) return;
    let text = '';
    let say = null; // (a line someone says to you, { name, line }: nothing for G to do)
    let plain = false; // (a word on the HUD: nothing for G to do either; 'note', one up a moment, which main's first-flight hint gives way to: hud.css)
    let cap = 'G'; // (the key the prompt's for)
    let shown = null; // (the key it says, where that isn't cap: keyCap's)
    const info = footOn() ? foot.info() : null;
    standOffered = false;
    if (props.frozen) text = '';
    else if (radioInFocus && radioHint && !onFoot() && !dock.phase && !state.crash && !state.dive && wall() >= radioReplyUntil) {
      text = radioHint;
      plain = true;
    } else if (state.note && wall() < state.note.until && !onFoot()) {
      text = state.note.text;
      plain = 'note';
    } else if (radioHint && state.padSeen && !onFoot() && !dock.phase && flying() && !state.dive && !state.crash) {
      text = radioHint;
      plain = true;
    } else if (falconWalk.hides()) {
      // (aboard the Falcon: the thing in reach, E's; or what E said of it)
      const d = falconWalk.info();
      text = d.note ?? d.use?.say ?? '';
      if (d.note || !d.use) plain = true;
      else {
        cap = 'E';
        shown = keyCap() ?? 'E';
      }
    } else if (dock.phase) {
      // (docking: running in, the lift's word, a room's name as you walk in, and by the ship the way back into it;
      // the launch says nothing, the ship not yet the pilot's)
      const d = dock.info();
      if (d.phase === 'launch' || d.phase === 'page') text = '';
      else if (d.home && d.phase === 'inside' && d.stepping) {
        text = HOME_WORDS.going(byId(d.home)?.label ?? d.station.name);
        plain = true;
      } else if (d.home && d.phase === 'inside' && d.spot && !d.near) {
        // (an exhibit: E reads it; the screen: E goes into the page)
        text = d.spot.kind === 'page' ? HOME_WORDS.open(byId(d.home)?.label ?? d.station.name) : d.spot.kind === 'use' ? HOME_WORDS.usable(d.spot.verb, d.spot.sign) : d.spot.kind === 'talk' ? HOME_WORDS.talk(d.spot.name) : HOME_WORDS.read(spotSign(d.home, d.spot.slot));
        cap = 'E';
        shown = keyCap() ?? 'E';
      } else if (d.home && d.phase === 'runIn') text = '';
      else if (d.phase === 'inside' && d.near) {
        // (E, as the station's hint says: a pad's X, and a touch screen's tap on it is E's)
        text = d.station.type === 'ship' ? ABOARD_WORDS.bridge : FOOT_WORDS.in(SHIP_NAMES[state.kind]);
        cap = 'E';
        shown = keyCap() ?? 'E';
      } else if (d.phase === 'inside' && d.spot) {
        // (at a stall, the exchange's board or a service, facing it: E, a pad's X or a tap opens it)
        text = d.spot.kind === 'shipLift' ? 'Take lift to hangar bay' : d.spot.kind === 'commandHolo' ? 'Tactical hologram · launch craft' : DOCK_WORDS.at(d.spot.kind, d.spot.sign);
        cap = 'E';
        shown = keyCap() ?? 'E';
      } else if (d.station.type === 'ship') {
        // (your own ship's turbolift: aboard/)
        text = d.phase === 'lift' ? (d.lamps?.round != null ? ABOARD_WORDS.ready : ABOARD_WORDS.down(d.station.name)) : d.phase === 'rise' ? ABOARD_WORDS.up : (d.roomName ?? '');
        plain = true;
      } else {
        text = d.phase === 'runIn' ? DOCK_WORDS.docking(d.station.name) : d.phase === 'lift' ? (d.lamps?.round != null ? DOCK_WORDS.ready : d.goes === 'up' ? DOCK_WORDS.upTo(d.station.name) : DOCK_WORDS.down(d.station.name)) : d.phase === 'rise' ? (d.goes === 'down' ? DOCK_WORDS.downOut : DOCK_WORDS.up) : (d.roomName ?? '');
        plain = true;
      }
    } else if (info && foot.phase === 'walk' && landingReply) {
      say = landingReply.say ?? null;
      text = say ? `${say.name}: \u201c${say.line}\u201d` : landingReply.text;
      plain = true;
    } else if (info && foot.phase === 'walk' && focusedResident && landingPerson) {
      text = contactPrompt(landingPerson.name, { pad: footPad, focused: true, desktop: residentDesktop });
      plain = true;
    } else if (info && foot.phase === 'walk' && info.emote?.open) {
      text = EMOTES.map((id, i) => `${i + 1} ${id}`).join(' · ');
      plain = true;
    } else if (info && foot.phase === 'walk' && info.emote?.fresh && info.emote.on) {
      text = `${info.emote.on[0].toUpperCase()}${info.emote.on.slice(1)} · Z again, hold Z for more`;
      plain = true;
    } else if (info && foot.phase === 'walk' && info.gadget?.fresh) {
      text = `${info.gadget.name} · B for the next`;
      plain = true;
    } else if (info && foot.phase === 'walk' && (info.near?.label || info.ship.near)) {
      // (G, a door or the ship; on a pad its X: footInput.js's FOOT_PRESSES)
      text = info.near?.label ? `Go in · ${info.near.label}` : FOOT_WORDS.in(SHIP_NAMES[state.kind]);
      if (state.padSeen) shown = PAD_ACT.cap;
    }
    else if (info && foot.phase === 'walk' && landingPerson) {
      text = contactPrompt(landingPerson.name, { pad: state.padSeen ? footPad : null });
      if (!state.padSeen) say = info.near?.say ?? null;
      plain = true;
    }
    else if (info && foot.phase === 'walk' && info.near?.say) {
      text = `${info.near.say.name}: “${info.near.say.line}”`;
      say = info.near.say;
    }
    else if (!onFoot() && approach) {
      // (E's run in: going down into it, or in too fast, landing/approach.js)
      text = LAND_WORDS[approach.mode === 'crash' ? 'plunge' : 'approach'](worldName(approach.id) ?? placeName(approach.id));
      plain = true;
    }
    else if (!onFoot() && (podReach() || (state.landable && !state.auto && Math.abs(state.ship?.speed ?? 0) < SHIP.boost && LANDABLE.some((p) => p.id === state.landable)))) {
      // (your cargo pod within reach before a world to fly down into: promptOrder.js; E, a pad's X or a tap takes it)
      const pod = podReach();
      if (promptOrder({ pod: Boolean(pod), landable: true }) === 'pod') {
        text = SIGNS.podPrompt(pod.lots.reduce((n, l) => n + l.n, 0));
        cap = 'E';
        shown = keyCap() ?? 'E'; // (the key it says: X on a pad; data-key stays E, the touch screen's tap)
      } else {
        // (no key for it: flying in is the way in)
        text = `Fly down into the air to enter ${worldName(state.landable) ?? placeName(state.landable)}`;
        plain = true;
      }
    }
    else if (!onFoot() && state.phoneNear && !state.auto && !state.jump && flying()) text = 'Unlock the phone';
    else if (!onFoot() && state.jump?.phase === 'align' && flying()) {
      text = `Coming round to jump · ${destinationById(state.jump.id, places.look)?.name ?? state.jump.name ?? skyName(state.jump.id) ?? ''}`;
      plain = true;
    } else if (dockable()) {
      // (parked by a station with a bay: E docks, places/dockScene.js)
      text = pressHeld.waiting(dockable().station.id) ? DOCK_WORDS.wait : DOCK_WORDS.dock(dockable().station.name); // (a press kept till the code comes: places/pressHeld.js)
      cap = 'E';
      shown = keyCap() ?? 'E';
    } else if (homeLandable()) {
      // (at a home station: E lands in its bay, places/homeBays.js)
      const st = homeLandable().station;
      // (a press kept till the code comes, places/pressHeld.js; a hull its bay refuses, its why and the page, places/refusal.js)
      text = pressHeld.waiting(st.id) ? DOCK_WORDS.wait : ((dockCode.value && refusal.prompt(st.id, dock.refuses(st, state.kind), STATION_ACTS.page)) || HOME_WORDS.land(st.name));
      cap = 'E';
      shown = keyCap() ?? 'E';
    } else if (!onFoot() && flying() && !state.dive && !state.auto && !state.jump && !state.at && thingPlay.near()) {
      // (never under a dive: its shots hold for the flight, and nothing is offered while they do)
      // (a thing in space or a generated planet near enough to act on: E does it, things/index.js's
      // press; nearer to hand than a star on the nose, so before J's line)
      const near = thingPlay.near();
      text = `${THINGS.verb[near.verb] ?? near.verb}${near.name ? ` · ${near.name}` : ''}${THINGS.graded(near.grade)}`;
      cap = 'E';
      shown = keyCap() ?? 'E'; // (the key it says: X on a pad; data-key stays E, the touch screen's tap)
    } else if (standable()) {
      // (in the Falcon's pilot's seat: E stands you up to walk the ship, aboard/falconWalk.js)
      text = falconWalk.ready(state.kind) ? 'Stand up and walk the ship' : WALK_WORDS.standing;
      standOffered = falconWalk.ready(state.kind);
      cap = 'E';
      shown = keyCap() ?? 'E';
      if (!falconWalk.ready(state.kind)) plain = true;
    } else if (!onFoot() && flying() && !state.auto && !state.jump && !state.at && homeFlyTo()) {
      // (in the home system: the station's name aimed at, or at the start Home, homeMarks.js; E flies there)
      text = STATION_ACTS.fly(byId(homeFlyTo())?.label ?? '');
      cap = 'E';
      shown = keyCap() ?? 'E';
    } else if (!onFoot() && state.aim && state.aimTorn && !state.jump && flying()) {
      // (where a star the Maw has torn up was: no J, and when it re-forms)
      text = `${skyName(state.aim) ?? destinationById(state.aim, places.look)?.name ?? state.aim} · ${CHART_WORDS.torn(mawEats.until(state.aimTorn))}`;
      plain = true;
    } else if (!onFoot() && state.aim && !state.jump && flying()) {
      // (the star the nose is on, or a field: J jumps to it; a scanned rich field says so, cargo/oreLabel.js)
      const aimed = destinationById(state.aim, places.look);
      text = `Jump · ${(aimed && oreLabel.label(aimed)) ?? skyName(state.aim) ?? state.aim}`;
      cap = state.padSeen ? PAD_CAPS.jump : 'J';
    } else if (!onFoot() && flying() && !state.auto && !state.jump && flagship && canDockFlagship(state.ship, flagship, state.kind).near) {
      text = 'Dock in Star Destroyer bay';
      cap = 'E';
      shown = keyCap() ?? 'E';
    } else if (belowable()) {
      // (a ship with decks of its own, nothing nearer to hand: L goes below)
      text = ABOARD_WORDS.below;
      cap = 'L';
    }
    if (!text && radioHint && !props.frozen && !onFoot() && !dock.phase && flying() && !state.dive && !state.crash) {
      text = radioHint;
      plain = true;
    }
    if (`${cap}|${shown}|${text}` === promptWas) return;
    promptWas = `${cap}|${shown}|${text}`;
    // what they say, in their own voice where it's been made (landings/voicelines.js); walking off stops it, and only it
    figureSaid?.stop();
    figureSaid = say ? sayVoiced(figureVoice(say), say.line) : null;
    // the key first, as a real cap (read with the words), unless there's no
    // key to press: a word on the HUD, someone talking
    if (text && !plain && !say) {
      const key = document.createElement('kbd');
      key.className = 'hud-cap map-key universe-prompt-key';
      key.textContent = shown ?? cap;
      el.replaceChildren(key, document.createTextNode(text));
    } else el.textContent = text;
    for (const [k, on] of Object.entries({ on: text, say, plain, note: plain === 'note' })) el.toggleAttribute(`data-${k}`, Boolean(on));
    // (which key: a touch screen leaves J's line out, the Jump button saying it)
    if (text && !plain && !say) el.dataset.key = cap;
    else delete el.dataset.key;
  };

  // ── Frames ──
  const still = () => reduced || state.low;
  let last = 0;
  // (a dive’s pose, written over each frame of it rather than made anew)
  const divePose = { target: [0, 0, 0], dist: 1, pitch: 0 };
  const diveTo = [0, 0, 0];

  // The finish (post.js): grain and the edges' aberration with the boost's
  // rush and a hit; the glare in the lens (lib/three/flare) of the two stars
  // that light you (lighting.js's key and fill, where the fill is a star: two
  // suns, two flares), each hidden by whatever's between the eye and it, the
  // ship too, as strong as the star's light is where you are, and gone at
  // the pace's step 2 or on a low tier; and the exposure easing with how
  // much of the frame they fill (lib/three/exposure). Not on foot: the
  // landing has its own sky.
  const flares = tier === 'low' ? [] : [createFlare({ small }), createFlare({ small })];
  for (const f of flares) camera.add(f.group);
  const starOf = Object.fromEntries(LIT_STARS.map((st) => [st.id, st]));
  const shipSolid = { at: [0, 0, 0], r: 0 };
  const lensCover = createLensCover([...SOLIDS, shipSolid, play.eclipseSolid], () => expanse.bodies());
  const starAt = new THREE.Vector3();
  const eyeAt = new THREE.Vector3();
  const halfTan = () => Math.tan((camera.fov * Math.PI) / 360);
  // (lib/three/filmTone.js: Astra's exposure on the map's own unit, a white face in the key's full light, and
  // held there: one exposure everywhere, as Astra holds one)
  const CARD = exposureOf(KEY_FULL);
  let exposure = CARD;
  // the key star's light in the dust round you, and the shadows through it of what stands in that light
  // (dustLight.js, lib/three/light/shafts.js): whole in the belt and a nebula's gas, a trace in open space;
  // none on low, over the chart or on foot, and gone at the pace's step 2 (post.js's shafts)
  const dustLit = createDustLight();
  const dusty = { sun: SUN.at, clouds: WONDERS.filter((w) => w.kind === 'nebula').map((w) => ({ at: w.at, r: w.cloud ?? w.r })) };
  const shaft = { ndc: [0, 0], size: 0, dist: 0, radius: 0, detail: device().detail, colour: [0, 0, 0] };
  const shaftTint = new THREE.Color();
  let shaftHold = null; // (DEV: the gain held, 0 for none: the same frame with and without)
  const finish = (dt, rush) => {
    post.grain(grainFor({ rush, reduced }) * video.grain);
    ownLook.aberration = aberrationFor({ rush, hit: reduced ? 0 : state.hurt, tier, base: 0 });
    post.aberration(mixPost(ownLook, powerLook, mixedLook).aberration * video.aberration);
    let share = 0;
    const s = state.ship;
    shipSolid.r = s ? LENGTH * 0.45 * (state.model?.size ?? 1) : 0;
    if (s) shipSolid.at = [s.x, s.y, s.z];
    camera.getWorldPosition(eyeAt);
    const eye = map.worldToLocal(eyeAt.clone()).toArray();
    let shaftWant = 0;
    let shaftStar = null;
    [litBy.key, litBy.fill].forEach((light, i) => {
      const star = lensStar(light, starOf, lightsNow);
      let size = 0;
      let ndc = [0, 0];
      let weight = 0;
      if (star && !onFoot()) {
        map.localToWorld(starAt.set(...star.at));
        const dist = starAt.distanceTo(eyeAt);
        // A star beyond the far plane still shines into the lens.
        starAt.applyMatrix4(camera.matrixWorldInverse);
        if (starAt.z < -camera.near) {
          starAt.applyMatrix4(camera.projectionMatrix);
          ndc = [starAt.x, starAt.y];
          // Match the disc on the sky. A distant point has no separate lens glare.
          const radius = star.id === 'sun' ? solarRadius(dist) : star.r;
          size = radius / Math.sqrt(Math.max(1e-6, dist * dist - radius * radius)) / halfTan();
          const hidden = lensCover(eye, star, radius);
          // (as strong as its light is here: a far star a glint, not a glare)
          const id = star.id === 'twins-2' ? 'twins' : star.id;
          const local = id === 'sun' ? 1 : 1 - (landmarks.kOf(id) ?? farStars.kOf(id) ?? 0);
          const k = Math.min(1, light.strength / KEY_FULL) * local;
          share += sunShareOf({ ndc, size }) * (1 - hidden) * k;
          // (half as strong over the map, which is a chart, not a place you're in)
          weight = post.flareOn ? flareWeight({ ndc, occluded: hidden, size }) * k * (flying() && state.view !== 'map' ? 1 : 0.5) : 0;
          if (play.eclipse && star.id === play.eclipse.star.id) weight *= 1 - ECLIPSE.dim * play.eclipseK; // (the moon over it)
          if (i === 0) {
            // (the key's alone: by the dust where the eye is, how much of the star is on the frame and how strong its light is here)
            shaftWant = gainOf({ medium: mediumAt(eye, dusty), fade: frameFade(ndc, size), share: k, flying: flying() && state.view !== 'map' });
            shaftStar = star;
            shaft.ndc = ndc;
            shaft.size = size;
            shaft.dist = dist;
            shaft.radius = radius;
          }
        }
      }
      flares[i]?.set({ ndc, size, weight, colour: star?.colour ?? null, camera });
    });
    // on foot, the landing's sun glares in the lens by day (landings/sky.js:
    // its disc a little over 0.03 radians across), the first flare's
    const sky = footOn() ? foot.sky : null;
    if (sky && flares[0]) {
      let weight = 0;
      let ndc = [0, 0];
      starAt.copy(sky.sun).transformDirection(map.matrixWorld).multiplyScalar(camera.far * 0.5).add(eyeAt).project(camera); // (inside what the camera draws: footCamera's reach)
      if (starAt.z < 1 && sky.day > 0.02) {
        ndc = [starAt.x, starAt.y];
        weight = post.flareOn ? flareWeight({ ndc, size: 0.032 / halfTan() }) * sky.day : 0;
      }
      flares[0].set({ ndc, weight, colour: '#fff1d6', camera });
    }
    const shaftGain = shaftHold ?? dustLit.update({ want: shaftWant, dt, reduced });
    if (shaftStar && shaftGain > 0.004) {
      shaftTint.set(shaftStar.colour).multiplyScalar(DUST.strength * shaftGain);
      shaft.colour[0] = shaftTint.r;
      shaft.colour[1] = shaftTint.g;
      shaft.colour[2] = shaftTint.b;
      post.shafts(shaft);
    } else post.shafts(null);
    share = Math.min(1, share);
    exposure = meteredExposure({ key: litBy.key.strength, full: KEY_FULL, sunShare: share, last: exposure, dt, reduced });
    // (in a home station: its room's grade, places/homeLights.js; and while a ship lands in a station's own hangar,
    // drawn in the station's space with the ship still flown: the dock's indoors(), with the place's own glare)
    ownLook.exposure = onFoot() || dock.indoors() ? (dock.exposure() ?? 1) * CARD : exposure;
    post.place(dock.glare() ?? 1);
    post.occlusion?.(dock.occlusion?.() ?? null); // (a station's own rooms: their corners' contact shade)
    post.exposure(mixPost(ownLook, powerLook, mixedLook).exposure * seatLight * film.now().exposure); // (dimmed between the seats: lib/flight/seatSwap.js)
  };

  // The scene's lights from the stars (lighting.js), at where the camera is:
  // the key and the fill turned to come from the stars that light it, each
  // eased (the way by 2 radians a second on the sphere, in the map's own axes and then turned with the
  // map, so a turn of the ship never leaves the light behind its star and no turn can strand it:
  // lib/three/light/turn.js; the colour 2 a second on each part, so flying
  // from the home sun to Ember the light turns orange over the trip), the
  // ambient tinted in a nebula; and every planet's sun turned with the map.
  // A supernova's flash is a star while it burns. All at once on the first
  // frame and under reduced motion.
  const lightNow = { key: new THREE.Vector3().copy(LIGHT), fill: new THREE.Vector3(0.7, -0.4, -0.3).normalize(), keyMap: new THREE.Vector3().copy(LIGHT), fillMap: new THREE.Vector3(0.7, -0.4, -0.3).normalize(), first: true }; // (key, fill: the way toward each in the world; keyMap, fillMap: in the map's axes, where they are eased)
  const dayLight = { key: [0, 0, 0], fill: [0, 0, 0], ambient: [0, 0, 0] };
  const rushSeat = [0.5, 0.5]; // (the rush's middle from the pilot's seat)
  // (what lit the last frame: the flares are drawn for its key and fill)
  let litBy = { key: null, fill: null };
  let envStar = null; // (the star the reflections' glow was made for)
  // on foot by day, what everything reflects and is lit by is the sky it stands under,
  // not space's star field (landings/skyEnv.js; space's back as the day goes or you leave)
  const skyLight = createSkyLight({ renderer, scene, space: () => env.texture });
  // a world between the ship and the star that lights it: its shadow on the ship (keyShade.js)
  const keyShade = createKeyShade({ solids: SOLIDS, lights: LIGHTS.map((o) => o.id), airOf: (id) => (byId(id)?.airless ? null : (byId(id)?.air ?? null)), generated: () => expanse.bodies() });
  const shadeEye = [0, 0, 0];
  const backLight = { dir: lightNow.key, strength: 1 }; // (the key behind the ship: its rim, livery.js)
  const smokeLight = { dir: new THREE.Vector3(0, 1, 0), colour: new THREE.Color(), ambient: new THREE.Color() }; // (what lights a crash's smoke: crashSmoke.js)
  // (what a world's shadow took from the key at the ship, a channel at a time, given back to the worlds)
  const fixOf = (c) => Math.min(200, (keyFull.color[c] * keyFull.intensity) / Math.max(1e-4, key.color[c] * key.intensity));
  const lightTo = new THREE.Vector3();
  const footSun = new THREE.Vector3(); // (the landed planet's, for the crew's day: its own vector, kept)
  const lightColour = new THREE.Color();
  const rimLight = new THREE.Color();
  const tint = (c, to, k) => {
    c.r += Math.max(-k, Math.min(k, to.r - c.r));
    c.g += Math.max(-k, Math.min(k, to.g - c.g));
    c.b += Math.max(-k, Math.min(k, to.b - c.b));
  };
  const nearest = planets.map((p) => ({ p, d: 0 }));
  const byNear = (a, b) => a.d - b.d;
  const camAt = [0, 0, 0];
  const lights = (dt) => {
    // what metal reflects turns with the map, as the sky and the lights do:
    // made once in world axes, the star's glint and the Milky Way slid
    // round the hull against the light whenever the map turned under it
    scene.environmentRotation.y = state.yaw;
    for (const p of planets) {
      const s = sunInMap[p.id];
      p.sun.set(s[0], s[1], s[2]).applyAxisAngle(Y_AXIS, state.yaw);
    }
    // the two planets nearest the camera have their ground come up in detail
    // as it nears them (planets.js); the rest needn't work it out
    for (const n of nearest) {
      const at = POSITIONS[n.p.id];
      n.d = Math.hypot(camLocal.x - at[0], camLocal.y - at[1], camLocal.z - at[2]) / n.p.radius;
    }
    // (a comparator, a loop and the camera's place kept: this runs every frame)
    nearest.sort(byNear);
    for (let i = 0; i < nearest.length; i++) nearest[i].p.near(i < 2 ? nearest[i].d : 1e9);
    const nv = novae.nova();
    const nova = nv && nv.k > 0.05 ? { at: nv.at.toArray ? nv.at.toArray() : nv.at, colour: '#ffffff', strength: 3 * nv.k } : null;
    const l = lightAt(camLocal.toArray(camAt), { nova, stars: lightsHere(), space: spaceLightAt(camAt) }); // (and the shade leans to the colour of the space you're in)
    litBy = l;
    const keyStar = starOf[l.key.id] ?? lightsNow.find((o) => o.id === l.key.id) ?? null;
    mapSky.setSun(l.key, keyStar, camAt);
    // what metal reflects made again round the new key when the star that
    // lights you changes (a few ms, and only crossing from one star's
    // neighbourhood to another's): its glow where the star is, in its colour
    if (l.key.id !== envStar && !lightNow.first) {
      envStar = l.key.id;
      // (made in the map's axes, and turned with the map below)
      const next = envMaker.make({ light: lightTo.set(...l.key.dir).negate(), colour: l.key.colour });
      scene.environment = next.texture;
      env.dispose();
      env = next;
    } else if (lightNow.first) envStar = l.key.id;
    // (eased as you fly from one star's light into another's; at once after a leap: lighting.js's keyEase. The same
    // step turns the key and the fill, and brings their colours and the key's strength to the new place's)
    const k = keyTurn({ dt, from: lightNow.at, to: camAt, first: lightNow.first, reduced });
    lightNow.at = lightNow.at ?? [0, 0, 0];
    lightNow.at[0] = camAt[0];
    lightNow.at[1] = camAt[1];
    lightNow.at[2] = camAt[2];
    lightNow.first = false;
    // (the way toward each light, in the world's axes: back along the way its light goes)
    lightNow.key.copy(turnToward(lightNow.keyMap, lightTo.set(...l.key.dir).negate(), k)).applyAxisAngle(Y_AXIS, state.yaw);
    lightNow.fill.copy(turnToward(lightNow.fillMap, lightTo.set(...l.fill.dir).negate(), k)).applyAxisAngle(Y_AXIS, state.yaw);
    key.position.copy(lightNow.key).multiplyScalar(50);
    keyW.value.copy(lightNow.key);
    fill.position.copy(lightNow.fill).multiplyScalar(50);
    // (on the ground by day, in the sky's colours, not the star's: landings/daylight.js)
    const day = daylit(l, footOn() ? foot.sky : null, dayLight);
    tint(keyFull.color, lightColour.setRGB(...day.key), k);
    tint(fill.color, lightColour.setRGB(...day.fill), k);
    // (dimmed by a moon across it: the eclipse)
    const covered = play.eclipse && l.key.id === play.eclipse.star.id ? 1 - ECLIPSE.dim * play.eclipseK : 1;
    keyFull.intensity += Math.max(-k, Math.min(k, l.key.strength * covered - keyFull.intensity));
    // (under a day sky the fill, a star's from below and behind, gives way to the sky's own light)
    const skyOn = skyLight.step(footOn() ? foot.sky : null, { key: keyFull.intensity, ground: foot.sky?.ground, dt });
    setToonSky(scene, skyOn); // (and in a drawn figure's shade: lib/three/toonSky.js; nought off the ground, where the probe lights it)
    // (out in space a fill with no star behind it is no light at all: only a second star's own stays)
    // (in a station: inside its rooms, hides(), or in its own hangar as a ship lands or launches, indoors(): the
    // station's light then, its ambient and fill, as spaceLit.frame below reads it)
    inSpace = !footOn() && !dock.hides() && !dock.indoors();
    const fillTo = inSpace && l.fill.id === null ? 0 : l.fill.strength * (skyOn ? 1 - foot.sky.day : 1);
    fill.intensity += Math.max(-k, Math.min(k, fillTo - fill.intensity));
    // and a world between the ship and its star: its shadow, the key dimmed and
    // tinted at the ship (never quite nothing: bodyLight.js's fix divides by it),
    // not on foot, where the key is the ground's day
    const sh = state.ship;
    shadeEye[0] = sh ? sh.x : camAt[0];
    shadeEye[1] = sh ? sh.y : camAt[1];
    shadeEye[2] = sh ? sh.z : camAt[2];
    const shadow = keyShade.update({ eye: shadeEye, star: footOn() ? null : keyStar, dt, reduced });
    key.color.copy(keyFull.color).multiply(shadow.colour);
    key.intensity = keyFull.intensity * Math.max(0.01, shadow.gain);
    keyFix.value.setRGB(fixOf('r'), fixOf('g'), fixOf('b'));
    // each world in its own star's light by how far out it is, whatever the key is where the camera is
    for (const p of planets) {
      const sys = systemOf(p.id);
      worldLit[p.id].value = (KEY_FULL * sys.share * (covered < 1 && sys.light === l.key.id ? covered : 1)) / Math.max(0.05, keyFull.intensity);
    }
    // (the ambient lights a world's ground and a station's inside; out in space the shade is the sky's own)
    ambient.color.setRGB(...day.ambient);
    ambient.intensity = inSpace ? 0 : 1;
    // (the styles that read the light or the screen: Cybertron's seams, Dot Matrix's dither)
    for (const p of planets) p.light(key.color, post.ratio);
    // and your ship's edges catch the fill's light, so it stands off the dark
    // (livery.js: in the key's complement, so the outline is a line of light)
    // and the key's own light round them from behind, the star beyond the ship (liveryCore.js's BACK)
    backLight.strength = key.intensity;
    // (the fill's light as it stands: none where there is no fill, so no edge is lit by nothing)
    const fillThere = inSpace && l.fill.id === null ? Math.min(1, fill.intensity / Math.max(l.fill.strength, 1e-3)) : 1;
    rimLight.copy(fill.color).multiplyScalar(fillThere);
    state.model?.rim({ colour: rimLight, dir: lightNow.fill, key: key.color, back: backLight, shade: inSpace && LIT.hullFill ? 1 : 0, there: fillThere }); // (a hull's own light in its shade, in space: liveryCore.js's HULL_FILL)
    capitalLight.rim({ colour: rimLight, dir: lightNow.fill, key: key.color, back: backLight, shade: inSpace && LIT.hullFill ? 1 : 0, there: fillThere });
    // a crash's smoke and dust lit as a lit surface is (three's Lambert: the light over π), from the
    // key's star where the camera is, in the map's frame (the impact's near it), shadow and all
    smokeLight.dir.set(-l.key.dir[0], -l.key.dir[1], -l.key.dir[2]);
    smokeLight.colour.copy(key.color).multiplyScalar(key.intensity / Math.PI);
    const own = skyLevel();
    if (own) smokeLight.ambient.setRGB(own[0] / Math.PI, own[1] / Math.PI, own[2] / Math.PI);
    else smokeLight.ambient.copy(ambient.color).multiplyScalar(ambient.intensity / Math.PI);
    crashFx.light(smokeLight);
    pops.light(smokeLight);
  };

  // the runtime’s quality level on everything that follows it (./qualityStep.js)
  // (a step costs nothing to take or undo: no pass's buffers made again, no shader made in the flight. High and
  // Ultra keep their sharpness at every step, as the runtime's pace holds them, lib/device's holdsSharp, till the
  // floor: each softer step had the post's 4K buffers, its multisampling and its glow's made again mid-flight)
  const paceTo = (level) => {
    const at = stepAt(level, { tier, low: state.low });
    adaptiveSharpness = at.floor || !holdsSharp() ? at.sharpness : 1;
    updateSharpness();
    post.setLevel(at.step);
    blasts.setMode(at.blasts);
    // (the rocks' relief flat from the pace's step 3, and back: lib/three/rock)
    ROCK_RELIEF.value = at.relief;
    // (the planets' ground detail goes at the pace's step 2 and their clouds' shadows at 3, uniforms both, and
    // they come back; their real air stays for the old halo, a mesh never drawn till then whose shaders were
    // made in the flight, but at the floor)
    for (const p of planets) {
      p.setLevel(at.step);
      if (!at.floor) p.setAir?.('shell');
    }
    expanse.setStep(at.step, at.floor);
    places.setStep(at.step, at.floor);
    events.setStep(at.step, at.floor); // (the events at once: budget.js)
    deep.nebulae.setLevel(at.step); // (less work near: budget.js's nebulaAtStep, off a slotted cloud's pixels)
    mapSky.setStep(at.step); // (its makings in the open in finer strips: mapSky.js)
    spaceLit.setStep(at.step, at.floor); // (the live probe, then the lights; the shadow's map made again at the floor alone: ./spaceLight.js)
    return at;
  };
  // The hand-made worlds that go round their stars (systems.js's MOVERS), put where the shared
  // clock has them before anything in the frame reads a place: each world's group, the way to its
  // star (its day side, and the foot scene's day), and the ship carried with the world it is at,
  // flying, landing or on foot (worldCarry.js). Held at a pose, the worlds are at the pose's own
  // time (0: where they were laid, so a pose's picture is the same on any day) and the ship is
  // left where the pose put it; let go, it is carried from where the hold began.
  const worldCarry = createWorldCarry();
  let worldSkew = 0; // (a check's, in development: the worlds' clock moved on by so many seconds, __universe().worldsBy)
  const worldClock = () => (state.held ? (state.held.t ?? 0) : (reduced ? worldT0 : spaceTime(Date.now())) + worldSkew);
  let sunsAt = -Infinity;
  // (a wonder that is a world, Aurelia, Glacia or the Wanderer, has its own `at` moved by setWorldsTime and is
  // drawn by deepspace.js, which follows it; the bodies are the scene's own planets)
  const bodyMovers = MOVERS.filter((id) => planetOf[id]);
  const placeWorlds = (wt) => {
    state.worldT = setWorldsTime(wt);
    for (const id of bodyMovers) planetOf[id].group.position.set(...POSITIONS[id]);
    // (a world's star swings round it once a year: looked up again a second or so apart)
    if (Math.abs(wt - sunsAt) < 1) return;
    sunsAt = wt;
    for (const id of bodyMovers) {
      const to = sunFor(id);
      const s = sunInMap[id];
      s[0] = to[0];
      s[1] = to[1];
      s[2] = to[2];
    }
  };
  // (the deep stars' planets and the Twins go round on the same clock: setWorldsTime moves them, and the
  // ship is carried with a deep star's planet as with a world, worldCarry.js's deepBody)
  const moveWorlds = (dt) => {
    if (!MOVERS.length && !DEEP_MOVERS.length) return;
    const wt = worldClock();
    if (wt !== state.worldT) placeWorlds(wt);
    foot.follow(); // (down on one of them: its ground, your ship and the camera go with it, footScene.js)
    if (remover && remover.phase !== 'gone') {
      // (the Planet Remover beside one: it keeps its place by the planet, and its aim on it)
      const at = POSITIONS[remover.planet];
      removerGone.set(at[0], at[1], at[2]).sub(removerFrom);
      if (removerGone.lengthSq() > 0) {
        removerView.carry(removerGone);
        removerFrom.add(removerGone);
      }
    }
    if (!state.held && state.ship) {
      if (state.carryFrom != null) worldCarry.since(state.carryFrom);
      state.carryFrom = null;
      state.ship = worldCarry.step(state.ship, { here: footOn() ? foot.id : state.at, going: state.jump?.id ?? state.auto?.id ?? state.pending?.id ?? null, t: wt, dt });
      state.beside = worldCarry.beside();
    }
  };

  let unseen = false; // (this beat is under a cover that hides the page whole, the runtime says: stepped, its picture left out; set by the handle's render)
  // what Wave 2's session is handed each drawn frame, in the map's own axes: the flown ship, the four worlds nearest it, the eye
  // (asked only while the session has a live tracer or reflections, rtPt.isActive(): never on WebGL 2, the map's;
  // one state refilled, its ship and four worlds kept, so a frame makes no garbage, 2026-12-19)
  const RT_NEAR = 4;
  const rtShip = { id: 'you', kind: null, position: [0, 0, 0], throttle: 0 };
  const rtWorlds = Array.from({ length: RT_NEAR }, () => ({ id: null, position: [0, 0, 0], radius: 0 }));
  const rtNear = [];
  const rtD = new Float64Array(RT_NEAR);
  const rtState = { ships: [], planets: [], reference: [0, 0, 0], boosting: false, speed: 0 };
  const rtStateNow = () => {
    const s = state.ship;
    const at = s ? rtAt.set(s.x, s.y, s.z) : rtAt.copy(camLocal);
    // (the four worlds nearest, by insertion: no list made and sorted a frame)
    rtNear.length = 0;
    for (let j = 0; j < planets.length; j++) {
      const p = planets[j];
      const d = p.group.position.distanceToSquared(at);
      let i = rtNear.length;
      if (i === RT_NEAR && d >= rtD[RT_NEAR - 1]) continue;
      if (i === RT_NEAR) i -= 1;
      else rtNear.push(p);
      for (; i > 0 && rtD[i - 1] > d; i--) {
        rtNear[i] = rtNear[i - 1];
        rtD[i] = rtD[i - 1];
      }
      rtNear[i] = p;
      rtD[i] = d;
    }
    rtState.planets.length = rtNear.length;
    for (let i = 0; i < rtNear.length; i++) {
      const w = rtWorlds[i];
      w.id = rtNear[i].id;
      rtNear[i].group.position.toArray(w.position);
      w.radius = rtNear[i].radius;
      rtState.planets[i] = w;
    }
    rtState.ships.length = 0;
    if (s) {
      rtShip.kind = state.kind;
      at.toArray(rtShip.position);
      rtShip.throttle = throttleSet.set;
      rtState.ships.push(rtShip);
    }
    camLocal.toArray(rtState.reference);
    rtState.boosting = Boolean(state.boosting);
    rtState.speed = s?.speed ?? 0;
    return rtState;
  };
  // a frame traced by Wave 2's session, where it has anything live to trace with (or else the post draws it)
  let pictureDt = 0; // (this frame's, for the draw below, made once: render sets them)
  let pictureNow = 0;
  let frozeDrawn = false; // (a frame drawn since the page froze the map: render's frozenHeld)
  const rtFrame = { dt: 0, width: 0, height: 0, nowMs: 0, state: null };
  const rtDrew = (dt, now) => {
    if (!rtPt.isActive()) return false;
    rtFrame.dt = dt;
    rtFrame.width = size.w;
    rtFrame.height = size.h;
    rtFrame.nowMs = now;
    rtFrame.state = rtStateNow();
    return rtPt.step(rtFrame).renderedPathTraced;
  };
  // (the frame's picture: aboard the Falcon its inside, or Wave 2's trace, or the post; inside the space light's
  // draw, which fits the ship's shadow and draws its probe's face round it. Made once, not two closures a frame)
  const drawPicture = () => (falconWalk.hides() && falconWalk.draw(camera, size.w, size.h, renderer.getPixelRatio())) || rtDrew(pictureDt, pictureNow) || post.render(size.w, size.h);
  const drawLit = () => spaceLit.draw(drawPicture);
  function render(ms, now) {
    const dt = ms / 1000;
    const sinceMs = lastNow ? now - lastNow : ms;
    state.catchUp = clampFlightStep(dt, catchUp(ms, sinceMs), sinceMs, flightStep).k; // (how far the frame's time is behind the wall clock's: the ship's step keeps up, MAX_FLIGHT_STEP at most)
    hitchHeld = flightStep.hitch ? HITCH_SETTLE : Math.max(0, hitchHeld - 1); // (after a spike: no dive, no crash set going, fly())
    lastNow = now;
    const elapsed = (now - t0) / 1000;
    const t = reduced ? 0 : state.low ? state.tLow : elapsed;
    // The quality floor parks orbits. Stars can still flow on frames already being drawn.
    const plasmaTime = reduced || state.held ? 0 : elapsed;
    // (and so do the portals and the gate to the galaxy, and what they do on
    // their own, portalShow.js: parked with the orbits, a portal froze
    // mid-swirl for the rest of the visit)
    const portalTime = plasmaTime;
    // (the worlds, the deep stars' planets and the Twins' suns where the worlds' clock has them: their solids
    // where they're drawn, deep.js)
    moveWorlds(dt);
    if (!state.pose && !flying()) {
      // first frame: straight onto a universe from a link; the overview
      // drifts in from a little further out (flying, it's below)
      if (state.sel) {
        state.yaw = frontYaw(state.sel);
        state.yawTo = null;
        map.rotation.y = state.yaw;
        map.updateMatrixWorld();
      } else state.yaw = overviewYaw(size, state.rect);
      const to = goal();
      if (state.sel || reduced) state.pose = to;
      else {
        state.pose = { target: [...(state.overview?.target ?? to.target)], dist: (state.overview?.dist ?? to.dist) * 1.35, pitch: state.overview?.pitch ?? to.pitch };
        state.flight = startFlight(state.pose, now, 1800);
      }
    }
    if (!flying() && !state.drag && state.yawTo !== null && !reduced) {
      // swing round with the camera's flight
      const left = state.yawTo - state.yaw;
      state.yaw += left * clamp01((ms / 1000) * 2.6);
      if (Math.abs(left) < 0.002) {
        state.yaw = state.yawTo;
        state.yawTo = null;
      }
    }
    if (!flying() && !state.drag && state.vel && !reduced) {
      state.yaw += state.vel * ms;
      state.vel *= 0.0035 ** (ms / 1000);
      if (Math.abs(state.vel) < 2e-6) state.vel = 0;
    }
    const nowMs = state.held || reduced ? 0 : Date.now();
    state.spaceT = spaceTime(nowMs);
    if (rising.id) {
      // (the first frame drawn of a ship back up out of a planet's flight: over its air where the planet is now)
      const pose = places.rise(rising.id, state.spaceT);
      rising.id = null;
      if (pose && state.ship) {
        state.ship = { ...state.ship, x: pose.x, y: pose.y, z: pose.z, heading: pose.heading, speed: Math.max(state.ship.speed ?? 0, pose.speed) };
        state.carryT = state.spaceT;
      }
    }
    let moving = false;
    capitalNear = null;
    // (seated as a gunner, the ship is the pilot's, ridden: ride/ride.js)
    ride.tick(now, net, { flying: flying() && !onFoot() && !state.crash && !state.dive && !props.frozen, kind: state.kind, jump: Boolean(state.jump), who: playing.kind === state.kind ? playing.who : null }, state.ship);
    fightSteps(dt, state.catchUp, sightStep); // (this frame's fight, as adventure() will step it: the sight's lead is taken from where it carries the lock)
    if (state.dive?.generated) moving = landing.ride(dt, t);
    else if (flying() && !state.dive && !props.frozen) moving = dock.hides() ? dockFrame(dt) : footOn() ? footFrame(dt, t) : (ride.seated() === 'gunner' && ride.drive(state.ship, dt, now, net, ride.solo() ? { dt: feel.step(dt), foes: hunters?.targets ?? [], shield: state.shield } : null)) || fly(feel.step(dt), t); // (slowed a moment by a hitstop)
    // (a frame the ship didn't fly, landed, on foot, put away: the missile lock lets go, and its note with it)
    if (state.missile.flew) state.missile.flew = false;
    else {
      state.incoming = null; // (and no missile's warning)
      if (state.missile.state !== 'none') {
        stepMissileLock(state.missile, null, 0);
        missileLockSound(LOCK_QUIET, true);
      }
    }
    if (ride.gunner()) moving = ride.step(dt, now, state.ship, ride.solo() ? [...pilots.targets, ...(hunters?.targets ?? [])] : pilots.targets) ?? true;
    else if (footOn()) footFrame(0, t); // (frozen: held where it is)
    else if (dock.hides()) dockFrame(0);
    // (alone on the guns, a fight finds you where the director would send one: its hunt, unforced, after a few quiet seconds)
    if (ride.solo() && hunters && !hunters.active && !state.crash) {
      soloQuiet += dt;
      if (soloQuiet > SOLO_QUIET) {
        soloQuiet = 0;
        events.happen('hunt', state.ship);
      }
    } else soloQuiet = 0;
    if (onFoot() || !flying() || state.dive || props.frozen || state.crash) scraper?.set(0); // (no rasp but while it flies and scrapes)
    if (flying() && (!state.dive || state.dive.generated) && !onFoot()) follow(dt);
    const offered = capitalNear && canChoose() ? capitalNear : null;
    if (offered?.id !== capitalOffer?.id) {
      capitalOffer = offered;
      if (offered) landing.ahead(offered.id);
      emit({ type: 'capitalOffer', offer: offered });
    }
    // somewhere to land and step out: a planet you're at (not a station)
    const landable = !outsized() && flying() && !onFoot() && !state.crash && !state.dive && state.at && byId(state.at)?.kind !== 'core' && !byId(state.at)?.portal ? state.at : null; // (not a station, nor the gate into the galaxy)
    if (landable !== state.landable) {
      state.landable = landable;
      if (landable) footCode.want(); // (nearby.js asked already, unless it's come some other way)
      state.landableFor = 0;
      emit({ type: 'landable', id: landable });
    }
    // (and what coming down there will want, fetched while you're still
    // flying: once you've stayed a moment, not as you fly past)
    if (landable) {
      const was = state.landableFor;
      state.landableFor += dt;
      if (was < PREFETCH_AFTER && state.landableFor >= PREFETCH_AFTER) foot.prefetch(landable, state.kind);
    }
    // (and as you head into its air, the part of it you'll come down on:
    // heading in is the sign you mean to, so it needs no stay; foreseen
    // again each half second of the wall's on the way in, and in the air
    // till it takes you (too fast, easing off the boost as the HUD says,
    // or skimming in), as where you'll come down moves with your course:
    // entry.js's entryGuess)
    if (landable && !state.auto && !state.jump && wall() >= state.aheadAt) {
      const p = LANDABLE.find((o) => o.id === landable);
      const ahead = p && entryGuess(state.ship, p, PREFETCH_AHEAD);
      if (ahead) {
        state.aheadAt = wall() + 0.5;
        foot.prefetchAt(landable, { light: sunInMap[landable] ?? lightInMap().toArray(), near: friendOn(landable), entry: ahead });
      }
    }
    fillAlt();
    map.rotation.y = state.yaw;
    map.updateMatrixWorld();

    const entryShot = landing.shot();
    let pose;
    if (state.dive && !state.dive.generated) {
      const d = state.dive;
      const k = clamp01((now - d.start) / DIVE_MS);
      const e = k * k * k;
      const to = worldPos(d.id, state.yaw, diveTo);
      const end = byId(d.id).size * 1.05;
      pose = divePose;
      for (let i = 0; i < 3; i++) pose.target[i] = d.from.target[i] + (to[i] - d.from.target[i]) * Math.min(1, e * 1.5);
      pose.dist = Math.exp(Math.log(d.from.dist) + (Math.log(end) - Math.log(d.from.dist)) * e);
      pose.pitch = d.from.pitch;
      // the ship goes in first
      if (state.model) {
        const [px, py, pz] = POSITIONS[d.id];
        const g = state.model.group.position;
        const kDive = dt > 0 ? 1 - Math.exp(-15 * e * dt) : 0;
        g.set(g.x + (px - g.x) * kDive, g.y + (py - g.y) * kDive, g.z + (pz - g.z) * kDive);
      }
    } else if (!flying()) {
      const r = poseAt(state.flight, goal(), now);
      pose = r.pose;
      if (r.done) state.flight = null;
    }
    if (pose) {
      state.blend = null;
      state.pose = pose;
      apply(pose);
      state.cam = viewOfPose(pose);
    } else {
      // flying: riding with the ship (first frame: straight in behind it
      // parked at a universe picked, or resumed where it was left; else in
      // from a little way out over the overview)
      if (!state.cam && !state.sel && !reduced && state.overview && !first.straightIn()) {
        const o = state.overview;
        state.blend = { from: viewOfPose({ target: [...o.target], dist: o.dist * 1.35, pitch: o.pitch }), start: now, dur: 1800 };
      }
      const kept = portalGone() ? portalShot.dove(state.cam) : null; // (held as it was the frame before, or diving on into the Rift's goo)
      const to = entryShot ?? kept ?? jumpRun.view(flightView(), { first: state.cabK >= 0.5 }); // (a launch from behind: the camera stays, jumpRun.js)
      let view = to;
      if (state.blend && !kept && !entryShot) {
        const k = clamp01((now - state.blend.start) / state.blend.dur);
        if (k >= 1) state.blend = null;
        else view = blendView(state.blend.from, to, (state.blend.ease ?? easeOut)(k));
      }
      state.cam = view;
      if (state.ship) camShip.set(state.ship.x, state.ship.y, state.ship.z);
      applyView(view);
      state.pose = poseOfView(view);
    }
    // on foot, the camera's behind you (footScene.js), eased over from where it was
    homeFlyIn();
    homeFilm();
    dockChanged();
    const docking = dock.phase || dock.fading?.(); // (or the black still lifting after it let go: your own ship's turbolift, back up)
    const docked = docking ? dock.view(dt, camera) : null;
    if (docked?.cut) state.camFrom = null; // (one shot cut to another: nothing eased across it)
    dockFx();
    if (docked) dockCamera(docked);
    else if (footOn()) footCamera(dt);
    else reach(FAR);
    easeCamera(now);
    if (docking) dock.blinkAt(camera); // (its blink before the eye, wherever the camera is: a change of place goes through it)
    // into the cockpit and out of it: the ship fades from view and the
    // cockpit takes its place, and your head turns a little (the cockpit
    // with it); the horizon rolls with the ship, all the way round
    // (lib/flight/seatSwap.js: the camera closes on the hull, the picture dims and blurs outward, the cockpit takes the
    // ship's place at the darkest frame, and the light comes back on you sitting down; a view on its way from
    // somewhere else, the map, gets there first)
    // (and a cockpit still being built is waited for behind the ship a moment, so the swap plays whole and
    // the build's long frame is not in the middle of it)
    const seatAsked = flying() && !onFoot() && seatFor(state.kind, state.view) === 'cockpit' && !state.crash && !state.dive && !portalShot.on && !emergeShot.on && (state.cabK > 0 || !state.blend); // (out behind the ship for a great portal's shot, going in or coming out)
    if (!seatAsked || state.cabK > 0) state.boardAt = null;
    else if (state.boardAt === null) state.boardAt = now;
    const cabWant = seatAsked && (state.cabK > 0 || boardNow({ ready: cabReady(), waitedMs: now - state.boardAt, reduced })) ? 1 : 0;
    const cabWas = state.cabK;
    const blinkWas = state.cabB;
    state.cabWant = cabWant;
    // (only your own V plays the way out: a crash, a dive, the map or stepping out takes the camera off somewhere
    // else at once, and the cockpit goes with it, with no dimming over what's happening)
    const seatSwaps = flying() && !onFoot() && !state.crash && !state.dive && state.view !== 'map';
    state.cabK = seatHold ?? (seatSwaps ? stepSeat(state.cabK, cabWant, dt, { reduced }) : 0);
    state.cabB = stepBlink(state.cabB, dt, { reduced });
    state.cabLean = stepLean(state.cabLean, state.boardAt !== null || (cabWant === 1 && state.cabK < 1), dt, { reduced });
    seat = seatLook(state.cabK, cabWant);
    const blink = blinkLook(state.cabB);
    seatLight = seat.light * blink.light;
    const inCab = flying() && !onFoot() && seat.inside && !state.crash && !ride.gunner();
    const showCab = Boolean(cab && cab.kind === state.kind && inCab && blinkLook(state.cabB).shown);
    if (flying() && !onFoot() && !state.crash) state.model.group.visible = !inCab && !portalShot.hides && !ride.gunner(); // (gone into a great portal's mouth: portalShotScene.js; a gunner's own ship waits in the pilot's hold)
    if (showCab && state.ship) {
      const s = state.ship;
      const longAccel = dt > 1e-4 ? (s.speed - cabPrevSpeed) / dt : 0;
      cabPrevSpeed = s.speed;
      let lockAngle = Infinity;
      if (state.lockTarget?.at) {
        const at = state.lockTarget.at;
        camP.set(at.x - s.x, at.y - s.y, at.z - s.z).applyQuaternion(orientOf(s, headQ).invert());
        lockAngle = Math.atan2(Math.hypot(camP.x, camP.y), -camP.z);
      }
      const firing = Boolean(state.keys.fire || state.fireBtn || state.pad?.fire || state.mouseFire || autoWants());
      cockpitFeel.step({
        rate: s.rate || 0,
        tipRate: s.tipRate || 0,
        accel: longAccel,
        boost: clamp01(state.streak || 0),
        turnRef: SHIP.turn,
        pitchRef: SHIP.pitch,
        accelRef: SHIP.accel * 2,
        firing,
        lockAngle,
        reduced,
        shake: feelSettings().shake,
      }, dt);
      camera.rotateY(cab.look.yaw + cockpitFeel.out.yaw);
      camera.rotateX(cab.look.pitch + cockpitFeel.out.pitch);
      camera.updateMatrixWorld();
    } else {
      cabPrevSpeed = state.ship?.speed ?? 0;
      cockpitFeel.reset();
    }
    // Keep each view’s lens steady as the ship speeds up and slows down.
    // (and a shot of the dock's that names its own, a home bay's from inside it: dockRun.js's LENS; put there on a cut)
    const baseWant = docked?.fov ?? (onFoot() ? FOOT_FOV : ride.gunner() ? ride.fov(cabFov()) : flying() && seat.inside ? cabFov() : FOV);
    state.fovBase += (baseWant - state.fovBase) * (reduced || docked?.cut ? 1 : 1 - Math.exp(-dt * 5));
    const plunging = state.crash?.swallow ? plungeAt(state.crash.age) : 0;
    // (eased out over a great portal's shot, which fits the portal to the lens's own angle: portalShotScene.js)
    const fov = entryShot?.fov ?? state.fovBase + (reduced || !flying() || onFoot() || state.view === 'map' ? 0 : (lensOf({ kick: state.kick, esc: state.escFov ?? 0, plunge: plunging }) + jumpRun.look.fov) * (1 - portalShot.k));
    if (Math.abs(camera.fov - fov) > 0.005) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      tanHalf = Math.tan((fov * Math.PI) / 360);
    }
    state.kick = fadeKick(state.kick, dt);
    // a crash shakes the camera a moment (not with reduced motion: the
    // feel's calm), and the glare flares. The k said this frame is the
    // feel's trauma if it's more than what's left
    if (state.shake > 0) shakeAtLeast(feel, state.shake);
    state.shake = 0;
    const shakeScale = flying() && !onFoot() && !inCab && state.view !== 'map' ? hullSize() * (state.model?.chase?.reach ?? 1) : 1;
    feel.setBaseFov(camera.fov); // (the lens is the scene's: the feel only shakes)
    feel.update(dt, camera, shakeScale);
    camera.updateMatrixWorld();
    tanHalf = Math.tan((camera.fov * Math.PI) / 360);
    const kicked = kick.step(dt); // (a hit's kick, after the shake, in degrees: lib/feel/kick.js)
    if (kicked.yaw || kicked.pitch) camera.rotateY(-kicked.yaw * THREE.MathUtils.DEG2RAD).rotateX(kicked.pitch * THREE.MathUtils.DEG2RAD).updateMatrixWorld();
    if (state.flare > 1) {
      state.flare = fadeFlare(state.flare, dt);
      post.flare(flareShown(state.flare, Boolean(hunters?.active))); // (held lower in a fight, as on every map)
    }
    if (pulse.busy && pulseId && POSITIONS[pulseId]) pulse.follow(POSITIONS[pulseId]);
    pulse.update(dt, camLocal.toArray()); // the arrival ring: from the planet's edge out past its moons, fading
    const crashBusy = crashFx.update(dt, camera);
    const popBusy = pops.update(dt, camera);
    const hitBusy = hitFx.update(dt, camera);
    hullScars?.update(dt);
    fightSteps(dt, state.catchUp, shotStep);
    for (let i = 0; i < shotStep.n; i++) powerBolts.update(shotStep.each); // (a power's bolts on the fight's clock: moveBolts)
    powerFlashes.update(dt, camera);
    blasts.update(dt);
    const gunBusy = gunPortal.update(dt);
    const emergeBusy = emergeShot.frame(dt); // (Rick's portal home shutting, the gate's mouth flaring: emergeOutScene.js)
    if (GATE_ID) planetOf[GATE_ID]?.flare?.(emergeShot.flash);
    const fxBusy = crashBusy || popBusy || hitBusy || gunBusy || emergeBusy || Boolean(state.crash?.swallow);
    if (traffic) {
      for (const e of traffic.update(dt * state.catchUp, t, flying() && !state.crash && !state.dive ? state.ship : null, { fight: Boolean(hunters?.active), feared: standing.feared, wanted: wanted.bounty > 0 || wanted.stars > 0, here: events.life(), solids: solidsNow, camera, px: size.h })) {
        if (e.type === 'spotted') {
          law?.spotted(); // (the law's eyes on you: wanted.js)
          // a patrol of the law going past has known a pilot with a bounty
          // on them here: they come (once in a while), and the crew say so;
          // with the law (law.js), it's the stars that bring them
          if (hunters && state.ship && !state.crash && !hunters.active && state.clock - spottedAt > SPOTTED_EVERY && !wanted.stars && wanted.bounty > 0) {
            spottedAt = state.clock;
            if (law) law.crime('busted', state.ship);
            else hunters.pack(e.faction, state.ship, { size: 2, ace: false, heat: state.heat });
            hunts += 1;
            emit({ type: 'event', id: 'spotted' });
          }
        } else if (e.event === 'convoy') emit({ type: 'event', id: 'convoy' });
        else if (!e.event) emit(e); // (someone in distress said so as they came)
      }
    }
    const adventuring = adventure(dt, t);

    // (none in the map view, which isn't the ship's)
    // (a long jump's landing, and the jump itself, let go by unjudged by the
    // runtime's pace: arrivalHold.js)
    setScreenCover(arrivalCover, arrival.frame(now, state.ship ? [state.ship.x, state.ship.y, state.ship.z] : null, { jumping: state.jump !== null || jumpRun.launching || jumpRun.dropping }));
    speedFx.update(dt, speedFeel.look, { shown: state.view !== 'map' && flying() && !onFoot() && (!jumpCoversFlight(state.jump) || jumpRun.launching), velocity: travelVelocity, space: map, camera });
    // a supernova going: its flash lights the whole sky a moment
    const novaBusy = novae.update(t, dt, camera);
    const nova = novaBusy ? novae.nova() : null;
    if (nova && nova.k > 0.6 && !reduced) state.flare = Math.max(state.flare, 1 + nova.k * 0.6);
    // from the pilot's seat, out from the middle of the view; else out from the ship, where it is
    // on the canvas (and between the seats, as the camera closes on it)
    rushSeat[0] = (state.rect.x + state.rect.w / 2) / size.w;
    rushSeat[1] = 1 - (state.rect.y + state.rect.h / 2) / size.h;
    const flightBlur = !reduced && flying() && !onFoot() && state.view !== 'map' ? video.flightBlur : 0;
    const rush = rushOf(speedFeel.look, flightBlur);
    rushFrom(post, rush, { seat: seat.inside && rushSeat, ship: !seat.inside && state.model?.group, camera, heading: speedFx.heading, least: seat.rush * flightBlur });
    // the orbits fade while you fly down among them (edge-on they'd be stripes)
    const ringsWant = flying() && state.view !== 'map' ? 0.012 : 0.05;
    rings.material.opacity += (ringsWant - rings.material.opacity) * clamp01(dt * 3);
    // (held while the menu freezes the fight, as the hunters are: adventure()'s)
    const shooting = props.frozen ? false : moveBolts(dt);
    const launching = props.frozen ? false : moveMissiles(dt);
    if (armory) armory.update(dt);
    const drawnAt = followDrawn(); // (the pixels the post draws at, the sky's points sized by them: the quality may have softened them)
    // each place's own motion (a station's lights, particles, its screen)
    // only while it's in view and more than a speck
    viewFrustum.setFromProjectionMatrix(viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // (a portal or the gate on screen, more than a speck: its show keeps the frames coming, at the quality floor too)
    let portalOn = false;
    for (const p of planets) {
      p.group.getWorldPosition(placeBound.center);
      placeBound.radius = p.radius * 2.6; // (out past its moons and what orbits it)
      const d = camera.position.distanceTo(placeBound.center);
      const px = d > placeBound.radius ? (placeBound.radius / (d * tanHalf)) * (size.h / 2) : Infinity;
      const seen = viewFrustum.intersectsSphere(placeBound);
      p.update(t, camera, px > 2 && seen, state.spaceT, portalTime); // (its day by the shared clock: the same face for every pilot)
      if (px > 2 && seen && p.id === GATE_ID) portalOn = true;
      if (!nearAsked.has(p.id) && nearEnough({ dist: d, r: p.radius, inView: seen, focal: size.h / 2 / tanHalf })) comeNear(p.id);
    }
    for (const w of PORTALS) {
      map.localToWorld(placeBound.center.set(w.at[0], w.at[1], w.at[2]));
      placeBound.radius = (w.show ?? w.r) * 2; // (its face and the drops it flings)
      const d = camera.position.distanceTo(placeBound.center);
      if (viewFrustum.intersectsSphere(placeBound) && (d <= placeBound.radius || (placeBound.radius / (d * tanHalf)) * (size.h / 2) > 2)) portalOn = true;
    }
    near.update(camera.position, planets, state.jump?.id);
    locate();
    placeLabels();
    if (state.hitMark > 0) state.hitMark = Math.max(0, state.hitMark - dt * 4);
    if (state.killMark > 0) state.killMark = Math.max(0, state.killMark - dt / 0.35); // (as the galaxy's)
    if (state.critMark > 0) state.critMark = Math.max(0, state.critMark - dt / 0.3);
    // the other pilots: where you are, out to them; where they are, drawn.
    // Down on a planet, it's your crew that go out (your ship's off the
    // sky: parked, the others see it on the ground), and the crews of
    // anyone down on the same planet walk about with yours
    if (net) {
      const s = flying() ? state.ship : null;
      net.pose(s, { hidden: Boolean(state.crash || state.dive || props.frozen || onFoot() || powers.hidden || ride.gunner()), boost: boostingAt(state.streak), safe: state.clock < state.safeUntil, shield: state.shield }); // (powers.hidden: between a portal hop's two ends, as the galaxy's)
      net.pack?.(() => (s && !state.crash && !state.dive && !props.frozen && !onFoot() ? (hunters?.wire() ?? []) : []));
      net.foot?.(footOn() && !props.frozen ? foot.crew() : null);
      if (footOn()) foot.guests(guestsOnFoot(now));
    }
    const piloting = pilots.update(dt, now, net, { project: toScreen, tags: props.tags?.current ?? null, locked: state.lockTarget?.peer ?? null, footOn: footOn() ? foot.id : null, me: flying() ? state.ship : null, factions: net?.factions ?? null, from: state.ship ?? null, inside: ride.pilotId() });
    placeHud();
    ride.place(props.gunner?.current ?? null, { project: toScreen, hit: state.hitMark, kill: state.killMark, ship: state.ship, ...(ride.seated() === 'pilot' ? { own: hunters?.targets ?? null, targets: pilots.targets } : null) }); // (a pilot's: their gunner's target, from theirs and everyone else's)
    ride.pilotFrame(state.model, dt);
    placePrompt();
    placeEnter();
    // the sky and the far stars stay round the camera, wherever it flies;
    // the dust rides with it too, and shows while you fly (more, the faster)
    // (only the map's own turn is wanted here: the drawing brings everything
    // inside it up to date, once)
    map.updateWorldMatrix(true, false);
    const eye = eyeOnMap();
    map.worldToLocal(camLocal.copy(eye.position));
    lights(dt);
    dock.light(key, fill, ambient); // (in a station: the scene's lights set for indoors)
    spaceLit.frame({ yaw: state.yaw, indoors: Boolean(dock.hides() || dock.indoors()), dt }); // (the probe's light from them: ./spaceLight.js)
    // (the look follows the lights; what's come into the scene since the last frame is taken on, and only that)
    houseFrames += 1;
    adoptAdded();
    deep.update(t, eye, camLocal, { plasmaTime, orbitT: state.worldT, names: footOn() && foot.entry() ? false : (id) => named(id, wonderById(id)?.at) });
    const skySector = mapSectorOf(camLocal.x, camLocal.y, camLocal.z);
    placeSun(sun.group, camLocal, eye, skySector, size.h);
    if (sun.group.visible) sun.update(plasmaTime, eye);
    farStars.update(eye, dt, { sector: skySector, live: !reduced });
    solar.update(eye, state.worldT, { sector: skySector, keyStrength: keyFull.intensity });
    mapSky.focus(state.jump?.id ?? state.aim ?? state.auto?.id ?? null); // (and the sky's own, the far stars and galaxies)
    landmarks.update(eye, t, { sector: skySector, groups: landmarkGroup, orbitT: state.worldT, sunResolved: sun.group.visible, height: size.h });
    aimAt();
    // the planet power and the worlds it moved: stepped before the expanse puts them, drawn after (stopped out of flight)
    const planetOn = flying() && !onFoot() && !state.crash && !state.dive && !state.jump && !props.frozen && state.view !== 'map';
    planetPlay.setCrew(state.kind);
    if (!planetOn) planetPlay.cancel();
    planetPlay.step(dt, state.spaceT, state.ship, state.ship ? noseOf(state.ship) : null, Boolean(state.held));
    expanse.update({ camera: eye, ship: state.ship, t, dt, now: nowMs, hidden: onFoot() || Boolean(state.dive && !state.dive.generated) || skySector === 'rickmorty' });
    if (planetPlay.draw(dt, camera, props.powers?.current ?? null, planetOn, props.sight?.current ?? null)) ctx.invalidate();
    for (const e of mawEats.tears()) planetPlay.tear(e); // (a world the Maw tore up as you watched breaks apart: mawEats.js, play.js)
    // docked at a station: the data bank sold (explore/record.js; half as much again at a research station)
    const dockedNow = places.docked();
    if (dockedNow !== state.dockedAt) {
      state.dockedAt = dockedNow;
      if (dockedNow) (sellData(dockedNow), checkHold(dockedNow), law?.arrive(props.wallet ?? null)); // (and a bounty known here paid off, as at a hand-made place)
    }
    continueHops();
    const going = state.jump?.id ?? state.auto?.id ?? state.pending?.id ?? null;
    twinkleLight(dt); // (the highlight where its light is on the screen, from the frame the tags are placed by)
    places.update({ ship: state.ship, camera: eye, t: state.spaceT, flying: flying() && !onFoot() && !state.dive && !props.frozen, nose: state.ship ? noseOf(state.ship) : null, going, arrived: state.arrived, held: state.held, aim: state.aim, picked: state.sel, quiet: Boolean(dock.phase && dock.filmed()), also: alsoTags(going), ringed: lit.light ? lit.id : null });
    first.update(dt, state);
    sectorPortals.update(portalTime, eye);
    oddities.update(portalTime, eye, flying() && !onFoot() && !state.crash && !state.dive && !props.frozen ? state.ship : null);
    // the Citadel's siege: rebuilt or patched up when it's time, what's left
    // of it drawn, and your word on it out to everyone (soon after a hit of
    // yours; every few seconds while there's anything to tell)
    const wallMs = Date.now();
    const tick = siege.tick(wallMs);
    if (tick) {
      siegeMine = false;
      readSiegeState();
      if (tick.type === 'rebuilt') emit({ type: 'siege', what: 'rebuilt', near: camLocal.distanceTo(citadelMid ?? camLocal) < 1600 });
    } else if (performance.now() - siegeLook > 500) readSiegeState();
    const sieging = siegeView ? siegeView.update(t, dt, camLocal, siegeSt) : false;
    if (net?.siege && ((siegeOwed && wallMs - siegeSent > 350) || (siege.active && net.peers.size > 0 && wallMs - siegeSent > 5000))) {
      net.siege(siege.message());
      siegeSaves?.set(SIEGE_KEY, siege.save(wallMs)); // (kept with the shares it told)
      siegeSent = wallMs;
      siegeOwed = false;
    }
    placeSiege();
    phone.update(t, camera);
    // the fall into the Maw: the ship's trail and glow, and its last light
    if (infall) {
      if (state.crash?.swallow && !state.crash.back) infall.update(dt, state.crash.fell, camLocal, camera);
      else infall.clear();
    }
    for (const tr of trenches) {
      if (camLocal.distanceTo(tr.group.position) < 3500) tr.wake();
      tr.near(camLocal);
    }
    bend();
    sky.group.position.copy(camLocal);
    mapSky.update(camLocal, dt, { reduced }); // (the band, the heart and the regions' gas as they lie from here)
    dustAmount = dustToward(dustAmount, state.ship?.speed ?? 0, !reduced && flying() && !onFoot() && state.view !== 'map', dt, speedFeel.look.cruise);
    // (brighter looking towards the key star, as strong as its light is here: flightDust.js, lib/three/phase.js)
    const dustStar = dustAmount > 0.01 ? lensStar(litBy.key, starOf, lightsNow) : null;
    if (dustStar) dustSun.set(dustStar.at[0] - camLocal.x, dustStar.at[1] - camLocal.y, dustStar.at[2] - camLocal.z).setLength(Math.min(1, litBy.key.strength / KEY_FULL));
    dust.update(camLocal, dustAmount, drawnAt, dustStar ? dustSun : null);
    const beltFocal = size.h * drawnAt / (2 * tanHalf);
    rim.group.visible = Math.hypot(camLocal.x, camLocal.z) > RIM.inner * 0.6; // (from deep inside the map its rocks are under a pixel: not drawn)
    rim.update(t, viewProj, beltFocal);
    mainBelt.update(camLocal, t, viewProj, beltFocal);
    outerSys.update(camLocal);
    // the cockpit over the world, once the camera's in the seat
    if (showCab) cabFrame(dt, t);
    // (or the gunner's station, lit by the map's own light: ride/ride.js)
    const gunSeat = ride.gunner() && state.view !== 'map' ? ride.frame(dt, t, camera, { key: lightNow.key, keyColour: key.color, keyIntensity: key.intensity, fill: lightNow.fill, fillColour: fill.color, fillIntensity: fill.intensity, yaw: state.yaw }) : null;
    post.overlay(gunSeat ? gunSeat.scene : showCab ? cab.scene : null, gunSeat ? gunSeat.cam : camIn);
    // (the engines placed once everything has moved: three pixels at least in the frame as drawn)
    exhaust.damaged(struck.damage().engines); // (a hit astern dims the nozzles: engineBank.js's dim)
    exhaust.update(dt * state.catchUp, plasmaTime, camera);
    hazeFrom(post, exhaust.plume, { camera, space: map, t: plasmaTime, shown: !reduced && flying() && !onFoot() && state.view !== 'map' && !seat.inside }); // (the Engine burn's heat behind it)
    engines.update(plasmaTime, camera, size.h * drawnAt);
    finish(dt, rush);
    renderer.info.reset(); // counted over the whole frame, post passes and all
    const under = underStill.beat({ covered: Boolean(props.covered), frozen: Boolean(props.frozen), resized: sized });
    // (frozen, the Shipyard or a dialog over it: the frame it froze on is drawn, and again only for a resize,
    // whose clear must never be what shows, or the menu's still lifting; nothing else, not the light's, the
    // trace's nor the passes': the yard's own renderer has the chip to itself, never two contexts drawing)
    const frozenHeld = Boolean(props.frozen) && frozeDrawn && !sized && !under.lifted;
    sized = false;
    setScreenCover(stillCover, !under.draw);
    // (not on a beat the runtime says nobody sees, three in four under a jump's total dark: the map has stepped,
    // and its picture, which the tunnel hides whole, is left out, so the chip is the tunnel's. runtime.js's `unseen`)
    // (aboard the Falcon, the inside through the Star Destroyer decks' chain once it has loaded: aboard/falconWalk.js's draw)
    post.follow(state.model?.group ?? null); // (the temporal resolve reprojects the flown ship in its own frame)
    // (or a frame Wave 2's session traced: the post left out of it, rtDrew)
    pictureDt = dt;
    pictureNow = now;
    const drawing = under.draw && (!unseen || under.lifted) && !frozenHeld;
    if (drawing) drawn(drawLit); // (the ship's shadow fitted and its probe's face drawn round it)
    frozeDrawn = Boolean(props.frozen) && (frozeDrawn || drawing);
    if (under.lifted) emit({ type: 'uncovered' }); // (drawn as it is now: the page may take its still away)
    last = now;

    if (state.dive) return state.dive.generated || now - state.dive.start < DIVE_MS; // then the page takes over
    if (state.crash?.through) return true; // the crater glows on while the page washes out
    if (props.frozen) return false;
    return !still() || (portalOn && portalTime > 0) || moving || shooting || launching || sieging || fxBusy || powers.busy || powerBolts.busy || powerFlashes.busy || speedFx.busy || novaBusy || adventuring || piloting || net?.peers.size > 0 || state.kick > 0 || state.hitMark > 0 || state.killMark > 0 || state.critMark > 0 || state.clock - (state.hitFromAt ?? -Infinity) < HIT_ARC || state.clock < (state.shakenUntil ?? -1) || cabWas !== state.cabK || blinkWas !== state.cabB || state.boardAt !== null || state.cabLean > 0 || Math.abs(state.fovBase - baseWant) > 0.01 || pulse.busy || traffic?.count > 0 || state.flare > 1 || Boolean(state.jump) || Boolean(state.flight || state.drag || state.vel || state.stick?.on || state.point || state.yawTo !== null || state.blend || state.pad) || landing.fading();
  }

  // ── Keys, while flying ──
  const held = new Set(); // the keys down now (as e.key, lower case) that steer
  // (in the ship a key is read by its place, through the visitor's hands (lib/input: the hands' design); on foot as it types, the foot being its own lane's)
  const hands = bindingsOf('flight', loadHands(globalThis.localStorage));
  const keyOf = (e) => {
    legends.learn(e); // (the visitor's own legend for that place, for the prompts: lib/input/legend.js)
    return onFoot() ? String(e.key ?? '').toLowerCase() : (pressOf('flight', hands, e.code, e.key) ?? '');
  };
  const onKeyDown = (e) => {
    if (state.parked) return; // (kept under a classic page, park() below: the keys are that page's)
    state.padSeen = false; // (the keys again: the prompt says E)
    setPadInUse(false);
    if (e.isTrusted) state.touchSeen = false; // (a real key: the prompt's own tap sends E's keydown too)
    if (!flying() || props.frozen || e.metaKey || e.ctrlKey || e.altKey) return;
    const el = e.target;
    const key = keyOf(e);
    if (!keyFlies(el, key)) return;
    if (document.querySelector('[aria-modal="true"]')) return;
    if (ride.key(e, true)) return; // (on the guns: ride/ride.js)
    // on a button or link, Enter is its own. The arrows and Space fly anyway
    // (a click on a panel or HUD button leaves the focus on it, and the
    // hangar, the settings and the nav map hand it back to their button: the
    // arrows stopped steering and Space opened the hangar again), unless the
    // control took them itself (preventDefault: the planet labels, the
    // guide's tabs); taken here, Space's keydown is prevented, so no click
    const onControl = el instanceof HTMLElement && el !== document.body && el.closest('button, a, [role="button"], [tabindex]:not([tabindex="-1"])');
    if (capitalOffer && (key === 'e' || (key === 'enter' && !onControl))) {
      e.preventDefault();
      if (!e.repeat) landCapital(capitalOffer.id, key === 'e' ? 'hover' : 'setdown');
      return;
    }
    if ((key === 'g' || key === 'e' || (key === 'enter' && !onControl)) && state.phoneNear && !onFoot() && !state.landable && (!state.at || state.at === PHONE.id)) {
      // at the phone (parked at the Vault, or flown up to it): it asks for its password
      e.preventDefault();
      emit({ type: 'phone', what: 'open' });
      return;
    }
    // landing at a home station, running in: E (or Enter) switches the way you'll go in
    if (dock.owns() && (key === 'e' || (key === 'enter' && !onControl)) && !e.repeat && homeSwitch()) {
      e.preventDefault();
      return;
    }
    // the dock flying the ship in past its field, or out: hands off (before the field, a flying key takes it back, and flies)
    if (dock.owns() && !(KEYS[key] && dock.stick())) {
      e.preventDefault();
      // (but the boost, held as the bay lets the ship out: out fast, or through its doors before they're open, bayEntry.js)
      if (KEYS[key] === 'boost' && (dock.phase === 'vent' || dock.phase === 'launch')) {
        held.add(key);
        state.keys.boost = true;
      }
      return;
    }
    if (dock.hides()) {
      dockKey(e, key, onControl);
      return;
    }
    if (key === 'g' && onFoot()) {
      // on foot: a door, or back in the ship (in it, there's no key to land:
      // you fly down into a planet's air); anywhere else, your crew member's
      // ability, as on the galaxy's worlds (footAbilities.js), held for one
      // that's held (Artoo's rockets)
      e.preventDefault();
      heard();
      if (e.repeat) return;
      // (a door you're at first: a big ship's reach can take in one near it)
      if (!intoDoor() && !foot.board()) foot.ability('power', true);
      return;
    }
    if (onFoot()) {
      footKey(e, key, onControl);
      return;
    }
    if (key === 'g' || key === 'x') {
      e.preventDefault();
      if (!e.repeat) power(key === 'g' ? 'primary' : 'ultimate');
      return;
    }
    if (key === PLANET_KEY) {
      e.preventDefault();
      if (!e.repeat) planetPower();
      return;
    }
    if (key === 'p') {
      e.preventDefault();
      if (state.kind === 'destroyer' && !onFoot()) {
        if (!e.repeat) {
          heard();
          triggerSubtarget(e.shiftKey ? -1 : 1);
        }
        return;
      }
      // Rick's portal gun
      portalGun();
      return;
    }
    if (key === 'u' && wayHome()) {
      // the way home out of a pocket of space (the Curve): to its portal and through, as U is the gate home in the galaxy
      e.preventDefault();
      homeKey.down(e.timeStamp); // (held: lib/input/holdButton.js)
      return;
    }
    if (key === 'u' && !onFoot() && (state.kind === 'destroyer' || flagship)) {
      e.preventDefault();
      if (!e.repeat) {
        heard();
        triggerWingOrder();
      }
      return;
    }
    if (key === 'm') {
      heard();
      mapKey();
      return;
    }
    if (key === 'z') {
      // the scan: a pulse out to the scanner's reach (explore/scan.js)
      e.preventDefault();
      scan();
      return;
    }
    if (key === 'j') {
      // a jump to the star the nose is on (aim.js); else to the place
      // picked, if it's not where you are; or the nav map, to pick one
      e.preventDefault();
      heard();
      if (!e.repeat) jumpKey();
      return;
    }
    if (key === 'v') {
      // inside your ship, or back behind it (insideOf.js): walked, its decks, or its cockpit
      e.preventDefault();
      heard();
      if (!e.repeat) vKey();
      return;
    }
    if (key === 'l' && e.shiftKey && state.kind === 'destroyer' && !onFoot()) {
      // Shift+L launches Vader’s TIE Advanced straight out of the ventral bay.
      e.preventDefault();
      if (!e.repeat) launchFromBayNow('tieadvanced');
      return;
    }
    if (key === 'l' && belowable()) {
      // L goes straight below to the Star Destroyer’s command deck (matching the HUD prompt).
      e.preventDefault();
      heard();
      if (!e.repeat) belowPress();
      return;
    }
    if (key === 'f') {
      // the trigger, held: the guns keep firing at their own pace (fly())
      e.preventDefault();
      heard();
      if (!e.repeat) fire();
      held.add(key);
      state.keys.fire = true;
      ctx.invalidate();
      return;
    }
    if (e.shiftKey && !onFoot() && (state.kind === 'destroyer' || flagship) && (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3')) {
      // Shift+1/2/3 scrambles Imperial TIE fighters, interceptors or bombers from the ventral bay.
      e.preventDefault();
      if (!e.repeat) launchEscortNow(e.code === 'Digit1' ? 'tie' : e.code === 'Digit2' ? 'interceptor' : 'tiebomber');
      return;
    }
    if (aidPlay.key(key, e.repeat)) {
      // a fight's aids: 4 a shield cell, 5 an ammo pack (aidPlay.js; one a press, nothing where they can't be used)
      e.preventDefault();
      heard();
      return;
    }
    if (key === 'r' || key === '1' || key === '2' || key === '3') {
      // the weapons (weapons.js): R on to the next (Shift+R back), or 1 2 3
      e.preventDefault();
      heard();
      pickWeapon(key === 'r' ? (e.shiftKey ? 'back' : 'next') : Number(key) - 1);
      return;
    }
    if (key === 'n' && !onFoot()) {
      // assisted fire on or off (autoFire.js)
      e.preventDefault();
      if (e.repeat) return;
      heard();
      toggleAutoFire();
      return;
    }
    if (key === 'y' && !onFoot()) {
      e.preventDefault();
      if (e.repeat) return;
      heard();
      triggerCountermeasure();
      return;
    }
    if (key === ']' && !onFoot()) {
      e.preventDefault();
      if (e.repeat) return;
      heard();
      triggerSubtarget(e.shiftKey ? -1 : 1);
      return;
    }
    if (key === '6' && !onFoot()) {
      e.preventDefault();
      if (e.repeat) return;
      heard();
      triggerWingOrder();
      return;
    }
    if (key === 'q' || (key === 't' && e.shiftKey)) {
      // the target before, round the nose (Q, or Shift+T)
      e.preventDefault();
      heard();
      state.cycle = -1;
      ctx.invalidate();
      return;
    }
    if (key === 't') {
      // T: a tap the next target round the nose, on its release; held, what's on you (controls.js's createTargetButton)
      e.preventDefault();
      targetKey.down(e.timeStamp);
      return;
    }
    if ((key === 'e' || (key === 'enter' && !onControl)) && state.at === 'citadel' && siegeSt.down) {
      e.preventDefault();
      emit({ type: 'siege', what: 'closed' });
      return;
    }
    // K held: jettison the cheapest lot no contract wants (cargo/jettison.js; the hold gauge's chip, a row of the menu); a tap says to hold it
    if (key === 'k' && !state.jump && flying()) {
      jettisonKey.down(e.timeStamp);
      return e.preventDefault();
    }
    // (the prompt offering to stand up in a walkable ship’s seat: E does what it says, before a place’s own E)
    if ((key === 'e' || (key === 'enter' && !onControl)) && standOffered && standUp()) return e.preventDefault();
    if ((key === 'e' || (key === 'enter' && !onControl)) && !state.at && flagship && canDockFlagship(state.ship, flagship, state.kind).near) {
      e.preventDefault();
      heard();
      pendingFlagshipDock = { goInside: false };
      emit({ type: 'launchShip', kind: 'destroyer' });
      return;
    }
    if ((key === 'e' || (key === 'enter' && !onControl)) && !state.at && dockPress()) return e.preventDefault();
    if ((key === 'e' || (key === 'enter' && !onControl)) && !e.repeat && belowPress()) return e.preventDefault(); // (below, offered at its hatch: the act there, as E's order has it; L is the things to do)
    if ((key === 'e' || (key === 'enter' && !onControl)) && !state.at && podTake()) return e.preventDefault();
    if ((key === 'e' || (key === 'enter' && !onControl)) && !state.at && thingPlay.press(state)) return e.preventDefault();
    if ((key === 'e' || (key === 'enter' && !onControl)) && !state.at && flyPress()) return e.preventDefault();
    if ((key === 'e' || (key === 'enter' && !onControl)) && state.at && homePress()) return e.preventDefault();
    if ((key === 'e' || (key === 'enter' && !onControl)) && state.at) {
      e.preventDefault();
      // (a planet with air, flown in: slowly at a speed it can land at, into the ground over it, landing/approach.js;
      // on the way in already, nothing more; anywhere else, the page's way in)
      if (!approach && !goIn(state.at)) props.onLand?.();
      return;
    }
    const k = KEYS[key];
    if (!k || e.defaultPrevented) return;
    e.preventDefault();
    heard();
    if (k !== 'boost' && !(e.repeat && emergeShot.on)) takeover(); // (a key held through a crossing home, repeating, doesn't cut its way out short)
    held.add(key);
    state.keys[k] = true;
    if (k === 'boost' && !e.repeat) boostHold.press(); // (a tap between two frames still flips a toggle: lib/input/toggle.js)
    ctx.invalidate();
  };
  // the keys on foot: walking (W A S D, Q E to step sideways), Shift to
  // run, Space to jump, F to fire, T the next trooper, X to play the other
  // one, B Rick's next gadget, Z an emote (held, the wheel of five), V out
  // of your own eyes, Enter into the planet's world (wayin.js)
  const footKey = (e, key, onControl) => {
    // Z held: the emote wheel; 1 to 5 picks one while it's open (lib/emote.js's five)
    if (key === 'z') {
      e.preventDefault();
      if (!e.repeat) foot.emote('down');
      return;
    }
    if (foot.info()?.emote?.open && /^[1-5]$/.test(key)) {
      e.preventDefault();
      foot.emote('pick', Number(key));
      return;
    }
    if (key === 'b') {
      e.preventDefault();
      const gun = foot.gadget();
      if (gun) emit({ type: 'foot', id: 'gadget', gun });
      return;
    }
    if (key === 'f') {
      // the trigger, held: the gun goes on firing at its own pace (footArms.js), as the galaxy's does
      e.preventDefault();
      const gun = !e.repeat && foot.trigger(true);
      if (gun) emit({ type: 'fire', gun });
      return;
    }
    if (key === 'r') {
      // the gun's heat vented (all of it in the sweet spot of a lock)
      e.preventDefault();
      if (!e.repeat && foot.vent()) emit({ type: 'foot', id: 'vent' });
      return;
    }
    if (key === 't') {
      e.preventDefault();
      foot.cycle();
      return;
    }
    if (key === 'x') {
      e.preventDefault();
      const who = foot.swap();
      if (who) {
        playing = { kind: state.kind, who }; // (who flies it when you board: cabCrew)
        emit({ type: 'foot', id: 'swap', who });
      }
      return;
    }
    if (key === 'v') {
      // the second ability (as the galaxy's V)
      e.preventDefault();
      if (!e.repeat) foot.ability('second', true);
      return;
    }
    if (key === 'p') {
      // out of their eyes, and back (P, as on the galaxy's worlds)
      e.preventDefault();
      if (!e.repeat) foot.first();
      return;
    }
    if (key === 'enter' && !onControl && intoWorld()) {
      e.preventDefault();
      heard();
      return;
    }
    if (key === 'enter' && !onControl && state.at) {
      e.preventDefault();
      props.onLand?.();
      return;
    }
    const k = FOOT_KEYS[key];
    if (!k || e.defaultPrevented) return;
    e.preventDefault();
    held.add(key);
    state.keys[k] = true;
    state.lastInput = performance.now();
    ctx.invalidate();
  };
  // A key let go: what it means is let go, in the ship and on foot (so
  // nothing sticks from one to the other), unless another key still down
  // means the same thing now. (D is the roll in the ship and the turn on
  // foot, and the up arrow the nose in the ship and walking on foot: letting
  // go of D mustn't let go of the right arrow's turn, nor the up arrow of W's
  // throttle.)
  const onKeyUp = (e) => {
    if (state.parked) return;
    const key = keyOf(e);
    if (key === 't') targetKey.up(e.timeStamp); // (T let go: a tap's next target, unless held to what's on you)
    if (key === 'u') homeKey.up(e.timeStamp); // (U let go: a tap says to hold it)
    if (key === 'k') jettisonKey.up(e.timeStamp); // (K let go: a tap says to hold it)
    held.delete(key);
    if (ride.key(e, false)) return;
    // (Z let go on foot: the emote pointed at, or a tap's last)
    if (key === 'z' && footOn() && foot.emote('up')) ctx.invalidate();
    // (F let go on foot: the trigger, and a gauntlet's charge goes off; G, a held ability let go)
    if (key === 'f' && footOn()) foot.trigger(false);
    if (key === 'g' && footOn()) foot.ability('power', false);
    const now = onFoot() ? FOOT_KEYS : KEYS;
    for (const map of [KEYS, FOOT_KEYS]) {
      const k = map[key];
      if (!k) continue;
      let still = false;
      for (const h of held) if (now[h] === k) still = true;
      state.keys[k] = still;
    }
  };
  const onBlur = () => {
    targetKey.cancel();
    pilotRadio.reset();
    radioHint = null;
    held.clear();
    state.keys = {};
    handsOff();
    state.boostBtn = false;
    state.climbBtn = 0;
    state.strafeBtn = 0;
    state.fireBtn = false;
    state.pad = null;
  };
  // A resting map draws no frames, so none reads the controller: while one's
  // plugged in, a light poll (PAD_POLL ms, on a timer) wakes it once it's
  // picked up
  let padPoll = null;
  const stopPadPoll = () => {
    if (padPoll) clearInterval(padPoll);
    padPoll = null;
  };
  // (and it hears Start, the flight menu's, opened and shut: the menu holds the map, so no
  // frame would; on the press, as the keys are)
  let pollBefore = null;
  const pollOut = [];
  const onPad = () => {
    if (padPoll || state.parked) return;
    padPoll = setInterval(() => {
      const r = readPad();
      for (const does of padPresses(r, pollBefore, pollOut)) {
        if (does === 'menu') emit({ type: 'menu' });
      }
      pollBefore = r;
      // (while the menu holds the map, the flight's last reading kept up: what's still down as it shuts, the B or
      // the A that shut it, isn't a press to the flight; B backing out of the menu is the page's controller focus's,
      // games/PadNavigation.jsx: its Escape to the menu, a sub-page first)
      if (props.frozen) padBefore = r;
      if (padActive(r)) ctx.invalidate();
    }, PAD_POLL);
  };
  const onPadGone = () => {
    if (!readPad()) stopPadPoll();
  };
  let awayAt = 0; // when the tab was hidden (the scene's clock, t0, stops while nobody's looking)
  const onHidden = () => {
    syncJumpPause();
    if (document.hidden) {
      missileLockSound(LOCK_QUIET, true); // (no frames while hidden: the held note mustn't ring on)
      castFlush(); // (the cast's save, as the page goes out of sight: never from a frame's step)
    }
    if (document.hidden || state.parked) awayAt ||= performance.now();
    else if (awayAt) {
      const away = performance.now() - awayAt;
      t0 += away;
      // and the camera's eases pick up where they were left, not finished
      // in the dark (not a dive: the page's own timer takes over from it)
      for (const e of [state.flight, state.blend, state.camFrom]) if (e) e.start += away;
      awayAt = 0;
    }
    engine?.set({ speed: 0, on: !document.hidden && state.shown });
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  window.addEventListener('gamepadconnected', onPad);
  window.addEventListener('gamepaddisconnected', onPadGone);
  if (readPad()) onPad(); // (one plugged in already)
  document.addEventListener('visibilitychange', onHidden);
  window.addEventListener('pagehide', castFlush);

  // ── Pointer: a click picks a planet; a drag turns the map, or steers ──
  const steersByDrag = dragSteers();
  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  // on foot, the look (runtime/look.js): a click locks the pointer and the
  // mouse or the trackpad turns you, Esc lets go, a drag where the lock's
  // refused or Drag was picked (the galaxy's Menu keeps the pick for every
  // world); the click that asks for the lock doesn't also fire
  const looker = createLook({
    host: canvas,
    active: () => onFoot(),
    drag: { yaw: 0.006, pitch: 0.004 },
    onTurn: (dx, dy) => {
      if (dock.hides()) dock.turn(dx, dy);
      else foot.turn(dx, dy);
      ctx.invalidate();
    },
    // (the pointer locked: the left button is the trigger, held as F is)
    onButton: (which, down) => {
      if (which !== 0 || !looker.locked || !footOn()) return;
      const gun = foot.trigger(down);
      if (gun) emit({ type: 'fire', gun });
      ctx.invalidate();
    },
    onLock: () => sendLook(),
    // (the pointer lost unasked, the browser's Esc: the page opens its menu in that one press)
    onLost: () => emit({ type: 'lookLost' }),
  });
  looker.attach();
  // on foot, the wheel pulls the view in to your eyes and out behind you (lib/footCamera.js), a notch
  // a flick: a trackpad sends dozens of wheel events for one
  let wheeled = 0;
  const onWheel = (e) => {
    if (!onFoot()) return;
    e.preventDefault();
    if (e.timeStamp - wheeled < 120) return;
    wheeled = e.timeStamp;
    const notch = Math.sign(e.deltaY);
    if (dock.hides()) dock.zoom(notch);
    else foot.zoom(notch);
    ctx.invalidate();
  };
  canvas.addEventListener('wheel', onWheel, { passive: false });
  // (the page shows the look's prompt on foot from these)
  let lookSent = '';
  const sendLook = () => {
    const now = `${looker.mode}:${looker.locked}`;
    if (now === lookSent) return;
    lookSent = now;
    emit({ type: 'look', mode: looker.mode, locked: looker.locked });
  };
  sendLook();
  const onDown = (e) => {
    if (ride.pointer(e, 'down')) return; // (on the guns: the pointer aims them)
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (state.drag || state.dive || props.frozen) return;
    const [x, y] = local(e);
    capturePointer(e, canvas);
    heard();
    state.vel = 0;
    const asks = onFoot() && e.pointerType === 'mouse' && looker.mode === 'lock' && !looker.locked && !looker.refused;
    const combatFire = e.pointerType === 'mouse' && e.button === 0 && combatCanAim() && !pickSign(x, y) && !pickPhone(x, y) && !pick(x, y);
    if (combatFire) state.mouseFire = true;
    state.drag = { id: e.pointerId, x, y, px: x, py: y, yaw: state.yaw, moved: 0, lastX: x, lastT: performance.now(), asks, combatFire };
    ctx.invalidate();
  };
  // the pointer at rest: a hand where a drag turns the map; flying (in the seat or behind the ship), a fine cross,
  // so the arrow is no second mark beside the gun line's and a click on a ship is a shot picked, not a grab
  const restCursor = () => (flying() && !onFoot() && state.view !== 'map' ? 'crosshair' : 'grab');
  const onMove = (e) => {
    if (ride.pointer(e, 'move')) return;
    const [x, y] = local(e);
    const d = state.drag;
    if (d && d.id === e.pointerId) {
      d.moved = Math.max(d.moved, Math.hypot(x - d.x, y - d.y));
      if (d.moved < DRAG) return;
      if (onFoot() && e.pointerType === 'mouse') {
        // on foot, a mouse drag looks about: the look's (above), not the map's
      } else if (flying()) {
        // a stick wherever the press began; on a laptop or a desktop (dragSteers), a mouse drag points the nose
        // instead (controls.js's pointBy: it comes round by the angle the pointer moved), while the hand has the
        // ship: a brush of the trackpad ends no trip and calls off no jump
        if (steersByDrag) {
          if (!state.stick) takeover();
          state.stick = { id: e.pointerId, x: d.x, y: d.y, dx: x - d.x, dy: y - d.y, on: true, pointer: e.pointerType };
          placeStick();
        } else {
          const [px, py] = [d.px, d.py];
          d.px = x;
          d.py = y;
          if (!dragAims(e.pointerType) || state.auto || state.jump || state.pending || state.crash || state.view === 'map') return;
          if (!state.point) takeover();
          state.point = pointBy(state.point, x - px, y - py, (2 * tanHalf) / size.h, controls());
        }
      } else {
        const now = performance.now();
        state.yawTo = null;
        const turn = TURN * controls().drag;
        state.yaw = d.yaw + (x - d.x) * turn;
        state.vel = ((x - d.lastX) * turn) / Math.max(1, now - d.lastT);
        d.lastX = x;
        d.lastT = now;
      }
      canvas.style.cursor = 'grabbing';
      ctx.invalidate();
      return;
    }
    if (e.pointerType !== 'mouse') return;
    const aimRect = state.rect;
    hoverAim = combatCanAim() ? cursorSteer(x, y, aimRect.w, aimRect.h, { invert: controls().invert, cx: aimRect.x + aimRect.w * 0.5, cy: aimRect.y + aimRect.h * 0.5 }) : null;
    if (hoverAim?.active) ctx.invalidate();
    // from the pilot's seat, out toward an edge looks that way
    if (cab && state.view === 'cockpit') {
      const nx = clamp((x - (state.rect.x + state.rect.w / 2)) / (state.rect.w / 2), -1, 1);
      const ny = clamp((y - (state.rect.y + state.rect.h / 2)) / (state.rect.h / 2), -1, 1);
      const [ry, rp] = cab.built.range ?? [1, 0.4];
      cabLook.ty = -Math.sign(nx) * smoothstep(0.3, 0.97, Math.abs(nx)) * ry;
      cabLook.tp = -Math.sign(ny) * smoothstep(0.45, 0.97, Math.abs(ny)) * rp;
      ctx.invalidate();
    }
    const sign = pickSign(x, y);
    const id = sign ? null : pick(x, y);
    canvas.style.cursor = sign || id || (!id && (pickWonder(x, y) || pickPhone(x, y) || places.pick(x, y, { tanHalf, height: size.h }))) ? 'pointer' : restCursor();
    setSignHover(sign);
    setHover(id);
  };
  const endDrag = () => {
    state.drag = null;
    state.stick = null;
    state.mouseFire = false;
    if (state.point) state.point.held = false; // (let go: it finishes the turn)
    placeStick();
    canvas.style.cursor = restCursor();
  };
  const onUp = (e) => {
    if (ride.pointer(e, 'up')) return;
    const d = state.drag;
    if (!d || d.id !== e.pointerId) return;
    endDrag();
    if (d.moved < DRAG && dock.hides()) return d.asks ? sendLook() : undefined; // (in a station: nothing to fire at)
    if (d.moved < DRAG && onFoot()) {
      // on foot, a click fires (at a trooper, if it's on one); not the one
      // that asked for the lock, nor one with the pointer locked (its left
      // button is the trigger, held: the look's onButton)
      if (d.asks) return sendLook();
      if (looker.locked) return;
      const [x, y] = local(e);
      const tid = pickTrooper(x, y);
      if (tid) foot.lockOn(tid);
      const gun = foot.fire();
      if (gun) emit({ type: 'fire', gun });
      ctx.invalidate();
      return;
    }
    if (d.moved < DRAG) {
      state.vel = 0;
      const [x, y] = local(e);
      const sign = pickSign(x, y);
      if (sign) {
        props.onOpen?.(sign);
        return;
      }
      if (pickPhone(x, y)) {
        emit({ type: 'phone', what: 'open' });
        return;
      }
      // a target: the guns lock on to it (picked by hand, so it holds a good
      // while even off the nose), ahead of the planet behind it; not in the
      // whole-map view, where a tap picks the place
      const hid = flying() && state.view !== 'map' ? sight.pickAt(x, y, toScreen) : null;
      if (hid !== null) {
        heard();
        state.lock = { id: hid, out: 0, manual: true };
      } else {
        const id = pick(x, y);
        if (id) props.onPick?.(id);
        else if (flying()) {
          // a generated place, else a wonder: the ship flies itself there
          const wid = places.pick(x, y, { tanHalf, height: size.h }) ?? pickWonder(x, y);
          if (wid) navTo(wid);
        }
      }
    } else if (performance.now() - d.lastT > 80) state.vel = 0; // let go after holding still
    ctx.invalidate();
  };
  const onCancel = (e) => {
    if (state.drag?.id !== e.pointerId) return;
    endDrag();
    state.vel = 0;
    ctx.invalidate();
  };
  const onLeave = (e) => {
    if (e.pointerType !== 'mouse' || state.drag) return;
    hoverAim = null;
    state.mouseFire = false;
    cabLook.ty = cabLook.tp = 0;
    setHover(null);
    setSignHover(null);
  };
  canvas.addEventListener('pointerdown', onDown);
  // (a finger anywhere, the thumbs or the prompt: the line said as a thing comes in reach names no key till a key or a pad)
  const onTouchSeen = (e) => {
    if (e.pointerType !== 'touch') return;
    state.touchSeen = true;
    state.padSeen = false;
  };
  window.addEventListener('pointerdown', onTouchSeen, true);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('pointerleave', onLeave);

  state.loadout = readLoadout(props.loadout);
  state.tiers = props.tiers && typeof props.tiers === 'object' ? props.tiers : {};
  setSkills(props.skillFx, props.powerPicks);
  setShip(props.ship ?? null);
  setNet(props.net);
  paintStates();

  // a ship of every kind that may come (the hunters, the traffic, the set
  // pieces' big ships, as built until their models load), out of sight, so
  // their shaders are made with everything else's; and then every shader
  // the map draws with, its passes' too, made before the first frame (the
  // page waits for them, so the first look round doesn't stall)
  const spares = new THREE.Group();
  spares.visible = false;
  const stock = []; // [kind, model]: the fleet's, once their shaders are made
  if (!reduced) {
    const kinds = new Set([...Object.values(FACTIONS).flatMap((f) => [...f.kinds.map(([k]) => k), f.ace].filter(Boolean)), ...BUILT_KINDS, ...Object.keys(GLB).filter((k) => GLB[k].built)]);
    for (const k of kinds) {
      if (!fleet.builds(k)) continue; // (an Imperial ship waits for its file: glbFleet.js)
      const made = buildTrafficShip(k);
      spares.add(made.group);
      stock.push([k, made]);
      await breathe();
    }
  }
  map.add(spares);
  // the house look on everything built so far before its shaders are made:
  // put on at the first frame instead, it changed every lit shader after
  // they were compiled, and they were all compiled again in that frame;
  // and from here, what comes in later as it comes (adoptAdded)
  house.adopt(scene);
  scene.traverse(hear);
  // (the ship's own model is prepare's to wait for, a while from here at
  // most: shipBy, below; nothing in ready waits on the network)
  const shipBy = performance.now() + 10000;
  expanse.warmLattice();
  const ready = Promise.all([warm(scene, camera, scene, steps.shaders), post.composer ? precompilePasses(renderer, post.composer, camera) : null, post.precompileFinish(camera)]).then(() => {
    // made: out of the scene (so nothing walks them each frame), and the
    // ships on to the fleet, ready to fly (the first of each kind isn't
    // built in the middle of a frame)
    map.remove(spares);
    if (disposed) return;
    for (const [k, model] of stock) fleet.stock(k, model);
    warmed = true;
    stockUp();
    crashFx.prime(); // (the crash's own Meshy models, after the map's: crashBits.js's flakeMeshes)
    return rising.in; // (and a ship back up out of a planet's flight is over that planet: riseTo)
  });

  // (development: the ship and the camera put at one of poses.js's fixed
  // poses and held there, nothing coming for it, so every measure of the
  // map is of the same picture: scripts/universe-check.mjs. Resolves after
  // two drawn frames; a landing pose, once the crew are out.)
  const frames = (n) => new Promise((done) => {
    const tick = () => (n-- <= 0 ? done() : (ctx.invalidate(), requestAnimationFrame(tick)));
    tick();
  });
  const holdPose = async (name, { t: heldT = 0 } = {}) => {
    // (the worlds where the pose's time has them before the pose is worked out from their places:
    // 0, where each was laid, unless a check asks for another time on the shared clock)
    if (MOVERS.length) placeWorlds(heldT);
    const p = poseFor(name);
    if (!p) throw new Error(`[universe] no pose ${name}`);
    if (!state.ship || onFoot() || state.crash || state.dive) throw new Error('[universe] a pose needs the ship flying (reload for another after a landing)');
    dropAuto();
    state.yawTo = null;
    state.vel = 0;
    state.blend = null;
    state.lock = null;
    state.lockTarget = null;
    state.streak = 0;
    state.boosting = false;
    speedFeel.reset();
    hunters?.clear();
    meteors.clear();
    mines.clear();
    events.clear();
    exhaust.clear();
    const [x, y, z] = p.at;
    state.ship = { ...state.ship, x, y, z, heading: p.heading, speed: 0, vy: 0, lift: 0, pitch: 0, bank: 0, rate: 0, tipRate: 0, rollRate: 0, lean: 0, leanV: 0, edge: false };
    // (the map turned the way the ship faces, as arriveAt does, so the
    // key light falls the same way every time, not wherever the turn's ease got to)
    snapCameraToShip(state.ship);
    state.view = p.view === 'map' ? 'map' : 'chase';
    let view = null;
    if (p.eye) {
      // looking from the eye at `look`, but the view's distance no further
      // than the ship (the near plane follows it: applyView's lens)
      const eye = new THREE.Vector3(...p.eye);
      const look = new THREE.Vector3(...p.look);
      const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, look, Y_AXIS));
      const dist = Math.min(eye.distanceTo(look), eye.distanceTo(new THREE.Vector3(x, y, z)));
      view = { target: eye.clone().addScaledVector(look.sub(eye).normalize(), dist), quat, dist };
    }
    state.held = { name, view, t: heldT };
    await frames(2);
    // (what coming near the pose's place set fetching: its models and maps)
    while (nearLoading.size) {
      await Promise.all([...nearLoading]);
      await frames(2);
    }
    if (p.foot) {
      await footCode.want();
      if (!startFoot({ id: p.foot })) throw new Error(`[universe] couldn't land on ${p.foot}`);
      const t0 = performance.now();
      while (foot.phase !== 'walk' && performance.now() - t0 < 300000) await frames(1);
      await frames(2);
    }
    return { name, at: p.at, view: state.view, foot: foot.phase ?? null };
  };

  // in development, renderer counts and the ship, for checking from a browser
  if (import.meta.env.DEV) {
    window.__universeDebug = { engine: () => engine, light: spaceLit, burn, blasts, throttleSet, fit: (raw) => setLoadout(raw), cores: (raw) => setCores(raw), skills: (fx) => setSkills(fx, state.picks), seatAt: (k = null) => ((seatHold = k), ctx.invalidate()), crewAs: (who = null, gunner, mate) => ((playing = { kind: state.kind, who }), gunner !== undefined && (gunnerKind = () => gunner), mate !== undefined && (gunnerWho = () => mate)), market: () => props.market, cargo, thingPlay, record: () => props.record, hurt: (n, by = null, from = null, kind) => hurt(n, by, false, from, kind), core: () => ({ tiers: { ...state.tiers }, core: { ...state.core }, pulse: state.flySpace.pulse ?? SHIP.pulse, stats: { ...state.stats } }), powers, power: (slot) => power(slot), charge: () => powers.fill(), THREE, post, scene, expanse, farStars, teleport: (x, y, z, heading = state.ship?.heading ?? 0, pitch = 0) => state.ship && (state.ship = { ...state.ship, x, y, z, heading, pitch, speed: 0 }), renderer, camera, traffic, hunters, wingmen, skirmishes, npcs, NPCS, meetNpc: (id) => state.ship && npcs?.add(NPCS[id], events.spot(state.ship) ?? { x: state.ship.x, y: state.ship.y + 5, z: state.ship.z - 40 }), director: events.debug.director, events: events.debug, pieces, leviathans, meteors, fleet, novae, pilots, standing, deed, wanted, law, wonders: WONDERS.map((w) => ({ id: w.id, name: w.name, at: w.at, reach: reachOf(w) })), state, foot, planets, rings: ringPasses, startFoot: async (o) => (await footCode.want(), startFoot(o)), home: { at: (id) => planetOf[id]?.group.position.toArray(), bay: (id) => planetOf[id]?.bay, berth: (id) => homeLand.berth(id), way: () => homeLand.way, press: () => homePress(), page: () => dock.page(), card: (slot) => dock.info()?.home && emit({ type: 'homeCard', id: dock.info().home, slot }) }, dock: { want: () => dockCode.want(), indoors: () => dock.indoors(), able: () => dockable(), press: () => dockPress(), below: () => belowPress(), strike: () => dock.strike(), sheathe: () => dock.sheathe(), armed: () => dock.armed(), orbit: (a) => dock.orbit(a), aboard: (kind) => Boolean(dockCode.value && aboardOf(kind) && dock.aboard({ station: aboardOf(kind), model: state.model, kind })), now: () => { const m = dock.debug(); return { phase: dock.phase, info: dock.info(), me: m && { x: m.x, y: m.y, z: m.z, yaw: m.yaw, room: m.room, pad: m.pad, boardAt: m.boardAt, spots: m.spots, sleds: m.sleds, folk: m.folk, layout: { doors: [...m.layout.doors.values()].map(({ id, a, b, x, z }) => ({ id, a, b, x, z })), rooms: [...m.layout.rooms.values()].map(({ id, kind, box }) => ({ id, kind, box })) } } }; }, leave: () => dock.leave(), board: () => dock.board(), put: (x, z, yaw) => dock.put({ x, z, yaw }), turn: (dx, dy) => dock.turn(dx, dy), first: () => dock.first() }, travel: (id, drive) => travel(id, drive), places: places.debug, charted: charted.debug, first: first.debug, diveAt: landing.debug.diveAt, landing: landing.debug, approach: () => (approach ? { id: approach.id, mode: approach.mode, t: approach.t, speed: approach.speed, over: approach.over, at: [...approach.planet.at], r: approach.R } : null), net: () => net, siege, citadelGeo, arms, readSiegeState, rockFields, smashed, hulls: hitHulls, struckOn: (from) => struckOn(from), happen: (id, o) => events.happen(id, state.ship, { force: true, ...o }), mines, escort: () => play.escort, eclipse: () => play.eclipse && { ...play.eclipse, k: play.eclipseK, key: key.intensity }, dust: (hold) => (hold === undefined ? { gain: shaftHold ?? dustLit.now, held: shaftHold, medium: state.ship ? mediumAt([state.ship.x, state.ship.y, state.ship.z], dusty) : null, colour: [...shaft.colour] } : (shaftHold = hold)), shade: () => ({ k: keyShade.now.k, gain: keyShade.now.gain, colour: keyShade.now.colour.toArray(), body: keyShade.now.body?.id ?? null, key: key.intensity }), remover: () => remover, removerView, ram: (gap = 6, kind = 'tie') => {
      // a TIE (or `kind`) put `gap` dead ahead at your height, coming at you, for checking a ram from a browser
      const s = state.ship;
      if (!s || !hunters) return null;
      // (a pose holds the ship still, and a held ship meets nothing: shipsHit is off while state.held. Let go, it
      // flies on at cruise, and the TIE is held to its line onto where the two meet (the magnet's hold, so it
      // neither swerves round you nor fires: without it a TIE put 9 ahead turned off and was never met)
      state.held = null;
      const sp = Math.max(s.speed, SHIP.cruise);
      state.ship = { ...s, speed: sp };
      hunters.pack('empire', state.ship, { size: 1, ace: false, kinds: [kind] });
      const b = hunters.bodies.at(-1);
      const [fx, fz] = forward(s.heading);
      Object.assign(b.at, { x: s.x + fx * gap, y: s.y, z: s.z + fz * gap });
      Object.assign(b.prev, b.at);
      Object.assign(b.vel, { x: -fx * 8, y: 0, z: -fz * 8 });
      const meet = gap / (8 + sp);
      hunters.pull({ x: s.x + fx * sp * meet, y: s.y, z: s.z + fz * sp * meet }, gap + 0.5, 8, meet + 1, 1);
      // (and the throttle held open until they have met, as a pilot's is: let go, the ship coasts to a stop short of it)
      // (on the game's clock, not the wall's: a slow page's frames take longer than its game's seconds)
      const until = state.clock + meet + 1;
      const hold = () => {
        state.keys.up = state.clock < until;
        if (state.keys.up) requestAnimationFrame(hold);
      };
      hold();
      return b.key;
    } };
    window.__universeDebug.capitalRoam = capitalRoam; // (the other side's capital ships while you fly one: capitalRoam.js; soon() brings them)
    window.__universeDebug.cast = { ledger: castLedger, space: spaceCast, flush: castFlush }; // (the living cast: lane C)
    window.__universeDebug.falconWalk = falconWalk; // (the walk aboard the Falcon: scripts/falcon-tour-shots.mjs)
    window.__universeDebug.rtPt = rtPt; // (Wave 2's session: window.__WAVE2_RT_PT__ too, in every build)
    window.__universeDebug.skyLight = () => skyLight.state(); // (the sky as the light on foot: landings/skyEnv.js)
    window.__universeDebug.planets = Object.assign([...planets], planetPlay.debug); // (the planets, as the landings' checks find one, and the planet powers: cataclysm/play.js)
    window.__universeDebug.gunner = (kind, aim = null, opts = null) => (kind !== undefined && ride.preview(kind, aim, opts), ctx.invalidate(), ride.debug()); // (a gun station from your own ship, ride/ride.js; null leaves it, { tail: true } a foe closing from behind; nothing reads it)
    window.__universe = () => ({
      diving: landing.diving(), t: state.spaceT, drawnFrames: houseFrames, place: places.here()?.id ?? null, docked: places.docked(),
      start: first.debug.plan()?.kind ?? null, // (where the ship started: arrival/start.js's plan)
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      ratio: renderer.getPixelRatio(),
      sharpness: post.sharpness,
      ship: state.ship && { ...state.ship },
      at: state.at,
      auto: state.auto?.id ?? null,
      aim: state.aim ?? null, // (the star the nose is on: aim.js)
      jump: state.jump && { id: state.jump.id, phase: state.jump.phase, age: state.jump.age },
      view: state.view,
      seat: state.seat,
      cab: cab ? cab.kind : cabWanted ? `loading ${cabWanted.kind}` : null,
      crash: state.crash && { id: state.crash.id, age: state.crash.age },
      feel: feel.state(), // (the shake's trauma, the hitstop left, lib/three/feel.js)
      shield: +state.shield.toFixed(1),
      heat: +state.heat.toFixed(2),
      siege: { ...siegeSt },
      weapon: armory ? { id: armory.id, name: armory.name, ammo: armory.ammo } : null,
      hunters: hunters?.packs ?? [],
      wing: wingmen?.live ?? [],
      skirmish: skirmishes?.info ?? null,
      lock: state.lock?.id ?? null,
      near: near.resident(),
      manual: Boolean(state.lock?.manual),
      controls: controls(),
      loadout: { ...state.loadout },
      stats: { ...state.stats },
      pilots: pilots.targets.filter((p) => p.peer).map((p) => ({ id: p.peer, name: p.name, kind: p.kind, loadout: p.loadout, at: p.at.toArray().map((v) => +v.toFixed(2)) })),
      online: net?.snapshot().status ?? null,
      lead: state.lead && { x: +state.lead.x.toFixed(2), y: +state.lead.y.toFixed(2), z: +state.lead.z.toFixed(2), t: +state.lead.t.toFixed(2), hot: state.hot },
      signs: signs.map(({ id, x0, y0, x1, y1, z }) => ({ id, x0, y0, x1, y1, z })),
      foot: foot.phase && { phase: foot.phase, id: foot.id, ...(({ health, who, mate, troops, first }) => ({ health, who, mate, troops: troops.length, first }))(foot.info() ?? { troops: [] }), guests: foot.guestInfo(), spot: foot.crew()?.ship.n ?? null, entry: foot.entry() },
      landable: state.landable,
      last,
      held: state.held?.name ?? null,
      pose: holdPose,
      // (the hand-made worlds that go round their stars: where each and its ramp are now, the worlds' clock, and a
      // check's way to move that clock on, to see a quarter of a year go by: scripts/worlds-orbit-check.mjs)
      worlds: () => ({ t: state.worldT, movers: MOVERS.map((id) => ({ id, at: [...POSITIONS[id]], ramp: rampOf(id) ? [...rampOf(id).at] : null, year: systemOf(id).year })), deep: DEEP_MOVERS.map((id) => ({ id, at: [...SOLIDS.find((o) => o.id === id).at], park: parkAt(id, [0, 0]) })) }),
      worldsBy: (seconds) => ((worldSkew += seconds), worldClock()),
      park: (id) => parkAt(id, [0, 0]), // (where the autopilot parks at a place: a check puts the ship there)
      land: () => startFoot(),
      soon: (id) => events.debug.soon(id), // (a check's force: on the next step, events/sceneEvents.js)
      frames, // (resolves after n more frames, each one drawn)
      // the ship's box on screen, in CSS px (the chase camera's framing,
      // measured: flight.js's CHASE); null with no ship or behind the camera
      shipPx: () => {
        const g = state.model?.group;
        if (!g) return null;
        camera.updateMatrixWorld();
        const box = new THREE.Box3().setFromObject(g);
        const p = new THREE.Vector3();
        let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
        for (let i = 0; i < 8; i++) {
          p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
          if (p.z > 1) return null;
          x0 = Math.min(x0, p.x);
          x1 = Math.max(x1, p.x);
          y0 = Math.min(y0, p.y);
          y1 = Math.max(y1, p.y);
        }
        return { w: Math.round(((x1 - x0) / 2) * size.w), h: Math.round(((y1 - y0) / 2) * size.h), box: [((x0 + 1) / 2) * size.w, ((1 - y1) / 2) * size.h, ((x1 + 1) / 2) * size.w, ((1 - y0) / 2) * size.h].map(Math.round) };
      },
      // a blast `ahead` units in front of your ship, `size` across (to see one at a pose)
      blast: (size = 0.6, ahead = 1.5) => {
        const sh = state.ship;
        if (sh) burn(new THREE.Vector3(sh.x - Math.sin(sh.heading) * ahead, sh.y + 0.3, sh.z - Math.cos(sh.heading) * ahead), size);
      },
    });
  }

  // Everything sent to the graphics chip before the map is first seen
  // (the runtime runs it, behind the intro or behind the map's loading
  // screen): the planets' models waited for, then every picture, every
  // shader (hidden things too) and one draw of it all, passes and all, a
  // slice at a time (lib/three/gpuWork), a frame apart, or an idle moment
  // apart under the intro (./prepFrame.js). The draw is small: the passes'
  // buffers 64 across and one pixel of the canvas; it's what's sent that
  // counts, not the picture, and the first real frame sizes them back up.
  let calibrated = null; // (the level the prepare found, till the first frame has it)
  // (timed at the size it will be drawn at: the runtime sizes the canvas
  // after the world is made, where useScene had sized it before its
  // prepare; its box, or the window while the box isn't laid out yet)
  const sizeToBox = () => {
    const box = (ctx.rt.host ?? ctx.el)?.getBoundingClientRect?.();
    if (box?.width > 0 && box?.height > 0) {
      size.w = box.width;
      size.h = box.height;
    } else if (typeof window !== 'undefined' && size.w <= 1) {
      size.w = window.innerWidth;
      size.h = window.innerHeight;
    }
  };
  // (none on the low tier, whose props are built in code and whose fleet waits
  // for nothing it would fetch; a fleet hull is fetched as the fleet would,
  // so its template, its upload and its shaders are made from the same load)
  const aheadJobs = () => {
    if (tier === 'low') return { foreground: [], background: [] };
    const activeGlb = new Set(Object.keys(AHEAD_OF(sideHere())).filter((k) => Boolean(GLB[k]) && !reserveHull(k)));
    const glbJob = (k) => [k, () => (fleet.want([k]), loadGLTF(GLB[k].url))];
    const foreground = [
      ['decoders', () => preloadDecoders({ renderer, basis: true })],
      ['foes', () => import('./shared/foes')],
      ['sky', () => mapSky.ahead()],
      ['hull worker', () => hullBuilds.warm()],
      ...[...activeGlb].map(glbJob),
    ];
    const background = [
      ['props', () => warmProps({ tier, now: true })],
      ...Object.keys(GLB).filter((k) => !activeGlb.has(k)).map(glbJob),
      // (the stations' hull sets, 4K on High: fetched in the background, then instanced with instanceColor
      // matching stationLook.js so house.adopt and sendSlicedAndWarm upload and link the same programs)
      ['hull', () => hullMaterials({ renderer, level: device().detail }).then(async (mats) => {
        if (disposed) return;
        const held = new THREE.Group();
        held.visible = false;
        held.name = 'hull-ahead';
        const g = new THREE.BoxGeometry(0.01, 0.01, 0.01);
        g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(1), 3));
        const identity = new THREE.Matrix4();
        const white = new THREE.Color(1, 1, 1);
        const insts = Object.values(mats).map((m) => {
          const mesh = new THREE.InstancedMesh(g, m, 1);
          mesh.setMatrixAt(0, identity);
          mesh.setColorAt(0, white);
          mesh.count = 1;
          mesh.frustumCulled = false;
          held.add(mesh);
          return mesh;
        });
        map.add(held);
        house.adopt(held);
        try {
          await sendSlicedAndWarm(held);
        } finally {
          map.remove(held);
          g.dispose();
          for (const mesh of insts) mesh.dispose();
        }
      })],
    ];
    return { foreground, background };
  };
  const prepare = async (onProgress, { alive = () => true } = {}) => {
    await rising.in; // (a ship back up out of a planet's flight: what is near is what is near that planet, riseTo)
    // (the models of the planets near where the map opens: the rest come as
    // each comes near, nearby.js. Once the shaders are made the bar tells
    // these as each comes in, and the steps below follow in the rest of
    // it: ./loadSteps.js)
    const near = nearNow();
    const coming = [...nearLoading];
    let landed = 0;
    let made = false;
    const tellNear = () => made && landed < coming.length && steps.near(landed / coming.length);
    const land = () => {
      landed += 1;
      tellNear();
    };
    const madeAll = () => {
      made = true;
      tellNear();
    };
    for (const job of coming) job.then(land);
    ready.then(madeAll, () => {});
    // Overlap foreground ahead fetches with ready + near, gating bar progress until ready settles.
    let aheadOpen = false;
    let aheadK = 0;
    const { foreground, background } = aheadJobs();
    const aheadPromise = startAhead(foreground, {
      onStep: (k) => {
        if (!alive() || disposed) return false;
        aheadK = Math.max(aheadK, k);
        if (aheadOpen) return steps.ahead(aheadK);
        return true;
      },
      background,
    });
    await settleWithin(Promise.all([ready, near]), 20000);
    if (!alive() || disposed) return;
    // what the first view wants in its first seconds, fetched and made now
    // rather than after the veil lifts (./startAhead.js: decoders, sky, foes, active fleet hulls)
    aheadOpen = true;
    steps.ahead(aheadK);
    await aheadPromise;
    if (!alive() || disposed) return;
    // the ship you fly's own model mounted, its shaders made (setShip's
    // shipIn), so the first frame has the cruiser and its crew rather than
    // the stand-in that turned into them; ten seconds from the map's making
    // at most (shipBy), so a slow network shows the stand-in rather than
    // hold the map, and the model comes in over it when it can. In the
    // scene by the steps below: its pictures and its first draw with the rest
    steps.ship(0);
    await settleWithin(shipIn, state.kind === 'destroyer' ? 90000 : Math.max(0, shipBy - performance.now()));
    if (!alive() || disposed) return;
    steps.ship(1);
    sizeToBox();
    await prepareScene({
      renderer,
      roots: [scene],
      scene,
      camera,
      target: post.target,
      render: () => borrowed.during(() => post.warmDraw(size.w, size.h)),
      onProgress: steps.prepare,
      // (gpuWork chains frame().then(frame): what one resolves with is never an option of the next)
      frame: () => prepFrame(),
      alive: () => alive() && !disposed,
    });
    if (!alive() || disposed) return;
    if (videoValues !== ctx.rt?.video) handle.onVideo(ctx.rt?.video);
    // (a level that keeps its sharpness takes no calibrated step, but under Auto its frames are timed
    // all the same, at its own pixels and nothing softened: a chip its name flattered is held lower
    // from the next load, and the panel says so, lib/device's holdMeasured. Not while the cockpit
    // draws over the map, the chip's time being the cockpit's too)
    if (video.fixedResolution) {
      if (!measuresAuto()) return;
      onProgress?.(0.97, 'tune');
      sizeToBox();
      let shared = Boolean(foreground());
      const ms = await frameTime({
        renderer,
        draw: () => borrowed.during(() => post.render(size.w, size.h)),
        frame: () => {
          shared ||= Boolean(foreground());
          return prepFrame();
        },
        alive: () => alive() && !disposed,
      });
      if (alive() && !disposed && !(shared || foreground())) holdMeasured(ms);
      return;
    }
    // how sharp this machine can afford it, found now rather than see-sawed
    // into while flying (lib/three/calibrate): the runtime's quality level
    // from here, its ceiling (module.js's `calibrate: false`: the runtime's
    // own walk times a whole world's frame, the map's sky and moves with
    // its passes, which in software fits the budget at no step and walked
    // all five behind the loading screen, 61 s to the map against main's 14;
    // the map times its passes, as it always has, a frame or, under the
    // intro, an idle moment apart)
    onProgress?.(0.97, 'tune');
    sizeToBox();
    // Recalibrate when the requested ratio changes or after the lens update.
    const ratio = mostRatio();
    const key = calibrationKey(renderer, `universe-clear-${ratio}`, size.w, size.h);
    const kept = recall(key);
    const stillTuning = () => mostRatio() === ratio && ctx.rt?.video?.universeResolution !== 'fixed';
    const setLevel = (l) => {
      ctx.rt.quality?.setLevel?.(l);
      paceTo(l);
    };
    // (timed while the cockpit drew over the map, the chip's time was the
    // cockpit's too: the level found is used now but not kept, so the next
    // visit times the map on its own, and it's found in a few frames a step
    // rather than a dozen, each one a whole frame of the map on the chip the
    // cockpit is drawing with; lib/foreground)
    let shared = Boolean(foreground());
    const level = await calibrate({
      renderer,
      draw: () => borrowed.during(() => post.render(size.w, size.h)),
      setLevel,
      start: kept ?? 0,
      frames: kept != null ? 4 : shared ? 3 : 12,
      frame: () => {
        shared ||= Boolean(foreground());
        return prepFrame();
      },
      alive: () => alive() && !disposed && stillTuning(),
    });
    if (!alive() || disposed) return;
    if (!stillTuning()) {
      setLevel(0);
      return;
    }
    setLevel(level);
    // (and Auto follows what was measured: a chip that needed the soft steps is named so in the panel, lib/device's holdMeasured)
    if (!(shared || foreground())) {
      remember(key, level);
      holdMeasured(level);
    }
    calibrated = level;
  };

  const handle = {
    // every shader made (the page waits for it before the first frame)
    ready,
    // a fight's aid from the hold, the Cargo tab's (aidPlay.js: market/aids.js's applyAid says whether and what; only that's applied)
    useAid(good) {
      return aidPlay.spend(good);
    },
    // (the canvas is sized already: the runtime's, before it tells the map)
    resize(w, h) {
      size.w = Math.max(1, w);
      size.h = Math.max(1, h);
      sized = true;
      followDrawn();
      measure(true);
      watchPanel();
    },
    // (the map's settings on the shared renderer only while it draws: ./borrow.js)
    // (`unseen`: a beat under a cover that hides the page whole, which the runtime says nobody sees; stepped, its picture left out)
    render: (ms, now, hidden = false) => {
      if (videoValues !== ctx.rt?.video) handle.onVideo(ctx.rt?.video);
      easeOpenPart(ms / 1000);
      // (made at a handover, the runtime starts the map's quality afresh
      // after its prepare: the calibrated ceiling put back at its first frame)
      if (calibrated !== null) {
        if (ctx.rt.quality && ctx.rt.quality.level !== calibrated) {
          ctx.rt.quality.setLevel?.(calibrated);
          paceTo(calibrated);
        }
        calibrated = null;
      }
      unseen = hidden === true;
      const drawn = borrowed.during(() => render(ms, now));
      if (namesEl) paintHomeNames(namesEl, hidden || state.at ? [] : homeMarksNow(), { w: size.w, h: size.h, onPick: namesPick }); // (the home stations' names, after the camera has moved: homeNames.js)
      return drawn;
    },
    // the element the home stations' names are written into each frame, and what a press on one does (homeNames.js)
    homeNames(el, onPick = null) {
      namesEl = el;
      namesPick = onPick;
    },
    // sent before it's seen (above); not on a low tier (software WebGL, a
    // budget phone), where the graphics chip's work is the processor's and
    // its memory is short: things go up as they're first seen there, as before
    prepare: tier === 'low' ? (props.risen ? () => rising.in : undefined) : prepare, // (on a low tier, only a ship coming back up out of a planet waits: for its place over it, riseTo)
    update(next) {
      const picked = props.selected ?? null; // (the page's pick, as it last said)
      props = next;
      followHold();
      aidPlay.place(props.aids?.current ?? null); // (the aids' touch chips hidden at once under a menu, frozen: aidPlay.js)
      syncJumpPause();
      if (next.controls?.longJump !== 'hops') stopHops();
      if ((next.ship ?? null) !== state.kind) {
        state.loadout = readLoadout(next.loadout); // (a new ship comes in the paint it was left in)
      }
      setShip(next.ship ?? null);
      setLoadout(next.loadout);
      setCores(next.tiers);
      showPod();
      setSkills(next.skillFx, next.powerPicks);
      setNet(next.net);
      // the page's pick, only when it changes. The router moves the address
      // in a transition, so a render that comes first (the HUD's, as the
      // ship leaves a planet and can no longer land) still carries the old
      // pick: taken as a new one, it sent the ship straight back to the
      // planet it was leaving, by hyperspeed after a jump there
      if ((next.selected ?? null) !== picked) select(next.selected ?? null);
      if (next.frozen) {
        pilotRadio.reset();
        radioHint = null;
        endDrag();
        held.clear();
        state.keys = {};
        engine?.set({ speed: 0, on: false });
      }
    },
    setVisible(on) {
      state.shown = on;
      syncJumpPause();
      if (!on) engine?.set({ speed: 0, on: false });
    },
    // the flight as it is, asked as the context is lost (module.js's, runtime.js's lost()): the map made again
    // is handed it as `recoverState` and flies on from there (flightOf); none on foot, docked, diving or crashing
    snapshotState() {
      if (onFoot() || state.crash || state.dive || state.jump || dock.phase) return null;
      return flightOf(state.ship, { kind: state.kind, view: state.view });
    },
    // the two sites a step apart: begin
    // Kept under a classic page (runtime/park.js; the runtime draws no frame
    // meanwhile): deaf to the keys and the controller, the hands off, every
    // sound of its own stopped and its clock stopped as a hidden tab's is, so
    // shown again it goes on from where it was, the ship where it was left.
    park(on) {
      state.parked = Boolean(on);
      if (on) {
        onBlur();
        endDrag();
        stopPadPoll();
        well?.stop();
        well = null;
        scraper?.stop();
        scraper = null;
        quietRoar();
        stopVoiced();
      } else if (readPad()) onPad();
      onHidden(); // (the clock: stopped while parked, taken up again as it comes back)
    },
    // the two sites a step apart: end
    // the runtime's quality level (module.js's `sharpness: 'own'`): drawn
    // softer through the post a step at a time, over a canvas that keeps
    // its size (./qualityStep.js); one past the last step, the floor, the
    // passes go and the map stills, as its watchdog's onSlow had it (once:
    // the floor is the runtime's to reach once a world)
    lowerQuality(level) {
      sized = true; // (a new level may size the buffer again)
      const at = paceTo(level);
      followDrawn();
      if (at.floor && !state.low) {
        state.tLow = (performance.now() - t0) / 1000;
        state.low = true;
        // (the passes but the grade go: the bloom, the bring-up to the
        // canvas, the multisampling. Not all of them, as it was: drawn
        // straight to the canvas, in its own colour and tone map, every
        // material wanted a shader of its own, made in the frame, the floor's
        // and every place's met after it, 0.5 to 2.5 s in software GL; and
        // the picture's grade changed in the frame the floor came. Through
        // the grade nothing changes shader, and the picture keeps its look)
        floorLite = true;
        applyVideo();
      }
      ctx.invalidate();
    },
    // (the pixels drawn for each of the page's, softened as it is now: the settings panel says it)
    drawnRatio: () => post.ratio,
    // The picture controls apply in place, including after the loading screen.
    onVideo(values) {
      videoValues = values;
      video = universeVideo(values, qualityNow().level);
      applyVideo();
      ctx.invalidate();
    },
    // a name under the pointer lights its planet too
    hover: setHover,
    // the phone's fire button: true pressed (it fires, and keeps firing
    // while held), false let go
    // the tablet's Auto button: assisted fire on or off, as N does
    autoFire() {
      heard();
      if (!onFoot()) toggleAutoFire();
    },
    countermeasure() {
      heard();
      if (!onFoot()) triggerCountermeasure();
    },
    // the phone's weapon button: on to the next
    weapon() {
      heard();
      if (!onFoot()) pickWeapon('next');
    },
    // the crew's power ('primary', G) or the big one ('ultimate', X), from its tile: whether it went
    power(slot) {
      heard();
      return slot === 'planet' ? planetPower() : power(slot);
    },
    // the attack sight's Cancel (Esc does the same through escape)
    closeSight() {
      heard();
      planetPlay.close();
      ctx.invalidate();
    },
    fire(down = true) {
      heard();
      // (in a station there is no gun; aboard your own ship, a lead's lightsaber: lit, then swung, as F does)
      if (dock.hides()) return void (down && dock.strike?.());
      if (onFoot()) {
        const gun = foot.trigger(down);
        if (gun) emit({ type: 'fire', gun });
        return;
      }
      state.fireBtn = down;
      if (down) fire();
      ctx.invalidate();
    },
    // on foot, the HUD's ability buttons (a touch screen's G and V): pressed, and let go
    ability(slot, down = true) {
      heard();
      if (footOn()) foot.ability(slot, down);
      ctx.invalidate();
    },
    // the hold gauge's Jettison (cargo/jettison.js): the cheapest lot no contract wants, spilt behind the ship
    jettison() {
      heard();
      if (!flying() || onFoot() || !state.ship || state.jump) return null;
      const said = cargo.jettison(state.ship);
      if (said) state.note = { text: said, until: wall() + 3.5 };
      ctx.invalidate();
      return said;
    },
    // the HUD's Portal button (P): Rick's portal gun, in any ship
    portalGun() {
      return portalGun();
    },
    // the page's portal jump at its flash: out the far side of the portal flown into
    crossNow() {
      crossNow();
    },
    // the page's overlay has the portal jump (App.jsx took it): wait on its flash, not the wall clock
    crossHold() {
      crossHold();
    },
    // the phone's Ship button (G on foot): a door, or back in the ship
    out() {
      heard();
      // (a door you're at first: a big ship's reach can take in one near it)
      if (dock.hides()) {
        if (!dock.board() && !openSpot()) emit({ type: 'foot', id: 'far' });
        return;
      }
      if (onFoot() && !intoDoor() && !foot.board()) emit({ type: 'foot', id: 'far' });
    },
    // the look prompt's click, on foot: lock the pointer (runtime/look.js)
    lookLock() {
      looker.request();
    },
    // on foot, the tablet's look pad (runtime/hud/LookPad.jsx): radians, as the pointer's onTurn
    padLook(dx, dy) {
      if (!onFoot()) return;
      if (dock.hides()) dock.turn(dx, dy);
      else foot.turn(dx, dy);
      ctx.invalidate();
    },
    // the HUD's “Enter Albuquerque” button: into the world you're down on
    enter() {
      heard();
      intoWorld();
    },
    // the place card's Dock (dockAct.js): what E does parked at `id`, its dock run or its page's way in; false elsewhere
    dockAt(id) {
      if (!id || state.at !== id || onFoot()) return false;
      heard();
      if (!homePress() && !approach && !goIn(state.at)) props.onLand?.();
      return true;
    },
    // the phone's Switch button, on foot: play the other one; in a station (its View), your own eyes and back
    swap() {
      if (dock.hides()) return void dock.first();
      const who = foot.swap();
      if (who) {
        playing = { kind: state.kind, who }; // (who flies it when you board: cabCrew)
        emit({ type: 'foot', id: 'swap', who });
      }
    },
    // a controller's B on foot (footInput.js's FOOT_PRESSES): a home station's list of things to do, open and
    // shut, as L is (places/HomeDo.jsx); nothing anywhere else
    todo() {
      if (dock.hides() && dock.info()?.home) emit({ type: 'homeTodo', id: dock.info().home });
    },
    // landing at a home station: the way chip's buttons ('walk' | 'page'), and the HUD's Open the page
    homeWay(way) {
      return homeSwitch(way);
    },
    homePage() {
      heard();
      const took = dock.info()?.home ? dock.page() : false;
      ctx.invalidate();
      return took;
    },
    // the menu's Leave the station: up and out from anywhere inside (places/dockScene.js)
    leave() {
      heard();
      return dock.leave();
    },
    // a good bought or sold at a stall's counter, carried between it and the ship by a loader (places/haul.js)
    haul(trade) {
      const took = dock.haul(trade);
      ctx.invalidate();
      return took;
    },
    // the phone's boost button
    boost(on) {
      heard();
      state.boostBtn = on;
      if (on) takeover();
      ctx.invalidate();
    },
    // the phone's View button: the other seat (the cockpit, or behind the ship)
    seat() {
      heard();
      vKey();
    },
    // Switch cleanly to any interior station, room, cockpit or exterior flight (aboard/shipSwitch.js).
    goStation(st) {
      if (!st) return false;
      heard();
      if (st.mode === 'chase') {
        walkWanted = false;
        aboardRoomWas = null;
        letGo(document);
        if (falconWalk.hides()) {
          falconWalk.leave();
          setSeat('chase');
          return true;
        }
        if (ownDecks()) return dock.leave();
        setSeat('chase');
        return true;
      }
      if (st.mode === 'cockpit') {
        walkWanted = false;
        aboardRoomWas = null;
        letGo(document);
        if (falconWalk.hides()) falconWalk.leave();
        if (ownDecks()) dock.abort();
        setSeat('cockpit');
        return hasCab(state.kind);
      }
      if (st.mode === 'walk') {
        if (falconWalk.hides()) {
          const moved = falconWalk.goTo(st.spot ?? 'seat');
          if (moved) {
            const info = falconWalk.info();
            aboardRoomWas = info?.room ?? null;
            emit({ type: 'aboardRoom', room: info?.room ?? null, roomName: info?.roomName ?? null });
            ctx.invalidate();
          }
          return moved;
        }
        return walkIn(st.spot ?? 'seat');
      }
      if (st.mode === 'decks') {
        if (ownDecks()) {
          const moved = dock.put({ room: st.room ?? 'lift' });
          if (moved) {
            const info = dock.info();
            aboardRoomWas = info?.room ?? null;
            emit({ type: 'aboardRoom', room: info?.room ?? null, roomName: info?.roomName ?? null });
            ctx.invalidate();
          }
          return moved;
        }
        pendingDeckRoom = st.room ?? null;
        return belowPress();
      }
      if (st.mode === 'lift') {
        return openBridgeFromFlight(st.liftStart ?? 'hangar');
      }
      return false;
    },
    // Scramble an Imperial TIE wing straight from the Star Destroyer’s ventral bay.
    launchEscort(wingId = 'tie') {
      return launchEscortNow(wingId);
    },
    // Launch a playable character ship or TIE craft straight out of the Star Destroyer’s ventral bay,
    // keeping the Star Destroyer parked/patrolling behind you as your flagship.
    launchFromBay(targetKind) {
      return launchFromBayNow(targetKind);
    },
    // Dock back aboard your parked Star Destroyer flagship (or jump straight to its bridge or command deck).
    returnToFlagship({ goInside = false } = {}) {
      if (!flagship) return false;
      heard();
      pendingFlagshipDock = { goInside: goInside === 'bridge' ? 'bridge' : Boolean(goInside) };
      letGo(document);
      if (falconWalk.hides()) falconWalk.leave();
      if (dock.phase) dock.abort();
      emit({ type: 'launchShip', kind: 'destroyer' });
      ctx.invalidate();
      return true;
    },
    cycleSubtarget(dir = 1) {
      triggerSubtarget(dir);
    },
    wingOrder() {
      triggerWingOrder();
    },
    // the touch buttons' grid came, went or changed size: the open part again
    refit() {
      measure();
      ctx.invalidate();
    },
    // the phone's climb and dive buttons: 1 held to climb, −1 to dive, 0 let go
    // the touch Target button: down and up (a tap the next target; held, what's on you)
    target(down, at) {
      if (down) touchTarget.down(at);
      else touchTarget.up(at);
    },
    climb(way) {
      heard();
      state.climbBtn = way;
      if (way) takeover();
      ctx.invalidate();
    },
    // the touch screen's slide rocker: −1 held to slide left, 1 right, 0 let go (controls.js's steerInput, handling.js's strafeStep)
    strafe(way) {
      heard();
      state.strafeBtn = way;
      if (way) takeover();
      ctx.invalidate();
    },
    // Escape: the attack sight shut, back from the map view, or stop flying itself. False when
    // there was nothing to undo.
    escape() {
      if (falconWalk.hides() && falconWalk.quit()) return true; // (aboard, out of the thing you work: aboard/activities.js)
      if (planetPlay.close()) return true; // (the attack sight first: shut, the power left as it is)
      if (stopHops()) return true;
      if (state.view === 'map' && flying()) {
        state.view = state.seat;
        retarget(900);
        ctx.invalidate();
        return true;
      }
      if (state.auto) {
        dropAuto();
        return true;
      }
      return false;
    },
    stopHops,
    scan,
    // the nav map's: off to a place by a drive (travel above; false if it can't go)
    travel(id, drive, o) {
      // (and not from the touch screen's Jump button either, to where the Maw has torn the aimed star up)
      if (id != null && id === state.aim && state.aimTorn) {
        state.note = { text: CHART_WORDS.torn(mawEats.until(state.aimTorn)), until: wall() + 3 };
        return false;
      }
      return travel(id, drive, o);
    },
    // the way home from where the ship is (the HUD's mark and U: wayHome above), or null in the universe's own space
    wayHome,
    // the nav map's helm (chart/helm.js): the ship driven across the chart is put where it stopped, as a jump
    // puts it. Never while it's jammed, down, on foot or mid-jump (the helm asks first: helmCan), nor into
    // anything solid (pushed out level from its middle, ship.js's clearPark); gone far, what was after it is
    // left behind, as a jump leaves it. False when it didn't go.
    moveTo(pose) {
      const s = state.ship;
      // (a frozen scene takes it: under the flight menu, where the map is, the game is held and the ship is still put there)
      if (!s || onFoot() || state.crash || state.dive || state.jump || state.held || state.interdicted) return false;
      if (![pose?.x, pose?.z].every(Number.isFinite)) return false;
      dropAuto();
      const park = clearPark({ x: pose.x, y: Number.isFinite(pose.y) ? pose.y : s.y, z: pose.z, heading: Number.isFinite(pose.heading) ? pose.heading : s.heading }, [...SOLIDS, ...expanse.solids(), ...places.solids()]);
      const far = Math.hypot(park.x - s.x, park.y - s.y, park.z - s.z) > HELM_FAR;
      heard();
      state.view = state.seat;
      arriveAt(park);
      if (far) {
        hunters?.clear();
        meteors.clear();
        mines.clear();
        events.clear();
        wingmen?.clear();
        skirmishes?.clear();
        npcs?.clear();
        state.safeUntil = state.clock + SAFE;
      }
      retarget(0);
      ctx.invalidate();
      return true;
    },
    ...places.handle, chart: (q) => charted.rows(q), // (the generated places: one found, or null and a 'found' event when its sector lands; one fetched; those round the ship; lane 3's lookup, which never fetches; and what the nav map's chart shows)
    where: createWhere({ state, wall, onFoot, pilots, traffic, places, events, holder: () => holderNow, label: fightLabel, generated: () => planetsAround(expanse.sectors().values(), state.ship, state.spaceT, { surveyed: new Set(thingPlay.surveys()) }), ore: () => richFields(expanse.sectors().values(), { record: props.record, left: (id) => !props.market?.isEmpty?.(id), ship: state.ship, t: state.spaceT, rowAt }), law: () => lawWhere(), pod: () => { const p = podMine(); return p && { at: [...p.at], units: p.lots.reduce((n, l) => n + l.n, 0) }; }, wake: () => ({ path: mawEats.path(), r: EAT.tear }), hunters: () => hunters?.targets ?? [] }), // (what the nav map reads, four times a second: whereNow.js; the planets round the ship, places/genMarks.js; the rich fields scanned, cargo/richFields.js)
    // the whole map: the view pulls out while you keep the ship (false
    // without one; the page clears the selection instead)
    whole() {
      if (!flying()) return false;
      state.view = 'map';
      dropAuto();
      retarget(900);
      ctx.invalidate();
      return true;
    },
    // what the ship you fly was dressed from, for the entry cutscene's worker to dress it the same
    // (cutscene/thread/worker.js, which has no storage: the crew's looks read here; the pictures'
    // level the map's own, ./planetMaps.js's)
    shipDress() {
      if (!state.kind) return null;
      return { kind: state.kind, loadout: state.loadout, tiers: state.tiers ?? null, looks: ['cruiser', 'rv'].includes(state.kind) ? crewLooks() : undefined, level: smallMaps ? 'mid' : detailLevel() };
    },
    // the one-shot way down onto a generated planet (landing/sceneLanding.js's hold, release and free,
    // and the flight's world for the dive's route; pages/Universe.jsx makes that world behind the dive)
    landCapital,
    landHold: (id) => landing.hold(id),
    landSkip: (id) => landing.skip(id),
    landRelease: (id) => landing.release(id),
    landFree: (id) => landing.free(id),
    landKeep: (id) => landing.keep(id),
    landWorld: (to, st, o) => landing.world(to, st, o),
    // fly into a planet; the page fades to it and goes after `ms`
    dive(id) {
      // (already on its way down, the landing's dive: flown in, the page's way in follows it)
      if (reduced || !planetOf[id] || !state.pose || landing.diving()) return 0;
      powers.cancel();
      unique.clear();
      approach = null;
      // (what it changes kept, for undive: ./dive.js)
      state.dive = diveOf({ id, now: performance.now(), pose: state.pose, flight: state.flight, model: state.model ? state.model.group.position.toArray() : null });
      state.flight = null;
      engine?.set({ speed: SHIP.boost, boost: true });
      ctx.invalidate();
      return DIVE_MS;
    },
    // back on the map before the world it dove into went up (pages/Universe.jsx's thaw): the dive let
    // go, and what it changed given back (./dive.js); a landing's dive, or none, is false and changes nothing
    undive() {
      const back = undiveOf(state.dive);
      if (!back) return false;
      state.dive = null;
      state.flight = back.flight;
      state.pose = back.pose;
      state.blend = null;
      apply(back.pose);
      state.cam = viewOfPose(back.pose);
      if (back.model && state.model && !flying()) state.model.group.position.fromArray(back.model);
      if (!flying()) engine?.set({ speed: 0, boost: false, on: !document.hidden && state.shown });
      ctx.invalidate();
      return true;
    },
    dispose() {
      disposed = true;
      rtPt.dispose();
      missileLockSound(LOCK_QUIET, true);
      detachSocial();
      setScreenCover(arrivalCover, false);
      setScreenCover(stillCover, false);
      unsetJumpShip();
      portalShot.dispose();
      emergeShot.dispose();
      scanner.dispose();
      releaseWorlds();
      state.pending = null; // a destination lookup may finish after the scene is gone
      first.dispose(); // (it saves first)
      powers.keep(); // (the big one's charge, kept in the session for the next take-off)
      powers.dispose();
      planetPlay.dispose(); // (it saves the worlds first)
      holdOff?.();
      holdMarket?.setSystems?.(null); // (no system known once the map's let go: no far fight's shortage off it)
      cargo.dispose();
      unique.dispose();
      powerBolts.dispose();
      roamBolts?.dispose();
      capitalRoam?.dispose();
      shots.dispose();
      powerFlashes.dispose();
      stopVoiced(); // (anyone down on a planet, mid-line)
      window.removeEventListener('tp:looks', onLooks);
      engine?.stop();
      well?.stop();
      scraper?.stop();
      quietRoar();
      infall?.dispose();
      foot.dispose();
      panel?.dispose();
      near.dispose();
      footCode.dispose(); // (and one still on its way, when it comes)
      dropCab();
      dressed?.dispose();
      exhaust.dispose();
      panelRO?.disconnect();
      labelObserver?.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      ride.dispose();
      window.removeEventListener('tp:board', onBoard);
      dropAhead();
      forgetShip(); // (no map: a launch waits for no ship)
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('gamepadconnected', onPad);
      window.removeEventListener('gamepaddisconnected', onPadGone);
      setPadInUse(false);
      stopPadPoll();
      document.removeEventListener('visibilitychange', onHidden);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerdown', onTouchSeen, true);
      looker.detach();
      falconWalk.dispose();
      flagshipMesh.dispose();
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('pointerleave', onLeave);
      const st = props.stick?.current;
      if (st) st.removeAttribute('data-on');
      for (const el of props.hud?.current?.children ?? []) el.removeAttribute('data-on');
      if (import.meta.env.DEV) delete window.__universe, delete window.__universeDebug;
      window.removeEventListener('pagehide', castFlush);
      castFlush();
      disposeTree(spares);
      crashFx.dispose();
      pops.dispose();
      hullScars?.dispose();
      struck.dispose();
      blasts.dispose();
      hunters?.dispose();
      wingmen?.dispose();
      skirmishes?.dispose();
      farFights.dispose();
      npcs?.dispose();
      netOff?.();
      pilots.dispose();
      pieces.dispose();
      removerView.dispose();
      leviathans.dispose();
      meteors.dispose();
      mines.dispose();
      events.dispose();
      fleet.dispose();
      hitHulls.dispose();
      hullBuilds.dispose();
      capitalLight.dispose();
      deep.dispose();
      farStars.dispose();
      solar.dispose();
      landmarks.dispose();
      expanse.dispose();
      landing.dispose();
      places.dispose();
      charted.dispose();
      sectorPortals.dispose();
      oddities.dispose();
      gunPortal.dispose();
      jumpDoor.dispose();
      for (const tr of trenches) tr.dispose();
      phone.dispose();
      // (its cube's target: on the runtime's renderer, which outlives the map)
      mapSky.dispose();
      twinkle.dispose();
      rim.dispose();
      mainBelt.dispose();
      outerSys.dispose();
      novae.dispose();
      speedFx.dispose();
      traffic?.dispose();
      engines.dispose();
      podMark.userData.propGone = true;
      podMark.geometry.dispose();
      for (const m of [podMark.material].flat()) m.dispose();
      for (const f of flares) f.dispose();
      spaceLit.dispose();
      disposeTree(scene);
      sightLayer.dispose();
      post.dispose();
      skyLight.dispose();
      setToonSky(null);
      house.dispose();
      env.dispose();
      envMaker.dispose();
      skyReflect?.dispose();
      // (the renderer and its canvas are the runtime's: put as they were once
      // the map has gone, unless the next world has them by then. A handover
      // makes the next world before it lets the map go, and places it in the
      // same task, so its settings are on them already and stay)
      const rt = ctx.rt;
      setTimeout(() => {
        if (rt.current || rt.loading) return;
        borrowed.giveBack();
        canvas.removeAttribute('aria-hidden');
        canvas.style.cursor = '';
      }, 0);
    },
  };
  // (development: the world's own lowerQuality, for a probe to put the map
  // at the quality's floor and measure it there, as the runtime would)
  if (import.meta.env.DEV && window.__universeDebug) window.__universeDebug.lowerQuality = (level) => handle.lowerQuality(level);
  // (and the nav map's helm, for a check to put the ship somewhere as the chart does and read why it wouldn't go)
  if (import.meta.env.DEV && window.__universeDebug) window.__universeDebug.moveTo = (pose) => handle.moveTo(pose);
  return handle;
}
