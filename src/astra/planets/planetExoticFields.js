// Pure-TSL procedural surface fields for gas/ice giants, volcanic/lava worlds,
// ecumenopolis megacities, and ocean storm worlds (split from planetArchetypeFields.js
// so every module stays well under the 600-line ceiling).

import {
  If, abs, atan, clamp, cos, cross, dot, exp, float, floor, length, max, min,
  mix, normalize, select, sign, sin, smoothstep, step, vec2, vec3,
} from 'three/tsl';
import { cragRelief, limitSlope, planetVortex, revSmooth, smoothstepDeriv, spinYNode } from './planetNoiseNode.js';

const fmod = (a, b) => {
  const bv = float(b);
  return a.sub(bv.mul(floor(a.div(bv))));
};

function gasBandColor(pal, tRaw) {
  const v = clamp(tRaw, 0.0, 0.999).mul(4.0).toVar();
  const f = smoothstep(0.12, 0.88, v.fract());
  const at = (i) => select(v.lessThan(1.0), pal[i], select(v.lessThan(2.0), pal[i + 1], select(v.lessThan(3.0), pal[i + 2], pal[i + 3])));
  return mix(at(0), at(1), f);
}

/** 3. Gas & Ice Giant (Cassini gal_92a bar: turbulent zonal jets, K-H eddies, polar vortex). */
export function evalGasGiant(P, s, g) {
  const { n, pal, p, octs, uTime } = g;
  const lat = P.y.toVar();
  const absLat = abs(lat).toVar();
  const turb = clamp(p.bandTurbulence, 0.08, 1.5);
  const bands = clamp(p.continentScale, 4.0, 16.0);

  // Asymmetric multi-harmonic zonal jet profile; shear peaks strictly along band boundaries
  const y0 = lat.mul(bands).toVar();
  const jetVel = sin(y0).mul(0.55)
    .add(sin(y0.mul(2.17).add(0.8)).mul(0.28))
    .add(sin(y0.mul(4.31).add(2.1)).mul(0.14))
    .toVar();
  const shear = abs(cos(y0).mul(0.55).add(cos(y0.mul(2.17).add(0.8)).mul(0.6)).add(cos(y0.mul(4.31).add(2.1)).mul(0.6))).toVar();
  const shearMask = smoothstep(0.15, 0.95, shear).mul(smoothstep(0.88, 0.58, absLat)).toVar();

  const q = spinYNode(P, uTime.mul(0.0028).mul(float(0.5).add(jetVel.mul(0.75)))).toVar();

  // Seeded anticyclonic oval storms with subtle Rodrigues vortex wake
  const stormCore = float(0.0).toVar();
  const stormRim = float(0.0).toVar();
  const stormSpecs = [
    { lat: -0.34, lon: 0.7, rx: 0.14, ry: 0.068, tw: 3.8, w: 1.0 },
    { lat: 0.28, lon: 2.35, rx: 0.075, ry: 0.038, tw: -2.8, w: 0.7 },
    { lat: -0.18, lon: -1.4, rx: 0.055, ry: 0.028, tw: 2.4, w: 0.55 },
  ];
  If(p.stormIntensity.greaterThan(0.05), () => {
    for (let i = 0; i < stormSpecs.length; i++) {
      const st = stormSpecs[i];
      const sc = normalize(vec3(Math.cos(st.lat) * Math.cos(st.lon), Math.sin(st.lat), Math.cos(st.lat) * Math.sin(st.lon)));
      const east = normalize(cross(vec3(0.0, 1.0, 0.0), sc));
      const north = cross(sc, east);
      const dv = q.sub(sc);
      const scale = float(0.65).add(p.stormIntensity.mul(0.55));
      const de = dot(dv, east).div(float(st.rx).mul(scale));
      const dn = dot(dv, north).div(float(st.ry).mul(scale));
      const oval = exp(de.mul(de).add(dn.mul(dn)).negate()).toVar();
      q.assign(planetVortex(q, sc, float(st.ry * 0.45), float(st.tw * st.w).mul(p.stormIntensity)));
      stormCore.assign(max(stormCore, smoothstep(0.45, 0.92, oval).mul(st.w)));
      stormRim.assign(max(stormRim, smoothstep(0.12, 0.42, oval).mul(smoothstep(0.42, 0.78, oval).oneMinus()).mul(st.w)));
    }
  });

  // Strongly horizontally-stretched 3D FBM filaments (Cassini micro-streaks, zero blobby squiggles)
  const o = octs(5.0).toVar();
  const sMacro = q.mul(vec3(1.6, 16.0, 1.6)).toVar();
  const wA = vec3(n.noise(sMacro.add(3.1)), n.noise(sMacro.add(7.9)), n.noise(sMacro.mul(1.25).add(1.7))).toVar();
  const eddy = n.fbm(q.mul(vec3(2.8, 28.0, 2.8)).add(wA.mul(0.85)), min(o, 5.0)).toVar();
  const festoon = n.fbm(q.mul(vec3(7.5, 62.0, 7.5)).add(wA.mul(1.6)).add(vec3(eddy.mul(1.2), 0.0, eddy.mul(0.8))), min(o, 5.0)).toVar();
  const streak = n.fbmd(q.mul(vec3(14.0, 118.0, 14.0)).add(wA.mul(2.1)), max(o.sub(1.0), 1.0), 0.5).toVar();
  const mottle = n.noise(q.mul(vec3(36.0, 44.0, 36.0)).add(wA.mul(2.5)));

  // Perturb latitude gently along shear zones so bands stay crisp & taut like Saturn
  const latShift = eddy.mul(0.055).add(festoon.mul(0.022)).mul(turb).mul(float(0.28).add(shearMask.mul(0.95)));
  const yWarp = lat.add(latShift).toVar();
  const tBand = float(0.5)
    .add(sin(yWarp.mul(bands).add(0.4)).mul(0.24))
    .add(sin(yWarp.mul(bands.mul(2.13)).add(1.9)).mul(0.15))
    .add(sin(yWarp.mul(bands.mul(4.71)).add(0.6)).mul(0.08))
    .add(eddy.mul(0.085).mul(turb))
    .add(festoon.mul(0.045).mul(turb));

  const alb = gasBandColor(pal, tBand).toVar();
  alb.assign(mix(alb, pal[7], smoothstep(0.15, 0.72, festoon).mul(shearMask).mul(0.35)));
  alb.assign(mix(alb, pal[3], smoothstep(0.25, 0.78, eddy.negate()).mul(shearMask).mul(0.24)));
  alb.mulAssign(float(1.0).add(streak.x.mul(0.16)).add(mottle.mul(0.045).mul(shearMask)));

  alb.assign(mix(alb, pal[3].mul(0.82), stormRim.mul(0.62).mul(p.stormIntensity)));
  alb.assign(mix(alb, mix(pal[5], pal[0], 0.3), stormCore.mul(float(0.82).add(streak.x.mul(0.18))).mul(p.stormIntensity)));

  // Serene cool blue-slate polar hood & subtle hexagonal jet (matches Saturn gal_92a)
  const poleMask = smoothstep(0.68, 0.90, absLat).toVar();
  const rr = length(q.xz).toVar();
  const th = atan(q.z, q.x);
  const seg = fmod(th.add(0.5235988), 1.0471976).sub(0.5235988);
  const rHex = float(0.29).div(max(cos(seg), 0.5));
  const hexJet = smoothstep(0.028, 0.0, abs(rr.sub(rHex))).mul(smoothstep(0.74, 0.84, lat));
  const hoodCol = mix(pal[6], pal[6].mul(vec3(0.72, 0.82, 0.94)), smoothstep(0.82, 0.97, absLat)).mul(float(0.96).add(streak.x.mul(0.04)));
  alb.assign(mix(alb, hoodCol, poleMask.mul(0.82)));
  alb.assign(mix(alb, pal[3].mul(0.78), hexJet.mul(0.32)));

  const G = streak.yzw.mul(vec3(0.012, 0.045, 0.012)).mul(float(0.35).add(turb.mul(0.45))).mul(poleMask.mul(0.7).oneMinus());
  s.alb.assign(alb);
  s.grad.assign(G);
  s.rough.assign(float(0.92));
  s.metal.assign(float(0.0));
  s.wet.assign(float(0.0));
  s.emit.assign(vec3(0.0));
  s.ao.assign(float(1.0).sub(stormRim.mul(0.12)));
}

/** 5. Volcanic / Lava (Mustafar, Sullust, Nevarro, Io) — blazing HDR magma rifts. */
export function evalVolcanic(P, s, g) {
  const { n, pal, p, foot, octs, fade, uTime } = g;
  const o = octs(2.8).toVar();
  const warp = vec3(n.noise(P.mul(2.2).add(1.3)), n.noise(P.mul(2.2).add(6.1)), n.noise(P.mul(2.2).add(10.7))).mul(0.35).toVar();
  const b = n.fbmd(P.mul(2.9).add(warp), o, 0.52).toVar();
  const plates = n.ridged(P.mul(4.2).add(warp), min(o, 5.0)).toVar();
  const act = clamp(p.lavaActivity, 0.05, 1.5);

  const r1 = n.noised2(P.mul(3.8).add(warp.mul(1.6)).add(vec3(b.x.mul(0.6)))).toVar();
  const r2 = n.noised2(P.mul(12.5).add(warp.mul(2.0)).add(vec3(5.0, 2.0, 8.0))).toVar();
  const r3 = n.noised2(P.mul(44.0).add(vec3(b.x.mul(1.8))).add(11.0)).toVar();
  const k1 = max(0.045, foot.mul(3.8).mul(2.8)).toVar();
  const k2 = max(0.036, foot.mul(12.5).mul(2.8)).toVar();
  const k3 = max(0.04, foot.mul(44.0).mul(2.8)).toVar();
  const v1 = float(1.0).sub(abs(r1.x)).toVar();
  const v2 = float(1.0).sub(abs(r2.x)).toVar();
  const v3 = float(1.0).sub(abs(r3.x)).toVar();
  const riv1 = smoothstep(float(1.0).sub(k1), float(1.0).sub(k1.mul(0.28)), v1).mul(min(1.0, float(0.045).div(k1)));
  const riv2 = smoothstep(float(1.0).sub(k2), float(1.0).sub(k2.mul(0.28)), v2).mul(min(1.0, float(0.036).div(k2))).mul(smoothstep(0.45, 0.88, v1.add(b.x.mul(0.25))));
  const riv3 = smoothstep(float(1.0).sub(k3), float(1.0).sub(k3.mul(0.28)), v3).mul(min(1.0, float(0.04).div(k3))).mul(fade(80.0)).mul(smoothstep(0.55, 0.9, v1));
  const caldera = revSmooth(-0.32, -0.44, b.x).mul(smoothstep(0.2, 1.0, act));
  const lava = clamp(max(max(riv1, riv2.mul(0.92)), max(riv3.mul(0.75), caldera)).mul(act), 0.0, 1.0).toVar();

  const raft = n.noise(P.mul(48.0).add(vec3(uTime.mul(0.025), 0.0, uTime.mul(-0.018)))).mul(0.5).add(0.5);
  const heat = clamp(lava.mul(float(0.68).add(raft.mul(0.42))), 0.0, 1.0).toVar();
  const pulse = float(1.0).add(sin(uTime.mul(1.1).add(n.noise(P.mul(4.5)).mul(7.0))).mul(0.14));

  const ashM = smoothstep(-0.2, 0.45, n.fbm(P.mul(16.0).add(4.0), min(octs(16.0), 4.0)).add(b.x.mul(0.3)));
  const sulfM = smoothstep(0.25, 0.65, n.noise(P.mul(6.2).add(14.0))).mul(smoothstep(0.0, 0.25, plates.x.oneMinus()));
  const crust = mix(pal[0], pal[1], ashM).toVar();
  crust.assign(mix(crust, pal[7], smoothstep(0.55, 0.85, plates.x)));
  crust.assign(mix(crust, pal[6], sulfM.mul(0.32)));

  const rimGlow = clamp(smoothstep(0.72, 0.96, v1).add(revSmooth(-0.14, -0.34, b.x)).mul(act), 0.0, 1.0);
  const mag1 = mix(pal[2], pal[3], smoothstep(0.02, 0.4, heat));
  const mag2 = mix(mag1, pal[4], smoothstep(0.35, 0.76, heat));
  const magCol = mix(mag2, pal[5], smoothstep(0.72, 0.98, heat));
  const emit = magCol.mul(lava).mul(float(2.4).add(heat.mul(3.8))).mul(pulse)
    .add(pal[3].mul(rimGlow).mul(lava.oneMinus()).mul(0.22).mul(pulse));

  // Angular obsidian plates split by tectonic joints, and a ragged caldera rim
  const rock = cragRelief(n, P.mul(10.0).add(warp.mul(3.0)), 10.0, P.mul(33.0).add(warp.mul(6.0)), 33.0, fade);
  const crack = rock.crack.mul(lava.oneMinus()).toVar();
  const rimX = b.x.add(0.29).div(0.05).toVar();
  const rimG = b.yzw.mul(rimX.mul(-2.0).mul(exp(rimX.mul(rimX).negate()))).mul(smoothstep(0.2, 1.0, act)).mul(plates.x.add(0.5)).mul(0.07);
  crust.mulAssign(float(1.0).sub(crack.mul(0.45)));

  const G = b.yzw.mul(0.042).add(plates.yzw.mul(0.09)).add(n.noised(P.mul(84.0)).yzw.mul(0.024).mul(fade(84.0)))
    .add(limitSlope(rock.grad.mul(0.12).add(rimG), 0.48))
    .mul(lava.oneMinus());
  s.alb.assign(mix(crust, pal[2].mul(0.4), lava));
  s.grad.assign(G);
  s.rough.assign(mix(float(0.62).add(ashM.mul(0.24)), float(0.25), lava));
  s.metal.assign(mix(float(0.1), float(0.0), lava));
  s.wet.assign(float(0.0));
  s.emit.assign(emit);
  s.ao.assign(float(0.62).add(plates.x.mul(0.38)).sub(crack.mul(0.2)));
}

function cityTier(n, uv, f, street, seed) {
  const q = uv.mul(f).toVar();
  const e = q.fract().sub(0.5).toVar();
  const id = n.hash13(vec3(floor(q), seed)).toVar();
  const ae = abs(e).toVar();
  const d = float(0.5).sub(max(ae.x, ae.y)).toVar();
  const tall = float(0.22).add(float(0.78).mul(id).mul(id)).toVar();
  const h = smoothstep(0.0, street, d).mul(tall);
  const gd = select(ae.x.greaterThan(ae.y), vec2(sign(e.x).negate(), 0.0), vec2(0.0, sign(e.y).negate()));
  return { h, grad: gd.mul(smoothstepDeriv(0.0, street, d)).mul(tall).mul(f), id };
}

/** 6. Ecumenopolis / City (Coruscant, Corellia, Fondor) — pole-free cube-face megacity. */
export function evalEcumenopolis(P, s, g) {
  const { n, pal, p, foot, octs, fade, night, uTime } = g;
  const a = abs(P).toVar();
  const onX = a.x.greaterThan(a.y).and(a.x.greaterThan(a.z));
  const onY = a.y.greaterThan(a.z);
  const uv = select(onX, P.yz.div(a.x), select(onY, P.xz.div(a.y), P.xy.div(a.z))).toVar();
  const U = select(onX, vec3(0.0, 1.0, 0.0), vec3(1.0, 0.0, 0.0));
  const V = select(onX, vec3(0.0, 0.0, 1.0), select(onY, vec3(0.0, 0.0, 1.0), vec3(0.0, 1.0, 0.0)));
  const k = select(onX, a.x, select(onY, a.y, a.z));
  const face = select(onX, sign(P.x), select(onY, float(3.0).add(sign(P.y)), float(6.0).add(sign(P.z))));

  const o = octs(3.0).toVar();
  const dMacro = n.fbm(P.mul(3.2).add(7.0), min(o, 4.0)).toVar();
  const dMid = n.fbm(P.mul(12.0).add(1.0), min(octs(12.0), 4.0)).toVar();

  const T1 = cityTier(n, uv, 8.0, 0.048, face);
  const T2 = cityTier(n, uv, 54.0, 0.11, face.add(10.0));
  const T3 = cityTier(n, uv, 260.0, 0.16, face.add(20.0));
  const T4 = cityTier(n, uv, 980.0, 0.22, face.add(30.0));
  const f2 = fade(68.0);
  const f3 = fade(320.0);
  const f4 = fade(1100.0);

  const lineOf = (t, f, st) => mix(smoothstep(0.0, 0.42, t.h).oneMinus(), st * 2.1, smoothstep(0.28, 0.92, foot.mul(f).mul(1.4)));
  const av = lineOf(T1, 8.0, 0.048).toVar();
  const st = lineOf(T2, 54.0, 0.11).toVar();
  const bl = lineOf(T3, 260.0, 0.16).toVar();

  const hubR = length(uv.mul(4.0).fract().sub(0.5)).toVar();
  const hubRing = smoothstep(0.022, 0.0, abs(hubR.sub(0.24))).mul(smoothstep(0.2, 0.65, T1.id));
  const plaza = step(T3.id, float(0.032)).mul(step(0.45, T2.id)).mul(f3).toVar();

  const alb = mix(pal[0], pal[1], smoothstep(-0.32, 0.32, dMid.add(T2.id.sub(0.5).mul(0.5).mul(f2)))).toVar();
  alb.mulAssign(float(0.78).add(float(0.38).mul(mix(0.5, T2.id, f2))));
  alb.mulAssign(float(0.8).add(float(0.4).mul(mix(0.5, T3.id, f3))));
  alb.assign(mix(alb, pal[2], smoothstep(0.02, 0.36, dMacro).mul(0.72)));
  alb.assign(mix(alb, pal[3], max(plaza, hubRing.mul(0.5)).mul(0.72)));
  const canyonAO = float(1.0).sub(av.mul(0.34)).sub(st.mul(0.26)).sub(bl.mul(0.18));

  const dens = smoothstep(-0.28, 0.34, dMacro.negate().add(dMid.mul(0.68))).toVar();
  dens.assign(dens.mul(dens).mul(float(0.32).add(float(0.68).mul(smoothstep(-0.25, 0.35, n.noise(P.mul(22.0).add(3.0)))))));
  const twinkle = float(0.84).add(float(0.16).mul(sin(uTime.mul(float(1.2).add(T4.id.mul(2.8))).add(T4.id.mul(37.0)))));
  const arteries = av.mul(1.65).add(hubRing.mul(2.2)).add(st.mul(1.15).mul(mix(0.58, step(0.2, T2.id), f2))).add(bl.mul(0.65).mul(mix(0.5, step(0.32, T3.id), f3))).toVar();
  const windows = mix(float(0.18), step(0.64, T4.id).mul(1.8).mul(twinkle), f4).mul(bl.oneMinus());
  const warmCol = mix(pal[4], pal[5], smoothstep(0.18, 0.88, T2.id.mul(0.55).add(dMid).add(0.25)));
  const cyanTransit = pal[6].mul(hubRing.mul(0.85).add(av.mul(step(0.84, T1.id)).mul(0.65)));
  const emit = warmCol.mul(arteries.add(windows).add(plaza.mul(1.6))).add(cyanTransit).mul(dens).mul(night).mul(p.cityDensity).mul(2.8);

  const gu = T1.grad.mul(0.002).add(T2.grad.mul(0.0024).mul(f2)).add(T3.grad.mul(0.0008).mul(f3)).add(T4.grad.mul(0.00018).mul(f4));
  s.alb.assign(alb);
  s.grad.assign(gu.x.mul(U).add(gu.y.mul(V)).div(max(k, 0.2)));
  s.rough.assign(mix(float(0.38), float(0.68), smoothstep(-0.2, 0.3, dMacro)));
  s.metal.assign(mix(float(0.42), float(0.18), smoothstep(0.0, 0.35, dMacro)));
  s.wet.assign(plaza.mul(0.25));
  s.emit.assign(emit);
  s.ao.assign(clamp(canyonAO, 0.38, 1.0));
}

/** 7. Ocean Storm (Kamino, Mon Cala, Eadu) — tempestuous abyssal sea + foam + platforms. */
export function evalOceanStorm(P, s, g) {
  const { n, pal, p, fade, night, uTime } = g;
  const swell1 = n.noised(P.mul(42.0).add(vec3(uTime.mul(0.08), 0.0, uTime.mul(0.05)))).toVar();
  const swell2 = n.noised(P.mul(130.0).add(vec3(uTime.mul(-0.14), uTime.mul(0.07), uTime.mul(0.09)))).toVar();
  const depthN = n.fbm(P.mul(3.2).add(vec3(4.2, 9.1, 1.8)), 4.0).toVar();
  const foamStreak = smoothstep(0.48, 0.84, swell1.x.mul(0.6).add(swell2.x.mul(0.55)).add(p.stormIntensity.mul(0.22))).mul(p.stormIntensity);
  const sea = mix(pal[0], pal[1], smoothstep(-0.35, 0.4, depthN)).toVar();
  sea.assign(mix(sea, pal[2], smoothstep(0.22, 0.55, depthN)));
  sea.assign(mix(sea, pal[6], foamStreak.mul(0.32)));

  const plat = smoothstep(0.965, 0.992, n.noise(P.mul(62.0).add(17.0)).mul(0.5).add(0.5)).mul(step(0.02, p.cityDensity));
  const emit = pal[7].mul(plat).mul(night).mul(p.cityDensity).mul(5.5);

  const G = swell1.yzw.mul(0.018).mul(fade(42.0)).add(swell2.yzw.mul(0.008).mul(fade(130.0))).mul(float(0.6).add(p.stormIntensity.mul(0.65)));
  s.alb.assign(sea);
  s.grad.assign(G);
  s.rough.assign(mix(float(0.11), float(0.48), foamStreak));
  s.metal.assign(float(0.0));
  s.wet.assign(foamStreak.mul(0.5).oneMinus());
  s.emit.assign(emit);
  s.ao.assign(float(1.0));
}
