// Strata in the bedrock: the beds a cliff, a canyon wall or a road cut shows, as the rock's colour and
// relief. The height (strata.js, landforms.js) says where a mesa's cap and its steps are; this says what
// the face between them looks like up close: beds of a few decimetres to a few metres, hard ones
// (sandstone, limestone) standing out as ledges a shade lighter, soft ones (shale, mudstone) cut back and a
// shade darker, all dipping a few degrees across the land.
//
// A bed is a function of the height along the world's up alone (plus the dip across the ground), so a face
// at any angle shows the same bed at the same height and nothing is stretched on a vertical face: what a
// triplanar map gets with three lookups, for one. A bed narrower than the pixel fades to the rock's own
// mean, tone and relief together, so a far cliff shows no bands it cannot resolve and does not shimmer.
//
//   bedAt(z, seed) → { index, bottom, top, thickness, hard }    z: metres along up
//   dipOf(seed) → [dx, dz]: the beds' rise a metre of ground, east and north
//   bandsAt(z, warp, seed, foot, ground) → { tone, lean, bed, hard }
//     warp: metres the beds are lifted here (a fold, a fault); foot: metres a pixel spans; ground: metres east
//     and north of the place the beds are measured from; tone multiplies the rock's colour (mean 1), lean is
//     the metres the face stands out (a hard bed) or is cut back (a soft one)
//   cliffBandsGLSL: cbBands(z, warp, foot, ground, seed, out lean) → tone, the same rules
const {floor,min,max,sin,cos,tan,PI}=Math

export const BANDS=Object.freeze({
  unit:8,        // metres: a run of one to four beds
  thin:.25,      // metres: the thinnest bed
  contrast:.34,  // a bed's tone is the rock's own within this share
  ledge:.12,     // metres a hard bed stands out at its middle
  dip:[2,8],     // degrees the beds dip, by the world
})

// Dave Hoskins' hash without sine (a float hash that holds on any chip), the same here and in the GLSL.
const fract=x=>x-floor(x)
function hash(p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p)}
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}

export function bedAt(z,seed){
  const u=floor(z/BANDS.unit),base=u*BANDS.unit,s=fract(seed*.6180339)*97
  const count=1+floor(hash(u+s)*4)
  const w=[0,0,0,0];let sum=0
  for(let i=0;i<count;i++){w[i]=.15+hash(u*4+i+s+.5);sum+=w[i]}
  let bottom=base
  for(let i=0;i<count;i++){
    const thickness=BANDS.unit*w[i]/sum,top=i===count-1?base+BANDS.unit:bottom+thickness
    if(z<top||i===count-1){
      const index=u*4+i
      return {index,bottom,top,thickness:top-bottom,hard:hash(index*1.37+s+.25)>.5?1:0}
    }
    bottom=top
  }
}

export function dipOf(seed){
  const s=fract(seed*.6180339)*97
  const angle=(BANDS.dip[0]+(BANDS.dip[1]-BANDS.dip[0])*hash(s+.75))*PI/180,strike=2*PI*hash(s+.125)
  return [tan(angle)*cos(strike),tan(angle)*sin(strike)]
}

export function bandsAt(z,warp,seed,foot,ground=[0,0]){
  const d=dipOf(seed),at=z+warp+d[0]*ground[0]+d[1]*ground[1]
  const b=bedAt(at,seed),s=fract(seed*.6180339)*97
  const fade=1-smooth(.5,2,foot/b.thickness)
  const shade=2*hash(b.index*.71+s)-1
  const tone=1+BANDS.contrast*fade*(.6*shade+.4*(2*b.hard-1))
  const across=(at-b.bottom)/b.thickness,round=1-(2*across-1)**4
  const lean=BANDS.ledge*fade*round*(b.hard?1:-.6)*min(1,b.thickness/.6)
  return {tone,lean,bed:b.index,hard:b.hard}
}

const f=x=>{const t=String(x);return /[.e]/.test(t)?t:t+'.'}
export const cliffBandsGLSL=/* glsl */`
float cbHash(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
// The bed at height z: its index (x), bottom (y), thickness (z) and hardness (w).
vec4 cbBed(float z,float s){
  float u=floor(z/${f(BANDS.unit)}),base=u*${f(BANDS.unit)};
  int count=1+int(floor(cbHash(u+s)*4.));
  float w[4]=float[4](0.,0.,0.,0.);float sum=0.;
  for(int i=0;i<4;i++){if(i>=count)break;w[i]=.15+cbHash(u*4.+float(i)+s+.5);sum+=w[i];}
  float bottom=base;
  for(int i=0;i<4;i++){
    float thickness=${f(BANDS.unit)}*w[i]/sum,top=i==count-1?base+${f(BANDS.unit)}:bottom+thickness;
    if(z<top||i==count-1){float index=u*4.+float(i);return vec4(index,bottom,top-bottom,cbHash(index*1.37+s+.25)>.5?1.:0.);}
    bottom=top;
  }
  return vec4(0.,base,${f(BANDS.unit)},0.);
}
vec2 cbDip(float s){
  float angle=(${f(BANDS.dip[0])}+${f(BANDS.dip[1]-BANDS.dip[0])}*cbHash(s+.75))*3.14159265/180.,strike=6.2831853*cbHash(s+.125);
  return tan(angle)*vec2(cos(strike),sin(strike));
}
// The rock's tone in its bed (mean 1) and the metres its face stands out (lean), at height z (metres along
// up), lifted by warp, for a pixel of foot metres, ground metres east and north of the beds' origin.
float cbBands(float z,float warp,float foot,vec2 ground,float seed,out float lean){
  float s=fract(seed*.6180339)*97.;
  float at=z+warp+dot(cbDip(s),ground);
  vec4 b=cbBed(at,s);
  float fade=1.-smoothstep(.5,2.,foot/b.z);
  float shade=2.*cbHash(b.x*.71+s)-1.;
  float across=(at-b.y)/b.z,round=1.-pow(2.*across-1.,4.);
  lean=${f(BANDS.ledge)}*fade*round*(b.w>.5?1.:-.6)*min(1.,b.z/.6);
  return 1.+${f(BANDS.contrast)}*fade*(.6*shade+.4*(2.*b.w-1.));
}
`
