// The flight over a planet (/fly/:planet) as a world module on the runtime:
// the ship under ./flightRules.js from the runtime's input snapshot, the
// scene round it (./scene.js), the planet's ground streamed in under it
// (./ground.js: leaves made in a worker through rt.workers), all drawn
// relative to the floating origin (rt.origin, moved after anchor() before
// each step). The planet comes in as props.spec
// (lib/land/flight/planetSpec.js's), and where to start as props.landing
// (lib/land/flight/arrival.js's landingOf: low over a spot, on its chart, in
// that chart's room; none starts where every flight to that planet starts,
// spawnOf, in the planet's own room). It starts at lib/device's tier (the
// runtime's quality) and sheds uploads and clutter a tier at a time when
// the pace says the frames run late (lowerQuality).
//
// On a generated planet with ground the ship lands (./landing.js's phases:
// L sets it down on flat ground, G gets out and back in, T takes off), and
// the visitor walks the ground with the universe's walk (./footing.js,
// drawn by ./walker.js, the camera over their shoulder). The keys are bound
// by phase, the ground streams round whoever is out, and the crash rule and
// the respawns act only while flying: landed, the landing's paths and the
// parked ship own it. A generated place can be left for its orbit in the
// universe: T or the Menu's Take off, or, entered from the universe
// (props.from), climbing out of the air.
//
// V goes from the chase camera to the cockpit and back, and on foot from
// over the walker's shoulder to out of their eyes (lib/viewMode; the Menu's
// item does the same, through ./viewNews.js). Every flight opens behind.
//
// It tells the page through rt.events:
//   'hud' { speed, alt, heading (degrees, 0 north: −z), climb (m/s), mode ('fly' | 'hover' |
//     'burn'), orbit (metres up where the air is left behind, or null) } (ten times a second at most)
//   'toast' { text } (a crash, a build, the landing's lines)
//   'shared' { build, unbuild, shield, others, kept } (./shared.js's prompt, four times a second)
//   'landing' { phase, can, back, ship } (./landing.js's info, as it changes)
//   'leave' (once: the page covers itself and goes back to the universe)
// and gives the page (and the checks) the world's `ship`, `stats()`,
// `throttle(v)` (the touch buttons') and `landing` (the HUD's buttons and
// the checks'); ?debug shows the ground's numbers.
//
// Its `prepare` waits for the first ground and draws the whole scene once
// out of sight, so the first frame shown makes no shader (./firstGround.js);
// alongside it the flight waits, KIT_WAIT at most, for the kit’s trees and rocks
// (./kitClutter.js), so none stands as its code-built stand-in at the start.
// Come from the universe's dive with `props.arrival` ('smooth' or 'crash'), it
// readies the way in flown before that draw (./arrive/run.js), and the flight
// begins in the landing's 'arrive' phase; none asked for, or given up, it
// starts where it always has.
// `setStill(on)` is the page's while its menu is up and you are offline: one
// more frame is drawn, then none is asked for and nothing flies until it
// shuts (./still.js); a controller's Start and Back still reach the page.

import * as THREE from 'three';
import { PHYSICAL, houseOn } from '../../../lib/three/house';
import { FADE, aerialOf, aerialUniforms, volumeOf } from './aerial';
import { planetField } from '../../../lib/land/flight/field';
import { arrivalShip } from '../../../lib/land/flight/arrival';
import { cityModelsOf, cityShipsOf } from '../../../lib/land/flight/cityModels';
import { seeded } from '../../../lib/seeded';
import { LEVELS, budget, device } from '../../../lib/device';
import { local } from '../../../lib/hooks';
import { SHIP, burning, crashed, driveOf, hoverOf, settles, stepShip } from './flightRules';
import { LEAVE } from '../../../lib/land/flight/touchdown';
import { createFlightFx } from './flightFx';
import { createWonders } from './wonderScene';
import { createFlightScene } from './scene';
import { createGround, heroOf, siteOf } from './ground';
import { createMap } from './map';
import { createWater, touchScreen } from './water';
import { handheld } from '../../../lib/handheld';
import { createFlightLight, meterOf } from './flightLight';
import { FRAME_METER, GROUND_AO, hostedShadeOn, adaptOf, albedoOf, develops, easeTo, frameExposure, exposureFor, faceLight, linearOf, lumaOf, shadowPlan } from './lightRules';
import { dayOf, noonAt, noonUnder, sunWays, wayShare } from './skyLook';
import { SOFT } from './horizon';
import { createPlanetWeather } from './weather';
import { createSnowAir } from './snowAir';
import { createSnowSky } from './snowSky';
import { createHostedAstra } from './hosted/astra';
import { groundOf } from './hosted/contact';
import { hostedHook } from './hosted/hook';
import { STRIP } from './look';
import { createSharedWorld } from './shared';
import { createFlightOnline } from './online';
import { netKeyOf, worldKeyOf } from './flightProtocol';
import { inputOf } from './keys';
import { contactPrompt, createFlightSocial } from '../../../lib/ai/flightSocial';
import { createFlightPadGate } from './padGate';
import { WALK_KEYS, createFlightLanding, pressed } from './landing';
import { createFooting } from './footing';
import { createWalker, noWalker } from './walker';
import { createLook } from '../../../runtime/look';
import { createFootCamera, firstPerson, lookPrefs, turnCamera, zoomCamera } from '../../../lib/footCamera';
import { ARMS, createWalkerArms } from './walkerArms';
import { firstNow, listen as onView, setFirst, turn as turnView } from './viewNews';
import { SEAT_WORDS, VIEW_CODE, VIEW_WORDS } from '../../../lib/viewMode';
import { createFlownShip } from './flownShip';
import { canonicalId } from '../../../lib/space/planetIds';
import { SHIP_NAMES } from '../../universe/shared/foot';
import { createStill } from './still';
import { firstGround } from './firstGround';
import { createArrivalRun } from './arrive/run';
import { arrivalWait, firstView, loadingClock, requireHull, revealProgress } from './hosted/readiness';
import { nextFrame, prepareScene, warmDraw } from '../../../lib/three/gpuWork';

// (the ship's keys and the snapshot read into its axes: ./keys.js's, pure, handed out here as ever)
export { KEYS, AXES, inputOf } from './keys';

// what the shared world is handed off the ship: nothing pressed, nothing held (B, X and Space are the ship's)
const QUIET = { keys: new Set(), pressed: new Set(), action: () => false, axis: () => 0, stick: { x: 0, y: 0 } };

const HUD_EVERY = 0.1; // s
const CAM_PAD = 1.5; // m wider than a rock's footprint the chase camera keeps over it
const KIT_WAIT = 8000; // ms prepare waits for the kit's models at most (one slower comes in as you fly; P1 timed High at 5.6–6.7 s)
// said once a flight, the first time the lift jets take the ship
export const PORTAL_WORDS = 'Through the portal: back by the ship.';
export const HOVER_WORDS = 'Hovering: W and S sink and rise, A and D slide, Q and E turn. Let down on flat ground to land.';
// the HUD's mode: hovering once the jets hold most of it, burning past the top speed
export const modeOf = (ship, drive) => (burning(ship, drive) ? 'burn' : hoverOf(ship.speed) > 0.5 ? 'hover' : 'fly');
// the compass: degrees round from north (−z, yaw 0), clockwise as a map reads
export const headingOf = (yaw) => Math.round((((-yaw * 180) / Math.PI) % 360) + 360) % 360;

// where a place's buildings stand: a part's `count` of them seeded round the
// place, between `inner` and `outer` of its r (0.12 and 0.7 unless the part
// says), the centre part in its middle, the same every visit → [{ part, x, z, yaw }].
// A part with `spots` ([[east, south, yaw], …], metres from the place's middle) stands one at each, as
// written: a place laid out by hand (a camp, a street), which takes nothing from the seed
export function settle(poi, parts, rnd) {
  const out = [];
  for (const part of parts) {
    if (part.spots) {
      for (const [dx, dz, yaw = 0] of part.spots) out.push({ part, x: poi.at[0] + dx, z: poi.at[1] + dz, yaw });
      continue;
    }
    for (let k = 0; k < (part.count ?? 1); k++) {
      if (part.centre) {
        out.push({ part, x: poi.at[0], z: poi.at[1], yaw: part.yaw ?? 0 });
        continue;
      }
      const a = rnd() * Math.PI * 2;
      const d = ((part.inner ?? 0.12) + ((part.outer ?? 0.7) - (part.inner ?? 0.12)) * Math.sqrt(rnd())) * poi.r;
      out.push({ part, x: poi.at[0] + Math.cos(a) * d, z: poi.at[1] + Math.sin(a) * d, yaw: rnd() * Math.PI * 2 });
    }
  }
  return out;
}

// a model in a colour: a copy whose materials are copies with their colour
// multiplied by `tint` (the walkable site dresses these models in its scans;
// from the air a tint is what reads), made once a part, shared by its copies
export function tinted(root, tint) {
  const out = root.clone(true);
  const made = new Map();
  out.traverse((o) => {
    if (!o.isMesh) return;
    const was = o.material;
    if (!made.has(was)) {
      const m = was.clone();
      m.color?.multiply(new THREE.Color(tint));
      made.set(was, m);
    }
    o.material = made.get(was);
  });
  return out;
}

// the URLs to try for a planet's model, best first: on a strong machine the
// high-detail file the site carries (`hq`), then the lighter one for
// everyone. Both go through the galaxy's loader (rt.assets, lib/three/gltf),
// which is where any asset host is resolved
// (and at the ultra level alone, a part's ultra cut first where it names one, `ultra`: the same model with its own
// maps at their own size, catalog/ultra.js's; High and under never fetch it)
// (and at Low a part's lightest cut first where it names one, `lo`: a place of many models stays inside Low's budget)
export const modelSources = (m, { strong, ultra = false, low = false }) => [...(ultra && m.ultra ? [`/${m.ultra}`] : []), ...(strong && m.hq ? [`/${m.hq}`] : []), ...(low && m.lo ? [`/${m.lo}`] : []), m.url];

// a landmark's model scaled so its length along `along` ('x', 'y', 'z', or
// 'max': its longest) is `metres`, its foot on y = 0 (the galaxy's models
// stand there, facing +z)
export function placeLandmark(root, { metres, along = 'x', yaw = 0 }) {
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const k = metres / Math.max(1e-3, along === 'max' ? Math.max(size.x, size.y, size.z) : size[along]);
  root.scale.setScalar(k);
  root.rotation.y = yaw;
  return root;
}
const RESPAWN_UP = 200; // m over the ground, after a crash
const SHIP_PAD = 2; // m: the ship's body round its middle, against what stands on the ground (topUnder's pad)
const THING_OVER = 0.5; // m over the ground a top is something standing there, not the ground's own grain
const START = { speed: 160, up: 300 };

// the tier the ground keeps at a pace level: one lower from the third step on, two at the floor
export function tierAt(tier, level = 0) {
  const i = Math.max(0, LEVELS.indexOf(tier));
  return LEVELS[Math.max(0, i - (level >= 4 ? 2 : level >= 2 ? 1 : 0))];
}

// where a planet's flight begins: south of its first POI, heading for it, or over the middle
export function spawnOf(spec, groundAt) {
  const poi = spec.pois?.[0];
  const [x, z] = poi ? [poi.at[0], poi.at[1] + 3400] : [0, 0];
  const g = groundAt(x, z);
  return { x, y: (Number.isFinite(g) ? g : 0) + START.up, z, pitch: 0, yaw: 0, roll: 0, speed: START.speed };
}

export default {
  id: 'flight',
  ultra4k: true,
  shading: 'glsl',
  mb: 24, // (WORLD_MB['/fly']: the scans a planet wears, Coruscant's models, the heaviest planet's landmarks, the wonders' models)
  label: 'A ship flying low over an endless planet',
  async create(rt, props = {}) {
    const spec = props.spec;
    if (!spec) throw new Error('the flight needs a planet');
    let renderer = rt.gfx.renderer;
    const was = { toneMapping: renderer.toneMapping, exposure: renderer.toneMappingExposure, shadows: renderer.shadowMap.enabled, autoUpdate: renderer.shadowMap.autoUpdate };
    renderer.shadowMap.enabled = false;

    // Touch controls and shadow budgets stay independent of the selected
    // terrain quality. A tablet may choose Ultra just like a desktop.
    const coarse = touchScreen();
    const base = LEVELS.includes(rt.quality?.tier) ? rt.quality.tier : 'mid';
    const tier = spec.astra && rt.quality?.detail === 'ultra' && !handheld() ? 'ultra' : base;
    // The frame is scene light, developed by the runtime's chain (lib/three/light/develop.js: the
    // lens's veil with no threshold, an exposure opened and closed by the neighbourhood, the tone
    // map, the grade), on every level: the dome and the air write light, not the screen's numbers.
    // (a backend with no chain, a test's, or a software renderer: straight to the canvas, as it
    // was: ./lightRules.js's develops)
    // (`?develop` on the dev server’s address: developed and shadowed on a software renderer too, for the
    // checks' pictures, which are all shot on one)
    const force = import.meta.env?.DEV && typeof location !== 'undefined' && /[?&]develop\b/.test(location.search);
    const hdr = develops({ chain: typeof rt.gfx.post === 'function', why: force ? [] : device().why });
    // the sun's shadows and the ground's own shade, on every level and by touch: two squares in the
    // row's map, a near one and a far one, reaching as far on each level and as soft at the edge
    // (./flightLight.js, ./flightSun.js, ./lightRules.js's shadowPlan)
    const plan = shadowPlan(budget(), { why: force ? [] : device().why });
    const view = createFlightScene({ spec, palette: STRIP, tier, renderer, hdr });
    // a hosted planet is Astra's to draw, from orbit to the ground, sky, air, weather and water with it
    // (./hosted/astra.js: loading from now, as the visitor commits to it); the site draws what is played with
    const hosted = spec.hosted ? createHostedAstra({ renderer, spec, tier }) : null;
    const airFrame = new THREE.Vector2();
    if (hosted) view.sky.visible = false;
    // the day (./skyLook.js): a generated planet turns under its sun, from the hour the visit found.
    // The land keeps its horizon toward the sun's two low ways and the shader the sun's own height
    // (./horizon.js, ./flightShade.js), so nothing is baked again as it goes
    const day = dayOf(spec);
    const turning = Boolean(view.skyLook?.sun) && Number.isFinite(day.period);
    const ways = turning ? sunWays(spec) : null;
    const shadeSun = turning ? { value: new THREE.Vector4() } : null;
    const shadeNow = () => {
      const s = view.skyLook.sun;
      shadeSun?.value.set(Math.asin(Math.max(-1, Math.min(1, s.h))), wayShare(s.dir, ways), SOFT, s.h > 0 ? 1 : 0);
    };
    if (turning) shadeNow();
    const ground = createGround(view.scene, { rt, spec, tier, palette: STRIP, sun: hosted || !plan ? null : turning ? { ways, uniform: shadeSun } : view.sunDir.toArray(), fronts: view.fronts, hostedShade: Boolean(hosted && plan) && hostedShadeOn({ dev: Boolean(import.meta.env?.DEV), search: typeof location !== 'undefined' ? location.search : '' }) });
    // the planet map's rasters, asked of the ground's worker behind its leaves (./map.js; the HUD draws it)
    const map = createMap({ spec, workers: rt.workers });
    const water = hosted ? null : createWater(view.scene, spec, { tier });
    // (a generated planet's standing weather, round the camera all the while: ./weather.js)
    const weather = hosted ? null : createPlanetWeather(view.scene, spec, { small: tier === 'low' });
    // (an authored snow world's falling snow and spindrift, lit: ./snowAir.js)
    const snowAir = hosted ? null : createSnowAir(view.scene, spec, { tier });
    // (and its sky under the forecast's cloud and storm: ./snowSky.js)
    const snowSky = snowAir ? createSnowSky(view) : null;
    let clock = 0; // s, the weather's
    let clockHeld = false; // (the shots' hold on it: `weather.hold`)
    let house = null;
    // the planet's models (Coruscant's: the Senate, the Jedi Temple, its
    // nearest towers), fetched behind the first frames; a planet without
    // them, or a fetch that fails, flies on without
    const strong = tier === 'high' || tier === 'ultra';
    let gone = false;
    const fetchModel = async (urls) => {
      for (const url of urls) {
        const got = await Promise.resolve(rt.assets?.gltf?.(url)).catch(() => null);
        if (got?.scene) return got;
      }
      return null;
    };
    for (const l of spec.landmarks ?? []) {
      const poi = spec.pois.find((p) => p.id === l.at);
      if (!poi) continue;
      const spots = settle(poi, l.parts, seeded(spec.seed ^ l.id.length * 7919));
      for (const part of l.parts) {
        fetchModel(modelSources(part, { strong, ultra: tier === 'ultra', low: tier === 'low' })).then((got) => {
          if (!got || gone) return;
          const model = part.tint ? tinted(got.scene, part.tint) : got.scene;
          for (const at of spots.filter((x) => x.part === part)) {
            const obj = placeLandmark(model.clone(true), { ...part, yaw: at.yaw });
            obj.name = `flight-${l.id}`;
            // (inside the place's r its ground is flat at its h: the field says so exactly)
            obj.position.set(at.x, field.heightAt(at.x, at.z) + (part.lift ?? 0), at.z);
            ground.root.add(obj);
            house?.adopt(obj);
            // (met at night, a landmark stands in its own light: two lamps at its foot, either side, as strong as it is large)
            if (spec.night?.lamps && !spec.astra)
              for (const side of [-1, 1]) {
                const lamp = new THREE.PointLight('#ffd9a8', (spec.night.lamps * part.metres) / 460, part.metres * 3, 1);
                lamp.name = 'flight-lamp';
                lamp.position.set(obj.position.x + side * part.metres * 0.55, obj.position.y + part.metres * 0.12, obj.position.z + side * part.metres * 0.35);
                ground.root.add(lamp);
              }
          }
        });
      }
    }
    // (the film-made tower only where the tier can take a few hundred of it)
    if (spec.hero && tier !== 'low')
      fetchModel(modelSources(spec.hero, { strong })).then((got) => {
        const made = got && !gone ? heroOf(got.scene) : null;
        const mesh = made ? ground.heroTower(made) : null;
        if (mesh) house?.adopt(mesh);
      });
    // (the city's own models, a kind and a ring each: ground.js's cityModel. Low draws the light and far cuts alone.
    // Until they are all in or given up on, no code-built shape stands in for one that is coming)
    const cityAsks = [];
    for (const [kind, rings] of Object.entries(cityModelsOf(spec.id) ?? {}))
      for (const [ring, m] of Object.entries(rings)) {
        if (tier === 'low' && ring === 'near') continue;
        cityAsks.push(
          fetchModel(modelSources(m, { strong })).then((got) => {
            const made = got && !gone ? heroOf(got.scene) : null;
            const mesh = made ? ground.cityModel(kind, ring, made) : null;
            if (mesh) house?.adopt(mesh);
          }),
        );
      }
    Promise.allSettled(cityAsks).then(() => !gone && ground.citySettled());
    // (and the vehicle its nearest traffic is drawn as, on every level but Low, whose traffic is its lights)
    const cab = tier === 'low' ? null : cityShipsOf(spec.id);
    if (cab)
      Promise.all([fetchModel(modelSources(cab.near, { strong })), fetchModel(modelSources(cab.lo, { strong }))]).then(([near, lo]) => {
        if (gone || !near || !lo) return;
        for (const mesh of ground.cityShips({ near: near.scene, lo: lo.scene })) house?.adopt(mesh);
      });
    // the planet's own field, here on the page, for where to start and to come
    // back up to before the ground under the ship is in (a few samples, not a mesh)
    const field = planetField(spec);
    // (what a ship and a walker touch: the leaf drawn, and on a hosted planet Astra's own height: ./hosted/contact.js)
    const groundAt = groundOf(spec, ground, field);
    // (the ground a crash meets and a respawn rises from: what is drawn, which on a hosted planet is Astra's own
    // height and always there; elsewhere the leaf, NaN until it is in)
    const drawnUnder = spec.hosted ? groundAt : (x, z) => ground.heightUnder(x, z);
    // the chase camera kept over the ground drawn and the rocks and trees on it, never inside one
    // (CAM_PAD wider than each, for the lens's own reach); where nothing is drawn, the field's ground
    view.setFloor((x, z, y, pad = CAM_PAD) => {
      const at = rt.origin?.at ?? [0, 0, 0];
      const top = ground.topUnder(x + at[0], z + at[2], pad, y + at[1]);
      return (Number.isFinite(top) ? top : groundAt(x + at[0], z + at[2])) - at[1];
    });

    // (declared before the models' fetches above resolve; assigned here)
    house = houseOn({ renderer, scene: view.scene, sun: view.sun, hemi: view.hemi, look: { fog: true, air: true, hdr, ...PHYSICAL } });
    const post = hdr ? rt.gfx.post([{ kind: 'render', scene: view.scene, camera: view.camera }, { kind: 'ao', scene: view.scene, camera: view.camera, ...GROUND_AO }, { kind: 'output', develop: { level: tier } }]) : null;
    // (shaders readied for the frame they are drawn into: a target's program maps no tone)
    const readied = () => post?.composer.readBuffer;
    // (the ground's and the clutter's materials, on no leaf yet: in the look before their first draw)
    for (const m of [...(hosted ? [] : ground.materials), ...(water ? [water.mesh.material] : [])]) house.adopt(new THREE.Mesh(undefined, m));
    // (the fog's sky is the dome's: the planet's two colours, or a generated planet's hour, ./sky.js)
    house.sky(view.air);
    // the air between the eye and the ground (./aerial.js): the planet's own, thinning with height; the
    // fog's far as it stands now is the clear day's, and anything nearer the weather's or an event's haze
    house.air({ ...aerialUniforms(aerialOf(spec, view.scene.fog.far)), fade: FADE, clear: view.scene.fog.far });
    // the meter: bright ground (snow, salt) held under the tone map's shoulder, every tier; then
    // on High and Ultra the sun's shadows and the sky as the light (./flightLight.js)
    const albedo = albedoOf(siteOf(spec).ground.palette);
    const exposure0 = renderer.toneMappingExposure;
    // (the light on a sunward face at an hour's look, clear of any weather)
    // (a look with no sun, a world with no star of its own: lit as a sun under the horizon, never a failed frame)
    const litOf = (look) => faceLight({ sun: lumaOf(linearOf(look.light.colour)) * look.light.strength, sunEl: look.sun ? Math.asin(Math.max(-1, Math.min(1, look.sun.h))) : -Math.PI / 2, sky: lumaOf(linearOf(look.light.sky)) * look.light.skyStrength });
    // (the planet's own noon, the spot under the sun: what the day's exposure opens against)
    const noonLit = turning ? litOf(view.lookFor(spec.round.at)) : 0;
    const exposureGoal = () => exposureFor({ base: exposure0 * adaptOf({ noon: noonLit, now: litOf(view.skyLook) }), albedo, light: litOf(view.skyLook) });
    if (turning) renderer.toneMappingExposure = exposureGoal();
    else meterOf({ renderer, view, palette: siteOf(spec).ground.palette });
    // (the ground's colour, the sky light's lower half: the mean of the palette it is drawn in, ./ground.js's siteOf)
    const ground0 = siteOf(spec).ground.palette;
    const groundAlbedo = new THREE.Color(ground0.low).lerp(new THREE.Color(ground0.high ?? ground0.low), 0.5);
    const light = createFlightLight({ renderer, view, plan, tier, albedo: groundAlbedo });
    // the day's clock: seconds since the visit began, and the moment the sky was last asked
    let dayT = 0, lookedT = 0, dayHeld = false, goal = renderer.toneMappingExposure;
    // the developed frame's own meter (./lightRules.js's frameExposure): an eye's adaptation on top
    // of the prediction above, read back every FRAME_METER.every seconds
    const metering = post?.composer.passes?.find((p) => p.develop)?.develop ?? null;
    let meterIn = 0;
    let frameStops = 0;
    const meterFrame = (dt) => {
      if (!metering) return false;
      meterIn -= dt;
      if (meterIn <= 0) {
        meterIn = FRAME_METER.every;
        metering.meter();
      }
      if (metering.light == null) return false;
      const base = goal;
      renderer.toneMappingExposure = frameExposure({ light: metering.light, base, last: renderer.toneMappingExposure, dt, reduced: Boolean(props.reduced) });
      frameStops = Math.log2(renderer.toneMappingExposure / base);
      return true;
    };
    // (a hosted planet's hour is Astra's: its star stands where Astra draws it, so the sun's and the sky's
    // strength on the site's things is the hour the ground is lit at, not the flight's own clock's)
    let lookedLight = null;
    const cosOf = (a, b) => (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b) || 1);
    const relook = () => {
      lookedT = dayT;
      lookedLight = hosted?.light ? [...hosted.light] : null;
      view.relook(lookedLight ? noonUnder(spec, lookedLight) : noonAt(spec, dayT));
      shadeNow();
      light.relight();
      house.sky(view.air);
      house.air({ clear: view.clearFar() });
      goal = exposureGoal();
    };
    // (what stands casts: the ship, whatever it wears; the clutter, the wonders and the models on
    // the ground; the POIs' buildings. Looked for again each second, as they stream in)
    const casters = () => {
      light.cast(view.ship);
      // (the walker and whoever they are played as: their figure comes in later, and is cast once in)
      if (walkerFigure) light.cast(walkerFigure);
      // (and the one who walks beside them)
      if (walkerMate) light.cast(walkerMate);
      light.cast(ground.root);
      for (const o of view.scene.children) if (o.name === 'flight-carrier' || o.name.startsWith('landmark')) light.cast(o);
    };
    let castIn = 0;
    // a generated planet's wonders, its own few kinds of strange thing round the ship (./wonderScene.js)
    const wonders = createWonders(ground.root, { spec, heightAt: field.heightAt, tier, touch: coarse, adopt: (m) => house.adopt(new THREE.Mesh(undefined, m)) });
    for (const m of wonders.materials) house.adopt(new THREE.Mesh(undefined, m));

    // Read crews.js’s saved selection before the model loads so a Destroyer starts at its own pace.
    const savedKind = local.get('tp-universe-ship');
    const drive = driveOf(savedKind);
    // (what is flown now: a fighter launched from the Destroyer flies at its own pace, not the carrier's)
    const driveNow = () => driveOf(flown.kind ?? savedKind);
    const restartSpeed = Math.min(drive.speedMax, Math.max(SHIP.speedMin, 120));
    let ship = props.landing ? arrivalShip(props.landing, groundAt) : spawnOf(spec, groundAt);
    ship.speed = Math.min(ship.speed, drive.speedMax);
    // (as `create` made it, for the checks)
    const first = Object.freeze({ ...ship });
    let hudIn = 0;
    // (a way in that was asked for and could not be made, said on the first live frame: prepare())
    let missed = null;
    // radians of the sun's way round between two looks at the sky (0.086°: under a second of a day)
    const DAY_STEP = 0.0015;
    let down = false; // crashed: put back up once the ground under it is in
    const foot = { x: 0, y: 0, z: 0 }; // where the walker is, for the ground to stream round
    let touchThrottle = 0; // the touch buttons' (FlightHud), −1, 0 or 1
    // the weather round the camera, over the ground relative to the origin
    const fall = (at, dt) => {
      if (!clockHeld) clock += dt;
      if (turning) {
        if (!dayHeld) dayT += dt;
        // (the sky asked again once the sun has moved DAY_STEP; the exposure comes round after it)
        if ((Math.abs(dayT - lookedT) * 2 * Math.PI) / day.period > DAY_STEP) relook();
        if (metering?.light == null) renderer.toneMappingExposure = easeTo(renderer.toneMappingExposure, goal, dt);
      }
      // (Astra's star moved on, or first stood: the look asked again from it)
      if (hosted?.light && (!lookedLight || 1 - cosOf(lookedLight, hosted.light) > DAY_STEP ** 2 / 2)) relook();
      meterFrame(dt);
      // (the air thins from where the eye is: the camera's height over the datum)
      house.air({ eye: view.camera.position.y + at[1] });
      // one air: on a hosted planet the site's things wear Astra's own (its aerial-perspective volume, ./aerial.js's volumeOf)
      if (hosted) house.air({ volume: volumeOf(hosted.air, renderer.toneMappingExposure), view: renderer.getDrawingBufferSize(airFrame).toArray() });
      const climate = weather?.update(clock, view.camera, (x, z) => groundAt(x + at[0], z + at[2]) - at[1], typeof window === 'undefined' ? 800 : window.innerHeight, at);
      const snowWeather = snowAir?.update(clock, view.camera, (x, z) => groundAt(x + at[0], z + at[2]) - at[1], typeof window === 'undefined' ? 800 : window.innerHeight);
      if (snowWeather && snowSky) {
        snowSky.set(snowWeather, dt);
        house.sky(view.air);
      }
      if (climate && view.climate) {
        view.climate(climate, dt, view.eventLight);
        // (the horizon under the weather's cloud is the fog's too: ./weathering.js's overcastLow)
        house.sky({ low: view.air.low });
      }
    };
    const tell = (type, data) => rt.events?.emit(type, data);
    // landing and walking: a generated planet with ground lands; a generated place has an orbit to go back to
    const generated = Boolean(spec.address || canonicalId(spec.id));
    const walkable = generated && !spec.soft;
    // (the walk's feet on the ground drawn, as the ship's crash is)
    const footing = createFooting(spec, { heightAt: groundAt });
    // (its stand-in and its figure readied behind the frames, in the look: the frame you get out never
    // waits on them; where nobody gets out, none is made, readied or drawn)
    const warm = (o) => (house.adopt(o), rt.gfx?.compile?.(o, view.camera, view.scene, readied()));
    const walker = walkable ? createWalker(view.scene, { footing, warm }) : noWalker();
    // (the walker's figure, as the scene holds it: it casts the sun's shadow)
    const walkerFigure = view.scene.getObjectByName('flight-walker') ?? null;
    const walkerMate = view.scene.getObjectByName('flight-walker-mate') ?? null;
    // out on foot the pointer moves the view (runtime/look.js: a click locks it, Esc lets go, a drag
    // where the lock is refused) and the wheel pulls it in to their eyes and out: lib/footCamera.js
    const footCam = createFootCamera();
    const store = typeof window !== 'undefined' ? window.localStorage : null;
    const lookHost = walkable ? (rt.gfx?.canvas ?? null) : null;
    // (the pointer's and the tablet's look pad's, radians: + right, + down)
    const lookBy = (dx, dy) => {
      if (landing.phase !== 'walk') return;
      landing.turn(turnCamera(footCam, dx, dy, lookPrefs(store)));
      rt.invalidate?.();
    };
    const looker = lookHost?.addEventListener
      ? createLook({
          host: lookHost,
          active: () => landing.phase === 'walk',
          onTurn: (dx, dy) => lookBy(dx, dy),
        })
      : null;
    let wheeled = 0;
    const onWheel = (e) => {
      if (landing.phase !== 'walk') return;
      e.preventDefault();
      // (a notch a flick: a trackpad sends dozens of wheel events for one)
      if (e.timeStamp - wheeled < 120) return;
      wheeled = e.timeStamp;
      zoomCamera(footCam, Math.sign(e.deltaY));
      rt.invalidate?.();
    };
    looker?.attach();
    if (looker) lookHost.addEventListener('wheel', onWheel, { passive: false });
    // (the ship you fly round the map in the wedge's place, readied the same way: ./flownShip.js)
    const capital = walkable ? props.capital : null;
    const flown = createFlownShip(view, { capital, load: props.shipFace, warm });
    // (the streaks, the dust and the jets' wash round the ship: ./flightFx.js)
    // (no streaks at speed over a planet, the owner, 2026-12-16: "Get rid of the acceleration effect on the planet")
    const fx = createFlightFx(view.scene, { spec, tier, reduced: props.reduced, rush: false });
    let hinted = false;
    // (what the portal gun does out here: its bolt, the portal it opens, the harvest's beam: ./walkerArms.js)
    const arms = walkable ? createWalkerArms(view.scene, { footing }) : null;
    const landing = createFlightLanding({ spec, field, groundAt, footing, walkable, canLeave: generated, climbOut: generated && props.from === 'universe', tell, who: () => flown.kind === 'tie' ? 'TIE fighter' : SHIP_NAMES[walker.kind] ?? null, crew: () => walker.crew(), solidsAt: (x, z, y) => [...(ground.solidsNear?.(x, z, y) ?? []), ...(wonders?.solidsAt?.(x, z, y) ?? []), ...(view.landmarks?.solidsAt(x, z, y) ?? [])] });
    // on foot: X plays the other one of the crew, F fires the portal gun (a portal where the shot
    // lands: through it is the way back to the ship), and the page's harvest is shown by its beam
    // (with the other one out beside you, the swap is the pair's: you take him from where he stands,
    // the one you left carries on from there, and the camera eases across: lib/pair.js)
    const swap = () => {
      const who = landing.phase === 'walk' ? walker.swap() : null;
      if (who) {
        landing.swapPair();
        tell('toast', { text: `Playing ${who}.` });
      }
      return Boolean(who);
    };
    // (each one's own weapon, lib/arms/carry.js: only Rick's opens a portal; its sound, the universe's own)
    // (the universe's sounds, fetched the first time anyone fires: the flight's chunk carries none)
    let sounds = null;
    const gunSound = (kind) => {
      sounds ??= import('../../universe/shared/sounds').catch(() => null);
      sounds.then((m) => m?.gunSound?.(kind));
    };
    const fire = () => landing.phase === 'walk' && walker.fire((shot) => (arms?.shoot(shot.from, shot.dir, shot), gunSound(shot.kind)));
    const harvest = () => {
      if (landing.phase !== 'walk' || !walker.harvest()) return false;
      arms?.harvest();
      return true;
    };
    // the way in flown, when the universe's dive asked for one (props.arrival: ./arrive/run.js); none, the old start
    const run = walkable ? createArrivalRun({ capital, workers: rt.workers, tell, want: props.arrival, spec, landing: props.landing, ground, groundAt, flown, renderer, scene: view.scene, tier, reduced: Boolean(props.reduced), cover: props.cover ?? null, compile: (o) => rt.gfx?.compile?.(o, view.camera, view.scene, readied()) }) : null;
    // the view, behind at every start; a turn of it (V, or the Menu's item) said in the toast,
    // in the ship's words or the walker's
    setFirst(false);
    const unView = onView(() => tell('toast', { text: (landing.phase === 'walk' ? VIEW_WORDS : SEAT_WORDS)[firstNow() ? 'first' : 'third'] }));
    // the keys bound for the phase, the walker shown or put away, as the phase changes
    let phase = null;
    let outAt = null; // where they got out, this time out: the portal's other end
    const sync = () => {
      if (landing.phase === phase) return;
      const was = phase;
      phase = landing.phase;
      const { keys, axes } = landing.keys();
      rt.input.bind(keys, { axes });
      // (a respawn asked for in one phase never fires in the next)
      down = false;
      if (phase === 'walk') {
        outAt = null;
        walker.begin();
      }
      else if (was === 'walk') {
        walker.end();
        view.look(null);
      }
    };
    sync();
    // (a button pressed between frames: the phase it made, bound at once)
    const act = (r) => {
      sync();
      return r;
    };
    // where the checks read the ground: under the walker while there is one, else under the ship
    const here = () => {
      const p = landing.at();
      return p ? [p[0], p[2]] : [ship.x, ship.z];
    };
    // one respawn, a turret's (the shared world's) and the checks' alike, and only while flying:
    // a parked ship, or one lifting off, is never sent 200 m up
    const respawn = () => {
      if (landing.phase === 'fly') down = true;
    };
    // the other pilots and what's built (./shared.js): joined by the page (world.shared.join)
    // (its room heard by the planet's occurrences too: ./occurrenceScene.js, so pilots together see one event)
    const shared = createSharedWorld({ parent: view.scene, spec, net: netKeyOf(worldKeyOf(spec), props.landing?.chart ?? null), palette: STRIP, groundAt, tell, respawn, makeOnline: (o) => view.occurrences.link(createFlightOnline(o)) });
    const unOrigin =
      rt.origin?.on?.((shift) => {
        view.shift(shift);
        ground.origin(rt.origin.at);
      }) ?? (() => {});

    let padOverlay = false;
    const gatePad = createFlightPadGate();
    const socialFocus = createFlightSocial();
    const detachSocial = typeof window !== 'undefined' ? socialFocus.attach(window) : null;
    let contactHint = null;
    let contactId = null;
    let nearby = null;
    let checkIn = 0;
    // held still under the page's menu, offline (./still.js): one frame owed, then none asked for
    const still = createStill();
    let padOn = false; // a controller in the last snapshot: its Start shuts the menu through the step
    const quake = () => {
      if (!spec.astra || !spec.round || spec.soft) return;
      const [x, y, z] = landing.at() ?? [ship.x, ship.y, ship.z];
      if (y - groundAt(x, z) < 1000) view.occurrences.force('quake', [x, z]);
      else tell('toast', { text: 'Descend below 1 km to simulate an earthquake.' });
    };
    // a hosted planet's frame: Astra's picture from the camera, the site's scene drawn into it before
    // Astra's resolve (./hosted/hook.js); before Astra is made, nothing (the world is built behind the descent)
    const hook = hosted ? hostedHook({ scene: view.scene, camera: view.camera, radius: spec.round.radius, roots: [ground.root] }) : null;
    let lastHosted = null;
    const drawHosted = () => {
      const at = rt.origin?.at ?? [0, 0, 0];
      const c = view.camera;
      c.updateMatrixWorld();
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      lastHosted = hosted.draw({ camera: c, at, ground: groundAt(c.position.x + at[0], c.position.z + at[2]), time: clock, aspect: size.x / Math.max(1, size.y) }, hook) ?? lastHosted;
    };
    const world = {
      requirePrepare: Boolean(hosted || capital),
      map,
      setPadOverlay(on) { padOverlay = Boolean(on); },
      get ship() {
        return ship;
      },
      set ship(s) {
        ship = { ...ship, ...s };
      },
      // (the walker's place while on foot: the origin follows whoever is out)
      anchor: () => landing.at() ?? [ship.x, ship.y, ship.z],
      // put the ship back up over the ground (a crash does; the checks may), while flying
      respawn,
      throttle(v) {
        touchThrottle = v;
      },
      // on foot, the tablet's look pad (runtime/hud/LookPad.jsx): radians, as the pointer's
      look: lookBy,
      // (the checks': the on-foot camera's tilt and distance behind, lib/footCamera.js)
      footCam: () => ({ ...footCam }),
      // the HUD's buttons and the checks: as the keys do (./landing.js)
      landing: {
        quake,
        get phase() {
          return landing.phase;
        },
        land: () => act(landing.land(ship)),
        out: () => act(landing.out()),
        board: () => act(landing.board()),
        takeoff: () => act(landing.takeoff()),
        swap,
        fire,
        harvest,
        // (the checks': who's out, and the portal that's open)
        crew: () => walker.crew(),
        portal: () => arms?.portal() ?? null,
        spot: props.landing?.start ?? null,
        first,
        // (the arrival's, for the checks: its moment while it flies, and what was readied or why not)
        arriving: () => landing.arriving(),
        arrival: () => run?.info() ?? null,
        walker: {
          at: () => landing.at(),
          teleport: (x, z) => landing.teleport(x, z),
          depth: () => ground.depthUnder(...here()),
          under: () => drawnUnder(...here()),
        },
      },
      shared,
      // (the planet map's markers: ./FlightMap.jsx reads them)
      pilots: () => shared.pilots(),
      built: () => shared.built(),
      occurrences: () => view.occurrences.markers(),
      resize(w, h) {
        view.resize(w, h);
        post?.setSize(w, h);
        // (a canvas resized is a canvas cleared: held still, it is drawn once more)
        still.stale();
      },
      // the first frame with its ground and its shaders (the 3D side's design, lane E, 2026-12-13):
      // the ground is asked for now, not by the first frame's step, and its first leaf waited for
      // (./firstGround.js); then the whole scene is drawn once into one pixel, the clutter's empty
      // pools and whatever is hidden too (lib/three/gpuWork's warmDraw), so the frame guard holds
      // nothing of the first frames back
      async prepare(onProgress, { alive = () => true } = {}) {
        const on = () => !gone && alive();
        onProgress?.(0, 'load');
        // the arrival readied first (its plan, the ground round where it begins, the hull), or given up for
        // the old start (./arrive/prepare.js); then the first ground under wherever the ship begins
        // (should the readying itself fail, the old start too, said once: the loader never waits on it)
        const report = revealProgress(onProgress);
        const progress = hosted ? (k, step) => report('landing', k, step) : onProgress;
        const wait = hosted ? (ms, signal) => arrivalWait(ms, signal, nextFrame, on) : undefined;
        const a = run ? await run.ready({ alive: on, wait, progress, from: 0.05, to: hosted ? 1 : 0.6 }).catch((e) => (console.info(`The arrival was skipped: ${e?.message ?? e}. The flight starts as it always has.`), null)) : null;
        if (!on()) return;
        // (a hot entry whose crash could not be readied is told so, plainly: it comes in flying, and not in silence)
        if (!a && !capital && props.arrival === 'crash') missed = 'The crash could not be made ready here. You come in flying.';
        if (capital) {
          if (!a) throw new Error('The Star Destroyer has no arrival path');
          await requireHull(flown.whole, { frame: nextFrame, alive: on });
          if (!on()) return;
        }
        if (a) {
          if (a.T > 0) landing.arrive(a);
          else if (a.end.phase === 'down') landing.parkAt(a.end.ship);
          ship = a.T > 0 ? a.at(0).ship : a.end.ship;
          sync();
          const at = rt.origin?.at ?? [0, 0, 0];
          if (a.T > 0) {
            const shot = run.step(0, at, landing.arriving(), ship);
            if (shot.look) view.look(shot.look);
          }
          view.place(ship, at);
        }
        const ask = () => ground.update(run ? run.focus(ship, landing.phase) : ship);
        // Keep the terrain queue moving while the models and scans arrive.
        // An uncovered tile behind the ship can otherwise leave rocks in midair.
        const coverWait = hosted ? 30000 : spec.astra && spec.round && !spec.soft ? KIT_WAIT : 0;
        const floor = firstGround({ ask, stats: () => ground.stats(), frame: nextFrame, alive: on, coverWait, depthOnly: Boolean(hosted), now: hosted ? loadingClock() : undefined });
        if (hosted) {
          report('landing', 1, 'Approach');
          // Astra owns all terrain textures and vegetation. The flight only
          // needs its depth mesh, the hull and the objects at the site.
          await firstView({
            hosted, ground: floor, hull: flown.whole ?? flown.ready, report, alive: on, frame: nextFrame, now: loadingClock(),
            prepare: (progress) => prepareScene({ renderer, roots: [view.scene], scene: view.scene, camera: view.camera, alive: on, onProgress: progress, sliceMs: 4 }),
            draw: () => warmDraw(renderer, () => world.draw(), []),
          });
          return;
        }
        await Promise.all([floor, Promise.race([ground.kitsIn(), new Promise((r) => setTimeout(r, KIT_WAIT))])]);
        if (!on()) return;
        for (let i = 0; i < 200 && ground.stats().stale > 0; i++) ask();
        onProgress?.(0.7, 'first draw');
        await warmDraw(rt.gfx.renderer, () => world.draw(), [view.scene]);
        onProgress?.(1, 'first draw');
      },
      // the page's, while its menu is up and you are offline (./still.js's holdsStill)
      setStill(on) {
        if (still.set(on)) rt.invalidate?.();
      },
      step(dt, snap) {
        if (missed && dt > 0) {
          tell('toast', { text: missed });
          missed = null;
        }
        sync();
        const ui = snap?.tapped?.start ? 'pad-menu' : snap?.tapped?.back ? 'pad-map' : null;
        if (ui) tell(ui, {});
        // (held still: nothing flies, walks or streams; the controller's two buttons above still reach the page)
        padOn = Boolean(snap?.pad);
        if (still.on) return;
        const modal = typeof document !== 'undefined' && [...document.querySelectorAll('[aria-modal="true"], [data-pad-menu]')].some((el) => el.getClientRects().length);
        snap = gatePad(snap, Boolean(ui || padOverlay || modal));
        const available = !ui && !padOverlay && !modal && (typeof document === 'undefined' || (!document.hidden && document.hasFocus()));
        const walkerAt = landing.phase === 'walk' && available ? landing.at() : null;
        checkIn -= dt;
        if (!walkerAt) nearby = null;
        else if (checkIn <= 0 || contactId !== null || snap?.pad?.lt || snap?.pad?.ltv >= 0.5) {
          nearby = view.life?.contactAt?.(walkerAt, contactId);
          checkIn = 0.2;
        }
        const choice = socialFocus.step(snap?.pad, nearby?.id, Boolean(walkerAt));
        contactId = choice.target;
        if (choice.action) {
          const text = view.life.communicate(choice.target, choice.action, walkerAt);
          if (text) tell('contact-response', { text });
        }
        const hint = nearby ? contactPrompt(nearby.row.name, { pad: snap?.pad, focused: choice.target != null, desktop: choice.desktop }) : null;
        if (hint !== contactHint) {
          contactHint = hint;
          tell('contact-hint', { text: hint });
        }
        if (choice.owns) snap = { ...snap, pad: null, tapped: {} };
        // (V in any phase: a press is read off the snapshot, as the landing reads its own)
        if (snap?.pressed?.has?.(VIEW_CODE) || snap?.tapped?.r3) turnView();
        if (snap?.pressed?.has?.('KeyY')) quake();
        if (landing.phase === 'walk' && snap?.tapped?.up) tell('pad-harvest', {});
        if (landing.phase === 'walk' && (pressed(snap, WALK_KEYS.swap) || snap?.tapped?.y)) swap();
        if (landing.phase === 'walk' && (pressed(snap, WALK_KEYS.shoot) || snap?.tapped?.rt)) fire();
        view.seat(firstNow());
        // after a crash, back up 200 m over the ground drawn, never under it:
        // where that isn't in yet, the ship holds still a frame and asks again
        if (down) {
          ground.update(ship);
          const h = drawnUnder(ship.x, ship.z);
          if (Number.isFinite(h)) {
            ship = { ...ship, y: h + RESPAWN_UP, pitch: 0, roll: 0, speed: restartSpeed };
            down = false;
          }
          view.place(ship, rt.origin?.at ?? [0, 0, 0], dt);
          fall(rt.origin?.at ?? [0, 0, 0], dt);
          return;
        }
        // flying, the ship is the keys'; landing, parked or lifting, the landing's paths own it
        if (landing.phase === 'fly') {
          const input = inputOf(snap);
          input.throttle = Math.max(-1, Math.min(1, input.throttle + touchThrottle));
          ship = stepShip(ship, input, dt, driveNow());
        }
        // the ground streams round whoever is out: the walker on foot, where the last step left it,
        // so the step's place for it (`me`, the landing's, worked out once for the figure and the
        // camera) stands on the ground drawn this frame; the ship, otherwise, where it is now
        const out = landing.at();
        if (out) {
          foot.x = out[0];
          foot.y = out[1];
          foot.z = out[2];
          ground.update(foot);
        }
        const { ship: moved, walker: w, place: me } = landing.step(ship, snap, dt, touchThrottle);
        ship = moved;
        sync();
        if (!out) ground.update(run ? run.focus(ship, landing.phase) : ship);
        // (a crash only on ground drawn: what isn't in yet can't be hit)
        const g = drawnUnder(ship.x, ship.z);
        // (a soft world's ground is cloud: flown into, it's fog, not a crash; landed, it's where the ship rests)
        // (a wonder flown into is a crash as the ground is; through an arch's gap is clear)
        const struck = landing.phase === 'fly' ? (wonders.hit(ship) ?? (view.landmarks?.hit(ship) ? 'A building' : null)) : null;
        if (struck) {
          tell('toast', { text: `Hit ${struck.replace(/^(A|An|The) /, (w) => w.toLowerCase())}: back up you go.` });
          ship = { ...ship, y: ship.y + RESPAWN_UP, pitch: 0, roll: 0, speed: restartSpeed };
        }
        const seen = landing.phase === 'fly' ? wonders.spotted(ship) : null;
        if (seen) tell('toast', { text: `${seen} nearby.` });
        // (slow and level, the ground is touched, not hit: let down where it's flat and dry, held
        // over it where it isn't; over the sea the water is the floor a hovering ship rests on)
        // (and what stands on it, a tree, a rock, a tower: flown into, a crash as the ground is; come
        // down onto, held over it, never let down through it. topUnder's tops, a crown's underside
        // flown under)
        const top = landing.phase === 'fly' && !spec.soft ? ground.topUnder(ship.x, ship.z, SHIP_PAD, ship.y) : NaN;
        const onThing = Number.isFinite(top) && Number.isFinite(g) && top > g + THING_OVER;
        const floor = Math.max(onThing ? top : g, spec.water?.level ?? -Infinity);
        if (landing.phase === 'fly' && !spec.soft && Number.isFinite(g) && settles(ship, floor) && ship.y < floor + SHIP.clearance) {
          if (!(g >= floor && landing.touch(ship))) ship = { ...ship, y: floor + SHIP.clearance, vy: 0 };
          sync();
        } else if (landing.phase === 'fly' && !spec.soft && crashed(ship, onThing ? top : g)) {
          tell('toast', { text: onThing ? 'Hit something standing there: back up you go.' : 'Too low: back up you go.' });
          ship = { ...ship, y: g + RESPAWN_UP, pitch: 0, roll: 0, speed: restartSpeed };
        }
        if (landing.phase === 'fly' && !hinted && hoverOf(ship.speed) > 0.5) {
          hinted = true;
          tell('toast', { text: HOVER_WORDS });
        }
        // (the pilots, the turrets and the room in every phase; B, X and Space only while flying)
        shared.step(dt, ship, landing.phase === 'fly' ? snap : QUIET);
        const at = rt.origin?.at ?? [0, 0, 0];
        if (w) {
          walker.update(dt, w, at, me, landing.yaw());
          walker.mate(dt, landing.mate, at, landing.mateAt(), landing.mateYaw());
          view.look(walker.view(dt, w, at, me, firstNow() || firstPerson(footCam), footCam));
          // (into the open portal: out by the parked ship, where they first got out)
          outAt ??= [me[0], me[2]];
          const gate = arms?.portal();
          if (gate && Math.hypot(me[0] - gate.x, me[2] - gate.z) < ARMS.enter) {
            arms.close();
            landing.teleport(outAt[0], outAt[1]);
            tell('toast', { text: PORTAL_WORDS });
          }
        }
        arms?.step(dt, at, w && arms.harvesting ? walker.muzzle(w, at, me) : null);
        flown.step(dt, ship, landing.phase);
        wonders.update(out ? { x: foot.x, y: foot.y, z: foot.z } : ship, dt);
        // (an arrival holds the camera while it gives one; let go, the chase is put straight where it sits)
        const held = run?.step(dt, at, landing.arriving(), ship);
        // (a hosted planet's sun is Astra's star, where it stood over the eye a frame ago)
        if (hosted?.light) view.sunDir.set(...hosted.light);
        if (held?.look) view.look(held.look);
        else if (held?.snap) view.look(null);
        view.place(ship, at, held?.snap ? 0 : (held?.dt ?? dt), out ? foot : ship);
        light.follow(ship, dt, g);
        castIn -= dt;
        if (light.on && castIn <= 0) {
          castIn = 1;
          casters();
        }
        fx.update(dt, { ship, at, camera: view.camera, phase: landing.phase, under: Number.isFinite(g) ? g : groundAt(ship.x, ship.z), water: spec.water?.level ?? null });
        fall(at, dt);
        water?.place(ship, at, clock, view.skyLook?.weathering);
        ground.setTime(clock, at, view.skyLook);
        hudIn -= dt;
        if (hudIn <= 0) {
          hudIn = HUD_EVERY;
          // (an arrival flies too: its climb shown as it comes down)
          const flying = landing.phase === 'fly' || landing.phase === 'arrive';
          tell('hud', {
            speed: ship.speed,
            alt: ship.y - groundAt(ship.x, ship.z),
            heading: headingOf(ship.yaw),
            climb: flying ? (ship.vy ?? 0) : 0,
            mode: landing.phase === 'fly' ? modeOf(ship, driveNow()) : 'fly', // (an arrival coming to rest is no hover)
            orbit: generated && props.from === 'universe' ? LEAVE.alt : null,
          });
        }
      },
      draw(frame) {
        // (held still and drawn already: the canvas keeps the frame it has)
        if (!still.draws()) return;
        renderer = frame?.renderer ?? rt.gfx.renderer;
        shared.draw(rt.origin?.at ?? [0, 0, 0]);
        if (hosted) drawHosted();
        else if (post) {
          // (the exposure the dome's and the air's light are worked back from: this frame's)
          view.shown.value = house.uniforms.uLookExposure.value = renderer.toneMappingExposure;
          post.render();
        } else renderer.render(view.scene, view.camera);
        still.drawn();
      },
      // (every frame; held still, the one it owes and no more, but for a controller's sake: ./still.js)
      wants: () => still.wants({ pad: padOn }),
      lowerQuality(level) {
        ground.setTier(tierAt(tier, level));
        light.level(level);
      },
      // the day, for the checks and the shots: its period (s; Infinity where the planet never turns),
      // its clock, `at(t)` to put the clock there and take that hour's sky at once (the exposure
      // with it), and `hold(on)` to stop it turning
      day: {
        period: turning ? day.period : Infinity,
        get t() {
          return dayT;
        },
        at(t) {
          if (!turning) return;
          dayT = t;
          relook();
          renderer.toneMappingExposure = goal;
        },
        hold(on) {
          dayHeld = Boolean(on);
        },
        sun: () => view.skyLook?.sun ?? null,
      },
      // the weather's clock, for the shots: seconds since the visit began, which the weather, the sea and
      // the ground's time all read. `at(t)` puts it there, so two pages shot at one t meet one sky;
      // `hold(on)` stops it.
      weather: {
        get t() {
          return clock;
        },
        // (an authored snow world's air: the wind with its gusts, the spindrift's share, each part's count)
        snow: () => snowAir?.stats() ?? null,
        at(t) {
          if (Number.isFinite(t)) clock = t;
        },
        hold(on) {
          clockHeld = Boolean(on);
        },
      },
      // (the light's state, for the checks: shadows drawn, the sky baked, its gain, the casters)
      light: () => ({ ...light.info(), exposure: renderer.toneMappingExposure, developed: post ? { level: tier, ...post.state } : null, metered: metering?.light == null ? null : { light: metering.light, base: goal, stops: frameStops } }),
      // (the checks: the shadows held on whatever the frames, as software GL runs too slow to keep them)
      pinLight: (on) => light.pin(on),
      // (a hosted planet's Astra, for the checks and the descent: ready, progress(), stage(), drawn())
      hosted: hosted && { ready: hosted.ready, progress: hosted.progress, stage: hosted.stage, drawn: hosted.drawn, frame: () => lastHosted },
      // (the checks: the developed chain itself, its passes to turn off one at a time and weigh)
      post: () => post,
      // the scene, for the checks (scripts/.cache's flights wait on a landmark in it)
      scene: view.scene,
      stats: () => ground.stats(),
      // (the planet's wonders round the ship: which kinds, how many placed)
      wonders: () => wonders.stats(),
      // the height of the ground drawn under the ship (NaN: none in yet)
      groundUnder: () => drawnUnder(ship.x, ship.z),
      // (the ground drawn at any point, the field's where none is in, and where the scene's origin is:
      // scripts/ground-seat-check.mjs holds everything placed to it)
      heightAt: (x, z) => groundAt(x, z),
      origin: () => [...(rt.origin?.at ?? [0, 0, 0])],
      // (a crash's clearing, for the checks: the arrival makes the same call)
      clear: (shapes) => ground.clear(shapes),
      // (the camera against the ship, for the checks: ./scene.js's sight())
      sight: () => view.sight(),
      tune: () => [
        {
          name: 'Ground',
          items: ['leaves', 'flying', 'pending', 'clutter'].map((key) => ({ key, label: key, type: 'range', min: 0, max: 5000, step: 1, get: () => ground.stats()[key], set: () => {} })),
        },
      ],
      dispose() {
        hosted?.dispose();
        detachSocial?.();
        gone = true;
        if (typeof window !== 'undefined' && window.__FLIGHT__ === world) delete window.__FLIGHT__;
        unOrigin();
        unView();
        rt.input.unbind();
        looker?.detach();
        if (looker) lookHost.removeEventListener('wheel', onWheel);
        walker.dispose();
        arms?.dispose();
        fx.dispose();
        run?.dispose();
        wonders.dispose();
        flown.dispose(); // (out of the scene before the scene frees what is in it: its models' shapes are the cache's)
        shared.dispose();
        map.dispose();
        ground.dispose();
        water?.dispose();
        weather?.dispose();
        snowAir?.dispose();
        light.dispose();
        post?.dispose();
        view.dispose();
        Object.assign(renderer, { toneMapping: was.toneMapping, toneMappingExposure: was.exposure });
        renderer.shadowMap.enabled = was.shadows;
        renderer.shadowMap.autoUpdate = was.autoUpdate;
      },
    };
    view.place(ship, rt.origin?.at ?? [0, 0, 0]);
    // (the dev hook the checks fly by: scripts/autopilot-check's smoke, scripts/perf-probe's journey)
    if (typeof window !== 'undefined') window.__FLIGHT__ = world;
    return world;
  },
};
