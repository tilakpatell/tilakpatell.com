// Pure GLSL-free and TSL-free core shared by ./levelArea.js (WebGL/GLSL)
// and ./nodes/levelArea.js (WebGPU/TSL): lighting lookup, storm fog scoping,
// panorama loading and weather/area lifecycle.

import * as THREE from 'three';
import { siteLightFrom, weatherEntry } from '../../lib/three/gameLight';
import { dirOf } from './surface/skyDome';
import { withFallback } from '../../lib/assetBase.js';

const linear = (c) => (Array.isArray(c) ? new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace) : null);

export function lookOf(light, { fill = null, probe = null } = {}) {
  const entry = weatherEntry(light, 'stormy');
  const d = siteLightFrom(entry);
  if (!d) return null;
  const sun = d.sky.suns[0];
  const shine = probe ? weatherEntry(probe, 'stormy') : entry;
  const shineD = probe ? siteLightFrom(shine) : d;
  return {
    sun: { dir: sun ? dirOf(sun.az, sun.el).toArray() : [0, 1, 0], color: linear(fill?.sun) ?? new THREE.Color(sun?.color ?? '#ffffff') },
    sky: linear(fill?.sky) ?? new THREE.Color(d.sky.horizon ?? '#8899aa'),
    ground: linear(fill?.ground) ?? new THREE.Color(d.light.ground ?? '#333333'),
    probe: shine?.probe?.url ?? null,
    // (the probe's faces are the game's radiance: this brings them to the site's, as the surface takes them)
    probeScale: shineD?.probeScale ?? 0,
    lut: d.grading.lut ? { url: d.grading.lut, size: d.grading.lutSize } : null,
    wind: d.wind,
    fogDensity: d.fog.density ?? null,
  };
}

export function createLevelAreaCore(scene, { at, radius, sea = null, sky = null, fog = null, light = null, fill = null, probe = null, weather = null, frame = null, metres = 1 }, { createAreaWeather, makeDome, makeSea }) {
  const group = new THREE.Group();
  group.name = 'level-area';
  group.position.set(...at);
  scene.add(group);
  const look = light ? lookOf(light, { fill, probe }) : null;
  // (space: no fog, the dark of the star field under everything)
  const fogColor = new THREE.Color(fog?.color ?? '#000000');
  // (the record's fog density, a metre's, in the battle's units, where it gives one)
  if (fog && look?.fogDensity) fog = { ...fog, density: look.fogDensity * metres };

  const domeSpec = makeDome({ sky, fogColor });
  const domeUniforms = domeSpec.uniforms;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), domeSpec.material);
  dome.name = 'level-area-sky';
  dome.frustumCulled = false;
  group.add(dome);
  let loaded = null;
  let gone = false;
  if (sky?.url)
    new THREE.TextureLoader().load(sky.url, (t) => {
      if (gone) {
        t.dispose();
        return;
      }
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      loaded = t;
      domeUniforms.uSky.value = t;
      domeUniforms.uHas.value = 1;
    });

  const seaSpec = makeSea({ fog, fogColor, needed: sea !== null });
  const seaUniforms = seaSpec.uniforms;
  let water = null;
  if (sea !== null) {
    water = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.995, 96).rotateX(-Math.PI / 2), seaSpec.material);
    water.name = 'level-area-sea';
    water.position.y = sea - at[1];
    group.add(water);
  }

  // the storm's fog over what's in it (the level's pack, the battle's ships), while you're inside (none in space)
  const storm = fog ? new THREE.FogExp2(fogColor, fog.density) : null;
  let held = undefined; // (the scene's own fog, kept while ours is on)
  const inside = (p) => Boolean(p) && Math.hypot(p.x - at[0], p.y - at[1], p.z - at[2]) < radius * 0.98;
  const setFog = (on) => {
    if (!storm) return;
    if (on && held === undefined) {
      held = scene.fog ?? null;
      scene.fog = storm;
    } else if (!on && held !== undefined) {
      scene.fog = held;
      held = undefined;
    }
  };

  // the level's lamps, beacons, lightning, backlit clouds and rain (its area.json)
  let rained = null;
  // (through the asset base: a level pack's files but its level.json are published, lane D2)
  if (weather && frame)
    withFallback((u) => fetch(u))(weather)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || gone) return;
        rained = createAreaWeather(group, { data, frame, at, sea, wind: look?.wind, space: sea === null });
      })
      .catch(() => {});

  const area = {
    group,
    look,
    flash: 0,
    get strikeAt() {
      return rained?.strikeAt ?? null;
    },
    weather: () => rained,
    inside,
    update(camera, t = 0, dt = 1 / 60) {
      seaUniforms.uTime.value = t;
      rained?.update(dt, t, camera);
      area.flash = rained?.flash ?? 0;
      domeUniforms.uFlash.value = area.flash;
      seaUniforms.uFlash.value = area.flash;
      setFog(inside(camera?.position));
    },
    dispose() {
      gone = true;
      rained?.dispose();
      setFog(false);
      scene.remove(group);
      dome.geometry.dispose();
      dome.material.dispose();
      water?.geometry.dispose();
      water?.material.dispose();
      loaded?.dispose();
      domeSpec.dispose?.();
    },
  };
  return area;
}
