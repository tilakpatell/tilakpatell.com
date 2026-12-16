// Astra’s nebula.js ionisation fronts. The clouds and the sky's gas sample
// the same four turbulent fields. The existing RG noise gives their shapes
// while Astra’s 64³ volume is made in a worker.
//
// Past Astra: the gas casts shadows on itself. Where NEB_LIGHT_STEPS is
// defined (the clouds’ materials, from the budget’s row), each
// sample takes that many steps toward the first star, the one that carves the
// widest cavity, through the dust alone (ionised gas lets its light by), and
// that star’s light there is dimmed by what lies between: a pillar throws a
// shadow down the cloud behind it. The dust on the way is read from the
// broadest octave only, one tap a step. SHADE is how dark a radius of dust
// of density one makes it.
export const SHADE = 1.6;
// Past Astra too: its bright fronts, drawn thin. An ionisation front is a
// sheet a few hundredths of the cloud thick, and what a photograph shows of
// one is its edge, where the line of sight runs along it. A march whose
// steps are as long as the sheet is thick either slices it (bright contour
// lines that crawl as the eye moves, the weave the old 32 steps drew) or,
// with steps enough, blurs it. So the clouds' march hands each sample the
// front's value at the sample before (nebBefore), and the sheet's light is
// its mean between the two, in closed form (nebFront): a sheet thinner than
// a step is still counted whole, once, and brightest where the ray grazes
// it. SHARP is how many times thinner than Astra's the sheets are drawn,
// with as many times the light, so a cloud far off, its sheets unresolved,
// is as bright as it was. Twice, and no more: at three the volume's own
// grid shows through a sheet (the gas is a 64-cubed texture, and its
// finest octave has a cell a texel). The sky's gas, which has
// no sample before, keeps Astra's.
export const SHARP = 2;
// And its threads. A photograph of a nebula is full of fine bright threads:
// shock fronts and sheets of gas a hair thick, seen where the line of sight
// runs along them. Main's had them by accident, the slices of too few
// steps; with steps enough they went, and the gas read soft. So the gas
// itself is gathered into sheets: a share of its light (THREADS.share) is
// given off only where a smooth field crosses nought (a gyroid and a lesser
// one, bent by the broad gas so no two clouds' lie alike; smooth, so there
// is no texel grid to show through a sheet, as there is in the volume), and
// that many times brighter there, so the cloud gives off what it did. The
// sheets are counted by the same closed form as the fronts (the field's
// value at the sample before in nebThreadWas), so a thread is whole at any
// step, brightest where the ray grazes its sheet, and fades into the even
// gas where the steps are too long to tell one sheet from the next.
// THREADS: the share; how many waves of the field a radius holds; how thin
// a sheet is (as k is for a front). With no sample before (the
// sky's gas) the gas is even: never sliced.
export const THREADS = Object.freeze({ share: 0.4, waves: 4.5, k: 24 });
const SOURCES = [
  { centre: [0, 0.076, 0.08], turn: [0, 1, 2], spread: 0.19 },
  { centre: [-0.43, -0.17, -0.14], turn: [2, 0, 1], spread: 0.22 },
  { centre: [0.51, 0.18, 0.02], turn: [1, 2, 0], spread: 0.20 },
];

export function nurserySources(seed) {
  return SOURCES.map(({ centre, turn, spread }) => centre.map((at, i) => at + (seed[turn[i]] - 0.5) * spread));
}

const sourceGLSL = SOURCES.map(({ centre, turn, spread }, i) =>
  `vec3 ${'abc'[i]}Star = vec3(${centre.map((x) => x.toFixed(3)).join(',')}) + (seed.${turn.map((j) => 'xyz'[j]).join('')}-.5)*${spread};`).join('\n');

export const NURSERY = /* glsl */ `
#ifdef ASTRA_NURSERY
uniform highp sampler3D uNurseryNoise;
uniform float uNurseryReady;
vec4 nurseryNoise(vec3 p) {
  vec4 field = vec4(.5);
  if (uNurseryReady > .5) field = textureLod(uNurseryNoise,p,0.);
  else field = vec4(textureLod(uVolume, p, 0.).rg,
                    textureLod(uVolume, p.zxy + vec3(.61,.39,.18), 0.).rg);
  return field - .5;
}
// The front's value at the march's sample before this one, or past 1e8
// where there is none (the sky's gas, a march's first step).
float nebBefore = 1e9;
#ifdef NEB_LIGHT_STEPS
// (the light reaching a sample through the dust toward the star, worked out at every LIGHT_EVERY-th lit sample along
// a ray and kept for the ones between: it changes slowly along a ray, and the steps toward the star were four fifths
// of Ultra's work inside a cloud. nebMarch starts each ray with nebLitTurn 0: rules.js's LIGHT_EVERY, marchWork)
float nebLitWas = 1.;
int nebLitTurn = 0;
#endif
#ifndef NEB_SHARP
#define NEB_SHARP 1.
#endif
#ifndef NEB_THREAD_K
#define NEB_THREAD_K ${THREADS.k.toFixed(1)}
#endif
// A front's light at a sample: 2^(−k |f − f0|), Astra's. With a sample
// before it, the mean of the sheet NEB_SHARP times thinner and as many times
// brighter, for f from that sample's to this one's: with
// G(f) = sign(f − f0) (1 − 2^(−K |f − f0|)), K = k · NEB_SHARP, it is
// (G(f) − G(before)) / (k ln 2 (f − before)).
float nebBand(float f, float was, float f0, float k, float sharp) {
  float K = k * sharp;
  float span = f - was;
  if (abs(span) < 1e-4) return sharp * exp2(-K * abs(f - f0));
  float ga = sign(was - f0) * (1. - exp2(-K * abs(was - f0)));
  float gb = sign(f - f0) * (1. - exp2(-K * abs(f - f0)));
  return (gb - ga) / (k * .6931472 * span);
}
float nebFront(float f, float f0, float k) {
  if (nebBefore > 1e8) return exp2(-k * abs(f - f0));
  return nebBand(f, nebBefore, f0, k, float(NEB_SHARP));
}
// The threads' field at the sample before (past 1e8: none), and at this one
// (set by nebIonised for the march to hand back).
float nebThreadWas = 1e9;
float nebThread = 0.;
float nebGyroid(vec3 x) { return dot(sin(x), cos(x.yzx)); }
// How much of its even light the gas gives off at a sample, its threads
// counted: the sheet where the field crosses nought, its mean since the
// sample before, over the sheets' mean across the field's whole range
// (about three: a gyroid and a lesser one), for the share that is in
// sheets. One with no sample before.
float nebThreads(float h) {
  nebThread = h;
  if (nebThreadWas > 1e8) return 1.;
  float even = 2. / (float(NEB_THREAD_K) * .6931472 * 3.);
  return 1. + ${THREADS.share.toFixed(2)} * (nebBand(h, nebThreadWas, 0., float(NEB_THREAD_K), 1.) / even - 1.);
}
// Shape the turbulence around a different axis in each cloud.
vec3 nebTurned(int form, vec3 p, vec3 seed) {
  vec3 q = p;
  if (form == 2) {
    q.y -= .46*p.x + .10 - .36*p.x*p.x;
    q.z += .13*p.x;
  } else {
    float angle = 6.283185 * seed.x;
    q.xz = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * p.xz;
    q.y += (seed.z - .5)*.55*q.x;
  }
  return q;
}
#ifdef NEB_LIGHT_STEPS
// The dust at p, from the broadest octave alone: what stands between a
// sample and the star that lights it.
float nebShade(int form, vec3 p, vec3 seed, vec3 offset, vec3 aStar, vec3 bStar, vec3 cStar) {
  float reach = nebReach(p, seed);
  float edge = nebEnvelope(form, p / (nebBreath(seed) * reach));
  if (edge <= 0.) return 0.;
  vec3 q = nebTurned(form, p, seed);
  vec4 a = nurseryNoise(q*vec3(.58,.84,.81)+offset);
  if (form == 2) {
    vec3 u = (q+.32*a.xyz)*vec3(.84,1.36,1.40);
    edge *= 1. - smoothstep(.34,1.12,dot(u,u)/(reach*reach));
  }
  if (form == 0) {
    vec3 lanes = (q+.45*a.xyz)*vec3(.81,1.54,1.08);
    edge *= 1. - smoothstep(.26,1.12,dot(lanes,lanes)/(reach*reach));
  }
  if (form == 1) edge *= nebArcs(p, seed);
  float contrast = .85*a.w-.056;
  float fill = edge*exp2(clamp(5.16*contrast+a.x,-4.,2.75));
  float holes = min(length(p-aStar)-.402,min(length(p-bStar)-.215,length(p-cStar)-.184));
  float front = (1.74+seed.y*.68)*holes+a.x+.42*a.z;
  return smoothstep(-.015,.126,front)*fill*(.027+smoothstep(.025,.505,contrast));
}
#endif
// Keep the navigation envelopes. A remnant's front follows its hollow
// shock wave and an ordinary cloud has more diffuse illumination.
void nebIonised(int form, vec3 p, vec3 seed, vec3 c0, vec3 c1, vec3 c2, out vec3 field, out vec3 colour) {
  // (its own outline: rules.js's envelope over outline.js's reach, so no cloud's edge is a sphere's)
  float reach = nebReach(p, seed);
  vec3 local = p / (nebBreath(seed) * reach);
  float edge = nebEnvelope(form, local);
  if (form == 1) edge *= nebArcs(p, seed);
  if (edge <= 0.) { field=vec3(0.); colour=vec3(0.); return; }
  vec3 offset = seed + nebFlow(seed);
  ${sourceGLSL}
  vec3 q = nebTurned(form, p, seed);
  vec4 a = nurseryNoise(q*vec3(.58,.84,.81)+offset);
  vec4 b = nurseryNoise(q.yzx*2.13+offset.zyx+.088*a.wxz);
  vec4 c = nurseryNoise(p.zxy*7.82+offset+.19*b.zwx);
  vec3 u = (q+.32*a.xyz+.09*b.xyz)*vec3(.84,1.36,1.40);
  // (a remnant's shell frayed by the gas it ran into: its sheet pushed in and
  // out by the turbulence, so its rim is filaments, not a crisp skin)
  if (form == 1) edge = nebEnvelope(form, local * (1. + .16*a.x + .07*b.y)) * nebArcs(p, seed);
  if (form == 2) edge *= 1. - smoothstep(.34,1.12,dot(u,u)/(reach*reach));
  if (form == 0) {
    vec3 lanes = (q+.45*a.xyz+.14*b.xyz)*vec3(.81,1.54,1.08);
    edge *= 1. - smoothstep(.26,1.12,dot(lanes,lanes)/(reach*reach));
  }
  vec3 radial = form == 1 ? p : p-aStar;
  vec3 shell = radial*inversesqrt(.021+dot(radial,radial));
  vec4 stream = nurseryNoise(shell*1.52+.18*radial+.19*a.xyz+.035*b.yxz+offset);
  float wake=stream.z+.36*b.x+.21*c.x;
  float thread=exp2(-17.*abs(wake-.035));
  float filament=a.x+.37*b.z+.14*c.w+.46*wake;
  float contrast=.85*a.w+.48*b.x+.23*c.y+.43*stream.w+.24*thread-.056;
  float fill=edge*exp2(clamp(5.16*contrast+filament,-4.,2.75));
  float holes=min(length(p-aStar)-.402,min(length(p-bStar)-.215,length(p-cStar)-.184));
  float front=(1.74+seed.y*.68)*holes+filament+.42*a.z;
  if (form == 1) {
    float rho = length(vec3(local.x, local.y/uForms[1].w, local.z));
    front = (rho-uForms[1].y)*1.95+.31*filament+.19*a.z;
    // (a remnant's sheet is thin: seen face on, the line of sight crosses
    // a hair of it and it is faint; its light is at the limb, where the line
    // runs along it, as the Veil's filaments are. Astra's 1.55 lit the face
    // as brightly as the limb and drew a white disc)
    fill *= .5 + .65*thread;
  }
  float dust=smoothstep(-.015,.126,front)*fill*(.027+smoothstep(.025,.505,contrast));
  vec3 db=p-bStar, dc=p-cStar;
  float lit = 1.;
  #ifdef NEB_LIGHT_STEPS
  if (form != 1 && fill > .002) {
    if (nebLitTurn == 0) {
      vec3 toStar = aStar-p;
      float between = 0.;
      for (int i=0; i<NEB_LIGHT_STEPS; i++)
        between += nebShade(form, p+toStar*((float(i)+.5)/float(NEB_LIGHT_STEPS)), seed, offset, aStar, bStar, cStar);
      nebLitWas = exp(-float(NEB_SHADE)*between*length(toStar)/float(NEB_LIGHT_STEPS));
    }
    lit = nebLitWas;
    nebLitTurn = nebLitTurn + 1 >= NEB_LIGHT_EVERY ? 0 : nebLitTurn + 1;
  }
  #endif
  float light=.106*lit/(.046+dot(radial,radial))+.045/(.025+dot(db,db))+.034/(.019+dot(dc,dc))+.101;
  if (form == 1) light = .93 + .55*thread;
  if (form == 0) light = .42 + .72*light;
  float rim=nebFront(front,-.021,15.), wall=nebFront(front,.075,11.);
  float cavity=1.-smoothstep(-.34,.016,front);
  // Preserve the place’s palette in the three illustrative emission bands.
  float band = form == 2 ? .72 : .38;
  vec3 oxygen=mix(c0,vec3(.037,.60,.88),band);
  vec3 hydrogen=mix(c1,vec3(.87,.096,.16),band);
  vec3 sulfur=mix(c2,vec3(1.,.57,.25),band);
  vec3 inner=mix(oxygen,vec3(.29,.66,1.),smoothstep(1.55,3.94,light));
  vec3 zone=mix(hydrogen,sulfur,smoothstep(.19,1.,light));
  vec3 emission=inner*(cavity*.465+.063)+zone*(wall*.95+rim*(.95+thread));
  emission+=hydrogen*.57*exp2(-2.78*abs(front-.23));
  // The threads: the gas gathered into sheets of a smooth field, bent by the broad gas.
  vec3 bent = q*${(THREADS.waves * 6.2832).toFixed(3)} + 5.5*a.xyz + 2.2*b.yzx + seed*17.;
  emission *= nebThreads(nebGyroid(bent) + .45*nebGyroid(bent.zxy*2.3+1.7));
  // Shared march expects gas density and dust separately and multiplies
  // emissivity by the optical depth of the emitting gas in each step.
  field=vec3(.5*fill,front,dust);
  colour=emission*(light*3.3);
}
#endif
`;
