// The air of one world as TSL nodes, for the new planet engine on three's
// node renderer (WebGPU, or its WebGL 2 backend): ./sky.js's march, line for
// line, so the GPU and the CPU twin agree (held by ./nodes-check.mjs in
// Chromium). The two static tables are ./sky.js's own, uploaded as half
// floats (float32 is not filterable on every WebGPU device). The sky's light
// is ./skylight.js's nine numbers, rebuilt a share of their rays a frame.
// Pure at module scope: three comes in as an argument (the engine's
// loadThree), so nothing here downloads the node renderer by itself.
//
// Inside the air a pixel reads Hillaire's two per-frame tables (./t2Luts.js):
// the sky-view table for the sky, the aerial volume for the haze, with what
// the air lets through summed from the extinction alone (no texture read). From above the
// air (and with useT2 off) the same march runs per pixel.
//
//   createAirNodes({ THREE, tsl }, air, { level, useT2 = true }) → {
//     update({ up, altKm, sun, suns, sun2, sun2Colour, sun2Weight }): once a frame, before the world
//       draws. `up` the eye's direction from the world's centre, `altKm` its height over the datum from
//       float64 (camera-relative: a float holds a world's radius only to half a metre), `sun` toward the
//       sun; vectors in the world frame, unit. A binary: `suns` ([first, second], each a vector or
//       { dir, colour, kelvin, weight }) or `sun2` with `sun2Colour` / `sun2Weight`: the second's light
//       per unit of the first's (by default Tatoo II beside Tatoo I, TATOO below),
//     applyAir(colour, ray, km): a node, `colour` (scene light, before the film) seen `km` away along
//       `ray` (world, unit) as the air leaves it,
//     sky(ray): a node, the sky's light along `ray` (the suns' discs not in it),
//     skyLight(normal): a node, the sky's light on a face (blue in the shade, never black),
//     transmittanceNode(altKm, mu): a node, what the air lets through of a star seen at cos `mu` from
//       the zenith at `altKm` (ground to orbit; ./sky.js's starExtinction is its CPU twin),
//     sunColour, sun2Colour: uniform nodes, each sun's colour at the eye per unit of the first's light
//       at the top of the air (the second black when there is none),
//     tables (null with useT2 off), uniforms, dispose() }
//   AIR_LEVELS: the steps each level marches (the same air: fewer steps, never another sky)
//   TATOO: the binary's two temperatures and the second's share of the first's light

import { starColour } from '../../lib/light/realStar.js';
import { multiScatterLUT, sunTransmittance, transmittanceLUT } from './sky.js';
import { skyLightJob } from './skylight.js';
import { createT2Tables } from './t2Luts.js';

export const AIR_LEVELS = Object.freeze({
  ultra: Object.freeze({ steps: 32, skySteps: 32, skyLightRays: 64 }),
  high: Object.freeze({ steps: 28, skySteps: 28, skyLightRays: 48 }),
  mid: Object.freeze({ steps: 24, skySteps: 24, skyLightRays: 40 }),
  low: Object.freeze({ steps: 20, skySteps: 20, skyLightRays: 32 }),
});

const SUN_RADIUS = 0.004675;
// Gauss–Legendre's 8 points and weights on [0, 1]
const GAUSS = [[0.01986, 0.05061], [0.10167, 0.11119], [0.23723, 0.15685], [0.40828, 0.18134], [0.59172, 0.18134], [0.76277, 0.15685], [0.89833, 0.11119], [0.98014, 0.05061]];
// Tatoo I and II: 5,860 K and 3,850 K; the second gives 44 % of the pair's light to the first's 56 %
export const TATOO = Object.freeze({ I: Object.freeze({ kelvin: 5860 }), II: Object.freeze({ kelvin: 3850, weight: 44 / 56 }) });

// the second sun as { dir, tint: its light per unit of the first's, rgb } or null
export function secondSun({ suns, sun2, sun2Colour, sun2Weight } = {}) {
  const e = suns?.[1] ?? sun2;
  if (!e) return null;
  const dir = e.isVector3 ? e : e.dir;
  const weight = sun2Weight ?? e.weight ?? TATOO.II.weight;
  const colour = sun2Colour ?? e.colour;
  const rgb = colour ? (colour.isColor ? colour.toArray() : [...colour]) : starColour(e.kelvin ?? TATOO.II.kelvin, { white: TATOO.I.kelvin });
  return { dir, tint: rgb.map((v) => v * weight) };
}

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

export function createAirNodes({ THREE, tsl }, air, { level = 'ultra', useT2 = true } = {}) {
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
    sun2: uniform(new THREE.Vector3(0, 1, 0)),
    sun2Tint: uniform(new THREE.Vector3(0, 0, 0)),
    on2: uniform(0),
    sun2Colour: uniform(new THREE.Color(0, 0, 0)),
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

  // where a ray from inside the air ends: the ground, or the top
  const exitKm = (alt, mu) => {
    const r = float(b).add(alt);
    const dg = alt.negate().mul(alt.add(2 * b)).add(r.mul(mu).mul(r).mul(mu));
    const ground = mu.lessThan(0).and(dg.greaterThanEqual(0));
    // the near root as c / far root: no two near-equal numbers taken apart
    const toGround = alt.mul(alt.add(2 * b)).div(max(1e-9, r.negate().mul(mu).add(sqrt(max(0, dg)))));
    return { D: select(ground, toGround, toTop(r, mu)), ground };
  };
  // the march over D km from height alt along cos mu (inside an Fn): each sun's { us: its cosine to the
  // zenith, nu: to the ray, tint (none: 1), on (none: always) }
  const segment = ({ alt, mu, D, suns, steps }) => {
    const r = float(b).add(alt);
    const phases = suns.map((s) => [phaseR(s.nu), phaseM(s.nu)]);
    const glow = vec3(0).toVar(), through = vec3(1).toVar();
    Loop(steps, ({ i }) => {
      const s0 = float(i).div(steps), s1 = float(i).add(1).div(steps);
      const t0 = s0.mul(s0).mul(D), t1 = s1.mul(s1).mul(D), dt = t1.sub(t0), t = t0.add(dt.mul(0.5));
      // rq² − b² without the loss: alt (2b + alt) + 2 r mu t + t²
      const lift = alt.mul(alt.add(2 * b)).add(r.mul(mu).mul(t).mul(2)).add(t.mul(t));
      const rq = sqrt(lift.add(b * b)), h = max(0, lift.div(rq.add(b)));
      const ray = rayleigh.mul(exp(h.div(-air.rayleighKm)));
      const m = exp(h.div(-air.mieKm));
      const mieS = mie.mul(m);
      const ext = ray.add(mieS).add(mieAbsorb.mul(m)).add(ozone.mul(max(0, float(1).sub(h.sub(25).abs().div(15)))));
      const S = vec3(0).toVar();
      suns.forEach((s, k) => {
        const add = () => {
          const muS = r.mul(s.us).add(t.mul(s.nu)).div(rq);
          const one = ray.mul(phases[k][0]).add(mieS.mul(phases[k][1])).mul(sunT(rq, muS)).add(ray.add(mieS).mul(multi(rq, muS)));
          S.addAssign(s.tint ? one.mul(s.tint) : one);
        };
        if (s.on) If(s.on.greaterThan(0.5), add);
        else add();
      });
      const keep = exp(ext.mul(dt).negate());
      const share = float(1).sub(keep).div(max(ext, vec3(1e-12)));
      glow.addAssign(through.mul(S).mul(share));
      through.mulAssign(keep);
    });
    return { glow, through };
  };
  const eyeSuns = (up, dir) => [
    { us: dot(up, u.sun), nu: dot(dir, u.sun) },
    { us: dot(up, u.sun2), nu: dot(dir, u.sun2), tint: u.sun2Tint, on: u.on2 },
  ];

  const tables = useT2
    ? createT2Tables({ THREE, tsl }, {
      b, top, alt: u.alt, up: u.up, segment, exitKm,
      suns: [
        { dir: u.sun, us: dot(u.up, u.sun), tint: vec3(1) },
        { dir: u.sun2, us: dot(u.up, u.sun2), tint: u.sun2Tint, on: u.on2 },
      ],
    }, { steps: L.skySteps, aerialSteps: L.steps })
    : null;

  // what the air lets through from the eye (alt, mu) over km: the extinction summed with no texture
  // read, 8 points each side of the ray's closest approach to the ground, packed toward it (within
  // 0.014 of 3,000 steps; a ratio of the transmittance table was off by 0.05 along the horizon)
  const throughKm = (alt, mu, km) => {
    const r = float(b).add(alt), D = max(0, min(km, exitKm(alt, mu).D));
    const low = clamp(r.mul(mu).negate(), 0, D), far = D.sub(low);
    let tau = vec3(0);
    for (const [x, w] of GAUSS) {
      for (const [t, length] of [[low.mul(1 - x * x), low], [low.add(far.mul(x * x)), far]]) {
        const lift = alt.mul(alt.add(2 * b)).add(r.mul(mu).mul(t).mul(2)).add(t.mul(t));
        const h = max(0, lift.div(sqrt(max(0, lift.add(b * b))).add(b)));
        const m = exp(h.div(-air.mieKm));
        const ext = rayleigh.mul(exp(h.div(-air.rayleighKm))).add(mie.add(mieAbsorb).mul(m)).add(ozone.mul(max(0, float(1).sub(h.sub(25).abs().div(15)))));
        tau = tau.add(ext.mul(length.mul(2 * x * w)));
      }
    }
    return exp(tau.negate());
  };

  // what the air leaves of `colour` seen `maxKm` along `dir` from the eye (up, alt): colour · through + glow,
  // marched per pixel (from space: it enters the air, or misses it)
  const marched = (colour, dir, maxKm, steps) => {
    const up = vec3(u.up).toVar(), alt = float(u.alt).toVar(), reach = float(maxKm).toVar();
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
    const out = vec3(colour).toVar();
    If(reach.greaterThan(0), () => {
      const mu = dot(up, dir);
      const { glow, through } = segment({ alt, mu, D: min(reach, exitKm(alt, mu).D), suns: eyeSuns(up, dir), steps });
      out.assign(out.mul(through).add(glow));
    });
    return out;
  };
  const air_ = (steps, read) => Fn(([colour, dir, maxKm]) => {
    if (!tables) return marched(colour, dir, maxKm, steps);
    const out = vec3(0).toVar();
    If(u.alt.greaterThan(top - b), () => {
      out.assign(marched(colour, dir, maxKm, steps));
    }).Else(() => {
      out.assign(read(vec3(colour), dir, float(maxKm)));
    });
    return out;
  });
  const ground = air_(L.steps, (colour, dir, km) => colour.mul(throughKm(u.alt, dot(u.up, dir), km)).add(tables.aerial(dir, km)));
  const dome = air_(L.skySteps, (colour, dir) => tables.skyView(dir));

  const applyAir = (colour, ray, km) => ground(colour, ray, km);
  const sky = (ray) => dome(vec3(0), ray, float(1e9));

  // a star's light through the air (./sky.js's starExtinction, as nodes)
  const transmittanceNode = (altKm, mu) => {
    const r = float(b).add(max(0, altKm)), m = clamp(mu, -1, 1);
    const tangent = r.mul(sqrt(max(0, float(1).sub(m.mul(m)))));
    const half = transmittance(tangent, float(0)), chord = half.mul(half);
    const below = clamp(chord.div(max(transmittance(r, m.negate()), vec3(1e-7))), 0, 1);
    const inside = select(m.greaterThanEqual(0), transmittance(r, m), below);
    const above = select(m.greaterThanEqual(0).or(tangent.greaterThanEqual(top)), vec3(1), chord);
    const rr = max(r, b), sinH = float(b).div(rr), cosH = sqrt(max(0, rr.sub(b).mul(rr.add(b)))).div(rr).negate();
    const seen = smoothstep(sinH.mul(-SUN_RADIUS), sinH.mul(SUN_RADIUS), m.sub(cosH));
    return select(r.greaterThan(top), above, inside).mul(seen);
  };
  const skyLight = (n) => {
    const x = n.x, y = n.y, z = n.z, e = u.sh.element.bind(u.sh);
    return max(vec3(0),
      e(0).mul(0.282095)
        .add(e(1).mul(y.mul(0.488603))).add(e(2).mul(z.mul(0.488603))).add(e(3).mul(x.mul(0.488603)))
        .add(e(4).mul(x.mul(y).mul(1.092548))).add(e(5).mul(y.mul(z).mul(1.092548))).add(e(6).mul(z.mul(z).mul(3).sub(1).mul(0.315392)))
        .add(e(7).mul(x.mul(z).mul(1.092548))).add(e(8).mul(x.mul(x).sub(y.mul(y)).mul(0.546274))));
  };

  // the sky's light: made again when the eye or a sun has moved enough to show, a share of its rays a frame
  // (a second sun's is its own nine numbers, times its tint, added: light is linear in each sun)
  let job = null, made = null, sh = null, drawn = null;
  const turned = (a, m) => (a && m ? a.dot(m) < 0.99996 : a !== m);
  const moved = (a, m) => !m || Math.abs(a.alt - m.alt) > Math.max(0.02, 0.03 * m.alt) || turned(a.up, m.up) || turned(a.sun, m.sun) || turned(a.sun2, m.sun2) || a.tint.some((v, k) => v !== m.tint[k]);
  function update(state) {
    const { up, altKm, sun, suns } = state;
    const first = sun ?? (suns?.[0]?.isVector3 ? suns[0] : suns?.[0]?.dir);
    const second = secondSun(state);
    u.up.value.copy(up).normalize();
    u.sun.value.copy(first).normalize();
    u.on2.value = second ? 1 : 0;
    u.sun2Tint.value.fromArray(second ? second.tint : [0, 0, 0]);
    if (second) u.sun2.value.copy(second.dir).normalize();
    u.alt.value = Math.max(0, altKm);
    const r = b + Math.min(u.alt.value, top - b - 0.001);
    const muS = u.sun.value.dot(u.up.value), muS2 = second ? u.sun2.value.dot(u.up.value) : 0;
    u.sunColour.value.setRGB(...sunTransmittance(air, lut, r, muS), THREE.LinearSRGBColorSpace);
    const at2 = second ? sunTransmittance(air, lut, r, muS2).map((v, k) => v * second.tint[k]) : [0, 0, 0];
    u.sun2Colour.value.setRGB(...at2, THREE.LinearSRGBColorSpace);
    // the tables hold nothing of a sun's azimuth: drawn again when the eye's height or a sun's has moved
    if (tables && (!drawn || Math.abs(u.alt.value - drawn.alt) > Math.max(0.002, 0.01 * drawn.alt) || Math.abs(muS - drawn.muS) > 2e-4 || Math.abs(muS2 - drawn.muS2) > 2e-4 || u.on2.value !== drawn.on2)) {
      drawn = { alt: u.alt.value, muS, muS2, on2: u.on2.value };
      tables.invalidate();
    }
    const now = { alt: u.alt.value, up: u.up.value.clone(), sun: u.sun.value.clone(), sun2: second ? u.sun2.value.clone() : null, tint: second ? second.tint : [0, 0, 0] };
    if (!job && moved(now, made)) {
      const eye = now.up.toArray().map((v) => v * r);
      const jobs = [skyLightJob(air, { eye, sun: now.sun.toArray(), lut, ms })];
      if (second) jobs.push(skyLightJob(air, { eye, sun: now.sun2.toArray(), lut, ms }));
      job = { jobs, at: now };
      if (!sh) for (const j of jobs) j.step(); // the first light is made at once: nothing is lit by nothing
    }
    if (job && job.jobs.map((j) => j.step(L.skyLightRays)).every(Boolean)) {
      const [one, two] = job.jobs;
      sh = Array.from(one.sh, (v, i) => v + (two ? two.sh[i] * job.at.tint[i % 3] : 0));
      made = job.at;
      job = null;
      for (let j = 0; j < 9; j++) u.sh.array[j].set(sh[j * 3], sh[j * 3 + 1], sh[j * 3 + 2]);
    }
  }

  const dispose = () => { tTex.dispose(); mTex.dispose(); tables?.dispose(); };
  return { update, applyAir, sky, skyLight, transmittanceNode, sunColour: u.sunColour, sun2Colour: u.sun2Colour, tables, uniforms: u, dispose, level: L };
}
