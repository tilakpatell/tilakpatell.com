// Earth is already one of the map’s worlds. The other seven planets and
// the Moon share the same key, film, near-map cache and distant sky draw.
// The positions and orientations are the ones moveSolar gave the ship.
import * as THREE from 'three';
import { createAtmosphere, stepsFor } from '../../lib/three/atmosphere';
import { bodyLight } from '../../lib/three/bodyLight';
import { uploadSlices } from '../../lib/three/gpuWork';
import { sphereGeometry } from '../../lib/three/sphere';
import { forgetTexture, loadTexture } from '../../lib/three/textures';
import { WORLD_HOLD, realAt } from './farStars';
import { SUN } from './layout';
import { KEY, STARS, hueOf, worldShare } from './lighting';
import { createNearMaps } from './nearMaps';
import { duskLight } from './planetShading';
import { solarMap, solarRing, solarWidth } from './solarMaps';
import { createSolarRings } from './solarRings';
import { SOLAR_BODIES } from './solarSystem';

// Photographs of the giants already show the tops of the atmosphere.
// Use their polar to equatorial radius ratio (NASA planet fact sheets).
const POLAR = { jupiter: 0.9351, saturn: 0.902, uranus: 0.9771, neptune: 0.9829 };
const AIR = {
  venus: { top: 1.014, density: 1.2, colour: '#d7e0ea', sunset: '#fdcfa1' },
  mars: { top: 1.017, density: 0.24, colour: '#e3a47e', sunset: '#9fc5eb' },
};
const SEGMENTS = { low: [64, 40], mid: [96, 64], high: [160, 100], ultra: [320, 200] };
const SOL = STARS.find((s) => s.id === 'sun');
const HUE = hueOf('sun');

// Venus’s Magellan map and its relief are under opaque clouds. A camera
// in orbit sees only the swirling cloud tops above them.
function layers(id, width) {
  const clouds = solarMap(id, 'clouds', width);
  return [
    ['map', clouds ?? solarMap(id, 'colour', width), true],
    ['normalMap', !clouds && solarMap(id, 'normal', width), false],
    ['ring', solarRing(id, 'colour', width), true],
    ['light', solarRing(id, 'light', width), false],
  ].filter(([, entry]) => entry).map(([name, entry, colour]) => ({ name, file: entry.url, colour }));
}

function globe(body, group, { key, fix, tier }) {
  const { id, r } = body;
  const seg = SEGMENTS[tier];
  const material = new THREE.MeshStandardMaterial({ color: body.color, roughness: 0.94 });
  const planet = new THREE.Mesh(sphereGeometry(r, ...seg), material);
  planet.name = 'solar-' + id;
  planet.scale.y = POLAR[id] ?? 1;
  group.add(planet);
  const sun = new THREE.Vector3();
  const share = worldShare(body.at, SOL);
  const rings = id === 'saturn' ? createSolarRings({ planet, sun, share }) : null;
  const air = AIR[id];
  const shell = air && createAtmosphere({
    ...air, radius: r, segments: seg, inner: Math.cos(Math.PI / seg[1]), steps: stepsFor(tier), scatter: true,
    uniforms: {
      uSunDir: { value: [sun, new THREE.Vector3(0, 1, 0)] },
      uSunCol: { value: [new THREE.Color(...HUE).multiplyScalar(0.6 * share), new THREE.Color(0)] },
    },
  });
  if (shell) {
    shell.mesh.name = 'solar-air';
    shell.mesh.renderOrder = 2;
    group.add(shell.mesh);
    duskLight(material, air, sun);
  }
  const light = bodyLight(material, { key, sun, fix, hue: HUE, air });
  return {
    update(lightInMap, keyStrength) {
      group.quaternion.setFromRotationMatrix(rotation.setFromMatrix3(body.orientation));
      sun.fromArray(lightInMap).transformDirection(group.parent.matrixWorld);
      light.uKeyShare.value = KEY * share / Math.max(0.05, keyStrength);
      rings?.update();
    },
    install({ map = null, normalMap = null, ring, light }) {
      const changed = Boolean(material.map) !== Boolean(map) || Boolean(normalMap) !== Boolean(material.normalMap);
      if (changed) material.needsUpdate = true;
      material.color.set(map ? 0xffffff : body.color);
      material.map = map;
      material.normalMap = normalMap;
      rings?.setMaps(ring, light);
      return changed;
    },
    dispose() {
      rings?.dispose();
      shell?.dispose();
      planet.geometry.dispose();
      material.dispose();
      group.clear();
    },
  };
}
const rotation = new THREE.Matrix4();

export function createSolarBodies(map, { tier = 'high', renderer, key, fix, memory = globalThis.navigator?.deviceMemory, load = loadTexture, forget = forgetTexture, prepare = null } = {}) {
  const limits = { maxTextureSize: renderer?.capabilities?.maxTextureSize, memory };
  const width = solarWidth(tier, limits);
  const nearWidth = solarWidth(tier, { ...limits, near: true });
  const fetchMap = async (file, options) => {
    const texture = await load(file, { ...options, renderer });
    if (!file.includes('-rings')) texture.wrapS = THREE.RepeatWrapping;
    return texture;
  };
  let gone = false;
  const near = createNearMaps({
    level: tier, load: fetchMap, forget,
    upload: renderer ? (ts) => uploadSlices(renderer, ts, { sliceMB: 8, alive: () => !gone }) : null,
  });
  const viewer = new THREE.Vector3();
  const toward = new THREE.Vector3();
  const visible = [];
  const rows = SOLAR_BODIES.map((body) => {
    const { id, at, r, color } = body;
    const group = new THREE.Group();
    group.visible = false;
    map.add(group);
    const tone = new THREE.Color(color).toArray();
    const light = new THREE.Vector3(...SUN.at).sub(new THREE.Vector3(...at)).normalize().toArray();
    // Keep the measured surface out to 90 radii. Even Jupiter, the largest,
    // hands off well inside the far plane. The sky keeps the true radius.
    const far = { id, at, r, color, light, reach: 3 * r, sector: 'main', tones: { a: tone, b: tone, share: 1 } };
    const limit = realAt(far) * WORLD_HOLD;
    const base = layers(id, width);
    const finer = layers(id, nearWidth).filter((entry) => !base.some((b) => b.file === entry.file));
    let mesh = null;
    let ready = false;
    let inView = false;
    let maps = {};
    let detail = null;
    const install = () => mesh?.install({ ...maps, ...detail }) ?? false;
    const target = {
      id, at, r, nearSet: () => finer,
      swapMaps(set) {
        detail = set;
        const changed = install();
        if (changed && prepare && mesh) {
          const owner = mesh;
          Promise.resolve(prepare(group)).then(
            () => {
              if (!gone && mesh === owner && inView) group.visible = true;
            },
            () => {},
          );
        }
      },
    };
    function start() {
      mesh = globe(body, group, { key, fix, tier });
      ready = false;
      const owner = mesh;
      const show = () => {
        if (gone || mesh !== owner) return;
        ready = true;
        group.visible = inView;
      };
      // Wait for all base maps to settle so the planet never flashes untextured or recompiles per layer.
      Promise.allSettled(
        base.map(({ name, file, colour }) =>
          fetchMap(file, { color: colour }).then((texture) => {
            // Departure evicts the request. A revisit owns a different one.
            if (gone || mesh !== owner) {
              texture.dispose();
              return;
            }
            maps[name] = texture;
          }),
        ),
      ).then(() => {
        if (gone || mesh !== owner) return;
        install();
        if (prepare) Promise.resolve(prepare(group)).then(show, show);
        else show();
      });
    }
    function drop() {
      if (!mesh) return;
      mesh.dispose();
      mesh = null;
      ready = false;
      group.visible = false;
      for (const { name, file } of base) {
        maps[name]?.dispose();
        forget(file);
      }
      maps = {};
      detail = null;
    }
    return {
      far,
      update(sector, keyStrength) {
        group.position.fromArray(at);
        toward.fromArray(SUN.at).sub(group.position).normalize().toArray(light);
        const distance = viewer.distanceTo(group.position);
        inView = sector === 'main' && distance <= limit;
        if (!inView) {
          group.visible = false;
          if (sector !== 'main' || distance > limit * 1.25) drop();
          return;
        }
        if (!mesh) start();
        group.visible = ready;
        mesh.update(light, keyStrength);
        visible.push(target);
      },
      dispose() {
        drop();
        group.removeFromParent();
      },
    };
  });
  return {
    far: rows.map((row) => row.far),
    update(camera, t, { sector = 'main', keyStrength = KEY } = {}) {
      if (gone) return;
      map.worldToLocal(camera.getWorldPosition(viewer));
      visible.length = 0;
      for (const row of rows) row.update(sector, keyStrength);
      near.update(viewer, visible);
    },
    dispose() {
      gone = true;
      near.dispose();
      for (const row of rows) row.dispose();
    },
  };
}
