// The planets’ shaders (../bodyShaders.js) on the node renderer: the one
// surface shader, its families of ground (./bodyFamilies.js), its clouds,
// the scans up close, the game’s skin from orbit (../bodySkin.js’s SKIN_FRAG),
// the light of one or two suns and the atmosphere’s haze, then Scarif’s
// shield (../bodyShield.js), each line for line from its GLSL as TSL.
// nodes/bodies.js builds the meshes and feeds them, as bodies.js does.
//
// What differs on the node renderer: no GLSL text, so NOISE, ATMO, the shell,
// SURFACE_VERT, SURFACE_HEAD, CLOUDS, SHIELD_VERT and SHIELD_FRAG are gone.
// The noise is lib/three/noiseNodes’s noiseWith (each material its own set,
// over its own uSeed), the march lib/three/atmosphereNodes’s inscatter, the
// vertex stage the node material’s own (vObj is positionLocal, vWorld
// positionWorld). surfaceFrag takes, beside the family and its slots, the
// uniforms (nodes, under the GLSL’s names) and the #defines the
// ShaderMaterial carried, and gives the surface’s colour; shieldFrag(uniforms)
// gives the shield’s. #ifdefs are branches taken in JS as the graph is built,
// FBM_OCT noiseWith’s `octaves`. A texture read under a branch is a
// textureGrad with its slopes taken before it (the skin already did; the
// scans now do too): WGSL samples only in uniform control flow.
//
//   surfaceFrag(family, slots, { skin, glow, fine, uniforms, defines }) → the colour node (vec3)
//     (glow: a number, the skin's wet part glowing that many times its colour,
//     an orbit map's lava: ../bodySkin.js's withSkin(frag, { glow });
//     fine: an orbit map's land grained as fine as the pixel, its SKIN_FINE;
//     hd, with fine: High and Ultra's work under the map, its SKIN_HD)
//   shieldFrag(uniforms) → the colour node (vec3): uShield, uTime, uHit, uHitAt
//   noiseWith, inscatter: re-exported, as the original re-exported NOISE and ATMO
//
// Everything’s in linear light: lit ground tops out ~1.0–1.4, the things
// that glow (lava, city lights) go well past the bloom’s 1.7.

import { Fn, If, abs, acos, atan, cameraPosition, clamp, cross, dFdx, dFdy, dot, exp, exp2, float, floor, fract, fwidth, length, log2, max, min, mix, modelWorldMatrix, normalize, positionLocal, positionWorld, pow, select, sin, smoothstep, sqrt, transpose, varying, vec2, vec3, vec4 } from 'three/tsl';
import { noiseWith } from '../../../lib/three/noiseNodes';
import { inscatter } from '../../../lib/three/atmosphereNodes';
import { hapkeBrdfNode } from '../../../astra/space/hapkeMoonNode';
import { createPlanetNoise } from '../../../astra/planets/planetNoiseNode';
import { evaluateCloudDensity } from '../../../astra/planets/planetCloudNode';
import { ggxSpecularNode } from '../../../astra/planets/planetSurfaceNode';
import { FAMILY_SURFACES, cratersWith } from './bodyFamilies';
import { SKIN_FINE, SKIN_HD } from '../bodySkin';

export { noiseWith, inscatter };

const FBM_OCT = 10;
const pairOf = (h) => h.nodes ?? h;

// clouds, drawn via the shared pure-TSL curl-advected cyclone deck (planetCloudNode)
function cloudAt(g, P, nOct) {
  const { u, n, flags } = g;
  const c = evaluateCloudDensity(P, u.uTime, u.uCloud, n, { octaves: nOct, storm: flags.STORMS ? 0.92 : 0.25 });
  return { cover: c.cover, thick: c.thick };
}

// ── The scans up close (the GLSL’s DETAIL): uDetK = (frequency in tiles a
// radius, colour strength, normal strength, on 0…1) ──
const LUMA = vec3(0.2126, 0.7152, 0.0722);
// a triplanar read of t at q (its slopes dq: { x, y }), each face weighted by w
const tri = (t, q, dq) => [
  t.sample(q.yz).grad(dq.x.yz, dq.y.yz),
  t.sample(q.zx).grad(dq.x.zx, dq.y.zx),
  t.sample(q.xy).grad(dq.x.xy, dq.y.xy),
];
const triLum = (t, q, dq, w) => {
  const [a, b, c] = tri(t, q, dq);
  return dot(a.rgb, LUMA).mul(w.x).add(dot(b.rgb, LUMA).mul(w.y)).add(dot(c.rgb, LUMA).mul(w.z));
};
// the normal map’s tilt, carried onto the sphere’s axes (a tangential push)
const triTilt = (t, q, dq, w) => {
  const [ta, tb, tc] = tri(t, q, dq);
  const a = ta.xy.mul(2.0).sub(1.0);
  const b = tb.xy.mul(2.0).sub(1.0);
  const c = tc.xy.mul(2.0).sub(1.0);
  return vec3(0.0, a.x, a.y).mul(w.x).add(vec3(b.y, 0.0, b.x).mul(w.y)).add(vec3(c.x, c.y, 0.0).mul(w.z));
};
// the points the scans are read at, and their slopes across the pixel (taken
// here, before any branch, as the GLSL’s implicit ones were)
function detailAt(g, P) {
  const f = g.u.uDetK.x;
  const q1 = P.mul(f).toVar();
  const q2 = P.mul(f).mul(6.5).add(0.37).toVar();
  const q1b = q1.mul(0.6).toVar();
  const q2b = q2.mul(0.6).toVar();
  const d = (q) => ({ x: dFdx(q), y: dFdy(q) });
  return { q1, q2, q1b, q2b, d1: d(q1), d2: d(q2), d1b: d(q1b), d2b: d(q2b) };
}
function detail(g, P, s, at) {
  const { u, gFoot } = g;
  const f = u.uDetK.x;
  // (none of it from further off: no fetches; its weight’s already 0 at that edge)
  If(u.uDetK.w.greaterThan(0.0).and(gFoot.mul(f).lessThan(0.05)), () => {
    const k1 = float(1.0).sub(smoothstep(0.012, 0.05, gFoot.mul(f))).mul(u.uDetK.w).toVar();
    const k2 = float(1.0).sub(smoothstep(0.012, 0.05, gFoot.mul(f).mul(6.5))).mul(u.uDetK.w).toVar();
    const w = pow(abs(P), vec3(4.0)).toVar();
    w.divAssign(w.x.add(w.y).add(w.z));
    const Gt = s.grad.sub(P.mul(dot(s.grad, P)));
    const steep = smoothstep(0.18, 0.55, length(Gt)).toVar();
    const a1 = triLum(u.uDetA, at.q1, at.d1, w).div(u.uDetMean.x);
    const a2 = triLum(u.uDetA, at.q2, at.d2, w).div(u.uDetMean.x);
    const b1 = triLum(u.uDetB, at.q1b, at.d1b, w).div(u.uDetMean.y);
    const b2 = triLum(u.uDetB, at.q2b, at.d2b, w).div(u.uDetMean.y);
    const d1 = mix(a1, b1, steep);
    const d2 = mix(a2, b2, steep);
    const land = float(1.0).sub(clamp(s.wet, 0.0, 1.0)).toVar();
    const d = mix(1.0, clamp(d1, 0.2, 2.2), k1.mul(u.uDetK.y).mul(land)).mul(mix(1.0, clamp(d2, 0.2, 2.2), k2.mul(u.uDetK.y).mul(0.8).mul(land)));
    s.alb.mulAssign(d);
    const tilt = mix(triTilt(u.uDetAN, at.q1, at.d1, w), triTilt(u.uDetBN, at.q1b, at.d1b, w), steep).mul(k1).add(mix(triTilt(u.uDetAN, at.q2, at.d2, w), triTilt(u.uDetBN, at.q2b, at.d2b, w), steep).mul(k2).mul(0.7));
    s.grad.subAssign(tilt.mul(u.uDetK.z).mul(land));
  });
}
// From orbit (uNearOct, eased in by bodies.js once the world’s over 300
// pixels tall), a fine grain in the ground’s relief, its slope by finite
// differences (two taps past the one here), so the land catches the sun the
// way the universe map’s planets’ normal maps do, and shaded a little by it.
// Gone again as the scans come in up close, and never on water.
function nearRelief(g, P, s) {
  const { u, n, octs, fade, gFoot } = g;
  const f = 48.0;
  const land = float(1.0).sub(clamp(s.wet, 0.0, 1.0));
  const k = clamp(u.uNearOct.sub(0.25).div(1.5), 0.0, 1.0).mul(fade(f)).mul(land).mul(smoothstep(0.012, 0.05, gFoot.mul(u.uDetK.x))).mul(clamp(u.uBump.div(0.02), 0.2, 1.5)).toVar();
  If(k.greaterThan(0.0), () => {
    const o = min(octs(f), 3.0).toVar();
    const t1 = normalize(cross(P, select(abs(P.y).lessThan(0.9), vec3(0.0, 1.0, 0.0), vec3(1.0, 0.0, 0.0)))).toVar();
    const t2 = cross(P, t1).toVar();
    const e = float(0.25).div(float(f).mul(exp2(o.sub(1.0)))).toVar();
    const q = P.mul(f).add(13.7).toVar();
    const h0 = n.fbm(q, o).toVar();
    const h1 = n.fbm(q.add(t1.mul(e.mul(f))), o);
    const h2 = n.fbm(q.add(t2.mul(e.mul(f))), o);
    s.grad.addAssign(t1.mul(h1.sub(h0)).add(t2.mul(h2.sub(h0))).div(e).mul(0.1 / f).mul(k));
    // (and a touch in its colour: a canopy’s crowns, the grit in the sand,
    // which show front-lit too, where a slope doesn’t)
    s.alb.mulAssign(float(1.0).add(h0.mul(0.22).mul(k)));
  });
}

// ── The game’s skin from orbit (../bodySkin.js’s SKIN_FRAG): uSkinK = (times
// round, normal strength, the normal’s green sign, the colour’s alpha at
// which the ground is water); uSkinC = (the clouds’ times round, the
// coverage under which there’s no cloud, -, -) ──
// three’s sphere UVs for a point on the unit sphere (u from the seam at -x, v up)
const skinUv = (P) => vec2(atan(P.z, P.x.negate()).div(6.2831853), float(1.0).sub(acos(clamp(P.y, -1.0, 1.0)).div(3.14159265)));
// and their slopes across the pixel: the u that doesn’t jump at the seam
// lends its slope, so the seam’s pixels take the mip their neighbours do
function skinUvs(P) {
  const uv = skinUv(P).toVar();
  const a = uv.x;
  const b = fract(a.add(0.5));
  const ua = vec2(dFdx(a), dFdy(a)).toVar();
  const ub = vec2(dFdx(b), dFdy(b)).toVar();
  const du = select(dot(ua, ua).lessThan(dot(ub, ub)), ua, ub).toVar();
  return { uv, dx: vec2(du.x, dFdx(uv.y)).toVar(), dy: vec2(du.y, dFdy(uv.y)).toVar() };
}
// a map at uv, n times round, turned that much of the way round
const skinAt = (t, sk, uv, turn, nRound) => {
  const k = vec2(nRound, 1.0);
  return t.sample(uv.add(vec2(turn, 0.0)).mul(k)).grad(sk.dx.mul(k), sk.dy.mul(k));
};
// High and Ultra under an orbit map (../bodySkin.js's SKIN_HD, line for line): the map's
// alpha moved where it is neither land nor sea by an fbm a texel wide and finer
function skinCoast(g, P, a) {
  const out = float(a).toVar();
  const edge = a.mul(float(1.0).sub(a)).mul(4.0).toVar();
  const f = float(0.5).div(g.u.uSkinTexel.y.mul(3.14159265)).toVar();
  const w = g.fade(f).toVar();
  If(edge.greaterThan(0.0).and(w.greaterThan(0.0)), () => {
    out.addAssign(g.n.fbm(P.mul(f).add(23.1), g.octs(f)).mul(SKIN_HD.coast).mul(edge).mul(w));
  });
  return out;
}
// the lookup moved by an fbm about three texels wide and finer (../bodySkin.js's skinWander)
function skinWander(g, P) {
  const out = vec2(0.0).toVar();
  const f = float(0.35).div(g.u.uSkinTexel.y.mul(3.14159265)).toVar();
  const w = g.fade(f).toVar();
  If(w.greaterThan(0.0), () => {
    const o = g.octs(f).toVar();
    out.assign(vec2(g.n.fbm(P.mul(f).add(3.7), o), g.n.fbm(P.mul(f).add(11.3), o)).mul(w.mul(SKIN_HD.wander)).mul(g.u.uSkinTexel));
  });
  return out;
}
// the family's relief and tone under the map, and how glossy the pixel is
function skinUnder(g, s, c, ca, cw, famG, famA, grv, k) {
  const { u } = g;
  const H = SKIN_HD;
  const landK = float(1.0).sub(smoothstep(u.uSkinK.w.sub(cw), u.uSkinK.w.add(cw), ca)).toVar();
  const under = smoothstep(H.from, H.to, u.uSkinTexel.y.mul(3.14159265).div(g.gFoot)).mul(landK).toVar();
  grv.addAssign(famG.mul(under.mul(H.relief)));
  const lumW = vec3(0.2126, 0.7152, 0.0722);
  const lum = dot(c.rgb, lumW).toVar();
  s.alb.mulAssign(mix(1.0, clamp(sqrt(dot(famA, lumW).div(max(lum, 0.02))), 0.7, 1.4), under.mul(k).mul(H.tone)));
  const seaK = float(1.0).sub(landK).toVar();
  const shore = smoothstep(0.06, 0.3, ca).mul(landK).toVar();
  const mx = max(c.r, max(c.g, c.b)).toVar();
  const ice = smoothstep(H.iceLum, H.iceLum + 0.2, lum).mul(float(1.0).sub(smoothstep(0.45, 0.65, mx.sub(min(c.r, min(c.g, c.b))).div(max(mx, 1e-3))))).mul(landK).toVar();
  // (an ice world's land is ice, whatever its colour: its family's)
  if (g.icy) ice.assign(max(ice, landK.mul(0.8)));
  g.gloss.assign(k.mul(seaK.mul(H.gloss.sea).add(max(ice.mul(H.gloss.ice), shore.mul(H.gloss.wet)))));
  g.rough.assign(mix(mix(H.rough.wet, H.rough.ice, ice.div(ice.add(shore).add(1e-3))), H.rough.sea, seaK));
}
// a GGX highlight, a sun's worth (../bodySkin.js's skinGgx)
function skinGgx(N, L, V, r) {
  const H = normalize(L.add(V)).toVar();
  const nl = max(dot(N, L), 0.0).toVar();
  const nv = max(dot(N, V), 1e-3).toVar();
  const nh = max(dot(N, H), 0.0).toVar();
  const a = r.mul(r).toVar();
  const a2 = a.mul(a).toVar();
  const d = nh.mul(nh).mul(a2.sub(1.0)).add(1.0).toVar();
  const vis = float(0.5).div(max(mix(nl.mul(nv).mul(2.0), nl.add(nv), a), 1e-4));
  const fr = float(0.02).add(float(0.98).mul(pow(float(1.0).sub(max(dot(V, H), 0.0)), 5.0)));
  return a2.div(d.mul(d).mul(3.14159265)).mul(vis).mul(fr).mul(nl);
}
// a cloud's own shade, deeper where more cloud lies toward the sun (../bodySkin.js's skinCloudBody)
const skinCloudBody = (shade, cloud) => float(1.0).sub(clamp(shade.div(0.7).sub(cloud), 0.0, 1.0).mul(SKIN_HD.cloudShade));
function skin(g, P, s, sk) {
  const { u, flags } = g;
  const k = u.uSkinMix;
  If(k.greaterThan(0.0), () => {
    // (an orbit map's lookup, moved in wide bends always and finely once a texel is a few pixels wide: ../bodySkin.js's skinJit)
    let uv = sk.uv;
    if (g.fine) {
      const q = P.mul(SKIN_FINE.at);
      const r = P.mul(SKIN_FINE.warpAt);
      const bend = vec2(g.n.noise(r.add(1.3)), g.n.noise(r.add(6.1))).add(vec2(g.n.noise(r.mul(2.7).add(4.4)), g.n.noise(r.mul(2.7).add(8.2))).mul(0.4)).mul(SKIN_FINE.warp);
      uv = sk.uv.add(bend.add(vec2(g.n.noise(q.add(3.1)), g.n.noise(q.add(9.7))).mul(g.fade(SKIN_FINE.at).mul(SKIN_FINE.jitter))).mul(u.uSkinTexel)).toVar();
      if (g.hd) uv.addAssign(skinWander(g, P));
    }
    // (High and Ultra: the family's own ground kept before the map takes over, ../bodySkin.js's SKIN_HD)
    const famG = g.hd ? vec3(s.grad).toVar() : null;
    const famA = g.hd ? vec3(s.alb).toVar() : null;
    const c = skinAt(u.uSkinColor, sk, uv, 0.0, u.uSkinK.x).toVar();
    // (and the coast worked fractal at the pixel: skinCoast)
    const ca = g.hd ? skinCoast(g, P, c.a) : c.a;
    // (its edge as soft as the alpha's step across the pixel: never a stair)
    const cw = g.hd ? max(0.06, fwidth(ca).mul(0.75)).toVar() : 0.06;
    s.alb.assign(mix(s.alb, c.rgb, k));
    // (the game’s smoothness, kept in the alpha: its seas are the smooth part)
    if (flags.SKIN_SEAS) s.wet.assign(mix(s.wet, smoothstep(u.uSkinK.w.sub(cw), u.uSkinK.w.add(cw), ca), k));
    else s.wet.mulAssign(float(1.0).sub(k));
    if (typeof g.glow === 'number') s.emit.assign(mix(s.emit, c.rgb.mul(smoothstep(u.uSkinK.w.sub(cw), u.uSkinK.w.add(cw), ca)).mul(g.glow), k));
    else s.emit.mulAssign(float(1.0).sub(k));
    let gr = vec3(0.0);
    if (flags.SKIN_NORMAL) {
      // the map’s tilt along the map’s east and north (east: the way u grows)
      const nm = skinAt(u.uSkinNormal, sk, uv, 0.0, u.uSkinK.x).xyz.mul(2.0).sub(1.0).toVar();
      const east = normalize(vec3(P.z, 0.0, P.x.negate()).add(vec3(1e-5, 0.0, 0.0))).toVar();
      gr = east.mul(nm.x).add(cross(P, east).mul(nm.y).mul(u.uSkinK.z)).negate().mul(u.uSkinK.y);
    }
    if (g.fine) {
      // the land under an orbit map's texels, grained as fine as the pixel (../bodySkin.js's SKIN_FINE)
      const fineK = g.fade(SKIN_FINE.f).mul(float(1.0).sub(smoothstep(u.uSkinK.w.sub(cw), u.uSkinK.w.add(cw), ca))).toVar();
      const grv = vec3(gr).toVar();
      If(fineK.greaterThan(0.0), () => {
        fineK.mulAssign(float(0.7).add(g.n.noise(P.mul(SKIN_FINE.patch).add(4.7)).mul(0.3)));
        const fine = g.n.fbmd(P.mul(SKIN_FINE.f).add(17.3), g.octs(SKIN_FINE.f), 0.55).toVar();
        grv.addAssign(fine.yzw.mul(u.uBump.mul(SKIN_FINE.f * SKIN_FINE.relief)).mul(fineK));
        s.alb.mulAssign(float(1.0).add(fine.x.mul(SKIN_FINE.colour).mul(fineK).mul(k)));
      });
      if (g.hd) skinUnder(g, s, c, ca, cw, famG, famA, grv, k);
      gr = grv;
    }
    s.grad.assign(mix(s.grad, gr, k));
  });
}
// the game’s clouds as the cover (their light stays the site’s), drifting
// at the look’s own rate, and their shadow a little toward the sun
function skinClouds(g, P, s, thick, sk) {
  const { u, flags, gSunObj } = g;
  if (!flags.SKIN_CLOUDS) return;
  const k = u.uSkinMix;
  If(k.greaterThan(0.0), () => {
    const turn = u.uTime.mul(u.uCloud.z).div(6.2831853).toVar();
    const cov = smoothstep(u.uSkinC.y, 1.0, skinAt(u.uSkinClouds, sk, sk.uv, turn, u.uSkinC.x).r).toVar();
    s.cloud.assign(mix(s.cloud, cov, k));
    s.shade.assign(mix(s.shade, smoothstep(u.uSkinC.y, 1.0, skinAt(u.uSkinClouds, sk, skinUv(normalize(P.add(gSunObj.mul(0.015)))), turn, u.uSkinC.x).r).mul(0.7), k));
    thick.assign(mix(thick, cov, k));
  });
}

// relief, clouds, sunlight (one or two suns), the sea’s glint, a faint
// light on the night side, the look’s own light, then the haze
export function surfaceFrag(family, slots, { skin: painted = false, glow = null, fine = false, hd = false, uniforms: u, defines = {} } = {}) {
  // (each #define a flag that’s true: the GLSL’s are empty strings)
  const flags = Object.fromEntries(Object.keys(defines).map((k) => [k, true]));
  const n = createPlanetNoise(u.uSeed, { octaves: Number(defines.FBM_OCT ?? FBM_OCT) });
  const palList = pairOf(u.uPal);
  const pal = Object.fromEntries(slots.map((name, i) => [name.toUpperCase(), palList[i]]));
  const [sunDir0, sunDir1] = pairOf(u.uSunDir);
  const [sunCol0, sunCol1] = pairOf(u.uSunCol);
  const craters = cratersWith(n);
  const march = 'ATMO' in flags ? inscatter(u, { steps: 7, scatter: true, ozone: 1, fill: 0.14 }) : null;
  return Fn(() => {
    const P = normalize(positionLocal).toVar();
    // how much of the unit sphere this pixel covers (whatever the screen’s size)
    const lx = length(dFdx(P));
    const ly = length(dFdy(P));
    const gFoot = max(max(sqrt(lx.mul(ly)), float(0.4).mul(max(lx, ly))), 1e-7).toVar();
    const R = u.uRot;
    const Ng = normalize(R.mul(P)).toVar();
    const gSunObj = normalize(transpose(R).mul(sunDir0)).toVar();
    const gNight = float(1.0).sub(smoothstep(-0.14, 0.1, max(dot(Ng, sunDir0), dot(Ng, sunDir1)))).toVar();
    // octaves of an fbm starting at frequency f this pixel can show (and from
    // orbit on a strong device, uNearOct more: bodies.js’s nearOctaves)
    const octs = (f) => clamp(log2(float(0.45).div(gFoot.mul(f))).add(u.uNearOct), 1.0, u.uMaxOct.add(u.uNearOct));
    // 1 while a pattern of frequency f is resolved here, fading to 0 before it’d alias
    const fade = (f) => float(1.0).sub(smoothstep(0.1, 0.45, gFoot.mul(f)));
    const g = { u, n, pal, palList, flags, gFoot, gNight, gSunObj, octs, fade, craters, glow, fine: Boolean(fine) && Boolean(u.uSkinTexel) };
    g.hd = g.fine && Boolean(hd) && Boolean(painted);
    g.icy = family === 'ice';
    if (g.hd) Object.assign(g, { gloss: float(0.0).toVar(), rough: float(0.5).toVar() });
    // (the slopes a branch reads its textures with, taken out here)
    const sk = painted ? skinUvs(P) : null;
    const at = 'DETAIL' in flags ? detailAt(g, P) : null;
    const s = { alb: vec3(0.5).toVar(), grad: vec3(0.0).toVar(), wet: float(0.0).toVar(), emit: vec3(0.0).toVar(), cloud: float(0.0).toVar(), shade: float(0.0).toVar() };
    FAMILY_SURFACES[family](P, s, g);
    if (sk) skin(g, P, s, sk);
    if (at) {
      If(u.uNearOct.greaterThan(0.01), () => nearRelief(g, P, s));
      detail(g, P, s, at);
    }
    const thick = float(0.0).toVar();
    if ('CLOUDS' in flags) {
      // (down under them, skimming the ground, they’re overhead: only their shadows show)
      const under = smoothstep(0.03, 0.12, length(cameraPosition.sub(u.uCenter)).div(u.uR).sub(1.0)).toVar();
      const co = min(octs(u.uCloud.w), select(u.uMaxOct.greaterThan(6.0), g.hd ? 7.0 : 6.0, 4.0)).toVar();
      If(under.greaterThan(0.0), () => {
        const c = cloudAt(g, P, co);
        s.cloud.assign(c.cover.mul(under));
        thick.assign(c.thick);
      });
      s.shade.assign(cloudAt(g, normalize(P.add(gSunObj.mul(0.015))), min(co, 3.0)).cover.mul(0.7));
    }
    if (sk) skinClouds(g, P, s, thick, sk);
    const Gt = s.grad.sub(P.mul(dot(s.grad, P)));
    const N = normalize(R.mul(normalize(P.sub(Gt)))).toVar();
    const V = normalize(cameraPosition.sub(positionWorld)).toVar();
    const nv = max(dot(N, V), 0.0).toVar();
    const col = vec3(0.0).toVar();
    const ccol = vec3(0.0).toVar();
    if (family === 'moon') {
      const lit0 = smoothstep(-0.04, 0.08, dot(Ng, sunDir0)).mul(float(1.0).sub(s.shade));
      const lit1 = smoothstep(-0.04, 0.08, dot(Ng, sunDir1));
      col.addAssign(hapkeBrdfNode({
        normal: N,
        viewDir: V,
        sunDir: sunDir0,
        sunColor: sunCol0.mul(lit0).mul(3.1),
        secondarySunDir: sunDir1,
        secondarySunColor: sunCol1.mul(lit1).mul(3.1),
        secondarySunIntensity: 1.0,
        albedo: s.alb,
        preset: 'lunar',
      }));
    } else {
      const isGas = family === 'gas';
      const isCity = family === 'city';
      const roughBase = isGas ? float(0.92) : isCity ? float(0.46) : float(0.84);
      const rough = mix(roughBase, float(0.085), s.wet);
      const f0 = isCity ? mix(vec3(0.18), vec3(0.02), s.wet) : mix(vec3(0.03), vec3(0.02), s.wet);
      for (const [L, C] of [[sunDir0, sunCol0], [sunDir1, sunCol1]]) {
        const mu = dot(Ng, L).toVar();
        const sunC = C.mul(mix(mix(u.uSunset, vec3(1.0), 0.35), vec3(1.0), smoothstep(-0.03, 0.22, mu))).toVar();
        const lit = smoothstep(isGas ? -0.09 : -0.045, isGas ? 0.14 : 0.09, mu);
        const ndl = max(dot(N, L), 0.0);
        const diffuse = isGas
          ? s.alb.mul(pow(max(ndl, 1e-4), 0.84)).mul(pow(max(nv, 1e-3), 0.28)).mul(1.08)
          : s.alb.mul(ndl);
        const spec = ggxSpecularNode(N, L, V, rough, f0).mul(isGas ? float(0.02) : s.wet.mul(0.85).add(isCity ? 0.45 : 0.1));
        const sheen = isGas ? vec3(0.0) : ggxSpecularNode(N, L, V, float(0.28), vec3(0.02)).mul(s.wet).mul(0.5);
        const lightOf = diffuse.add(spec).add(sheen);
        col.addAssign(sunC.mul(lit).mul(float(1.0).sub(s.shade)).mul(g.hd ? lightOf.add(g.gloss.mul(skinGgx(N, L, V, g.rough))) : lightOf));
        ccol.addAssign(sunC.mul(smoothstep(-0.07, 0.14, mu)).mul(float(0.28).add(float(0.72).mul(pow(max(mu, 0.0), 0.78)))));
      }
    }
    // Vacuum night side stays ink black (0.0 ambient floor, zero grey washout)
    const body = float(0.66).add(float(0.34).mul(thick));
    col.assign(mix(col, u.uCloudCol.mul(ccol.mul(g.hd ? body.mul(skinCloudBody(s.shade, s.cloud)) : body)), s.cloud));
    col.addAssign(s.emit.mul(float(1.0).sub(s.cloud.mul(0.72))));
    if (march) {
      const ro = cameraPosition.sub(u.uCenter).div(u.uR).toVar();
      const rd = positionWorld.sub(u.uCenter).div(u.uR).sub(ro).toVar();
      const tm = length(rd).toVar();
      const sc = march(ro, rd.div(max(tm, 1e-5)), tm).toVar();
      const near = mix(0.28, 1.0, smoothstep(0.0, 0.35, tm)).toVar();
      col.assign(col.mul(mix(1.0, sc.w, near.mul(0.55))).add(sc.xyz.mul(near.mul(0.55))));
    }
    return col;
  }, 'vec3')();
}

// ── Scarif’s shield (../bodyShield.js): a faint blue shell of hexagons,
// brighter edge-on, and a ship’s bump into it (uHit: 1 as it lands, dying
// away; uHitAt: where, on the unit sphere, object space) ──
const hash12 = Fn(
  ([p]) => {
    const p3 = fract(vec3(p.xyx).mul(0.1031)).toVar();
    p3.addAssign(dot(p3, p3.yzx.add(33.33)));
    return fract(p3.x.add(p3.y).mul(p3.z));
  },
  { p: 'vec2', return: 'float' },
);
// (GLSL’s mod: floored, whatever the backend’s % does)
const fmod = (a, b) => a.sub(b.mul(floor(a.div(b))));

export function shieldFrag(u) {
  const vN = varying(modelWorldMatrix.mul(vec4(normalize(positionLocal), 0.0)).xyz);
  return Fn(() => {
    const P = normalize(positionLocal).toVar();
    const a = abs(P).toVar();
    const uv = select(a.x.greaterThan(a.y).and(a.x.greaterThan(a.z)), P.yz.div(a.x), select(a.y.greaterThan(a.z), P.xz.div(a.y), P.xy.div(a.z))).toVar();
    const q = uv.mul(9.0).toVar();
    const r = vec2(1.0, 1.7320508);
    const hr = r.mul(0.5);
    const ga = fmod(q, r).sub(hr).toVar();
    const gb = fmod(q.sub(hr), r).sub(hr).toVar();
    const gv = select(dot(ga, ga).lessThan(dot(gb, gb)), ga, gb).toVar();
    const id = q.sub(gv).toVar();
    const ap = abs(gv).toVar();
    const hd = max(dot(ap, normalize(r)), ap.x);
    const y = float(0.5).sub(hd).toVar();
    const w = fwidth(y).mul(1.5).toVar();
    const edge = float(1.0).sub(smoothstep(0.0, w.add(0.035), y)).mul(float(0.035).div(w.add(0.035))).toVar();
    const hcell = hash12(id.add(floor(P.x.mul(3.0).add(P.y.mul(5.0)).add(P.z.mul(7.0))))).toVar();
    const glint = smoothstep(0.92, 1.0, sin(u.uTime.mul(hcell.add(0.6)).add(hcell.mul(40.0)))).mul(0.6).toVar();
    const V = normalize(cameraPosition.sub(positionWorld));
    const fres = pow(max(float(1.0).sub(abs(dot(normalize(vN), V))), 0), 3.0).toVar(); // (a dot a hair over 1 at the limb: no pow of a negative)
    const shimmer = float(0.75).add(float(0.25).mul(sin(u.uTime.mul(1.7).add(dot(P, vec3(9.0, 13.0, 7.0))))));
    const col = vec3(0.3, 0.6, 1.0).mul(float(0.003).add(edge.mul(glint.add(0.07)).mul(shimmer).mul(fres.add(0.4))).add(fres.mul(0.08)).add(glint.mul(0.03))).mul(u.uShield).toVar();
    // the bump: a flash where the ship hit, the cells round it lit up, and a
    // ring running out from it across the shell as the flash dies
    If(u.uHit.greaterThan(0.001), () => {
      const ang = acos(clamp(dot(P, u.uHitAt), -1.0, 1.0)).toVar();
      const age = float(1.0).sub(u.uHit).toVar();
      const ring = float(1.0).sub(smoothstep(0.0, float(0.05).add(age.mul(0.08)), abs(ang.sub(age.mul(0.9)))));
      const flash = exp(ang.negate().mul(14.0)).mul(u.uHit);
      const cells = exp(ang.negate().mul(5.0)).mul(edge).mul(6.0).mul(u.uHit);
      col.addAssign(vec3(0.55, 0.8, 1.0).mul(flash.mul(1.6).add(ring.mul(u.uHit).mul(0.9)).add(cells)).mul(u.uShield));
    });
    return col;
  }, 'vec3')();
}
