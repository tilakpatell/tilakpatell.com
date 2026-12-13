// The grounds and the castle outside, put together for the world module
// (module.js): the land baked (land.js), the ground drawn far and near
// (ground.js, cells.js), what grows on it (scatter.js through the kit’s
// pools, canopy.js past their reach), the Black Lake and its squid
// (lake.js), the sky and the day (sky.js, daylight.js on rules/clock.js),
// the weather (weather.js on rules/weather.js), the castle near and far
// (castle/castle.js) and its doors (castle/doors.js), and the sound
// (ambience.js). The module owns the scene, the camera, the walk and the
// HUD; this owns everything you see outside and the light it is seen in.
//
// Built over a few frames’ worth of time before it is shown (the runtime
// shows its loading screen while `create` is awaited), each step handing
// the browser back its turn, so the page never freezes.
//
//   createGrounds(rt, { scene, camera, tier, house, hour, week, day, rate, onBuild, skip, after }) → Promise<{
//     step(dt, { at: [x, y, z], act, awake }) → { prompt, enter, toast, to, events, throw, turn }   (a door’s or a
//       landmark’s prompt, a room to go into, a line to show; what the term counts, a Willow’s throw, the forest’s turn about)
//     beforeDraw(renderer)   called by the module’s draw before its chain renders (the lake’s mirror)
//     settle({ alive, wait, frame, onShare }) → once what stands round where you start is in: the near cells
//       built, every pool the scatter has named and every placed model loaded, in the house’s look (the
//       module’s prepare, behind the veil; nothing while `after` holds them)
//     groundAt(x, z, y) → the height a figure stands at there (the ground, or a deck or a stair near y)
//     colliders() → what can’t be walked through (plan.js’s footprints, the landmarks’, the shut gates)
//     landmarks, pitch (for play/snitch.js), willow ({ knot, KNOT_R, book })
//     places, hour, light, weather, clock,
//     setHour(h), setWeek(w), setRate(k), indoors(on) (the night's grade held off while a room is up),
//     dim(k) (the moon and the sky light at k of the day's: the arrival's sets under the rock),
//     grade({ tint, exposure, moonlit }) (a mood over the hour's light, the arrival's while it rides: daylight.js's
//       shade tint and exposure, and the share of the post grade's moonlit drain, hooks.js's gradeNode),
//     passes: the post chain for rt.gfx.post (hooks.js’s chainFor),
//     stats(), dispose() }>

import * as THREE from 'three';
import { uniform } from 'three/tsl';
import { loadKit } from '../../../lib/three/kitNodes';
import { loadGltf } from '../../../lib/three/gltf';
import { createWind } from '../../../lib/three/windNodes';
import { createGrass } from '../../../lib/three/grassNodes';
import { onColor } from '../../../lib/three/hookNodes';
import { dot, mix, positionWorld, smoothstep, vec2, vec3 } from 'three/tsl';
import { ARRIVE, glowAt, hourOf, light as lightAt, newClock, setHour, step as stepClock, strikes } from '../rules/clock';
import { weatherAt } from '../rules/weather';
import { PLACES, placeById } from '../rules/places';
import { heightAt } from './terrain';
import { landJob } from './land';
import { createGroundMaps, createGroundMaterial, farGeometry } from './ground';
import { createCells } from './cells';
import { createScatter } from './scatter';
import { createCanopy } from './canopy';
import { REFLECTED, createLake } from './lake';
import { createSky } from './sky';
import { createDaylight } from './daylight';
import { LOOK } from '../look';
import { createFarShadow } from './farShadow';
import { createSkyLight } from './skyLight';
import { createWeather } from './weather';
import { createAmbience } from './ambience';
import { chainFor, gradeNode, tierOf } from './hooks';
import { createCastle } from './castle/castle';
import { createPlaced } from './placed';
import { createDoors } from './castle/doors';
import { DOORS, floorAt } from './castle/plan';
import { createLandmarks } from './landmarks';
import { createGroundBirds } from './grounds/birds';
import { PITCH_AT, TURF } from './grounds/pitch';

const GLOW = { day: LOOK.bloom, night: LOOK.nightBloom }; // (the chain’s bloom by day and with the eye open: rules/clock.js’s glowAt)
const LIGHT_EVERY = 0.1; // s between the weather’s updates, and the water’s and the sound’s share of the light (the light itself is every frame’s: shine())
const SETTLE_WAIT = 12000; // ms the veil waits at most on what stands round where you start
// (the grass close round you: blades each a tapering three triangles bent over at the tip and standing in tufts,
// where it was a quarter as many flat triangles nine centimetres wide, which read as a field of spikes. They were
// then a hundred thousand a quarter of the Road’s height and half its breadth, which from eye height was a grain
// over the lawn, not grass; now the Road’s blades, over its patch, and a light patch of them on low, which had
// none. 62,500 blades on high is 190,000 triangles of the 1,400,000 the design gives the grounds; 22,500 on low,
// 68,000 of its 450,000)
const BLADES = { low: { side: 150, size: 34 }, mid: { side: 180, size: 36 }, high: { side: 250, size: 44 }, ultra: { side: 280, size: 48 } };
const BLADE = { height: 0.42, width: 0.046, root: 0.84, near: 2.6 }; // m: and no blades nearer the eye than near
// (and none on the pitch’s mown turf, which grounds/pitch.js lays over the lawn: the grass stood up through it, a
// field of it on the pitch; given the blades as the Road gives its tracks, 1 where they lie down)
const offTurf = {
  tracksAt(xz) {
    const c = Math.cos(PITCH_AT.yaw);
    const s = Math.sin(PITCH_AT.yaw);
    const d = xz.sub(vec2(PITCH_AT.at[0], PITCH_AT.at[2]));
    const u = d.x.mul(c).sub(d.y.mul(s)).div(TURF.a);
    const v = d.x.mul(s).add(d.y.mul(c)).div(TURF.b);
    return vec3(smoothstep(1.03, 0.98, vec2(u, v).length()));
  },
};
const LUMA = vec3(0.2126, 0.7152, 0.0722);
// the pace’s steps at which a part of the grounds is let go of (grounds.lower)
export const SHED = { far: 1, mirror: 2, blades: 3 };
const FAR_GROUND_SINK = 2; // m the far ground stands under itself in the far shadow's map

// The kit’s models with every packed vertex attribute widened to floats:
// the MegaKit’s files are meshopt-quantized (positions as 16-bit triples,
// the wind’s weight as a byte), which WebGL reads and WebGPU has no vertex
// format for, so on WebGPU no tree drew. Widened once, in the page’s cached
// model (a few hundred kilobytes more on the graphics chip).
function widened(root) {
  root?.traverse?.((o) => {
    const g = o.geometry;
    if (!g || g.userData.widened) return;
    for (const [name, a] of Object.entries(g.attributes)) {
      if (!a.isInterleavedBufferAttribute && a.array instanceof Float32Array) continue;
      const out = new Float32Array(a.count * a.itemSize);
      const get = [a.getX, a.getY, a.getZ, a.getW];
      for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = get[k].call(a, i);
      g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
    }
    g.userData.widened = true;
  });
  return root;
}
const loadWide = (url) => loadGltf(url).then((got) => (got ? (widened(got.scene), got) : got));

// a turn back to the browser between the build’s steps
const breathe = () => new Promise((r) => setTimeout(r, 0));
async function runSliced(job, ms = 30) {
  for (;;) {
    const t0 = performance.now();
    for (;;) {
      const r = job.next();
      if (r.done) return r.value;
      if (performance.now() - t0 > ms) break;
    }
    await breathe();
  }
}

export async function createGrounds(rt, { scene, camera, tier = 'high', house = null, hour = ARRIVE, week = 1, day = 0, rate = 1, onBuild = () => {}, skip = [], after = null } = {}) {
  // (`after`: a promise. Until it settles the ground's scans are not fetched and no near cells or growing
  // things are built: a first visit opens on the arrival's station, a set of its own with the grounds
  // hidden, and these came down ahead of the station's own models before the veil lifted)
  let waiting = Boolean(after);
  Promise.resolve(after).finally(() => (waiting = false));
  // (`skip`: parts left out, for the checks that measure what each costs: 'reflection', 'blades', 'shadows', 'scans'
  // (the ground’s photo scans), a pass of the chain by its kind, or a thing not drawn: 'ground', 'scatter', 'canopy', 'castle', 'lake', 'sky')
  const off = new Set(skip);
  const T = { ...tierOf(tier) };
  if (off.has('reflection')) T.reflection = false;
  if (off.has('blades')) T.blades = false;
  if (off.has('shadows')) T.shadows = 0;
  const renderer = rt?.gfx?.renderer ?? null;
  const t0 = performance.now();
  const timings = {};
  const mark = (name, since) => (timings[name] = Math.round(performance.now() - since));

  // the land, baked a slice at a time
  let since = performance.now();
  const land = await runSliced(landJob());
  mark('land', since);
  onBuild(0.3, 'land');

  since = performance.now();
  const maps = createGroundMaps(land, { tier, detail: !off.has('scans') });
  mark('maps', since);
  if (house) house.ground(maps.groundMap, { height: 1.4, strength: 0.35 });
  onBuild(0.5, 'ground');
  await breathe();

  // the far ground, and the near cells’ material
  const soil = off.has('scans') ? 'low' : tier;
  // (the night, 0…1: the windows' and, on low, the ground's moonlight)
  const uNight = uniform(0);
  const farMat = createGroundMaterial({ house, ...maps, tier: soil, sink: true, after, night: uNight });
  const nearMat = createGroundMaterial({ house, ...maps, tier: soil, after, night: uNight });
  const farMesh = new THREE.Mesh(farGeometry(land, { tier }), farMat.material);
  farMesh.name = 'hogwarts:ground';
  farMesh.receiveShadow = T.shadows > 0;
  farMesh.layers.enable(REFLECTED);
  scene.add(farMesh);

  // the wind, the kits, the scatter and the canopy past its reach
  const windTime = { value: 0 };
  const wind = createWind({ strength: 0.45 });
  const kits = new Map();
  const kitFor = (tint, pack = null) => {
    // (the nature kit as the grounds use it: sixteen of its models, cut out by scripts/hogwarts-kit.mjs.
    // The kit’s own files are a family each, and a first visit fetched 4.9 MB of them for these)
    const kit = pack ?? 'hogwarts';
    const key = `${kit}|${tint ? JSON.stringify(tint) : ''}`;
    // (mid and up: the trees' and bushes' crowns lit as volumes, their bark darker at its foot; lib/three/kitNodes' `crowns`)
    if (!kits.has(key)) kits.set(key, loadKit(kit, { house, wind: { time: windTime }, tint, ...(tier === 'low' ? {} : { crowns: {} }), ...(rt?.gfx?.backend === 'webgpu' ? { load: loadWide } : {}) }));
    return kits.get(key);
  };
  const scatter = createScatter({ kitFor, tier });
  scene.add(scatter.group);
  since = performance.now();
  const canopy = createCanopy({ land, house, tier });
  canopy.mesh.layers.enable(REFLECTED);
  scene.add(canopy.mesh);
  mark('canopy', since);
  const cells = createCells({ land, tier, scatter, material: nearMat.material, far: farMat, exact: heightAt, layer: REFLECTED });
  scene.add(cells.group);
  onBuild(0.65, 'castle');
  await breathe();

  // the castle near and far, its doors
  since = performance.now();
  const castle = createCastle({ house, tier, ground: heightAt });
  scene.add(castle.group, castle.far);
  // (the lake mirrors the castle’s light silhouette, castle.mirror, never the near one)
  scene.add(castle.mirror);
  castle.mirror.layers.set(REFLECTED);
  // the hut, the Willow, the greenhouses, the stone circle and the station, where the films put them
  const placed = createPlaced({ load: (url) => rt.assets.gltf(url), tier, ground: heightAt, onMesh: (o) => o.layers.enable(REFLECTED) });
  scene.add(placed.group);
  // the landmarks (grounds/): the Willow, the hut, the greenhouses’ insides, the pitch, the forest’s edge, the bridge’s sway, the station
  const landmarks = createLandmarks({ house, materials: castle.materials, ground: heightAt, tier, castle, renderer });
  scene.add(landmarks.group);
  const doors = createDoors({ materials: castle.materials, ground: heightAt, doors: [...DOORS, ...landmarks.doors] });
  scene.add(doors.group);
  mark('castle', since);
  await breathe();

  // the sky, the light, the lake, the weather
  const sky = createSky();
  sky.mesh.layers.enable(REFLECTED);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.name = 'hogwarts:sun';
  const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x3d4a2c, 0.6);
  scene.add(sky.mesh, sun, sun.target, hemi);
  // (the lights on the mirror’s layer too: what it draws is lit)
  sun.layers.enable(REFLECTED);
  hemi.layers.enable(REFLECTED);
  if (!scene.fog) scene.fog = new THREE.FogExp2(0x9aa4b0, 0.0015);
  const daylight = createDaylight({ scene, renderer, house, sky, sun, hemi });
  // (on high and ultra the sky itself, baked as the hour and the weather turn, is the light the models take
  // from the sky and see in what is smooth: skyLight.js. The house's own materials take none, as before)
  const skyLight = off.has('sky') ? null : createSkyLight({ renderer, scene, sky, tier });
  const lake = createLake({ camera, sky, groundMap: maps.groundMap, land, tier, reflection: T.reflection });
  scene.add(lake.mesh, lake.squid);
  if (lake.target) scene.add(lake.target);
  // (a room is lit by its own lamps: the moonlit drain the grade gives the grounds by the hour is not its)
  let inside = false;
  const uMoonlit = uniform(1); // (the grade's moonlit drain, a share of the hour's: grade({ moonlit }))
  const passes = chainFor(tier, rt?.gfx?.backend, { scene, camera, grade: (tex) => gradeNode(tex, uNight, uMoonlit) }).filter((p) => !off.has(p.kind));
  const has = (kind) => passes.some((p) => p.kind === kind);
  const weather = createWeather(renderer, { tier, outputs: [has('ao') && 'normal', has('traa') && 'velocity'].filter(Boolean), groundMap: maps.groundMap });
  scene.add(weather.group);
  const ambience = createAmbience(rt);
  for (const [name, things] of Object.entries({ ground: [farMesh, cells.group], scatter: [scatter.group], canopy: [canopy.mesh], castle: [castle.group, castle.far], lake: [lake.mesh], sky: [sky.mesh] })) if (off.has(name)) for (const o of things) o.visible = false;

  // the grass close round you, a light patch of it on low
  let blades = null;
  if (T.blades && BLADES[tier]) {
    const patch = BLADES[tier];
    const grass = createGrass({ ground: maps.groundMap, wind, tracks: offTurf, side: patch.side, size: patch.size, ...BLADE, faceCamera: true, shape: 'blade', tufts: true });
    grass.mesh.name = 'hogwarts:blades';
    const noise = wind.uniforms.uWindNoise;
    // (a little greyed, in slow lighter and darker patches, here and there gone dry, as the Road’s are)
    onColor(
      grass.material,
      (d) => {
        const grey = mix(vec3(dot(d.rgb, LUMA)), d.rgb, 0.85);
        const lit = noise.sample(positionWorld.xz.mul(0.021)).r;
        const dry = smoothstep(0.58, 0.82, noise.sample(positionWorld.xz.mul(0.0083).add(0.37)).r);
        return mix(grey, grey.mul(vec3(1.18, 1.06, 0.62)), dry.mul(0.6)).mul(lit.mul(0.36).add(0.82));
      },
      'grounds:blades',
      { ...wind.uniforms },
    );
    grass.mesh.receiveShadow = T.shadows >= 60;
    scene.add(grass.mesh);
    const centre = new THREE.Vector3();
    blades = { grass, update: (x, z) => grass.update(centre.set(x, 0, z)) };
  }

  // birds over the grounds by day (grounds/birds.js)
  const birds = createGroundBirds({ ground: heightAt });
  for (const m of birds.meshes) scene.add(m);

  // the sun’s soft shadows through cascades round the camera, on mid and up (the Road’s, lib/three/light/sun.js)
  const shadowWas = renderer?.shadowMap ? { enabled: renderer.shadowMap.enabled, type: renderer.shadowMap.type } : null;
  let cascades = null;
  let unlit = false;
  // (past the cascades, on high and ultra, the castle's and the grounds' own shadows from a map of a box round them:
  // farShadow.js. What is drawn into it is the far castle, the far ground and the forest's roof, standing still;
  // the far ground a little under itself, FAR_GROUND_SINK: its ten-metre cells stand over the near cells' two-metre
  // ones on a bank, and drawn where they are they laid stepped shadows down every bank. Hills and cliffs still cast)
  castle.mirror.updateMatrixWorld(true);
  const sunk = { geometry: farMesh.geometry, matrixWorld: new THREE.Matrix4().makeTranslation(0, -FAR_GROUND_SINK, 0) };
  const far = T.shadows >= 60 ? createFarShadow(renderer, { tier, proxies: [castle.mirror, sunk, canopy.mesh] }) : null;
  if (far) canopy.mesh.receiveShadow = true;
  if (T.shadows > 0 && renderer?.shadowMap) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    sun.castShadow = true;
    sun.shadow.radius = 1.5;
    // (waited for, a few seconds at most, before the grounds are shown: a
    // shadow node coming in after the first frames remade every pipeline
    // that takes it, and one still being made the old way then failed)
    const made = import('../../../lib/three/light/sun')
      .then(async ({ castCascades }) => {
        if (unlit) return;
        // (the far cascade every fourth frame, the near one every frame: lib/three/light/sun.js’s cadence; the sun moves a degree in four minutes)
        const c = await castCascades(sun, null, { tier, filter: null, cadence: true, farShadow: far?.node ?? null, video: { shadowDistance: T.shadows, cascades: 2 } });
        if (unlit) c?.dispose();
        else cascades = c;
      })
      .catch(() => {});
    await Promise.race([made, new Promise((r) => setTimeout(r, 3000))]);
  }
  if (house) house.adopt(scene);

  // the day
  let clock = newClock({ hour, day, rate });
  let termWeek = week;
  let w = weatherAt({ week: termWeek, day, hour });
  let l = lightAt(hour, { week: termWeek, day, weather: w });
  let sinceLight = Infinity;
  let forestFog = 0; // (the forest’s fog closing round you, 0…1: landmarks.js’s)
  let cold = 0; // (the dementors’ cold, 0…1: the module’s, from Lane F’s rules/dementors.js)
  // The hour’s light on the scene, every frame: the sun, the moon, the sky and the look. Stepped with the
  // weather, ten times a second, the sun turned in jumps, and every shadow on the grounds, its dithered edge
  // and the far cascade’s coarse stair, was drawn again somewhere new at each: a flicker along every shadow.
  // Turned a hair a frame it slides. (The weather is the last relight()’s.)
  const shine = () => {
    const h = hourOf(clock);
    l = lightAt(h, { week: termWeek, day: Math.floor(clock.t / 24), weather: w });
    // (in the forest the haze thickens and darkens toward the pines’ green-black as it closes)
    if (forestFog > 0.01) {
      const k = forestFog;
      const dim = 0.35 + 0.65 * (1 - k);
      daylight.set({ ...l, fog: { colour: l.fog.colour.map((v, i) => v * dim + [0.02, 0.03, 0.025][i] * (1 - dim)), density: l.fog.density * (1 + 14 * k * k) } }, { cold });
    } else daylight.set(l, { cold });
    // (the castle’s windows against the eye, its stone’s relief eased under the moon, its roofs the sky’s own blue)
    castle.materials.set({ eye: daylight.eye, moon: daylight.key?.moon ? (daylight.key.share ?? 1) : 0, zenith: sky.zenith });
  };
  const relight = () => {
    const h = hourOf(clock);
    const d = Math.floor(clock.t / 24);
    w = weatherAt({ week: termWeek, day: d, hour: h });
    shine();
    skyLight?.bake(l, { day: (hourOf(clock) % 24) / 24, ground: [hemi.groundColor.r * hemi.intensity, hemi.groundColor.g * hemi.intensity, hemi.groundColor.b * hemi.intensity], now: performance.now() });
    lake.set(l, { wind: w.wind, rain: w.rain });
    weather.set(w, l);
    sky.wind(0.6 + w.wind);
    farMat.uniforms.uSnow.value = nearMat.uniforms.uSnow.value = w.lying;
    farMat.uniforms.uWet.value = nearMat.uniforms.uWet.value = Math.max(w.rain, w.mist * 0.3);
    uNight.value = inside ? 0 : l.windows;
    ambience.set({ wind: w.wind, rain: w.rain, night: l.sun.el < -0.05 ? 1 : 0 });
  };
  relight();
  daylight.follow(camera);
  if (!waiting) cells.at(camera.position.x, camera.position.z);
  onBuild(0.9, 'light');
  mark('total', t0);

  const clockTower = placeById('clock-tower').at;
  let adoptIn = 1;
  let lastAt = null;
  return {
    passes,
    get hour() {
      return hourOf(clock);
    },
    get light() {
      return l;
    },
    // (the chain’s bloom by the hour’s eye, rules/clock.js’s glowAt; a room is lit by its own lamps, at the house’s)
    get glow() {
      return glowAt(inside ? null : { exposure: daylight.eye }, GLOW);
    },
    get weather() {
      return w;
    },
    get clock() {
      return clock;
    },
    places: PLACES,
    // (the landmarks’: the pitch for Quidditch, the Willow’s knot for a stone to still it)
    landmarks,
    pitch: landmarks.pitch,
    willow: landmarks.willow,
    // (the sky, for the arrival’s moon over the Astronomy Tower)
    sky,
    land,
    // (the tier the scatter placed its trees for: play/air.js stands the same trees up)
    tier,
    castle,
    doors,
    lake,
    cells,
    // (`forward`: never back, the hour today if it’s still to come, else tomorrow’s)
    indoors(on) {
      inside = Boolean(on);
      skyLight?.indoors(inside);
      uNight.value = inside ? 0 : l.windows;
    },
    // (the arrival's dim(k): the moon and the sky at k of themselves while its sets under the rock are up)
    dim(k) {
      daylight.dim(k);
      sinceLight = Infinity;
    },
    // (a mood over the hour's light: daylight.js's grade, the arrival's night grade while it rides)
    grade(g = {}) {
      daylight.grade(g);
      uMoonlit.value = g.moonlit ?? 1;
      sinceLight = Infinity;
    },
    setHour(h, { forward = false } = {}) {
      clock = setHour(clock, h, { forward });
      sinceLight = Infinity;
    },
    // the clock going on while the grounds aren’t drawn (a room’s up): the hour, the bell’s count, nothing else
    pass(dt) {
      clock = stepClock(clock, dt);
    },
    // the cold off the dementors, 0…1: the house look’s shade drained toward grey with it
    setCold(k) {
      if (Math.abs(k - cold) < 0.01) return;
      cold = k;
      sinceLight = Infinity;
    },
    setWeek(k) {
      termWeek = Math.min(12, Math.max(1, Math.round(k)));
      sinceLight = Infinity;
    },
    setRate(k) {
      clock = { ...clock, rate: Math.max(0, k) };
    },
    groundAt(x, z, y = null) {
      const g = heightAt(x, z);
      if (y == null) return g;
      // (a deck or a stair’s step near your height is what you stand on, over the ground or cut into it)
      return floorAt(castle.floors, x, z, y) ?? g;
    },
    colliders: () => [...castle.colliders, ...placed.colliders, ...landmarks.colliders, ...doors.colliders()],
    // What stands round where you start, brought in behind the veil (module.js’s prepare): the near cells
    // built a slice a frame, every pool the scatter has named so far and every placed model loaded, then the
    // pools sorted round the eye and the house’s look put on what came in. Without it the veil lifted on the
    // bare grounds and the trees, the rocks and the landmarks’ models arrived round you over the first
    // seconds, each a shader built after it was seen. At most `wait`; `alive()` false stops it where it is.
    async settle({ alive = () => true, wait = SETTLE_WAIT, frame = () => new Promise((r) => setTimeout(r, 16)), onShare = null } = {}) {
      if (waiting) return;
      // (the cells round the eye asked for first: their items name the pools the scatter waits on)
      cells.at(camera.position.x, camera.position.z);
      let loaded = false;
      Promise.all([scatter.ready, placed.ready]).then(
        () => (loaded = true),
        () => (loaded = true),
      );
      const t0 = performance.now();
      for (;;) {
        cells.at(camera.position.x, camera.position.z);
        cells.step();
        const want = cells.wanted;
        const have = new Set(cells.built);
        const got = want.filter((k) => have.has(k)).length;
        onShare?.((got / Math.max(1, want.length) + (loaded ? 1 : 0)) / 2);
        if ((loaded && got === want.length) || !alive() || performance.now() - t0 > wait) break;
        await frame();
      }
      scatter.update(camera, 0);
      if (house) house.adopt(scene);
      adoptIn = 1;
    },
    // (before the frame’s chain draws: the lake’s mirror, on high)
    beforeDraw(renderer) {
      far?.draw(daylight.dir, performance.now(), { camera });
      lake.reflect(renderer ?? rt?.gfx?.renderer, scene, camera);
    },
    // Under the pace (lib/three/pace, through the runtime: a step is the picture drawn softer), what the
    // grounds can let go of without building a shader again: the lake’s mirror from the second step (the
    // water takes the sky’s colour instead), the blades from the third. A step back brings them back.
    lower(level = 0) {
      far?.on(level < SHED.far);
      lake.mirrored(level < SHED.mirror);
      if (blades) blades.grass.mesh.visible = level < SHED.blades;
    },
    step(dt, { at = null, act = false, awake = false } = {}) {
      const was = clock.t;
      clock = stepClock(clock, dt);
      if ((sinceLight += dt) >= LIGHT_EVERY) {
        sinceLight = 0;
        relight();
      } else shine();
      // the bell on the hour, louder the nearer the clock tower
      const n = strikes(was, clock.t);
      if (n) {
        const p = at ?? camera.position.toArray();
        const d = Math.hypot(p[0] - clockTower[0], p[2] - clockTower[1]);
        ambience.strike(n, Math.max(0, 1 - d / 900));
      }
      if (awake) ambience.wake();
      const p = at ?? [camera.position.x, camera.position.y, camera.position.z];
      ambience.set({ height: p[1], water: Math.max(0, 1 - Math.max(0, land.shoreAt(p[0], p[2])) / 60) });
      ambience.update(dt);
      castle.update(dt, camera, { hour: hourOf(clock), night: l.windows, snow: w.lying, wet: w.rain });
      if (!waiting) {
        cells.at(camera.position.x, camera.position.z);
        cells.step();
      }
      windTime.value += dt;
      wind.update(dt);
      if (!waiting) scatter.update(camera, dt);
      blades?.update(camera.position.x, camera.position.z);
      birds.update(dt, { day: l.sun.el, rain: w.rain });
      lake.update(dt);
      weather.update(dt, camera, { wind: null });
      sky.update(camera, dt);
      daylight.follow(camera);
      cascades?.follow?.();
      cascades?.update?.(camera);
      // (what the pools and the kits have brought in since, into the house’s look)
      if (house && (adoptIn -= dt) <= 0) {
        adoptIn = 1;
        house.adopt(scene);
      }
      // the landmarks, then the doors: a door’s prompt before a landmark’s, one E for whichever is nearer
      if (at) placed.near(at[0], at[2]);
      // (the far castle’s greenhouses and boathouse away while their models stand in their place)
      for (const piece of castle.farPieces ?? []) piece.mesh.visible = !placed.standing(piece.model);
      const marks = landmarks.step(dt, { at, act, camera, speed: at ? Math.hypot(at[0] - (lastAt?.[0] ?? at[0]), at[2] - (lastAt?.[2] ?? at[2])) / Math.max(dt, 1e-3) : 0, wind: w.wind });
      lastAt = at;
      if (Math.abs(marks.fog - forestFog) > 0.01) {
        forestFog = marks.fog;
        sinceLight = Infinity;
      }
      if (marks.whoosh) ambience.whoosh?.(marks.whoosh);
      if (marks.creak) ambience.creak?.(marks.creak);
      const door = doors.step(dt, { at, act: act && !marks.prompt });
      return { prompt: door.prompt ?? marks.prompt, enter: door.enter ?? marks.enter, toast: door.toast ?? marks.toast, to: door.to ?? null, events: marks.events, throw: marks.throw, turn: marks.turn };
    },
    stats() {
      return { timings, cells: cells.built, wanted: cells.wanted, scatter: scatter.stats, castle: { ...castle.stats, near: castle.near }, canopy: canopy.triangles, weather: weather.stats(), ambience: ambience.stats(), far: far?.info() ?? null, sky: skyLight?.info() ?? null, hour: hourOf(clock), week: termWeek };
    },
    dispose() {
      unlit = true;
      cascades?.dispose?.();
      far?.dispose();
      skyLight?.dispose();
      if (shadowWas && renderer) Object.assign(renderer.shadowMap, shadowWas);
      daylight.dispose();
      cells.dispose();
      scatter.dispose();
      for (const k of kits.values()) k.dispose();
      canopy.dispose();
      farMesh.geometry.dispose();
      farMat.dispose();
      nearMat.dispose();
      maps.dispose();
      castle.dispose();
      placed.dispose();
      landmarks.dispose();
      doors.dispose();
      lake.dispose();
      sky.dispose();
      weather.dispose();
      ambience.dispose();
      wind.dispose();
      blades?.grass.dispose();
      birds.dispose();
    },
  };
}
