// Pure-TSL multi-archetype procedural planet surface fields (all 8 archetypes).
// Every field runs strictly on the normalized 3D unit sphere direction P (zero
// UV pole pinching, zero equirectangular seams) with analytical/derivative
// gradient relief, cavity AO, and calibrated PBR roughness/metalness/wetness/emissive.
//
// Palette layout `pal` = array of 8 vec3 linear colors (matching planetArchetypes.js).
// Returns { alb, grad, rough, metal, wet, emit, ao }.

import {
  Fn, If, abs, acos, atan, clamp, cos, cross, dot, exp, float, floor,
  length, log2, max, min, mix, normalize, select, sign, sin, smoothstep,
  sqrt, step, vec3, vec4,
} from 'three/tsl';
import { crackEdge, cragRelief, gullyRelief, limitSlope, revSmooth, smoothstepDeriv } from './planetNoiseNode.js';
import { evalEcumenopolis, evalGasGiant, evalOceanStorm, evalVolcanic } from './planetExoticFields.js';

const CELLS = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [k & 1, (k >> 1) & 1, (k >> 2) & 1]);

/** Create an explicit-seed terraced impact crater field (height in .x, grad in .yzw). */
export function createCraterField(n) {
  const cratersRaw = Fn(
    ([p, density, depth, peakGain, seed]) => {
      const base = floor(p.sub(0.5)).toVar();
      const accH = float(0.0).toVar();
      const accG = vec3(0.0).toVar();
      for (const [cx, cy, cz] of CELLS) {
        const cell = base.add(vec3(cx, cy, cz)).toVar();
        const h = n.raw.hash33(cell, seed).toVar();
        If(h.x.lessThanEqual(density), () => {
          const center = cell.add(0.5).add(h.sub(0.5).mul(0.42));
          const rad = float(0.14).add(float(0.24).mul(h.y).mul(h.y)).toVar();
          const dv = p.sub(center).toVar();
          const dl = length(dv).add(1e-5).toVar();
          const d = dl.div(rad).toVar();
          If(d.lessThanEqual(1.85), () => {
            const inner = d.lessThan(1.0);
            // Flat-floored terraced bowl for larger craters, sharp parabolic for small
            const bowl = select(inner, max(d.mul(d).sub(1.0), float(-0.78).sub(h.z.mul(0.22))), float(0.0)).toVar();
            const dbowl = select(inner.and(d.mul(d).greaterThan(float(0.22).sub(h.z.mul(0.22)))), d.mul(2.0), float(0.0));
            // Subtle central uplift peak on large impacts
            const peak = exp(d.mul(d).negate().mul(26.0)).mul(peakGain).mul(smoothstep(0.22, 0.34, rad)).toVar();
            const dpeak = peak.mul(d.mul(-52.0));
            // Raised ejecta rim with slight outer slope
            const rimD = d.sub(1.0).toVar();
            const rim = exp(rimD.mul(rimD).negate().mul(select(rimD.lessThan(0.0), float(22.0), float(9.5)))).mul(0.36).toVar();
            const drim = rim.mul(rimD).mul(select(rimD.lessThan(0.0), float(-44.0), float(-19.0)));
            const fall = smoothstep(1.42, 1.85, d).oneMinus().toVar();
            const dep = depth.mul(float(0.58).add(float(0.65).mul(h.z))).toVar();
            accH.addAssign(bowl.add(rim).add(peak).mul(dep).mul(fall));
            accG.addAssign(dbowl.add(drim).add(dpeak).mul(dep).mul(fall).mul(dv).div(dl.mul(rad)));
          });
        });
      }
      return vec4(accH, accG);
    },
    { p: 'vec3', density: 'float', depth: 'float', peakGain: 'float', seed: 'vec3', return: 'vec4' },
  );
  return (p, density, depth, peakGain = 0.24) => cratersRaw(p, density, depth, peakGain, n.seed);
}

/** 1. Terrestrial / Ocean / Forest / Garden (Naboo, Earth, Alderaan, Endor, Scarif). */
function evalTerrestrial(P, s, g) {
  const { n, pal, p, foot, octs, fade, night, uTime } = g;
  const scale = max(p.continentScale, 0.8);
  const o = octs(scale).toVar();

  // 2-pass domain-warped continents (organic coastlines & bays)
  const wq = P.mul(scale).mul(0.48).toVar();
  const w1 = vec3(n.noise(wq.add(1.7)), n.noise(wq.add(9.2)), n.noise(wq.add(4.4))).mul(0.38).toVar();
  const w2 = vec3(n.noise(P.mul(scale).mul(1.15).add(w1.mul(1.4)).add(6.3)), n.noise(P.mul(scale).mul(1.15).add(w1.mul(1.4)).add(2.1)), n.noise(P.mul(scale).mul(1.15).add(w1.mul(1.4)).add(8.8))).mul(0.14).toVar();
  const warp = w1.add(w2).toVar();
  const base = n.fbmd(P.mul(scale).add(warp), o, 0.5).toVar();

  // Musgrave ridged multifractal mountain chains along tectonic belts
  const mtnBelt = smoothstep(-0.18, 0.36, n.fbm(P.mul(scale.mul(0.72)).add(vec3(13.4, 5.1, 8.7)).add(w1.mul(0.9)), min(o, 4.0))).toVar();
  const ridge = n.ridged(P.mul(scale.mul(1.85)).add(w1.mul(1.15)), min(o, 6.0)).toVar();
  const mtnH = max(ridge.x.sub(0.32), 0.0).mul(mtnBelt).mul(0.44).mul(p.mountainRelief).toVar();

  const h = base.x.add(mtnH).toVar();
  const gr = base.yzw.mul(scale).add(ridge.yzw.mul(scale.mul(1.85)).mul(mtnBelt).mul(0.38).mul(p.mountainRelief).mul(step(0.32, ridge.x))).toVar();

  const sea = p.oceanLevel;
  const depth = sea.sub(h).toVar();
  const cw = max(0.005, foot.mul(length(gr)).mul(1.15)).toVar();
  const land = smoothstep(cw.negate(), cw, depth.negate()).toVar();
  const alt = max(depth.negate(), 0.0).toVar();
  const lat = abs(P.y).toVar();

  // Climate: moisture + subtropical desert belt (Sahara/Arabia around |lat| ~ 0.38)
  const moist = n.fbm(P.mul(3.4).add(vec3(11.0, 3.2, 7.8)).add(w1.mul(0.8)), min(o, 4.0)).toVar();
  const detail = n.fbm(P.mul(28.0).add(2.0), min(octs(28.0), 4.0)).toVar();
  const micro = n.noise(P.mul(110.0).add(5.0)).mul(fade(110.0)).toVar();

  // Latitude desert & tundra weighting
  const subtrop = exp(lat.sub(0.36).pow(2.0).negate().div(0.042)).mul(p.desertBelt).toVar();
  const aridity = smoothstep(0.02, 0.42, subtrop.sub(moist.mul(0.65)).add(detail.mul(0.12))).toVar();
  const wetLand = smoothstep(-0.22, 0.28, moist.add(detail.mul(0.16)).add(0.18).sub(subtrop.mul(0.55))).toVar();

  const landC = mix(pal[3], pal[2], wetLand).toVar(); // grass -> forest
  // Rich canopy mottling (dark stands vs sunlit clearings)
  const stand = smoothstep(-0.15, 0.35, detail.add(moist.mul(0.25)));
  landC.assign(mix(landC, landC.mul(vec3(0.58, 0.72, 0.62)), stand.mul(wetLand).mul(0.55)));
  // Subtropical desert / savanna belt
  const desertC = mix(pal[4], pal[4].mul(vec3(0.82, 0.68, 0.56)), smoothstep(-0.3, 0.4, detail));
  landC.assign(mix(landC, desertC, aridity));
  // Boreal / rust tundra approaching poles
  const tundra = smoothstep(0.66, 0.86, lat.add(moist.mul(0.06)));
  landC.assign(mix(landC, pal[5].mul(vec3(0.92, 0.9, 0.84)), tundra.mul(0.55)));
  // Exposed slate granite mountains & sharp snow-capped alpine peaks
  const slope = length(gr.sub(P.mul(dot(gr, P))));
  const rockK = smoothstep(0.14, 0.34, alt.mul(float(0.7).add(p.mountainRelief.mul(0.45))).add(slope.mul(0.045)).add(detail.mul(0.04))).toVar();
  landC.assign(mix(landC, pal[5].mul(float(0.82).add(float(0.32).mul(detail))), rockK));
  const snowLine = mix(0.42, 0.16, smoothstep(0.35, 0.85, lat));
  const snowK = smoothstep(snowLine, snowLine.add(0.1), alt.mul(float(0.75).add(p.mountainRelief.mul(0.45))).add(detail.mul(0.05))).mul(smoothstep(1.8, 0.7, slope).mul(0.55).add(0.45));
  landC.assign(mix(landC, pal[6], snowK));
  // Sandy coastal beaches
  landC.assign(mix(pal[7], landC, smoothstep(0.0, 0.022, alt)));
  landC.mulAssign(float(0.9).add(float(0.2).mul(detail)).add(micro.mul(0.08)));

  // Ocean: turquoise continental shelves & shoals -> deep navy abyss
  const shoal = n.fbm(P.mul(18.0).add(w2.mul(3.0)), min(octs(18.0), 3.0));
  const shelf = float(0.085).add(shoal.mul(0.025));
  const seaC = mix(pal[1], pal[0], smoothstep(0.0, shelf, depth)).toVar();
  seaC.assign(mix(seaC, pal[0].mul(0.68), smoothstep(shelf, shelf.mul(3.6), depth).mul(0.65)));

  // Micro-wave ocean swell & capillary ripples for realistic sun glint
  const swell = n.noised(P.mul(65.0).add(vec3(uTime.mul(0.04), 0.0, uTime.mul(0.03)))).toVar();
  const capil = n.noised(P.mul(220.0).add(vec3(uTime.mul(-0.09), uTime.mul(0.05), 0.0))).toVar();
  const waveG = swell.yzw.mul(0.008).mul(fade(65.0)).add(capil.yzw.mul(0.003).mul(fade(220.0)));

  // Jagged rock strictly on land mountains and cliffs (sea, coasts, plains, caps stay smooth)
  const capEdge = float(1.0).sub(p.iceCaps).add(moist.mul(0.065)).add(detail.mul(0.035));
  const cap = smoothstep(capEdge.sub(0.03), capEdge.add(0.025), lat).mul(step(0.005, p.iceCaps)).toVar();
  const crest = mtnBelt.mul(smoothstep(0.14, 0.58, slope.mul(0.2)));
  const rugged = land.mul(cap.oneMinus()).mul(smoothstep(0.015, 0.08, alt)).mul(clamp(max(rockK, crest), 0.0, 1.0)).toVar();
  const fRidge = scale.mul(6.5);
  const jag = n.ridged(P.mul(fRidge).add(w1.mul(2.0)), min(octs(fRidge), 4.0)).toVar();
  const rock = cragRelief(n, P.mul(26.0).add(w2.mul(6.0)), 26.0, P.mul(80.0).add(w1.mul(9.0)), 80.0, fade);
  const crack = rock.crack.mul(rugged).toVar();
  const gully = gullyRelief(n, P.mul(34.0).add(warp.mul(5.0)), rugged.mul(fade(70.0)));
  const rockG = limitSlope(rock.grad.mul(0.11).add(jag.yzw.mul(0.04)).add(gully.grad.mul(0.03)).mul(rugged), 0.42);
  const scree = rockK.mul(rockK.oneMinus()).mul(4.0).mul(rugged);
  landC.assign(mix(landC, pal[5].mul(float(0.7).add(micro.mul(0.5))), scree.mul(0.4)));
  landC.mulAssign(float(1.0).sub(crack.mul(0.22)).sub(gully.depth.mul(0.25)));

  const bump = float(0.028).mul(float(0.55).add(p.mountainRelief.mul(0.55)));
  const landG = gr.mul(bump).mul(float(0.2).add(float(0.8).mul(smoothstep(0.0, 0.09, alt)))).add(n.noised(P.mul(64.0).add(7.0)).yzw.mul(0.018).mul(fade(64.0)));
  const G = mix(waveG, landG.add(rockG), land).toVar();
  const alb = mix(seaC, landC, land).toVar();
  const wet = land.oneMinus().toVar();

  // Jagged polar ice caps with pack-ice fringe
  alb.assign(mix(alb, pal[6], cap));
  wet.mulAssign(cap.oneMinus());
  G.mulAssign(float(1.0).sub(cap.mul(0.65)));

  // Cavity/valley AO on rugged mountains
  const ao = mix(float(1.0), float(0.68).add(float(0.32).mul(smoothstep(0.0, 0.35, alt.add(ridge.x.mul(0.25))))), land.mul(mtnBelt.mul(0.65).add(0.2))).mul(float(1.0).sub(crack.mul(0.25)).sub(gully.depth.mul(0.2)));

  // Warm amber HDR night-side city lights gated strictly to flat coastal plains
  const flatPlain = smoothstep(0.62, 0.92, land).mul(smoothstep(0.16, 0.02, alt)).mul(cap.oneMinus()).mul(aridity.mul(0.6).oneMinus());
  const coastBias = smoothstep(0.12, 0.0, alt).mul(0.65).add(0.35);
  const metro = smoothstep(0.18, 0.62, n.fbm(P.mul(8.5).add(warp.mul(1.8)).add(vec3(31.0, 12.0, 5.0)), 3.0).mul(0.5).add(0.5));
  const hubs = smoothstep(0.46, 0.86, n.noise(P.mul(44.0).add(9.0)).mul(0.5).add(0.5)).toVar();
  const sprawl = smoothstep(0.56, 0.82, n.noise(P.mul(140.0).add(3.0)).mul(0.6).add(n.noise(P.mul(227.0).add(11.0)).mul(0.4)).mul(0.5).add(0.5)).toVar();
  const hwy = smoothstep(0.91, 0.985, float(1.0).sub(abs(n.noise(P.mul(52.0).add(w2.mul(4.0)).add(19.0)))));
  const sparkle = mix(float(0.32), sprawl.mul(1.85), fade(140.0));
  const cityMask = metro.mul(hubs.mul(hubs).mul(0.85).add(0.15)).mul(coastBias).mul(sparkle.add(hwy.mul(0.55))).mul(flatPlain).toVar();
  const cityTint = mix(vec3(1.0, 0.48, 0.14), vec3(1.0, 0.86, 0.58), smoothstep(0.25, 0.9, hubs.mul(0.7).add(sprawl.mul(0.3))));
  const emit = cityTint.mul(cityMask).mul(night).mul(p.cityDensity).mul(3.4);

  s.alb.assign(alb);
  s.grad.assign(G);
  s.wet.assign(wet);
  s.rough.assign(mix(float(0.78).sub(snowK.mul(0.28)).sub(cap.mul(0.32)), float(0.085), wet));
  s.metal.assign(float(0.0));
  s.emit.assign(emit);
  s.ao.assign(ao);
}

/** 2. Desert / Arid / Canyon (Tatooine gal_82a bar, Geonosis, Jedha, Mars). */
function evalDesert(P, s, g) {
  const { n, pal, p, foot, octs, fade, craters } = g;
  const o = octs(2.4).toVar();
  const reg = n.fbmd(P.mul(1.35).add(vec3(5.3, 2.1, 8.4)), min(o, 4.0), 0.5).toVar();
  const warp = vec3(n.noise(P.mul(1.9).add(2.4)), n.noise(P.mul(1.9).add(7.7)), n.noise(P.mul(1.9).add(12.3))).mul(0.32).toVar();
  const b = n.fbmd(P.mul(2.8).add(warp), o, 0.49).toVar();
  const rocky = smoothstep(-0.08, 0.1, reg.x.add(b.x.mul(0.38)).sub(0.04)).toVar();
  const sand = rocky.oneMinus().toVar();

  // Terraced flat-topped mesas & sedimentary escarpments
  const sx = b.x.mul(3.8).add(3.2).toVar();
  const st = clamp(sx.fract().sub(0.52).div(0.26), 0.0, 1.0).toVar();
  const terr = floor(sx).add(st.mul(st).mul(float(3.0).sub(st.mul(2.0)))).div(3.8).sub(1.0);
  const dst = float(6.0).mul(st).mul(st.oneMinus()).div(0.26);
  const mesaW = clamp(p.mountainRelief.mul(0.85), 0.0, 1.0);
  const hRock = mix(b.x, terr, mesaW).toVar();
  // (the terrace riser fades to the plain slope before it can alias)
  const gRock = b.yzw.mul(2.8).mul(mix(1.0, dst, mesaW.mul(fade(40.0)))).toVar();

  // Ridged mountain badlands & sharp stratified canyon incisions (2 scales)
  const bad = n.ridged(P.mul(4.6).add(warp.mul(1.4)), min(o, 5.0)).toVar();
  const c1 = n.noised2(P.mul(7.5).add(warp.mul(1.2)).add(vec3(9.1, 3.3, 6.2))).toVar();
  const c2 = n.noised2(P.mul(24.0).add(warp.mul(1.8)).add(vec3(2.7, 11.4, 4.9))).toVar();
  const k1 = max(0.065, foot.mul(7.5).mul(2.2)).toVar();
  const k2 = max(0.065, foot.mul(24.0).mul(2.2)).toVar();
  const r1 = float(1.0).sub(abs(c1.x)).toVar();
  const r2 = float(1.0).sub(abs(c2.x)).toVar();
  const a1 = min(1.0, float(0.065).div(k1));
  const a2 = min(1.0, float(0.065).div(k2)).mul(0.5).mul(fade(48.0));
  const can1 = smoothstep(float(1.0).sub(k1), float(1.0).sub(k1.mul(0.22)), r1).mul(a1);
  const can2 = smoothstep(float(1.0).sub(k2), float(1.0).sub(k2.mul(0.22)), r2).mul(a2);
  const cm = smoothstep(0.18, 0.72, rocky).mul(clamp(p.mountainRelief, 0.25, 1.4)).toVar();
  const canyon = max(can1, can2).mul(cm).toVar();
  const gCan = cm.mul(
    smoothstepDeriv(float(1.0).sub(k1), float(1.0).sub(k1.mul(0.22)), r1).mul(a1).mul(sign(c1.x).negate()).mul(c1.yzw).mul(7.5)
      .add(smoothstepDeriv(float(1.0).sub(k2), float(1.0).sub(k2.mul(0.22)), r2).mul(a2).mul(sign(c2.x).negate()).mul(c2.yzw).mul(24.0)),
  );

  // Crisp bleached alkali salt flats in lowest basins (with sharp evaporite edge)
  const basin = b.x.add(reg.x.mul(0.32)).add(n.noise(P.mul(16.0)).mul(0.05)).toVar();
  const salt = revSmooth(-0.27, -0.34, basin).mul(sand).toVar();
  const saltRim = smoothstep(-0.22, -0.28, basin).mul(salt.oneMinus()).mul(sand);

  // Dual orthogonal wind-sculpted barchan erg dune seas (zero pole convergence)
  const dA = normalize(vec3(0.62, 0.30, 0.72));
  const dB = normalize(cross(dA, vec3(0.28, 0.14, -0.95)));
  const wBlend = smoothstep(0.52, 0.84, abs(dot(P, dA)));
  const bend = reg.x.mul(0.26).add(b.x.mul(0.07));
  const spA = dot(P, dA).add(bend).mul(52.0).fract();
  const spB = dot(P, dB).add(bend).mul(52.0).add(0.37).fract();
  const saw = (x) => select(x.lessThan(0.74), x.div(0.74), x.oneMinus().div(0.26));
  const dsaw = (x) => select(x.lessThan(0.74), float(1.0 / 0.74), float(-1.0 / 0.26));
  const dune = mix(saw(spA), saw(spB), wBlend).toVar();
  const gDune = mix(dA.mul(dsaw(spA)), dB.mul(dsaw(spB)), wBlend).mul(52.0);
  const erg = smoothstep(-0.18, 0.32, n.noise(P.mul(5.8).add(3.0)).mul(0.7).add(n.noise(P.mul(2.1).add(7.0)).mul(0.5))).mul(sand).mul(salt.oneMinus());
  const fd = fade(110.0);

  const bump = float(0.036).mul(clamp(p.mountainRelief, 0.35, 1.5));
  const G = mix(b.yzw.mul(0.95), gRock.add(bad.yzw.mul(1.8)), rocky).sub(gCan.mul(0.18)).mul(float(1.0).sub(salt.mul(0.92))).mul(bump).toVar();
  G.addAssign(gDune.mul(0.0028).mul(erg).mul(fd));
  // Fine wind-eroded grain visible near terminator
  G.addAssign(n.noised(P.mul(72.0).add(4.0)).yzw.mul(0.022).mul(fade(72.0)).mul(salt.oneMinus()));

  // Broken rock: stepped strata, ridged crests, Voronoi crags and gullies on mesas,
  // a fainter stony pavement off the ergs; dunes and salt stay swept.
  const slope = length(gRock.sub(P.mul(dot(gRock, P)))).mul(bump);
  const stony = rocky.add(sand.mul(erg.oneMinus()).mul(0.3)).mul(salt.oneMinus()).toVar();
  const rugged = stony.mul(mix(0.45, 1.0, smoothstep(0.14, 0.58, slope))).toVar();
  const h2 = hRock.mul(14.0).add(warp.x.mul(6.0)).fract().toVar();
  const bench = smoothstepDeriv(0.55, 0.85, h2).sub(1.0).mul(rocky).mul(mesaW).mul(fade(90.0));
  const jag = n.ridged(P.mul(13.0).add(warp.mul(3.0)), min(octs(13.0), 4.0)).toVar();
  const high = rocky.mul(smoothstep(-0.05, 0.25, hRock)).mul(0.6).add(rocky.mul(0.4));
  const rock = cragRelief(n, P.mul(19.0).add(warp.mul(5.0)), 19.0, P.mul(61.0).add(warp.mul(9.0)), 61.0, fade);
  const crack = rock.crack.mul(rugged).toVar();
  const gully = gullyRelief(n, P.mul(31.0).add(warp.mul(6.0)), rocky.mul(smoothstep(0.1, 0.45, slope).mul(0.7).add(0.3)).mul(fade(64.0)));
  G.addAssign(limitSlope(
    gRock.mul(bench).mul(bump).mul(0.45)
      .add(jag.yzw.mul(high).mul(0.045))
      .add(rock.grad.mul(rugged).mul(0.12))
      .add(gully.grad.mul(0.028)),
    0.48,
  ));
  // Sharp wind ripples across the erg
  const ripple = dot(P, dA).mul(620.0).add(dune.mul(7.0)).add(reg.x.mul(40.0));
  G.addAssign(dA.mul(cos(ripple)).mul(0.035).mul(erg).mul(fade(200.0)));
  // Polygonal evaporite crust on the flat salt pans
  const saltCrack = crackEdge(n.crag(P.mul(42.0).add(warp.mul(3.0))).x, 0.09).mul(salt).mul(fade(63.0)).toVar();
  // Talus apron spread at the foot of each cliff
  const talus = smoothstep(0.26, 0.46, sx.fract()).mul(revSmooth(0.66, 0.54, sx.fract())).mul(mesaW).mul(rocky).toVar();

  // Optional terraced craters (Geonosis / Mars / Utapau)
  const craterDark = float(0.0).toVar();
  If(p.craterDensity.greaterThan(0.02), () => {
    const cr1 = craters(P.mul(5.5), p.craterDensity.mul(0.55), float(0.055 / 5.5), float(0.16)).toVar();
    const cr2 = craters(P.mul(15.0).add(3.0), p.craterDensity.mul(0.48), float(0.048 / 15.0), float(0.08)).mul(fade(42.0)).toVar();
    G.addAssign(cr1.yzw.mul(5.5).add(cr2.yzw.mul(15.0)).mul(1.2));
    craterDark.assign(clamp(cr1.x.mul(5.5).add(cr2.x.mul(15.0)).negate().div(0.045), 0.0, 1.0));
  });

  // Rich tonal desert albedo: pale sand, warm ochre, dark basalt plateaus, sedimentary strata
  const mott = n.fbm(P.mul(7.5).add(warp.mul(1.5)), min(octs(7.5), 4.0)).toVar();
  const sandC = mix(pal[0], pal[1], smoothstep(-0.38, 0.42, reg.x.mul(0.85).add(mott.mul(0.65)).add(b.x.mul(0.35)))).toVar();
  sandC.mulAssign(float(1.0).add(dune.sub(0.55).mul(0.24).mul(erg).mul(fd)));
  sandC.assign(mix(sandC, pal[5], smoothstep(0.15, 0.65, dune).mul(erg).mul(0.28)));

  const strata = float(0.5).add(float(0.5).mul(sin(hRock.mul(36.0).add(mott.mul(3.5)))));
  const cliff = mesaW.mul(smoothstep(0.08, 0.55, st.mul(st.oneMinus()).mul(4.0)));
  const rockC = mix(pal[2], pal[6], smoothstep(0.2, 0.72, bad.x)).toVar();
  rockC.assign(mix(rockC, pal[3], clamp(cliff.mul(0.55).add(strata.mul(0.34)).sub(0.1), 0.0, 1.0)));
  rockC.assign(mix(rockC, pal[7], smoothstep(0.18, 0.62, mott).mul(0.35)));
  rockC.mulAssign(float(0.86).add(float(0.26).mul(mott)));

  const alb = mix(sandC, rockC, rocky).toVar();
  alb.assign(mix(alb, pal[3].mul(0.72), canyon.mul(0.78)));
  alb.assign(mix(alb, pal[5].mul(0.92), saltRim.mul(0.42)));
  alb.assign(mix(alb, pal[4].mul(float(0.94).add(float(0.08).mul(mott))), salt));
  alb.assign(mix(alb, pal[3], craterDark.mul(0.38)));
  alb.assign(mix(alb, mix(pal[1], pal[2], 0.45).mul(float(0.92).add(mott.mul(0.2))), talus.mul(0.5)));
  alb.mulAssign(float(1.0).sub(crack.mul(0.28)).sub(gully.depth.mul(0.22)).sub(saltCrack.mul(0.24)));

  // Optional Mars-style polar frost cap
  const cap = smoothstep(float(1.0).sub(p.iceCaps).sub(0.025), float(1.0).sub(p.iceCaps).add(0.02), abs(P.y).add(mott.mul(0.04))).mul(step(0.01, p.iceCaps));
  alb.assign(mix(alb, pal[4], cap));

  const ao = float(1.0).sub(canyon.mul(0.42)).sub(cliff.mul(rocky).mul(0.2)).sub(craterDark.mul(0.22)).sub(crack.mul(0.24));
  s.alb.assign(alb);
  s.grad.assign(G);
  s.rough.assign(mix(float(0.88).add(talus.mul(0.08)), float(0.62), max(salt, cap)));
  s.metal.assign(float(0.0));
  s.wet.assign(float(0.0));
  s.emit.assign(vec3(0.0));
  s.ao.assign(clamp(ao, 0.35, 1.0));
}

/** 4. Ice / Frozen / Salt (Hoth, Ilum, crimson salt fissures, Europa). */
function evalIce(P, s, g) {
  const { n, pal, p, foot, octs, fade } = g;
  const o = octs(2.5).toVar();
  const warp = vec3(n.noise(P.mul(2.1).add(1.4)), n.noise(P.mul(2.1).add(6.8)), n.noise(P.mul(2.1).add(11.2))).mul(0.28).toVar();
  const b = n.fbmd(P.mul(2.6).add(warp), o, 0.48).toVar();
  const ridge = n.ridged(P.mul(3.4).add(warp), min(o, 5.0)).toVar();
  const mZone = smoothstep(-0.15, 0.3, n.noise(P.mul(1.5).add(8.0))).mul(p.mountainRelief).toVar();
  const spine = smoothstep(0.56, 0.88, ridge.x).mul(mZone).toVar();

  // Streaming wind-scoured glacial ice fields
  const wind = normalize(vec3(0.72, 0.24, 0.65));
  const sq = P.mul(5.8).sub(wind.mul(dot(P, wind)).mul(4.2));
  const flow = n.fbm(sq.add(4.0), min(octs(5.8), 4.0)).toVar();
  const glacier = revSmooth(0.08, -0.28, b.x.add(flow.mul(0.38))).mul(spine.mul(1.4).oneMinus().clamp(0, 1)).toVar();

  // Crisp fractured tectonic crevasses (2 scales)
  const cv1 = n.noised2(P.mul(12.0).add(vec3(flow.mul(1.6))).add(warp.mul(1.2))).toVar();
  const cv2 = n.noised2(P.mul(38.0).add(vec3(flow.mul(2.2))).add(3.0)).toVar();
  const k1 = max(0.032, foot.mul(12.0).mul(2.4)).toVar();
  const k2 = max(0.035, foot.mul(38.0).mul(2.4)).toVar();
  const cr1 = smoothstep(float(1.0).sub(k1), float(1.0).sub(k1.mul(0.25)), float(1.0).sub(abs(cv1.x))).mul(min(1.0, float(0.032).div(k1)));
  const cr2 = smoothstep(float(1.0).sub(k2), float(1.0).sub(k2.mul(0.25)), float(1.0).sub(abs(cv2.x))).mul(min(1.0, float(0.035).div(k2))).mul(fade(70.0));
  const crev = max(cr1, cr2.mul(0.85)).mul(clamp(glacier.mul(1.45).add(mZone.mul(0.55)).add(p.crimsonFissures.mul(0.75)), 0.0, 1.0)).toVar();

  // Exposed dark basalt crags & nunataks on steep mountain ridges
  const G = b.yzw.mul(0.022).add(ridge.yzw.mul(spine).mul(0.085)).toVar();
  // Crevasse walls: the derivative of the incision, steep at both lips
  const wall = smoothstepDeriv(float(1.0).sub(k1), float(1.0).sub(k1.mul(0.25)), float(1.0).sub(abs(cv1.x)))
    .mul(min(1.0, float(0.032).div(k1)))
    .mul(clamp(glacier.mul(1.45).add(mZone.mul(0.55)).add(p.crimsonFissures.mul(0.75)), 0.0, 1.0));
  G.addAssign(limitSlope(cv1.yzw.mul(sign(cv1.x)).mul(wall).mul(0.005), 0.4));
  G.addAssign(n.noised(P.mul(76.0).add(2.0)).yzw.mul(0.014).mul(fade(76.0)));
  const rock = smoothstep(0.28, 0.56, spine).mul(float(0.55).add(float(0.45).mul(smoothstep(-0.2, 0.25, b.x)))).toVar();

  // Jagged basalt nunataks; snowfields and ice sheets stay swept
  const nunatak = max(rock, smoothstep(0.4, 0.75, ridge.x).mul(mZone).mul(0.7)).mul(glacier.oneMinus()).clamp(0.0, 1.0).toVar();
  const jag = n.ridged(P.mul(11.0).add(warp.mul(3.0)), min(octs(11.0), 4.0)).toVar();
  const crags = cragRelief(n, P.mul(17.0).add(warp.mul(5.0)), 17.0, P.mul(54.0).add(warp.mul(9.0)), 54.0, fade);
  const crack = crags.crack.mul(nunatak).toVar();
  G.addAssign(limitSlope(crags.grad.mul(0.13).add(jag.yzw.mul(0.045)).mul(nunatak), 0.48));

  const snow = mix(pal[0].mul(float(0.94).add(float(0.06).mul(flow))), pal[4], smoothstep(0.0, 0.5, flow.negate()).mul(0.4));
  const iceC = mix(pal[1], pal[6], smoothstep(-0.25, 0.35, flow));
  const alb = mix(snow, iceC, glacier).toVar();
  const fissureCol = mix(pal[3], pal[7], clamp(p.crimsonFissures, 0.0, 1.0));
  alb.assign(mix(alb, fissureCol, crev.mul(0.9)));
  alb.assign(mix(alb, mix(pal[2], pal[5], smoothstep(-0.3, 0.4, flow)), rock));
  alb.mulAssign(float(1.0).sub(crack.mul(0.3)));

  s.alb.assign(alb);
  s.grad.assign(G);
  s.rough.assign(mix(float(0.52), float(0.22), glacier.mul(rock.oneMinus())).add(rock.mul(0.32)).clamp(0.14, 0.9));
  s.metal.assign(float(0.0));
  s.wet.assign(glacier.mul(0.35).mul(rock.oneMinus()));
  s.emit.assign(vec3(0.0));
  s.ao.assign(float(1.0).sub(crev.mul(0.52)).sub(crack.mul(0.22)));
}

/** 8. Barren / Rocky / Moon (lit via #3492 Hapke Lommel-Seeliger BRDF!). */
function evalBarren(P, s, g) {
  const { n, pal, p, octs, fade, craters } = g;
  const o = octs(2.0).toVar();
  const b = n.fbmd(P.mul(2.1), o, 0.5).toVar();
  const d = clamp(p.craterDensity, 0.1, 1.5);
  const c1 = craters(P.mul(2.8), d.mul(0.68), float(0.068 / 2.8), float(0.28)).toVar();
  const c2 = craters(P.mul(8.5).add(1.3), d.mul(0.62), float(0.056 / 8.5), float(0.14)).mul(fade(22.0)).toVar();
  const c3 = craters(P.mul(24.0).add(2.7), d.mul(0.56), float(0.048 / 24.0), float(0.05)).mul(fade(60.0)).toVar();
  const c4 = craters(P.mul(68.0).add(4.1), d.mul(0.5), float(0.042 / 68.0), float(0.0)).mul(fade(160.0)).toVar();

  const maria = revSmooth(0.08, -0.24, n.fbm(P.mul(1.65).add(vec3(3.2, 6.8, 1.9)), min(o, 4.0))).toVar();
  const mott = n.fbm(P.mul(12.0), min(octs(12.0), 4.0));
  const rimH = c1.x.div(0.024).add(c2.x.div(0.056 / 8.5).mul(0.6)).add(c3.x.div(0.048 / 24.0).mul(0.4)).toVar();

  const alb = mix(pal[0], pal[1], maria).mul(float(0.88).add(float(0.24).mul(mott))).toVar();
  alb.assign(mix(alb, pal[2], clamp(rimH, 0.0, 1.0).mul(0.42)));
  alb.mulAssign(float(1.0).sub(clamp(rimH.negate(), 0.0, 1.0).mul(0.2)));

  // Bright ejecta rays radiating from 3 young craters (seam-free)
  for (let i = 0; i < 3; i++) {
    const h = n.hash33(vec3(i * 17.0 + 5.0, 9.0, 3.0)).toVar();
    const cc = normalize(h.mul(2.0).sub(0.999)).toVar();
    const cd = dot(P, cc).toVar();
    const r = float(0.026).add(float(0.018).mul(h.z)).toVar();
    const reach = r.mul(float(4.5).add(h.x.mul(1.5))).toVar();
    If(cd.greaterThanEqual(cos(reach)), () => {
      const a = acos(min(cd, 1.0)).toVar();
      const t1 = normalize(cross(cc, select(abs(cc.y).lessThan(0.9), vec3(0.0, 1.0, 0.0), vec3(1.0, 0.0, 0.0))));
      const Q = P.sub(cc.mul(cd));
      const ang = atan(dot(Q, cross(cc, t1)), dot(Q, t1));
      const streak = smoothstep(0.48, 0.82, n.noise(vec3(cos(ang).mul(16.0), sin(ang).mul(16.0), i * 3.7)).mul(0.5).add(0.5));
      const along = float(1.0).sub(a.div(reach)).toVar();
      const ray = streak.mul(along).mul(sqrt(max(along, 0.0))).mul(step(r, a));
      const halo = smoothstep(r.mul(0.65), r.mul(1.55), a).oneMinus();
      alb.assign(mix(alb, pal[2].mul(1.18), clamp(ray.add(halo.mul(0.75)), 0.0, 1.0).mul(0.55)));
    });
  }

  // Sharp ejecta ridges and boulder crags on rims and highlands; maria stay smoother, pitted
  const rugged = float(1.0).sub(maria.mul(0.9)).mul(clamp(abs(rimH), 0.0, 1.0).mul(0.55).add(0.45)).toVar();
  const jag = n.ridged(P.mul(14.0).add(b.yzw.mul(0.4)), min(octs(14.0), 4.0)).toVar();
  const rock = cragRelief(n, P.mul(21.0).add(b.yzw.mul(0.3)), 21.0, P.mul(67.0).add(3.0), 67.0, fade);
  const crack = rock.crack.mul(rugged).toVar();
  const pits = n.noised(P.mul(180.0).add(8.0)).toVar();
  const pitG = pits.yzw.mul(smoothstepDeriv(0.4, 0.68, pits.x)).mul(maria).mul(fade(180.0)).mul(-0.012);
  const rockG = limitSlope(rock.grad.mul(0.11).add(jag.yzw.mul(0.035)).mul(rugged), 0.42);
  alb.mulAssign(float(1.0).sub(crack.mul(0.2)));

  const G = b.yzw.mul(0.032)
    .add(c1.yzw.mul(2.8))
    .add(c2.yzw.mul(8.5))
    .add(c3.yzw.mul(24.0))
    .add(c4.yzw.mul(68.0))
    .mul(float(1.0).sub(maria.mul(0.32)))
    .add(n.noised(P.mul(96.0)).yzw.mul(0.02).mul(fade(96.0)))
    .add(rockG)
    .add(pitG);

  s.alb.assign(alb);
  s.grad.assign(G);
  s.rough.assign(float(0.92));
  s.metal.assign(float(0.0));
  s.wet.assign(float(0.0));
  s.emit.assign(vec3(0.0));
  s.ao.assign(float(1.0).sub(clamp(rimH.negate(), 0.0, 1.0).mul(0.28)).sub(crack.mul(0.2)));
}

export const ARCHETYPE_EVALUATORS = Object.freeze({
  terrestrial: evalTerrestrial,
  desert: evalDesert,
  gas_giant: evalGasGiant,
  ice: evalIce,
  volcanic: evalVolcanic,
  ecumenopolis: evalEcumenopolis,
  ocean_storm: evalOceanStorm,
  barren: evalBarren,
});

/** Helper creating anti-aliased octave/fade curves from unit-sphere footprint. */
export const makeLodHelpers = (foot, maxOct) => ({
  octs: (f) => clamp(log2(float(0.45).div(foot.mul(f))).add(1.2), 1.0, maxOct),
  fade: (f) => smoothstep(0.12, 0.48, foot.mul(f)).oneMinus(),
});

export function evaluateArchetypeField(archetype, P, g) {
  const s = {
    alb: vec3(0.5).toVar(),
    grad: vec3(0.0).toVar(),
    rough: float(0.8).toVar(),
    metal: float(0.0).toVar(),
    wet: float(0.0).toVar(),
    emit: vec3(0.0).toVar(),
    ao: float(1.0).toVar(),
  };
  const fn = ARCHETYPE_EVALUATORS[archetype] ?? evalTerrestrial;
  fn(P, s, g);
  return s;
}
