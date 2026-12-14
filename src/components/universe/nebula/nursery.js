// Astra’s nebula.js ionisation fronts. The cloud, the fog around the ship
// and the sky gas sample the same four turbulent fields. The existing RG
// noise gives their shapes while Astra’s 64³ volume is made in a worker.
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
// Keep the navigation envelopes. A remnant's front follows its hollow
// shock wave and an ordinary cloud has more diffuse illumination.
void nebIonised(int form, vec3 p, vec3 seed, vec3 c0, vec3 c1, vec3 c2, out vec3 field, out vec3 colour) {
  vec3 local = p / nebBreath(seed);
  float edge = nebEnvelope(form, local);
  if (edge <= 0.) { field=vec3(0.); colour=vec3(0.); return; }
  vec3 offset = seed + nebFlow(seed);
  ${sourceGLSL}
  vec3 q = p;
  if (form == 2) {
    q.y -= .46*p.x + .10 - .36*p.x*p.x;
    q.z += .13*p.x;
  } else {
    // Shape the turbulence around a different axis in each cloud.
    float angle = 6.283185 * seed.x;
    q.xz = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * p.xz;
    q.y += (seed.z - .5)*.55*q.x;
  }
  vec4 a = nurseryNoise(q*vec3(.58,.84,.81)+offset);
  vec4 b = nurseryNoise(q.yzx*2.13+offset.zyx+.088*a.wxz);
  vec4 c = nurseryNoise(p.zxy*7.82+offset+.19*b.zwx);
  vec3 u = (q+.32*a.xyz+.09*b.xyz)*vec3(.84,1.36,1.40);
  if (form == 2) edge *= 1. - smoothstep(.34,1.12,dot(u,u));
  if (form == 0) {
    vec3 lanes = (q+.45*a.xyz+.14*b.xyz)*vec3(.81,1.54,1.08);
    edge *= 1. - smoothstep(.26,1.12,dot(lanes,lanes));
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
    fill *= 1.55 + .65*thread;
  }
  float dust=smoothstep(-.015,.126,front)*fill*(.027+smoothstep(.025,.505,contrast));
  vec3 db=p-bStar, dc=p-cStar;
  float light=.106/(.046+dot(radial,radial))+.045/(.025+dot(db,db))+.034/(.019+dot(dc,dc))+.101;
  if (form == 1) light = .93 + .55*thread;
  if (form == 0) light = .42 + .72*light;
  float rim=exp2(-15.*abs(front+.021)), wall=exp2(-11.*abs(front-.075));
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
  // Shared march expects gas density and dust separately and multiplies
  // emissivity by the optical depth of the emitting gas in each step.
  field=vec3(.5*fill,front,dust);
  colour=emission*(light*3.3);
}
#endif
`;
