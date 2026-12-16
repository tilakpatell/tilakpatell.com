// The strata built, not painted: each hard bed a ledge that stands out of the face and throws its shadow on the
// soft bed under it, each soft bed cut back deepest just under the ledge above it (the undercut), so a cliff
// in a low sun reads as the Painted Hills or the Book Cliffs do, by light and shade and not by colour
// (CRITIQUE on #3001, 7776248122, item 1).
//
// The relief is a function of the strata's own coordinate alone (the height along the beds' up, which
// cliffbands.js gives the beds by), so a face is the same profile drawn out sideways. That makes each march a
// march in one dimension: the eye's ray, the sun's and the sky's are all cut against one curve r(z), the metres
// a bed stands out (+) or is cut back (−) of the face at strata height z.
//
//  - Parallax occlusion (Tatarchuk 2006), inside about 20 m: the eye's ray is marched into the face until it
//    meets the profile, and the composite reads its scans at the point it met.
//  - Soft self-shadow: from that point toward the sun, the nearest clearance of the profile over the distance
//    gone (the penumbra's cone) is the sun's share. A ledge's shadow on the bed under it is as tall as the
//    ledge stands out times the sun's rise against the face, so it grows as the sun climbs and is hard at the lip.
//  - The sky under an overhang: the share of the face's hemisphere a point still sees past the ledges above
//    it, cosine-weighted with the profile drawn out sideways and weighted by the light each half brings:
//    the lower half (the ground's bounce, LEDGE.bounce of it) is open, the upper half (the sky) up to the
//    lowest angle to a lip. Deep under a ledge, out of the sun and with the sky shut out, an undercut keeps
//    only the bounce and is near black; a ledge's top sees it all.
// Beyond the march's range the same profile still gives the normal, the shadow and the sky at the pixel
// itself, so the ledges keep their shade out to 200 m and more; past the beds a pixel can resolve, a bed's
// relief fades to the face (as cliffbands.js's tone does), so nothing shimmers. The big steps of a cliff
// (tens of metres) are the engine's mesh and its sun horizon, not this.
//
// The beds come from the composite: bedOf(z) → { bottom, thickness, hard } on the CPU, and in GLSL a function
// the includer defines before this chunk, `vec4 lgBed(float z)` → (index, bottom, thickness, hard), which the
// ground's composite makes from cliffbands.js's cbBed with the world's seed.
//
//   LEDGE: the constants, each with its why
//   reliefAt(z, bedOf, foot) → metres out (+) or in (−) of the face
//   pomHit(view, frame, z0, bedOf, foot, steps) → t along the view ray where it meets the profile
//   sunShare(z, toSun, frame, bedOf, foot, steps) → 0..1, the sun the point sees past the ledges
//   skyShare(z, frame, bedOf, foot, steps) → LEDGE.bounce..1, the share of its ambient light it sees (an occlusion)
//   ledgesGLSL: lgLedges(...) → LedgeOut, the same rules
const { min, max, sqrt, hypot } = Math;

export const LEDGE = Object.freeze({
  stand: 0.45, //     a hard bed stands out this share of its thickness
  standMax: 1.5, //    metres, at most (a sandstone ledge on the Book Cliffs stands out a metre or two)
  cut: 0.7, //         a soft bed is cut back this share of its thickness, under a hard one: a shale slope of
  //                   about 35° from the face under its ledge, as the Painted Hills' beds weather
  cutMax: 2.5, //      metres, at most
  lip: 0.06, //        the share of a hard bed over which its underside rises to the ledge: near square
  crown: 0.15, //      the share of its top that is weathered round
  open: 0.35, //       a soft bed with no ledge over it is cut back only this share of its depth
  shelf: 0.3, //       the share of a soft bed's foot over which it runs out onto the hard bed below it
  penumbra: 0.03, //   the sun's penumbra, as clearance over distance (the disc's half-angle, widened to the pixel)
  reach: 6, //         metres up the face the shadow and the sky look for a lip
  near: [15, 25], //   metres from the eye over which the parallax fades out (its cost is only paid near)
  bounce: 0.25, //     the ground's bounce's share of a face's ambient light under a clear sky (ground of an
  //                   albedo near 0.25 against the sky's dome): the part an overhang does not shut out
});
// the relief's bounds: the face as drawn is the top of the tallest ledge, and the march goes no deeper than the
// deepest cut
export const TOP = LEDGE.standMax;
export const BOTTOM = -LEDGE.cutMax;

const sat = (x) => min(1, max(0, x));
const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// A bed narrower than about two pixels fades to the face, relief and all.
const fadeOf = (thickness, foot) => 1 - smooth(0.5, 2, foot / thickness);

export function reliefAt(z, bedOf, foot = 0) {
  const b = bedOf(z), a = sat((z - b.bottom) / b.thickness), fade = fadeOf(b.thickness, foot);
  if (b.hard) return fade * min(LEDGE.standMax, LEDGE.stand * b.thickness) * smooth(0, LEDGE.lip, a) * (1 - 0.25 * smooth(1 - LEDGE.crown, 1, a));
  const up = bedOf(b.bottom + b.thickness + 1e-3).hard, down = bedOf(b.bottom - 1e-3).hard;
  const depth = min(LEDGE.cutMax, LEDGE.cut * b.thickness);
  const under = up ? LEDGE.open + (1 - LEDGE.open) * a ** 1.2 : LEDGE.open;
  const foot0 = down ? 0.25 + 0.75 * smooth(0, LEDGE.shelf, a) : 1;
  return -fade * depth * under * foot0;
}

// The frame a face is marched in: n its geometric normal, u the beds' up (unit), h the horizontal outward
// (n less its up, unit). A displacement d is dot(d, n) / dot(h, n) metres horizontally into the face (−) or out
// of it (+), and dot(d, u) metres up the beds.
export function frameOf(n, u) {
  const nu = n[0] * u[0] + n[1] * u[1] + n[2] * u[2];
  const h = [n[0] - u[0] * nu, n[1] - u[1] * nu, n[2] - u[2] * nu], l = hypot(...h) || 1;
  const hn = (h[0] * n[0] + h[1] * n[1] + h[2] * n[2]) / l;
  return { n, u, h: h.map((x) => x / l), hn: max(hn, 1e-3) };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Where the eye's ray (unit, from the eye) meets the profile, as metres along it from the face as drawn.
export function pomHit(view, frame, z0, bedOf, foot = 0, steps = 24) {
  const across = dot(view, frame.n) / frame.hn, rise = dot(view, frame.u);
  if (across >= -1e-4) return 0;
  const far = min((TOP - BOTTOM) / -across, LEDGE.reach / max(1e-3, Math.abs(rise)) + 1);
  const below = (t) => t * across - (reliefAt(z0 + t * rise, bedOf, foot) - TOP);
  let a = 0, b = far;
  for (let i = 1; i <= steps; i += 1) {
    const t = (far * i) / steps;
    if (below(t) <= 0) { b = t; break; }
    a = t;
    if (i === steps) return far;
  }
  for (let i = 0; i < 6; i += 1) { const m = (a + b) / 2; if (below(m) <= 0) b = m; else a = m; }
  return b;
}

// The sun's share at the point of the profile at strata height z: 0 where a ledge above stands in its way,
// 1 in the open, soft across the penumbra.
export function sunShare(z, toSun, frame, bedOf, foot = 0, steps = 16) {
  const across = dot(toSun, frame.n) / frame.hn, rise = dot(toSun, frame.u);
  if (across <= 0) return 0; // the face is turned from the sun: its own shade, the lighting's
  if (rise <= 0) return 1; //   a sun at or under the beds' horizon casts no ledge's shadow down the face
  const x0 = reliefAt(z, bedOf, foot), len = hypot(across, rise);
  // the ray leaves the relief once it is out past the tallest ledge
  const span = min(LEDGE.reach, ((TOP - x0) / across) * rise);
  let share = 1;
  for (let i = 1; i <= steps; i += 1) {
    const dz = (span * i) / steps, t = dz / rise;
    const clear = x0 + t * across - reliefAt(z + dz, bedOf, foot);
    share = min(share, sat(0.5 + clear / (LEDGE.penumbra * t * len)));
  }
  return share;
}

// The share of its ambient light the point sees past the ledges above it: the bounce, and the sky's share times
// the sine of the lowest angle to a lip above.
export function skyShare(z, frame, bedOf, foot = 0, steps = 12) {
  const x0 = reliefAt(z, bedOf, foot);
  let sky = 1;
  for (let i = 1; i <= steps; i += 1) {
    const dz = (LEDGE.reach * i * i) / (steps * steps), out = reliefAt(z + dz, bedOf, foot) - x0;
    if (out > 0) sky = min(sky, dz / sqrt(dz * dz + out * out));
  }
  return LEDGE.bounce + (1 - LEDGE.bounce) * sky;
}

// The profile's normal at strata height z, from its slope over a step no finer than the pixel.
export function normalAt(z, frame, bedOf, foot = 0) {
  const dz = max(0.02, foot), slope = (reliefAt(z + dz / 2, bedOf, foot) - reliefAt(z - dz / 2, bedOf, foot)) / dz;
  const v = frame.h.map((h, i) => h - frame.u[i] * slope), l = hypot(...v);
  return v.map((x) => x / l);
}

const f = (x) => { const t = String(x); return /[.e]/.test(t) ? t : `${t}.`; };
// The chunk: the includer defines vec4 lgBed(float z) (index, bottom, thickness, hard) before it.
export const ledgesGLSL = /* glsl */ `
struct LedgeOut{
  vec3 offset;  // m the eye's ray went into the face before it met the relief: read the scans there
  vec3 normal;  // the profile's normal (the face's own, where there is no relief)
  float sun;    // the sun's share past the ledges above, 0..1
  float sky;    // the share of its ambient light open past them, LEDGE.bounce..1 (an occlusion)
};
float lgRelief(float z,float foot){
  vec4 b=lgBed(z);
  float a=clamp((z-b.y)/b.z,0.,1.),fade=1.-smoothstep(.5,2.,foot/b.z);
  if(b.w>.5)return fade*min(${f(LEDGE.standMax)},${f(LEDGE.stand)}*b.z)*smoothstep(0.,${f(LEDGE.lip)},a)*(1.-.25*smoothstep(${f(1 - LEDGE.crown)},1.,a));
  float up=lgBed(b.y+b.z+1e-3).w,down=lgBed(b.y-1e-3).w;
  float depth=min(${f(LEDGE.cutMax)},${f(LEDGE.cut)}*b.z);
  float under=up>.5?${f(LEDGE.open)}+${f(1 - LEDGE.open)}*pow(a,1.2):${f(LEDGE.open)};
  float shelf=down>.5?.25+.75*smoothstep(0.,${f(LEDGE.shelf)},a):1.;
  return -fade*depth*under*shelf;
}
// The relief's shading at a face: rel the camera-relative position, n the geometric normal, u the beds' up
// (unit), z the strata height there, sun the direction to the sun, foot the metres a pixel spans, face how far
// this is a bedrock face (0 leaves it as it is), steps the march's (Ultra 24, Low 12: the same relief).
LedgeOut lgLedges(vec3 rel,vec3 n,vec3 u,float z,vec3 sun,float foot,float face,int steps){
  LedgeOut o;o.offset=vec3(0.);o.normal=n;o.sun=1.;o.sky=1.;
  if(face<=.01)return o;
  vec3 h=n-u*dot(n,u);float lh=length(h);
  if(lh<.05)return o;
  h/=lh;float hn=max(dot(h,n),1e-3);
  // the parallax, near only
  float dist=length(rel),near=1.-smoothstep(${f(LEDGE.near[0])},${f(LEDGE.near[1])},dist);
  vec3 v=rel/max(dist,1e-4);
  float across=dot(v,n)/hn,rise=dot(v,u),t=0.;
  if(near>0.&&across<-1e-4){
    float far=min(${f(TOP - BOTTOM)}/-across,${f(LEDGE.reach)}/max(1e-3,abs(rise))+1.),a=0.,b=far;
    bool hit=false;
    for(int i=1;i<=32;i++){
      if(i>steps)break;
      float s=far*float(i)/float(steps);
      if(s*across-(face*lgRelief(z+s*rise,foot)-${f(TOP)})<=0.){b=s;hit=true;break;}
      a=s;
    }
    if(!hit)a=b=far;
    for(int i=0;i<6;i++){float m=.5*(a+b);if(m*across-(face*lgRelief(z+m*rise,foot)-${f(TOP)})<=0.)b=m;else a=m;}
    t=b*near;
  }
  o.offset=v*t;
  float zq=z+t*rise;
  // the profile's normal there
  float dz=max(.02,foot),slope=face*(lgRelief(zq+.5*dz,foot)-lgRelief(zq-.5*dz,foot))/dz;
  o.normal=normalize(mix(n,normalize(h-u*slope),face));
  // the sun past the ledges above
  float x0=face*lgRelief(zq,foot),sa=dot(sun,n)/hn,sr=dot(sun,u);
  if(sa<=0.)o.sun=0.;
  else if(sr>0.){
    float len=length(vec2(sa,sr)),span=min(${f(LEDGE.reach)},(${f(TOP)}-x0)/sa*sr);
    int ss=max(4,steps*2/3);
    for(int i=1;i<=24;i++){
      if(i>ss)break;
      float d=span*float(i)/float(ss),s=d/sr;
      float clear=x0+s*sa-face*lgRelief(zq+d,foot);
      o.sun=min(o.sun,clamp(.5+clear/(${f(LEDGE.penumbra)}*s*len),0.,1.));
    }
  }
  // the upper sky past them
  int ks=max(4,steps/2);
  for(int i=1;i<=16;i++){
    if(i>ks)break;
    float d=${f(LEDGE.reach)}*float(i*i)/float(ks*ks),out_=face*lgRelief(zq+d,foot)-x0;
    if(out_>0.)o.sky=min(o.sky,d*inversesqrt(d*d+out_*out_));
  }
  o.sky=${f(LEDGE.bounce)}+${f(1 - LEDGE.bounce)}*o.sky;
  return o;
}
`;
