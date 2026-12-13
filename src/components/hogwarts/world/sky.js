// The sky over the grounds: the Road’s dome (middleearth/road/sky.js), its
// colour a TSL function of the view’s direction set each frame from the
// day’s light (rules/clock.js through daylight.js), without the Ring and
// Mordor’s pall, with the moon. The gradient by the sun’s height, the low
// sun’s glow along the horizon, the sun’s disc and halo; the stars as the
// sky darkens; the moon, its disc lit to its phase with a halo in the haze;
// two layers of cloud drifting on the wind, their cover the weather’s (a
// grey lid over a wet day, broken cloud on a fair one) and lit from the
// sun’s side at dusk and silvered by the moon at night. After dark the
// dome is a deep blue, not black, and holds a sky of stars: a faint field,
// fewer bright ones in their own colours that twinkle, and the Milky Way
// across it, a soft band with dark lanes of dust and its own crowd of faint
// stars. Every number is a uniform, so the day changes the sky
// without a recompile. The enchanted ceiling (Lane D’s Great Hall) can draw
// the same function: `colourAt(dir)`.
//
//   createSky({ radius }) → { mesh, uniforms, colourAt(dirNode), set(light), zenith ([r, g, b]: the sky overhead as last set,
//     for what gives the sky back: the castle’s roofs), holdMoon([x, y, z] | null), update(camera, dt), dispose }

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, cross, dot, exp, float, floor, fwidth, length, max, mix, normalize, positionLocal, pow, sin, smoothstep, step, uniform, vec2, vec3 } from 'three/tsl';
import { noiseWith } from '../../../lib/three/noiseNodes';

// (a deep blue overhead at night, the moonless sky over the Highlands: it was nearly black, and every
// roof, tower and hill against it read as a black box cut out of nothing)
const NIGHT = new THREE.Color(0.011, 0.019, 0.05);
// (a deeper blue overhead: the day's sky stood washed out over the lawn, nearly the haze's own pale)
const DAY = new THREE.Color(0.15, 0.32, 0.72);
// The stars: a grid of cells round the dome, a star a point somewhere inside a cell (not the cell), in a
// share of them. The faint field in a fine grid; the bright stars in a coarse one, so each is a few pixels
// with a glow, where one point a cell of the fine grid was under a pixel and the whole sky came to a dozen.
const STARS = { grid: 520, rate: 0.006, size: 0.3 };
const BRIGHT = { grid: 150, rate: 0.0042, size: 0.11, glow: 0.42 };
// The Milky Way: the plane it lies in (its normal), tipped so the band rises out of the north-east over
// the moor and arcs high across the dome; how wide it is (the cosine off its plane where it has faded to
// a third), and how many more faint stars it holds than the rest of the sky.
const GALAXY = { normal: new THREE.Vector3(0.48, 0.42, -0.77).normalize(), width: 0.19, crowd: 3.2 };

export function createSky({ radius = 2500 } = {}) {
  const u = {
    sunDir: uniform(new THREE.Vector3(0, 0.3, 1)),
    sunCol: uniform(new THREE.Color(1, 0.95, 0.85)),
    moonDir: uniform(new THREE.Vector3(0, 0.5, -1).normalize()),
    moonPhase: uniform(1),
    horizon: uniform(new THREE.Color(0.75, 0.8, 0.85)),
    day: uniform(1),
    stars: uniform(0),
    cloud: uniform(0.35),
    drift: uniform(0),
    seed: uniform(new THREE.Vector3(3.1, 7.7, 1.3)),
    windDir: uniform(new THREE.Vector2(0.8, 0.6)),
    murk: uniform(0),
    time: uniform(0),
    galaxy: uniform(GALAXY.normal.clone()),
  };
  const { noise, hash13 } = noiseWith(u.seed, { octaves: 3 });

  // the sky without its clouds, stars or discs: the gradient and the low sun’s glow, for what only
  // tints (the lake’s water under its mirror, and all of it on low)
  const plain = (dir) => {
    const up = max(dir.y, 0);
    const zenith = mix(vec3(NIGHT.r, NIGHT.g, NIGHT.b), vec3(DAY.r, DAY.g, DAY.b), u.day);
    // (the zenith's blue down nearer the horizon: the haze's pale band was half the day's sky)
    const sky = mix(u.horizon, zenith, pow(up, 0.38)).toVar();
    // the halo round the sun, and a low sun’s glow along the horizon on its side
    const c = max(dot(dir, u.sunDir), 0);
    const low = smoothstep(0.5, 0.0, u.sunDir.y).mul(smoothstep(-0.3, 0.0, u.sunDir.y));
    const side = pow(max(dot(normalize(vec3(dir.x, 0, dir.z)), normalize(vec3(u.sunDir.x, 0, u.sunDir.z))), 0), 3);
    sky.addAssign(u.sunCol.mul(pow(c, 6).mul(low.mul(0.6).add(0.1))));
    sky.addAssign(u.sunCol.mul(side.mul(low).mul(smoothstep(0.35, 0.0, dir.y)).mul(0.35)));
    return { sky, c, low };
  };
  const plainAt = Fn(([d]) => {
    const { sky } = plain(normalize(d));
    return mix(sky, u.horizon, u.murk.mul(0.75));
  });
  const colourAt = Fn(([d]) => {
    const dir = normalize(d);
    const { sky, c, low } = plain(dir);
    // two layers of cloud, flattened onto a ceiling over the land, drifting with the wind
    const flat = dir.xz.div(max(dir.y, 0.05));
    const n1 = noise(vec3(flat.mul(0.8).add(u.windDir.mul(u.drift)), 0), u.seed);
    const n2 = noise(vec3(flat.mul(2.4).add(u.windDir.mul(u.drift.mul(1.6))).add(vec2(0, 3)), 1), u.seed);
    // (the weather’s cover moves the threshold: a wet day a lid, a fair one broken cloud)
    const thick = n1.mul(0.65).add(n2.mul(0.35));
    const cover = smoothstep(float(0.62).sub(u.cloud.mul(0.95)), float(0.86).sub(u.cloud.mul(0.7)), thick).mul(smoothstep(0.0, 0.2, dir.y));
    // lit from the sun’s side at a low sun, grey under, dark at night but for the moon: a cloud near it
    // silvered at its edge, every cloud a little lit by it, so a moonlit night’s cloud reads as cloud and
    // not as holes in the stars
    const litSide = pow(max(dot(dir, u.sunDir), 0), 2).mul(low);
    const base = mix(u.horizon.mul(0.55), u.sunCol.mul(0.85).add(0.12), u.day.mul(0.55)).mul(float(1).sub(u.murk.mul(0.35)));
    const night = float(1).sub(u.day);
    const moonUp = smoothstep(-0.02, 0.04, u.moonDir.y);
    const m = dot(dir, u.moonDir);
    const moonlight = u.moonPhase.mul(night).mul(moonUp);
    const silver = vec3(0.3, 0.34, 0.44).mul(pow(max(m, 0), 3).mul(0.75).add(0.14)).mul(moonlight);
    const lit = base.add(u.sunCol.mul(litSide.mul(0.9))).add(silver.mul(float(1).sub(thick.mul(0.35))));
    sky.assign(mix(sky, lit, cover.mul(0.82)));
    // the stars, where the sky is dark and no cloud covers them, fading into the haze at the horizon and
    // washed out round a bright moon
    const dark = smoothstep(0.12, 0.03, dot(sky, vec3(0.2126, 0.7152, 0.0722)));
    const washed = float(1).sub(pow(max(m, 0), 14).mul(moonlight).mul(0.85));
    const clear = u.stars.mul(dark).mul(smoothstep(0.02, 0.22, dir.y)).mul(cover.oneMinus()).mul(washed);
    // (the Milky Way's band: how near the plane, a soft glow broken by the noise into clouds of stars and
    // the dark lanes of dust down it)
    const off2 = dot(dir, u.galaxy).div(GALAXY.width);
    const band = exp(off2.mul(off2).negate()).toVar();
    const clumps = noise(dir.mul(5.5).add(vec3(11, 3, 7)), u.seed).mul(0.5).add(0.5);
    const lanes = smoothstep(0.1, 0.55, noise(dir.mul(13).add(vec3(2, 9, 4)), u.seed).abs());
    const glow = band.mul(clumps.mul(0.7).add(0.3)).mul(lanes.mul(0.75).add(0.25));
    sky.addAssign(vec3(0.5, 0.56, 0.78).mul(glow.mul(0.13)).mul(clear));
    // (a star: is there one in this cell, how bright, its point and its glow)
    const starOf = (grid, rate, size) => {
      const g = dir.mul(grid);
      const cell = floor(g);
      const h = hash13(cell, u.seed);
      const spot = vec3(hash13(cell.add(17.3), u.seed), hash13(cell.add(41.9), u.seed), hash13(cell.add(73.1), u.seed)).mul(0.5).add(0.25);
      const d = length(g.sub(cell).sub(spot));
      const has = step(float(1).sub(rate), h);
      const strength = h.sub(float(1).sub(rate)).div(rate).max(0);
      // (never under a pixel and a half across, dimmed by as much as it was spread: a point smaller than a
      // pixel falls between the pixels' centres, and most of the sky's stars were never drawn at all)
      const px = fwidth(g.x).add(fwidth(g.y)).add(fwidth(g.z)).mul(0.5);
      const r = max(float(size), px.mul(0.8));
      const spread = float(size).div(r);
      return { d, has, strength, cell, point: smoothstep(r, r.mul(0.15), d).mul(spread.mul(spread).max(0.25)) };
    };
    // the faint field, crowded in the band
    const faint = starOf(STARS.grid, band.mul(GALAXY.crowd - 1).add(1).mul(STARS.rate), STARS.size);
    sky.addAssign(vec3(faint.has.mul(faint.point).mul(faint.strength.mul(1.1).add(0.34)).mul(clear)));
    // the bright stars: their own colours, blue-white to a warm orange, a glow round each, and a twinkle
    const bright = starOf(BRIGHT.grid, float(BRIGHT.rate), BRIGHT.size);
    const tone = hash13(bright.cell.add(5.7), u.seed);
    const hue = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.82, 0.62), smoothstep(0.55, 1.0, tone)).mul(mix(1.0, 0.85, smoothstep(0.0, 0.3, tone)));
    const halo = pow(smoothstep(BRIGHT.glow, 0.0, bright.d), 3).mul(0.3);
    const twinkle = sin(u.time.mul(tone.mul(4).add(2.5)).add(tone.mul(61))).mul(0.22).add(0.86);
    const shine = bright.has.mul(bright.point.add(halo)).mul(bright.strength.mul(bright.strength).mul(3.4).add(0.8)).mul(twinkle);
    sky.addAssign(hue.mul(shine).mul(clear));
    // the sun’s disc, above the horizon only
    const disc = smoothstep(0.9994, 0.9997, c).mul(smoothstep(-0.03, 0.02, u.sunDir.y)).mul(cover.mul(0.85).oneMinus());
    sky.addAssign(u.sunCol.mul(disc.mul(6)));
    // the moon: a disc lit to its phase (the dark limb toward where the sun is), a halo in the haze
    const moonDisc = smoothstep(0.99955, 0.9997, m);
    const across = normalize(cross(u.moonDir, vec3(0, 1, 0)));
    const off = dir.sub(u.moonDir.mul(m));
    // (across the disc, −1 … 1: lit where it is past the terminator, the whole of it at the full)
    const sAcross = dot(off, across).div(0.0276);
    const edge = float(1).sub(u.moonPhase.mul(2));
    const lit2 = smoothstep(edge.sub(0.12), edge.add(0.12), sAcross);
    sky.addAssign(vec3(0.85, 0.88, 0.95).mul(moonDisc.mul(lit2.max(u.moonPhase.mul(0.15))).mul(moonUp).mul(night.mul(1.6).add(0.25)).mul(cover.mul(0.8).oneMinus())));
    sky.addAssign(vec3(0.5, 0.56, 0.7).mul(pow(max(m, 0), 60).mul(0.08).add(pow(max(m, 0), 600).mul(0.18)).mul(u.moonPhase).mul(night).mul(moonUp)));
    // (and the moon's light in the air: the sky round it a paler blue a long way out, as a moonlit sky is)
    sky.addAssign(vec3(0.05, 0.075, 0.13).mul(pow(max(m, 0), 5)).mul(moonlight).mul(cover.mul(0.5).oneMinus()));
    // a storm’s murk: the dome lost in the haze
    sky.assign(mix(sky, u.horizon, u.murk.mul(0.75)));
    // under the horizon: the haze, darker downward
    return mix(u.horizon.mul(0.7), sky, step(float(0), dir.y).max(smoothstep(-0.08, 0.0, dir.y)));
  });

  const material = new MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  material.colorNode = colourAt(positionLocal);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), material);
  mesh.name = 'hogwarts:sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;

  const dir = new THREE.Vector3();
  let held = null; // (the moon put somewhere by a scene that owns it for a while: the arrival’s, over the tower)
  const zenith = [DAY.r, DAY.g, DAY.b];
  return {
    mesh,
    zenith,
    uniforms: u,
    colourAt,
    plainAt,
    set(light) {
      const { az, el, colour: c } = light.sun;
      dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      u.sunDir.value.copy(dir);
      u.sunCol.value.setRGB(c[0], c[1], c[2]);
      const mo = light.moon;
      if (held) u.moonDir.value.set(...held).normalize();
      else u.moonDir.value.set(Math.sin(mo.az ?? 0) * Math.cos(mo.el), Math.sin(mo.el), Math.cos(mo.az ?? 0) * Math.cos(mo.el));
      u.moonPhase.value = mo.phase;
      u.horizon.value.setRGB(...light.fog.colour);
      u.day.value = Math.min(1, Math.max(0, (el + 0.15) / 0.45));
      zenith[0] = NIGHT.r + (DAY.r - NIGHT.r) * u.day.value;
      zenith[1] = NIGHT.g + (DAY.g - NIGHT.g) * u.day.value;
      zenith[2] = NIGHT.b + (DAY.b - NIGHT.b) * u.day.value;
      u.stars.value = light.stars;
      u.cloud.value = light.cloud ?? 0.35;
      u.murk.value = light.murk ?? 0;
    },
    // The moon held where a scene wants it ([x, y, z]; null gives it back to the day’s clock). The
    // arrival wrote the uniform itself each frame while the day’s light wrote the clock’s moon over it
    // ten times a second, and the moon, its halo and its path on the water jumped across the sky
    // between the two all the way over the lake.
    holdMoon(at) {
      held = at ? [...at] : null;
      if (held) u.moonDir.value.set(...held).normalize();
    },
    wind(angle) {
      u.windDir.value.set(Math.cos(angle), Math.sin(angle));
    },
    update(camera, dt = 0) {
      mesh.position.copy(camera.position);
      u.drift.value += dt * 0.006;
      u.time.value = (u.time.value + dt) % 3600;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
