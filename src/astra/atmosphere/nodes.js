// The air of one world as TSL nodes, for the new planet engine on three's
// node renderer (WebGPU, or its WebGL 2 backend): ./sky.js's march, line for
// line, so the GPU and the CPU twin agree (held by ./nodes-check.mjs in
// Chromium). The two static tables are ./sky.js's own, uploaded as half
// floats (float32 is not filterable on every WebGPU device). The sky's light
// is ./skylight.js's nine numbers, rebuilt a share of their rays a frame.
// Pure at module scope: three comes in as an argument (the engine's
// loadThree), so nothing here downloads the node renderer by itself.
//
// T1 marches per pixel (correct first); the sky-view and aerial tables that
// make it cheap are T2 (#3001, 7777827579).
//
//   createAirNodes({ THREE, tsl }, air, { level }) → {
//     update({ up, altKm, sun }): once a frame, before the world draws. `up` the eye's direction from the
//       world's centre, `altKm` its height over the datum from float64 (camera-relative: a float holds a
//       world's radius only to half a metre), `sun` toward the sun; vectors in the world frame, unit,
//     applyAir(colour, ray, km): a node, `colour` (scene light, before the film) seen `km` away along
//       `ray` (world, unit) as the air leaves it,
//     sky(ray): a node, the sky's light along `ray` (the sun's disc not in it),
//     skyLight(normal): a node, the sky's light on a face (blue in the shade, never black),
//     sunColour: a uniform node, the sun's colour at the eye per unit of its light at the top of the air,
//     uniforms, dispose() }
//   AIR_LEVELS: the steps each level marches (the same air: fewer steps, never another sky)

import { multiScatterLUT, sunTransmittance, transmittanceLUT } from './sky.js';
import { skyLightJob } from './skylight.js';

export const AIR_LEVELS = Object.freeze({
  ultra: Object.freeze({ steps: 32, skySteps: 32, skyLightRays: 64 }),
  high: Object.freeze({ steps: 28, skySteps: 28, skyLightRays: 48 }),
  mid: Object.freeze({ steps: 24, skySteps: 24, skyLightRays: 40 }),
  low: Object.freeze({ steps: 20, skySteps: 20, skyLightRays: 32 }),
});

const SUN_RADIUS = 0.004675;

function halfTable(THREE, w, h, rgb) {
  const data = new Uint16Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = THREE.DataUtils.toHalfFloat(rgb[i * 3]);
    data[i * 4 + 1] = THREE.DataUtils.toHalfFloat(rgb[i * 3 + 1]);
    data[i * 4 + 2] = THREE.DataUtils.toHalfFloat(rgb[i * 3 + 2]);
    data[i * 4 + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

export function createAirNodes({ THREE, tsl }, air, { level = 'ultra' } = {}) {
  const L = AIR_LEVELS[level] ?? AIR_LEVELS.ultra;
  const { Fn, float, vec2, vec3, uniform, uniformArray, texture, exp, sqrt, max, min, dot, normalize, smoothstep, clamp, select, Loop, If } = tsl;
  const lut = transmittanceLUT(air), ms = multiScatterLUT(air, lut);
  const tTex = halfTable(THREE, lut.w, lut.h, lut.data), mTex = halfTable(THREE, ms.n, ms.n, ms.data);
  const b = air.bottom, top = air.top, H = Math.sqrt((top - b) * (top + b));
  const u = {
    up: uniform(new THREE.Vector3(0, 1, 0)),
    alt: uniform(0.002),
    sun: uniform(new THREE.Vector3(0, 1, 0)),
    sunColour: uniform(new THREE.Color(1, 1, 1)),
    sh: uniformArray(Array.from({ length: 9 }, () => new THREE.Vector3()), 'vec3'),
  };
  const rayleigh = vec3(...air.rayleigh), mie = vec3(...air.mie), mieAbsorb = vec3(...air.mieAbsorb), ozone = vec3(...air.ozone);
  const g = air.g;

  const phaseR = (nu) => float(3 / (16 * Math.PI)).mul(nu.mul(nu).add(1));
  const phaseM = (nu) => {
    const q = float(1 + g * g).sub(nu.mul(2 * g));
    return air.phase === 'hg'
      ? float((1 - g * g) / (4 * Math.PI)).div(q.mul(q.sqrt()))
      : float(((3 / (8 * Math.PI)) * (1 - g * g)) / (2 + g * g)).mul(nu.mul(nu).add(1)).div(q.mul(q.sqrt()));
  };
  // (R − r)(R + r) + (r mu)²: r² − R² kept in its digits near the ground
  const disc = (r, mu, R) => float(R).sub(r).mul(float(R).add(r)).add(r.mul(mu).mul(r).mul(mu));
  const toTop = (r, mu) => max(0, r.negate().mul(mu).add(sqrt(max(0, disc(r, mu, top)))));
  const transmittance = (r0, mu) => {
    const r = clamp(r0, b, top);
    const rho = sqrt(max(0, r.sub(b).mul(r.add(b))));
    const d = toTop(r, mu), dMin = float(top).sub(r), dMax = rho.add(H);
    return texture(tTex, vec2(d.sub(dMin).div(dMax.sub(dMin)), rho.div(H))).rgb;
  };
  const sunT = (r0, muS) => {
    const r = max(r0, b);
    const sinH = float(b).div(r), cosH = sqrt(max(0, r.sub(b).mul(r.add(b)))).div(r).negate();
    const seen = smoothstep(sinH.mul(-SUN_RADIUS), sinH.mul(SUN_RADIUS), muS.sub(cosH));
    return transmittance(r, muS).mul(seen);
  };
  const multi = (r, muS) => texture(mTex, vec2(clamp(muS.mul(0.5).add(0.5), 0, 1), clamp(r.sub(b).div(top - b), 0, 1))).rgb;

  // what the air leaves of `colour` seen `maxKm` along `dir` from the eye (up, alt): colour · through + glow
  const air_ = (steps) => Fn(([colour, dir, maxKm]) => {
    const up = vec3(u.up).toVar(), alt = float(u.alt).toVar(), reach = float(maxKm).toVar();
    // from space: enter the air, or miss it
    If(alt.greaterThan(top - b), () => {
      const r = float(b).add(alt), mu = dot(up, dir);
      const q = r.mul(r).mul(mu.mul(mu).sub(1)).add(top * top);
      If(q.lessThanEqual(0).or(mu.greaterThan(0)), () => {
        reach.assign(-1);
      }).Else(() => {
        const t = r.negate().mul(mu).sub(sqrt(q));
        up.assign(normalize(up.mul(r).add(dir.mul(t))));
        reach.subAssign(t);
        alt.assign(top - b);
      });
    });
    const glow = vec3(0).toVar(), through = vec3(1).toVar();
    If(reach.greaterThan(0), () => {
      const r = float(b).add(alt), mu = dot(up, dir);
      const dg = alt.negate().mul(alt.add(2 * b)).add(r.mul(mu).mul(r).mul(mu));
      const ground = mu.lessThan(0).and(dg.greaterThanEqual(0));
      // the near root as c / far root: no two near-equal numbers taken apart
      const toGround = alt.mul(alt.add(2 * b)).div(max(1e-9, r.negate().mul(mu).add(sqrt(max(0, dg)))));
      const D = min(reach, select(ground, toGround, toTop(r, mu)));
      const nu = dot(dir, u.sun), pr = phaseR(nu), pm = phaseM(nu), us = dot(up, u.sun);
      Loop(steps, ({ i }) => {
        const s0 = float(i).div(steps), s1 = float(i).add(1).div(steps);
        const t0 = s0.mul(s0).mul(D), t1 = s1.mul(s1).mul(D), dt = t1.sub(t0), t = t0.add(dt.mul(0.5));
        // rq² − b² without the loss: alt (2b + alt) + 2 r mu t + t²
        const lift = alt.mul(alt.add(2 * b)).add(r.mul(mu).mul(t).mul(2)).add(t.mul(t));
        const rq = sqrt(lift.add(b * b)), h = max(0, lift.div(rq.add(b)));
        const muS = r.mul(us).add(t.mul(nu)).div(rq);
        const ray = rayleigh.mul(exp(h.div(-air.rayleighKm)));
        const m = exp(h.div(-air.mieKm));
        const mieS = mie.mul(m);
        const ext = ray.add(mieS).add(mieAbsorb.mul(m)).add(ozone.mul(max(0, float(1).sub(h.sub(25).abs().div(15)))));
        const S = ray.mul(pr).add(mieS.mul(pm)).mul(sunT(rq, muS)).add(ray.add(mieS).mul(multi(rq, muS)));
        const keep = exp(ext.mul(dt).negate());
        const share = float(1).sub(keep).div(max(ext, vec3(1e-12)));
        glow.addAssign(through.mul(S).mul(share));
        through.mulAssign(keep);
      });
    });
    return vec3(colour).mul(through).add(glow);
  });
  const ground = air_(L.steps), dome = air_(L.skySteps);

  const applyAir = (colour, ray, km) => ground(colour, ray, km);
  const sky = (ray) => dome(vec3(0), ray, float(1e9));
  const skyLight = (n) => {
    const x = n.x, y = n.y, z = n.z, e = u.sh.element.bind(u.sh);
    return max(vec3(0),
      e(0).mul(0.282095)
        .add(e(1).mul(y.mul(0.488603))).add(e(2).mul(z.mul(0.488603))).add(e(3).mul(x.mul(0.488603)))
        .add(e(4).mul(x.mul(y).mul(1.092548))).add(e(5).mul(y.mul(z).mul(1.092548))).add(e(6).mul(z.mul(z).mul(3).sub(1).mul(0.315392)))
        .add(e(7).mul(x.mul(z).mul(1.092548))).add(e(8).mul(x.mul(x).sub(y.mul(y)).mul(0.546274))));
  };

  // the sky's light: made again when the eye or the sun has moved enough to show, a share of its rays a frame
  let job = null, made = null, sh = null;
  const moved = (a, m) => !m || Math.abs(a.alt - m.alt) > Math.max(0.02, 0.03 * m.alt) || a.up.dot(m.up) < 0.99996 || a.sun.dot(m.sun) < 0.99996;
  function update({ up, altKm, sun }) {
    u.up.value.copy(up).normalize();
    u.sun.value.copy(sun).normalize();
    u.alt.value = Math.max(0, altKm);
    const r = b + Math.min(u.alt.value, top - b - 0.001);
    const muS = u.sun.value.dot(u.up.value);
    u.sunColour.value.setRGB(...sunTransmittance(air, lut, r, muS), THREE.LinearSRGBColorSpace);
    const now = { alt: u.alt.value, up: u.up.value.clone(), sun: u.sun.value.clone() };
    if (!job && moved(now, made)) {
      job = skyLightJob(air, { eye: now.up.toArray().map((v) => v * r), sun: now.sun.toArray(), lut, ms });
      job.at = now;
      if (!sh) job.step(); // the first light is made at once: nothing is lit by nothing
    }
    if (job && job.step(L.skyLightRays)) {
      sh = job.sh;
      made = job.at;
      job = null;
      for (let j = 0; j < 9; j++) u.sh.array[j].set(sh[j * 3], sh[j * 3 + 1], sh[j * 3 + 2]);
    }
  }

  const dispose = () => { tTex.dispose(); mTex.dispose(); };
  return { update, applyAir, sky, skyLight, sunColour: u.sunColour, uniforms: u, dispose, level: L };
}
