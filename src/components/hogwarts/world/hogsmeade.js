// Hogsmeade (the design’s §4.9): the only all-wizard village in Britain, at
// the head of the lake’s arm past the station, as an outdoor set the rooms’
// host stands far below the grounds (rooms/host.js: its own sky, light and
// fog while you’re in it). One High Street of a dozen real houses (stone
// below, oak and plaster above, crooked slate roofs and smoking chimneys,
// shop windows full of goods and lit from inside at night, each with its
// sign), the lane to the Hog’s Head, the arch at the station’s end and the
// Shrieking Shack on its hill behind its fence; snow on it all from the
// term’s eighth week whatever the lawn is doing (rules/hogsmeade.js’s
// snowAt). Built in the Map’s own frame round the street’s middle
// (./hogsmeade/layout.js), so the Marauder’s Map’s footprints are where
// you are.
//
//   createHogsmeade(rt, ctx) → Promise<room> (rooms/host.js’s shape): doors into Honeydukes,
//     the Three Broomsticks and the Hog’s Head and the road back; every other front a spot
//     whose line the door says; out to the grounds; poses street, up, honeydukes, broomsticks,
//     hogshead, shack; set({ hour, snow, week }) as the world’s clock and the term move.
//   ctx: the host’s (house, tier, renderer, props: { week, hour, snow }, say)

import * as THREE from 'three';
import { loadCore } from '../../../lib/three/coreNodes';
import { snowAt } from '../rules/hogsmeade';
import { countOf } from '../rooms/kit';
import { SITES, bounds, colliders, doorsOf, floorAt, poses, spawn, spotsOf, walls, zonesOf } from './hogsmeade/layout';
import { TONES, planHouse } from './hogsmeade/plan';
import { createBuckets } from './hogsmeade/buckets';
import { buildHouse } from './hogsmeade/house';
import { buildStreet } from './hogsmeade/street';
import { createVillageMaterials } from './hogsmeade/materials';
import { fasciaAtlas, goodsAtlas, signAtlas } from './hogsmeade/lettering';
import { createSky } from './hogsmeade/sky';
import { createStreetEnv } from './hogsmeade/env';
import { createSmoke } from './hogsmeade/smoke';
import { skyAt } from './hogsmeade/light';
import { release } from './arrival/build';
import { pinesOf } from './hogsmeade/trees';
import { loadKit } from '../../../lib/three/kitNodes';
import { loadGltf } from '../../../lib/three/gltf';
import { widenLoader } from './vertexFormat';
import { createKitScatter } from '../../../lib/three/kitScatter';

const SCANS = ['stone', 'adobe', 'wood', 'metal', 'grass', 'rock'];
// (a scan or a font that hasn’t come in time is gone without: the village stands anyway)
const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]).catch(() => null);
// (the houses’ near detail, a zone a pair facing each other across the street (./hogsmeade/layout.js’s
// zonesOf): shown while the eye is within NEAR m of a zone’s bounds, put away a few metres further on,
// so it never flickers at the line)
const NEAR = 24;
const PAST = 4;

export async function createHogsmeade(rt, ctx = {}) {
  const tier = ctx.tier ?? rt?.quality?.tier ?? 'high';
  const renderer = ctx.renderer ?? rt?.gfx?.renderer ?? null;
  const house = ctx.house ?? null;
  const props = ctx.props ?? {};
  const browser = typeof document !== 'undefined';

  // the scans and the lettering’s face, before anything is painted or worn
  const scans = {};
  if (tier !== 'low') {
    const got = await Promise.all(SCANS.map((r) => within(loadCore(r), 8000)));
    SCANS.forEach((r, i) => got[i] && (scans[r] = got[i]));
  }
  if (browser) await within(document.fonts?.load?.('700 72px Cinzel') ?? Promise.resolve(), 3000);
  const signed = [...SITES.filter((s) => s.sign).map((s) => ({ id: s.id, sign: s.sign, paint: (TONES[s.tone] ?? TONES.old).paint })), { id: 'arch', sign: 'Hogsmeade', paint: '#2b3a30' }];
  const atlases = browser ? { signs: signAtlas(signed), fascia: fasciaAtlas(signed), goods: goodsAtlas() } : {};
  const mv = createVillageMaterials({ tier, renderer, scans, atlases });
  const M = mv.mats;

  const group = new THREE.Group();
  group.name = 'room:hogsmeade';
  const bk = createBuckets();
  const tops = [];
  // (a phone’s village has no near detail to put away)
  const zoneOf = tier === 'low' ? {} : zonesOf(SITES);
  for (const site of SITES) {
    const built = buildHouse(bk, M, site, planHouse(site), { spare: tier === 'low', fine: zoneOf[site.id] ?? null });
    tops.push(...built.smoke);
  }
  const street = buildStreet(bk, M, { tier });
  const stats = bk.build(group, { shadows: tier !== 'low' });
  const eye = new THREE.Vector3();
  const nearBy = (camera) => {
    if (!camera) return;
    eye.copy(camera.position).sub(group.position);
    for (const z of bk.zones) {
      const d = eye.distanceTo(z.centre) - z.radius;
      const on = z.meshes[0].userData.near !== false ? d < NEAR + PAST : d < NEAR;
      // (a zone’s snow is the season’s as well as the distance’s)
      for (const m of z.meshes) m.visible = (m.userData.near = on) && (!snowy.includes(m) || now.snow > 0.3);
    }
  };
  // (the snow’s thickness and the icicles are there once it has snowed, gone before)
  const snowy = bk.meshes.filter((m) => m.material === M.drift || m.material === M.ice);
  for (const m of snowy) m.castShadow = false;
  // the lamps’ real light: a fixed few (the tier’s), moved to the lamps nearest whoever is looking,
  // so the count the scene is lit by never changes
  const lampLights = [];
  for (let i = 0; i < ({ low: 0, mid: 3, high: 5, ultra: 7 }[tier] ?? 3); i++) {
    const l = new THREE.PointLight(0xffb060, 0, 15, 1.7);
    l.position.set(...(street.lamps[i % street.lamps.length] ?? [0, 3, 0]));
    group.add(l);
    lampLights.push(l);
  }
  const order = street.lamps.map((_, i) => i);
  const near = new Float32Array(street.lamps.length);
  let lampK = 0;
  let sorted = 0;
  const lightLamps = (camera, dt) => {
    if (!lampLights.length) return;
    // (looked at again a few times a second, not every frame; a light moves only when its lamp changes)
    if (camera && (sorted -= dt) <= 0) {
      sorted = 0.3;
      for (let i = 0; i < near.length; i++) near[i] = (street.lamps[i][0] - camera.position.x + group.position.x) ** 2 + (street.lamps[i][2] - camera.position.z + group.position.z) ** 2;
      order.sort((a, b) => near[a] - near[b]);
      for (let i = 0; i < lampLights.length; i++) {
        const at = street.lamps[order[i]];
        if (at) lampLights[i].position.set(at[0], at[1], at[2]);
      }
    }
    for (const l of lampLights) l.intensity = lampK * 34;
  };

  const sky = createSky();
  group.add(sky.mesh);
  // what the iron reflects: the street, its sky and its lit windows, baked as the light moves
  // (./hogsmeade/env.js; without it the iron was black). Development: window.__tpNoShine, set before
  // the village is built, leaves the iron as it was, for a before and after
  const noShine = import.meta.env?.DEV && typeof window !== 'undefined' && window.__tpNoShine;
  const shine = createStreetEnv({ renderer: noShine ? null : renderer, sky: sky.mesh });
  // (a few puffs on low, from the nearest chimneys only)
  const smoke = createSmoke({ tops: tier === 'low' ? tops.slice(0, 5) : tops, per: tier === 'low' ? 4 : 14 });
  group.add(smoke.mesh);
  // the pines up the valley’s sides: the nature kit’s, as the shore has them
  const kit = loadKit('naturemega', { house, ...(rt?.gfx?.backend === 'webgpu' ? { load: widenLoader(loadGltf, { all: true }) } : {}) });
  const pines = createKitScatter({ kitFor: () => kit, tier, name: 'hogsmeade:pines' });
  pines.set('pines', pinesOf({ count: tier === 'low' ? 60 : 170 }));
  group.add(pines.group);

  // the light: the sun or the moon, the sky’s own, and the fog in the valley
  const key = new THREE.DirectionalLight(0xffffff, 1);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x333333, 1);
  key.target.position.set(0, 0, 0);
  if (tier === 'high' || tier === 'ultra') {
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const c = key.shadow.camera;
    c.left = -90;
    c.right = 90;
    c.top = 90;
    c.bottom = -90;
    c.near = 1;
    c.far = 420;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.04;
  }
  group.add(key, key.target, hemi);
  const fog = new THREE.FogExp2(0x1b2236, 0.006);

  const exposureWas = renderer?.toneMappingExposure ?? null;
  const shade = new THREE.Color();
  const sunDir = new THREE.Vector3();
  const halo = new THREE.Color();
  const zenith = new THREE.Color();
  let now = { hour: props.hour ?? 21, snow: props.snow ?? snowAt(props.week ?? 1) };
  const relight = () => {
    const L = skyAt(now.hour, { snow: now.snow });
    sky.set(L);
    shine.bake(L, { snow: now.snow });
    key.position.set(...L.key.dir).multiplyScalar(220);
    key.color.setRGB(...L.key.colour, THREE.SRGBColorSpace);
    key.intensity = L.key.intensity;
    hemi.color.setRGB(...L.hemi.sky, THREE.SRGBColorSpace);
    hemi.groundColor.setRGB(...L.hemi.ground, THREE.SRGBColorSpace);
    hemi.intensity = L.hemi.intensity;
    fog.color.setRGB(...L.fog.colour, THREE.SRGBColorSpace);
    fog.density = L.fog.density;
    mv.set({ snow: now.snow, windows: L.windows, lamps: L.lamps, sky: { low: L.horizon, high: L.zenith } });
    for (const m of snowy) m.visible = now.snow > 0.3 && m.userData.near !== false;
    lampK = L.lamps;
    lightLamps(null, 0);
    smoke.set({ colour: L.smoke });
    // (the house look measures shade by this light and takes its fog from this sky)
    house?.light?.({ sun: key, hemi });
    house?.sky?.({ low: fog.color, high: zenith.setRGB(...L.zenith, THREE.SRGBColorSpace), sunDir: sunDir.set(...L.sun.dir), halo: halo.setRGB(...L.glow, THREE.SRGBColorSpace).multiplyScalar(L.dusk * 0.5) });
    house?.set?.({ shadow: shade.setRGB(...L.hemi.sky, THREE.SRGBColorSpace).lerp(fog.color, 0.35).multiplyScalar(0.9) });
    if (renderer) renderer.toneMappingExposure = L.exposure;
    return L;
  };
  relight();
  // (worn before the world warms its shaders, so the iron is made once, already wearing it)
  shine.wear(Object.values(M).filter((m) => m?.metalness > 0.3));

  const spots = spotsOf();
  const lines = new Map(spots.map((s) => [s.id, s.line]));
  let gone = false;
  const room = {
    id: 'hogsmeade',
    name: 'Hogsmeade',
    group,
    fog,
    spawn,
    // (the walk goes round every house, lamp and pier, and stays inside the street’s yards)
    colliders: [...colliders(), ...walls()],
    bounds,
    floorAt,
    doors: doorsOf(),
    spots: spots.map((s) => ({ id: s.id, at: s.at, r: s.r, faces: s.faces, verb: s.verb, label: s.label })),
    use(id) {
      const line = lines.get(id);
      if (line) ctx.say?.(line);
    },
    out: { to: 'out' },
    places: Object.fromEntries(SITES.map((s) => [s.id, { at: s.door, faces: s.yaw }])),
    poses,
    lamps: street.lamps,
    step(dt, c = {}) {
      if (gone) return;
      smoke.step(dt, c.camera ?? null);
      if (c.camera) pines.update(c.camera, dt);
      lightLamps(c.camera ?? null, dt);
      nearBy(c.camera ?? null);
    },
    set(p = {}) {
      if (p.hour != null) now = { ...now, hour: p.hour };
      if (p.snow != null) now = { ...now, snow: p.snow };
      else if (p.week != null) now = { ...now, snow: snowAt(p.week) };
      relight();
    },
    info: () => ({ ...countOf(group), lights: lampLights.length, merged: stats, houses: SITES.length, lamps: street.lamps.length, puffs: smoke.mesh.count, hour: now.hour, snow: now.snow, scans: Object.keys(scans).length, shine: Boolean(shine.texture) }),
    dispose() {
      gone = true;
      if (renderer && exposureWas != null) renderer.toneMappingExposure = exposureWas;
      bk.dispose();
      shine.dispose();
      mv.dispose();
      sky.dispose();
      smoke.dispose();
      pines.dispose();
      kit.dispose();
      key.dispose?.();
      key.shadow?.map?.dispose?.();
      release(group);
      group.removeFromParent();
    },
  };
  return room;
}
