// The incursion's materials, as node materials (TSL), so the scene draws on
// the runtime's node renderer: WebGPU where there is one, WebGL 2 under it.
// Each Earth is drawn in its own turning frame: every vector a material
// reads (the way to the other Earth, the sun, the camera) is handed to it in
// that frame each frame by ./scene.js, so the maps stay fixed to the ground
// while the effects stay fixed to the collision.
//
//   earthUniforms(blank, flat) → u: one Earth's maps and numbers
//   globeMaterial(u)   the ground: the Blue Marble's day, the land's relief lit
//                      by the sun, the sea's glint, the Black Marble's lights,
//                      and the other Earth's shadow (the far one stands in the
//                      near one's, so it is seen night-side, navy, its cities
//                      lit); and the collision's: a slight tidal stretch, the
//                      crust squashed against the other with a ridge thrown up
//                      round it, fractures spreading from the touch with melt
//                      in them, the lights going out across the near face, and
//                      at the break-up the crust in plates with fire between
//   cloudMaterial(u)   the cloud shell, torn open at the touch, lit from under
//   airMaterial(u)     the atmosphere, a shell's inside: a thin blue limb,
//                      stretched by the tide; the far Earth's warms toward the
//                      comics' maroon as they close (no seam where they meet:
//                      nothing the research saw has one)
//   skyMaterial(sky)   the stars and the incursion's sky: black with a teal
//                      cast far apart, Hickman's magenta-crimson as they close
//   ringMaterial()     the debris disc's glowing dust (an effect: a volume of light)
//
// Colours are linear and run over one where they glow: the runtime's chain
// blooms them and tone maps the frame once at its end (./look.js).

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Discard, Fn, If, PI, cameraPosition, normalWorld, positionWorld, asin, atan, clamp, dot, equirectUV, exp, float, length, max, min, mix, mx_fractal_noise_float, mx_fractal_noise_vec3, mx_noise_float, mx_worley_noise_vec2, normalize, positionLocal, pow, select, smoothstep, sqrt, texture, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl';

export const CLOUDS_UP = 0.012; // the cloud shell over the ground
export const AIR = 1.065; // the top of the air

// texture coordinates from the direction (longitude 0 at +z): no seam, no
// pinched poles, as the Earth world reads its maps
const uvOf = (n) => vec2(atan(n.x, n.z).div(2 * Math.PI).add(0.5), asin(clamp(n.y, -1, 1)).div(PI).add(0.5));

// the melt, by heat 0 … 1: dull red, orange, white-yellow, past one so it blooms
const meltOf = (heat) => mix(mix(vec3(0.9, 0.12, 0.02), vec3(1.4, 0.45, 0.06), smoothstep(0, 0.5, heat)), vec3(2.2, 1.5, 0.7), smoothstep(0.5, 1, heat));

export function earthUniforms(blank, flat) {
  return {
    tDay: texture(blank),
    tNight: texture(blank),
    tClouds: texture(blank),
    tWater: texture(blank),
    tRelief: texture(flat),
    uHasNight: uniform(0),
    uHasClouds: uniform(0),
    // in this Earth's own frame:
    uAxis: uniform(new THREE.Vector3(1, 0, 0)), // toward the other Earth
    uSun: uniform(new THREE.Vector3(0, 0, 1)),
    uCam: uniform(new THREE.Vector3(0, 0, 5)),
    uHalf: uniform(2), // from the centre to the plane where the two meet
    uTide: uniform(0),
    uDrag: uniform(0),
    uDark: uniform(0),
    uCrack: uniform(0),
    uMolten: uniform(0),
    uBurst: uniform(0),
    uAir: uniform(0),
    uTime: uniform(0),
    uCloud: uniform(0), // the clouds' drift, a fraction of the way round
    uWeather: uniform(0), // the other Earth's weather: its clouds read mirrored, north for south
    uAirTint: uniform(new THREE.Color(0.22, 0.48, 1)),
    uSeed: uniform(0),
    uMood: uniform(0), // 0 the film's cold, 1 the comics' crimson
    uFire: uniform(0), // how much of the near face burns
    uRing: uniform(0), // how hard the two are pressed together: the contact ring's heat
    uTint: uniform(new THREE.Color(1, 1, 1)), // the comics' sky on the far Earth's disc, at the mood
  };
}

// How much sun reaches a point on this Earth past the other: the other is a
// unit sphere `apart` along the axis, and this point is in its shadow where
// the line toward the sun passes within a radius of its centre (soft at the
// edge, as the other's air bends the light). → 0 … 1
const sunPast = (u, P) => {
  const to = u.uAxis.mul(u.uHalf.mul(2)).sub(P).toVar();
  const along = dot(to, u.uSun);
  const off = length(to.sub(u.uSun.mul(along)));
  return mix(float(1), smoothstep(0.9, 1.12, off), smoothstep(0, 0.2, along));
};

// The shape: a unit direction `n` at radius `r`, stretched by the tide and,
// where it would pass the plane the two meet at, pushed back to it and out
// round it (`squash`: the crust flattened against the other, its ridge).
// → { p, excess }
function shaped(u, n, r, { squash = true, plates = false } = {}) {
  const a = u.uAxis;
  const x = dot(n, a).toVar();
  const p = n.mul(r).toVar();
  // the tide: both ends drawn out along the line between them, the near end most
  p.addAssign(a.mul(x.mul(u.uTide).mul(0.07).mul(r)));
  p.addAssign(a.mul(u.uTide.mul(0.12).mul(r).mul(pow(max(x, 0), 4))));
  if (plates) {
    // the break-up: the crust parts along the cells' edges, the rifts sink and the plates lift unevenly
    const cell = mx_worley_noise_vec2(n.add(mx_fractal_noise_vec3(n.mul(2.4).add(u.uSeed), 3).mul(0.16)).mul(4.2).add(u.uSeed));
    const rift = smoothstep(0.1, 0.0, cell.y.sub(cell.x));
    const lift = mx_noise_float(n.mul(2.3).add(u.uSeed.mul(1.7))).mul(0.5).add(0.5);
    const reach = smoothstep(-0.6, 0.6, x);
    p.addAssign(n.mul(u.uBurst.mul(reach).mul(lift.mul(0.09).sub(rift.mul(0.06)))));
  }
  if (squash) {
    // crushed toward the touch: the crust buckles in folds that grow as they press harder
    const toPlane = u.uHalf.sub(dot(p, a));
    const crush = smoothstep(0.45, 0.0, toPlane).mul(u.uRing);
    const fold = mx_fractal_noise_float(n.mul(7).add(u.uSeed), 3);
    p.addAssign(n.mul(fold.mul(0.035).sub(0.02).mul(crush).mul(r)));
  }
  const excess = float(0).toVar();
  if (squash) {
    excess.assign(max(dot(p, a).sub(u.uHalf), 0));
    p.subAssign(a.mul(excess));
    // what was pushed back goes out round the contact: the ridge
    const side = p.sub(a.mul(dot(p, a)));
    p.addAssign(normalize(side.add(vec3(1e-5, 0, 0))).mul(excess.mul(0.85)));
  }
  return { p, excess, plane: u.uHalf.sub(dot(p, a)) };
}

// the fractures: a cell pattern's edges, the cells warped so no two are
// alike, as lines 0 … 1; the fine net only where the heat is (`fine`)
const fractures = (n, seed, fine) => {
  const w = n.add(mx_fractal_noise_vec3(n.mul(2.4).add(seed), 3).mul(0.16));
  const big = mx_worley_noise_vec2(w.mul(4.2).add(seed));
  const small = mx_worley_noise_vec2(w.mul(13).add(seed.mul(0.37)));
  const a = smoothstep(0.045, 0.0, big.y.sub(big.x));
  const b = smoothstep(0.03, 0.0, small.y.sub(small.x)).mul(fine).mul(0.7);
  return max(a, b);
};

// What burns at a point: → vec3(front, charred, glow). The burning regions are
// a threshold of noise at three scales summed (one huge, one middling, one
// small), lowered toward the touch so they are dense there and sparse far
// off; only land burns; `front` is the band just inside each region's edge,
// `charred` the ground behind it, `glow` the light the fire gives up through cloud.
function burnOf(u, N, x, water) {
  const reach = smoothstep(u.uFire.mul(1.1).oneMinus(), u.uFire.mul(1.1).oneMinus().add(0.5), x);
  const field = mx_fractal_noise_float(N.mul(1.6).add(u.uSeed), 2).mul(0.5).add(mx_fractal_noise_float(N.mul(5).add(u.uSeed.mul(0.7)), 3).mul(0.32)).add(mx_fractal_noise_float(N.mul(17).add(u.uSeed.mul(0.3)), 3).mul(0.18)).mul(0.5).add(0.5).toVar();
  // (the nearer the touch, the lower the bar: more of the land is alight)
  const bar = mix(float(0.78), float(0.36), reach.mul(u.uFire)).toVar();
  const land = smoothstep(0.6, 0.2, water);
  const alight = smoothstep(bar, bar.add(0.03), field).mul(land).mul(smoothstep(0, 0.02, u.uFire)).toVar();
  const front = alight.mul(smoothstep(bar.add(0.07), bar.add(0.03), field));
  const charred = alight.mul(smoothstep(bar.add(0.04), bar.add(0.1), field));
  const glow = smoothstep(bar.sub(0.06), bar.add(0.05), field).mul(land).mul(u.uFire).mul(reach);
  return vec3(front, charred, glow);
}

export function globeMaterial(u) {
  const material = new MeshBasicNodeMaterial();
  const vN = varying(vec3(0), 'vN');
  const vX = varying(float(0), 'vSquash');
  const vD = varying(float(1), 'vPlane');
  material.positionNode = Fn(() => {
    const n = normalize(positionLocal).toVar();
    vN.assign(n);
    const s = shaped(u, n, 1, { plates: true });
    vX.assign(s.excess);
    vD.assign(s.plane);
    return s.p;
  })();
  material.colorNode = Fn(() => {
    const N = normalize(vN).toVar();
    const a = u.uAxis;
    const x = dot(N, a).toVar();
    // the seas and the land dragged toward the other Earth: each point reads what lay behind it
    const pull = u.uDrag.mul(0.05).mul(pow(max(x, 0), 2));
    const Nt = normalize(N.sub(a.mul(pull))).toVar();
    const at = uvOf(Nt).toVar();
    const east = normalize(vec3(0, 1, 0).cross(N).add(vec3(1e-6, 0, 0))).toVar();
    const north = N.cross(east).toVar();
    const water = u.tWater.sample(at).r.toVar();
    const slope = u.tRelief.sample(at).rg.mul(2).sub(1);
    const Nr = normalize(N.sub(water.oneMinus().mul(0.7).mul(east.mul(slope.x).add(north.mul(slope.y)))));
    const past = sunPast(u, N).toVar();
    const sunUp = dot(N, u.uSun).mul(past).sub(past.oneMinus().mul(0.3)).toVar();
    const lit = max(dot(Nr, u.uSun), 0).mul(past);
    const day = u.tDay.sample(at).rgb.toVar();
    // the clouds' shadows on the ground
    const cuv = vec2(at.x.add(u.uCloud), mix(at.y, at.y.oneMinus(), u.uWeather));
    const shade = u.tClouds.sample(cuv).r.mul(u.uHasClouds).toVar();
    const col = day.mul(lit.mul(1.5).add(0.01)).mul(shade.mul(0.45).oneMinus()).toVar();

    // the sun on the sea
    const V = normalize(u.uCam.sub(N)).toVar();
    const H = normalize(u.uSun.add(V));
    // (a lobe on the water alone, roughened by the swell and broken by cloud and coast, not a lamp)
    const swell = mx_noise_float(N.mul(260)).mul(0.004);
    const nh = max(dot(N, H).add(swell), 0);
    const glint = pow(nh, 700).mul(0.16).add(pow(nh, 60).mul(0.02));
    col.addAssign(vec3(1, 0.9, 0.75).mul(glint).mul(smoothstep(0.6, 1, water)).mul(smoothstep(-0.02, 0.15, sunUp)).mul(shade.oneMinus()));

    // the lights at night, going out from the near face back as the dark spreads, flickering at its edge
    const night = smoothstep(0.06, -0.2, sunUp).toVar();
    const edge = u.uDark.mul(1.7).oneMinus();
    const flick = mx_noise_float(N.mul(40).add(vec3(u.uTime.mul(3), 0, 0))).mul(0.12);
    const out = smoothstep(edge.sub(0.12), edge.add(0.02), x.add(flick)).mul(smoothstep(0, 0.02, u.uDark));
    const lights = u.tNight.sample(at).rgb;
    col.addAssign(lights.mul(lights).mul(vec3(1.6, 1.15, 0.7)).mul(2.6).mul(night).mul(u.uHasNight).mul(shade.mul(0.6).oneMinus()).mul(out.oneMinus()));
    // and the night side navy, the land still faintly there (the film's dark Earth with its cities)
    col.addAssign(day.mul(vec3(0.05, 0.075, 0.14)).add(vec3(0.004, 0.008, 0.02)).mul(night));
    // the fire on the land: burning seen from orbit is filled, at many scales at once (a few huge
    // regions, many small), densest toward the touch and thinning away from it, on land not sea:
    // a bright front at each burning region's edge, the ground behind it charred with embers,
    // and the glow diffused up through the cloud over it (./nodes.js burnOf)
    const burn = burnOf(u, N, x, water).toVar();
    col.mulAssign(burn.y.mul(0.85).oneMinus());
    col.addAssign(meltOf(burn.x.mul(0.8).add(0.1)).mul(burn.x).mul(2.2).mul(shade.mul(0.55).oneMinus()));
    col.addAssign(meltOf(float(0.25)).mul(burn.y).mul(0.12));
    col.addAssign(vec3(1.2, 0.4, 0.08).mul(burn.z).mul(shade).mul(0.5));
    // the comics' sky on the far Earth's disc as they close
    col.assign(mix(col, col.mul(u.uTint).add(u.uTint.mul(0.012)), u.uMood));

    // the ground nearest the other scorched dark before it melts
    const near = smoothstep(0.55, 1, x).toVar();
    col.mulAssign(near.mul(max(u.uMolten, u.uFire.mul(0.6))).mul(0.75).oneMinus());

    // the fractures, out from the touch as the crust gives, molten in them
    const front = max(u.uCrack.mul(1.05), u.uBurst.mul(1.7)).oneMinus();
    const reach = smoothstep(front.sub(0.04), front.add(0.3), x).mul(smoothstep(0, 0.03, u.uCrack)).toVar();
    const heat = reach.mul(smoothstep(front, 1, x).mul(0.7).add(0.3)).toVar();
    const lines = fractures(N, u.uSeed, smoothstep(0.5, 0.9, heat)).toVar();
    // the crust either side of a crack charred
    col.mulAssign(lines.mul(reach).mul(0.6).oneMinus());
    col.addAssign(meltOf(heat).mul(lines).mul(reach).mul(1.3));

    // where the crust is pushed flat against the other, and the ridge round it: all melt
    const squash = smoothstep(0.0, 0.02, vX);
    col.assign(mix(col, meltOf(float(1)).mul(2.2), squash));
    // the heat out from the contact ring: white at the ring, falling off over the surface, the seas
    // nearest flashing to steam, fractures out from it thinning as they go
    const ring = exp(max(vD, 0).mul(-7)).mul(u.uRing).toVar();
    col.assign(mix(col, vec3(0.85, 0.8, 0.78), water.mul(smoothstep(0.25, 0.6, ring)).mul(0.6)));
    const rays = fractures(N.mul(1.3), u.uSeed.add(3.1), ring);
    col.addAssign(meltOf(ring).mul(rays).mul(smoothstep(0.08, 0.5, ring)).mul(2));
    col.addAssign(meltOf(ring).mul(ring.mul(ring)).mul(2.4));
    col.addAssign(meltOf(near).mul(near.mul(near)).mul(u.uMolten).mul(0.6));

    // the break-up: the rifts between the plates open on fire, the whole near side glowing
    const cell = mx_worley_noise_vec2(N.add(mx_fractal_noise_vec3(N.mul(2.4).add(u.uSeed), 3).mul(0.16)).mul(4.2).add(u.uSeed));
    const rift = smoothstep(0.1, 0.0, cell.y.sub(cell.x));
    const burstReach = smoothstep(-0.6, 0.6, x);
    col.addAssign(meltOf(burstReach).mul(rift).mul(u.uBurst).mul(burstReach).mul(2.2));
    col.addAssign(vec3(1.0, 0.3, 0.05).mul(u.uBurst).mul(burstReach.mul(burstReach)).mul(0.3));

    // the air seen against the ground: thicker at the rim, lit by day
    const rim = pow(max(dot(N, V), 0).oneMinus(), 3);
    col.assign(mix(col, u.uAirTint.mul(0.9).mul(smoothstep(0.0, 0.4, sunUp)), rim.mul(0.55).mul(smoothstep(-0.15, 0.2, sunUp))));
    return vec4(col, 1);
  })();
  return material;
}

export function cloudMaterial(u) {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const vN = varying(vec3(0), 'vN');
  const vX = varying(float(0), 'vSquash');
  material.positionNode = Fn(() => {
    const n = normalize(positionLocal).toVar();
    vN.assign(n);
    const s = shaped(u, n, 1 + CLOUDS_UP);
    vX.assign(s.excess);
    return s.p;
  })();
  material.colorNode = Fn(() => {
    const N = normalize(vN).toVar();
    const a = u.uAxis;
    const x = dot(N, a).toVar();
    // dragged twice as hard as the ground, and wound round the line between the two
    const pull = u.uDrag.mul(0.1).mul(pow(max(x, 0), 2));
    const twist = u.uDrag.mul(pow(max(x, 0), 3)).mul(0.2);
    const side = normalize(a.cross(N).add(vec3(1e-5, 0, 0)));
    const Nt = normalize(N.sub(a.mul(pull)).add(side.mul(twist.mul(0.15))));
    const at = uvOf(Nt);
    const cuv = vec2(at.x.add(u.uCloud), mix(at.y, at.y.oneMinus(), u.uWeather));
    const k = smoothstep(0.08, 0.85, u.tClouds.sample(cuv).r).toVar();
    const past = sunPast(u, N);
    const sunUp = dot(N, u.uSun).mul(past).sub(past.oneMinus().mul(0.3)).toVar();
    const light = smoothstep(-0.12, 0.25, sunUp).mul(max(sunUp, 0).mul(0.7).add(0.55)).add(0.012);
    const dusk = smoothstep(-0.15, 0.05, sunUp).mul(smoothstep(0.35, 0.05, sunUp));
    const col = mix(vec3(1), vec3(1, 0.66, 0.42), dusk.mul(0.7)).mul(light).toVar();
    // torn open at the touch: gone in ragged holes where the melt shows through
    const tear = mx_fractal_noise_float(N.mul(9).add(vec3(0, u.uTime.mul(0.05), 0)), 3).mul(0.5).add(0.5);
    const torn = smoothstep(0.55, 0.95, x.add(tear.mul(0.3))).mul(u.uMolten);
    k.mulAssign(torn.oneMinus());
    k.mulAssign(smoothstep(0.0, 0.01, vX).oneMinus());
    // lit from under by the melt near the touch, and by the burst
    const under = smoothstep(0.75, 1, x).mul(max(u.uRing, u.uBurst));
    col.addAssign(vec3(1.3, 0.42, 0.08).mul(under).mul(0.8));
    // and over the burning land, the fire's light diffused up through the deck
    const burn = burnOf(u, N, x, u.tWater.sample(at).r);
    col.addAssign(vec3(1.4, 0.45, 0.08).mul(burn.z).mul(0.9));
    const V = normalize(u.uCam.sub(N));
    k.mulAssign(mix(1, 0.7, pow(max(dot(N, V), 0).oneMinus(), 3)));
    return vec4(col, k.mul(0.95).mul(u.uHasClouds));
  })();
  return material;
}

// The air: for each view ray, how much of the shell it passes through (the
// planet's own sphere taken out), lit by day, warm at dusk; near the other
// Earth it is stretched and, once the two airs meet, torn into bright streaks.
export function airMaterial(u) {
  const material = new MeshBasicNodeMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  material.positionNode = Fn(() => shaped(u, normalize(positionLocal), AIR, { squash: false }).p)();
  const vP = varying(positionLocal, 'vP');
  const hit = (o, d, r) => {
    const b = dot(o, d).toVar();
    const h = b.mul(b).sub(dot(o, o).sub(r * r)).toVar();
    const s = sqrt(max(h, 0));
    return select(h.lessThan(0), vec2(1e9, -1e9), vec2(b.negate().sub(s), b.negate().add(s)));
  };
  material.colorNode = Fn(() => {
    const o = u.uCam;
    // (the shell's own point, as drawn: the stretched one, so the rim follows the tide)
    const d = normalize(vP.sub(o)).toVar();
    const t = hit(o, d, AIR).toVar();
    const t0 = max(t.x, 0).toVar();
    const g = hit(o, d, 1).toVar();
    const t1 = select(g.x.greaterThan(0), min(t.y, g.x), t.y).toVar();
    const path = max(t1.sub(t0), 0).toVar();
    const m = o.add(d.mul(t0.add(t1).mul(0.5))).toVar();
    const up = dot(normalize(m), u.uSun).toVar();
    const h = clamp(length(m).sub(1).div(AIR - 1), 0, 1);
    // thickest where the ray grazes the ground, gone a little way up: a thin air hugging the limb, not a shell
    const thick = exp(path.mul(-9)).oneMinus().mul(exp(h.mul(-3.2))).toVar();
    const dayK = smoothstep(-0.28, 0.2, up).toVar();
    const dusk = smoothstep(-0.3, 0, up).mul(smoothstep(0.3, 0, up));
    const tint = mix(u.uAirTint, u.uTint.mul(vec3(0.9, 0.35, 0.6)), u.uMood.mul(0.7));
    const col = mix(tint, vec3(1, 0.5, 0.25), dusk.mul(0.75)).mul(thick).mul(dayK.mul(1.1).add(dusk.mul(0.12)).add(0.02)).toVar();
    // the limb that will touch, burning before they meet: a faint amber arc of glowing vapour,
    // as the trailer's sphere has on its lower limb, never a free-standing flame
    const toward = smoothstep(0.35, 0.95, dot(normalize(vP), u.uAxis));
    col.addAssign(vec3(1.6, 0.62, 0.16).mul(toward).mul(u.uFire).mul(u.uRing.oneMinus()).mul(thick.mul(2.5).add(0.05)));
    // (where the other Earth's shadow falls, only the limb's bent light: a thin cyan line)
    col.mulAssign(sunPast(u, normalize(m)).mul(0.8).add(0.2));
    If(col.length().lessThan(0.0005), () => {
      Discard();
    });
    return vec4(col, 1);
  })();
  return material;
}

// The stars (the universe map's Milky Way), as the inside of a sphere kept
// round the camera, tinted by the incursion's sky; drawn as Earth's are.
export function skyMaterial(sky) {
  const u = { tSky: texture(sky), uIntensity: uniform(0.3), uMood: uniform(0), uMid: uniform(new THREE.Vector3(0, 0, -1)), uHot: uniform(0) };
  const material = new MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false });
  material.colorNode = Fn(() => {
    const n = normalize(positionLocal).toVar();
    // the stars at every mood: deep space stays deep space
    const stars = u.tSky.sample(equirectUV(n)).rgb.mul(u.uIntensity);
    const toward = max(dot(n, u.uMid), 0).toVar();
    const cold = vec3(0.0, 0.006, 0.008).mul(pow(toward, 2).mul(0.8).add(0.35));
    // the comics' crimson as light, not a backdrop: a haze glowing out of the wound, broken by
    // noise so it has depth, falling to near black toward the frame's edges, maroon in its shadows
    const cloud = mx_fractal_noise_float(n.mul(3.2), 5).mul(0.5).add(0.5).toVar();
    const wisps = smoothstep(0.35, 0.85, cloud);
    const near = pow(toward, 16).toVar();
    const haze = vec3(0.07, 0.003, 0.024).mul(near).mul(wisps.mul(0.8).add(0.3)).add(vec3(0.008, 0.0, 0.003).mul(pow(toward, 4)).mul(wisps));
    const hot = vec3(0.4, 0.1, 0.025).mul(pow(toward, 60)).mul(u.uHot);
    return vec4(stars.add(mix(cold, haze, u.uMood)).add(hot), 1);
  })();
  return { material, u };
}

// The ejecta curtain: a thin sheet thrown out in the plane between the two
// from the contact ring, glowing vapour hottest at the ring and cooling to
// dark dust as it spreads, the rock in it instanced by the scene.
// effect: a volume of light, not a thing.
export function ringMaterial() {
  const u = { uOn: uniform(0), uTime: uniform(0), uBurst: uniform(0), uInner: uniform(0.3) };
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  material.colorNode = Fn(() => {
    const p = uv().sub(0.5).mul(2).toVar();
    const r = length(p).toVar();
    // 0 at the ring, 1 at the sheet's edge
    const k = clamp(r.sub(u.uInner).div(u.uInner.oneMinus()), 0, 1).toVar();
    const ang = atan(p.y, p.x);
    const streak = mx_fractal_noise_float(vec3(ang.mul(9), k.mul(3).sub(u.uTime.mul(0.05)), u.uTime.mul(0.02)), 4).mul(0.5).add(0.5);
    const rays = smoothstep(0.4, 0.95, streak);
    const heat = exp(k.mul(-5)).toVar();
    const col = meltOf(heat).mul(heat.mul(2.2).add(0.15));
    const a = rays.mul(smoothstep(0.0, 0.03, k)).mul(smoothstep(1, 0.4, k)).mul(u.uOn);
    return vec4(col.mul(a), a);
  })();
  return { material, u };
}

// The contact ring: where the two spheres meet, white-hot at its core,
// through orange to deep red at its edge. effect: a volume of light.
export function contactMaterial() {
  const u = { uOn: uniform(0), uTime: uniform(0) };
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  material.colorNode = Fn(() => {
    // across the tube as seen: 1 at its core, where it faces the camera
    const across = max(dot(normalWorld, normalize(cameraPosition.sub(positionWorld))), 0);
    const flicker = mx_noise_float(vec3(uv().x.mul(60), u.uTime.mul(0.8), 0)).mul(0.25).add(0.85);
    const core = pow(across, 3);
    const col = mix(vec3(1.2, 0.12, 0.02), vec3(3, 1.3, 0.35), smoothstep(0.2, 0.7, core)).add(vec3(6, 5, 4).mul(pow(core, 6)));
    return vec4(col.mul(flicker).mul(u.uOn), 1);
  })();
  return { material, u };
}
