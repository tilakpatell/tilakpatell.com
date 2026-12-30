// Pure GLSL-free and TSL-free core shared by ./areaWeather.js (WebGL/GLSL)
// and ./nodes/areaWeather.js (WebGPU/TSL): point attribute packing, lightning
// bolt generation, rain drop geometry and storm update/lifecycle loop.

import * as THREE from 'three';
import { METRES } from './surface/missions/starfighter';

// points in the group's frame from the level's metres
const local = (frame, at, p) => frame(p).map((x, k) => x - at[k]);

// a bolt from the clouds down to the sea through `p`: a jagged line, with a branch or two
function boltOf(top, bottom, rand) {
  const out = [];
  const seg = (a, b, n, jag) => {
    let prev = a;
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      const next = i === n ? b : [a[0] + (b[0] - a[0]) * k + (rand() - 0.5) * jag, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k + (rand() - 0.5) * jag];
      out.push(...prev, ...next);
      prev = next;
    }
  };
  const h = top[1] - bottom[1];
  seg(top, bottom, 22, h * 0.08);
  // (drawn three times a hair apart, so a line a pixel wide reads as a bolt)
  const main = out.slice();
  for (const d of [0.06, -0.06]) for (let i = 0; i < main.length; i += 3) out.push(main[i] + d, main[i + 1], main[i + 2] + d);
  for (let b = 0; b < 2; b++) {
    const k = 0.25 + rand() * 0.4;
    const from = [top[0] + (bottom[0] - top[0]) * k, top[1] - h * k, top[2] + (bottom[2] - top[2]) * k];
    seg(from, [from[0] + (rand() - 0.5) * h * 0.5, from[1] - h * 0.3, from[2] + (rand() - 0.5) * h * 0.5], 8, h * 0.05);
  }
  return new Float32Array(out);
}

function packPoints(list, { frame, at, color, size, rand }) {
  const n = list.length;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const sz = new Float32Array(n);
  const ph = new Float32Array(n);
  list.forEach((g, i) => {
    pos.set(local(frame, at, g.slice(0, 3)), i * 3);
    col.set(color ?? g.slice(3, 6), i * 3);
    sz[i] = (size ?? g[6]) / METRES;
    ph[i] = rand();
  });
  return { n, pos, col, sz, ph };
}

// (`space`: a space level's area, its lamps and beacons only: no rain, no sea for lightning)
export function createAreaWeatherCore(group, { data, frame, at, sea, wind = null, rand = Math.random, space = false }, { makePoints, makeRain, makeBolt }) {
  const parts = [];
  const frees = [];
  const buildLayer = (list, opts) => {
    if (!list?.length) return null;
    const built = makePoints(group, { ...packPoints(list, opts), gain: opts.gain, blink: opts.blink ?? false });
    parts.push(built.mesh);
    frees.push(built.geo);
    return built;
  };
  const glows = buildLayer(data.glows, { frame, at, gain: 2.4, rand });
  const beacons = buildLayer(data.blinkers, { frame, at, color: [1, 0.08, 0.04], size: 30, gain: 4, blink: true, rand });
  const clouds = buildLayer(data.clouds, { frame, at, color: [0.35, 0.45, 0.6], size: 900, gain: 0.18, rand });

  // the rain: drops in a box round the camera, falling on the wind
  const N = 1800;
  const BOX = 9; // units (about 480 m)
  const rp = new Float32Array(N * 6);
  const re = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    const p = [rand() * BOX, rand() * BOX, rand() * BOX];
    rp.set(p, i * 6);
    rp.set(p, i * 6 + 3);
    re[i * 2] = 0;
    re[i * 2 + 1] = 1;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(re, 1));
  const blow = wind ? Math.min(1, (wind.strength ?? 0) / 8) : 0.3;
  const fall = new THREE.Vector3(-Math.sin(wind?.dir ?? 0) * blow * 1.6, -3.2, -Math.cos(wind?.dir ?? 0) * blow * 1.6);
  const { material: rainM, uniforms: rainU } = makeRain({ fall, box: BOX });
  const rain = new THREE.LineSegments(rainGeo, rainM);
  rain.frustumCulled = false;
  rain.visible = !space;
  parts.push(rain);
  frees.push(rainGeo);
  // (the rain's in world space round the camera, not the group's frame)
  group.parent?.add(rain);

  // lightning: a strike every few seconds at one of the level's places
  const strikes = (data.strikes ?? []).map((p) => local(frame, at, p));
  const seaY = (sea ?? at[1]) - at[1];
  const { material: boltM, uniforms: boltU } = makeBolt();
  const bolt = new THREE.LineSegments(new THREE.BufferGeometry(), boltM);
  bolt.frustumCulled = false;
  bolt.visible = false;
  group.add(bolt);
  parts.push(bolt);
  frees.push(bolt.geometry);
  let next = 2 + rand() * 4;
  let age = Infinity;

  const w = {
    flash: 0, // 0…1, how much the strike lights the storm now
    strikeAt: null, // where it struck, in the group's frame (the flash's light comes from there)
    strike(i = Math.floor(rand() * strikes.length)) {
      const p = strikes[i];
      if (!p) return;
      const top = [p[0] + (rand() - 0.5) * 4, p[1] + 900 / METRES, p[2] + (rand() - 0.5) * 4];
      bolt.geometry.setAttribute('position', new THREE.BufferAttribute(boltOf(top, [p[0], seaY, p[2]], rand), 3));
      bolt.geometry.computeBoundingSphere();
      w.strikeAt = p;
      age = 0;
    },
    update(dt, t, camera) {
      next -= dt;
      if (next <= 0 && strikes.length) {
        w.strike();
        next = 4 + rand() * 9;
      }
      age += dt;
      // (a strike's light: a bright flicker or two in its first half second, then gone)
      const on = age < 0.5 ? (age < 0.08 || (age > 0.16 && age < 0.26) ? 1 : 0.35) * (1 - age / 0.5) : 0;
      w.flash = on;
      bolt.visible = on > 0.05;
      boltU.uOn.value = on;
      for (const p of [glows, beacons, clouds]) {
        if (!p) continue;
        p.uniforms.uTime.value = t;
      }
      if (clouds) clouds.uniforms.uFlash.value = on * 5;
      rainU.uTime.value = t;
      rainU.uFlash.value = on;
      if (camera?.position) rainU.uCam.value.copy(camera.position);
    },
    dispose() {
      // (a sprite's quad is three's, shared: what's ours to free is the geometry made here)
      for (const m of parts) {
        m.parent?.remove(m);
        m.material.dispose();
      }
      for (const g of frees) g.dispose();
    },
  };
  return w;
}
