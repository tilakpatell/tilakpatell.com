// The ground's material for the new planet engine: groundSurface(GroundIn) → GroundOut, physically based,
// in layers (the interface on #3001, 7774924042). The engine owns the vertex stage; this owns the look.
//
// A pixel of ground:
//  1. weighs its six layers by what the land is there (splat.js: slope, crest, flow, moisture, height,
//     latitude, the ground clock's snow);
//  2. reads the three heaviest from their scans, hex-tiled and triplanar (tiling.js), each a colour with its
//     height, and a normal with its roughness; joins them by their heights (look.js);
//  3. bands bare bedrock with its strata (cliffbands.js);
//  4. darkens and wets its crevices, bleaches its ridges (look.js), and wets the whole by the ground clock
//     (groundstate.js, through groundClock.js), pools in the low parts of the scans first.
// Low reads the two heaviest layers where Ultra reads three, each with all its hex taps (one tap a pixel
// shows the lattice's cells as hard-edged patches, so it is never cheapened there) (uGroundLayers).
//
//   SCANS: the scans the array holds, two layers each (colour + height, normal + roughness)
//   SCAN_OF: the scan each splat layer reads
//   groundUniforms({ clock, seed, sun, quality }) → the uniforms' values
//   groundGLSL: the chunk to include in the engine's fragment shader, after its own declarations
import { LAYERS, splatGLSL } from './splat.js';
import { tileSize, tilingGLSL } from './tiling.js';
import { lookGLSL } from './look.js';
import { cliffBandsGLSL } from '../cliffbands.js';
import { COVER_SIZE } from '../cover.js';
import { groundNoiseGLSL } from './groundnoise.js';
import { thawGLSL } from './thaw.js';
import { ledgesGLSL } from './ledges.js';
import { macroGLSL } from './macro.js';
import { mottleGLSL } from './wetmottle.js';

// Astra's six Poly Haven scans (public/astra/cover/, 2048 px), in cover.js's order, at their published sizes
export const SCANS = Object.freeze(['rock', 'scree', 'soil', 'grass', 'snow', 'sand'].map((name, i) => ({ name, maps: `/astra/cover/cover_${name}`, size: COVER_SIZE[i] })));
export const SCAN_OF = Object.freeze({ bedrock: 0, scree: 1, soil: 2, sediment: 5, cover: 3, snow: 4 });

export function groundUniforms({ clock = null, seed = 0, sun = [0, 1, 0], quality = 1 } = {}) {
  const c = clock ?? { wet: 0, puddle: 0, snow: 0, fresh: 0 };
  return {
    uGroundSize: LAYERS.map((l) => tileSize(SCANS[SCAN_OF[l]].size)),
    uGroundClock: [c.wet, c.puddle, c.snow, c.fresh],
    uGroundSeed: seed,
    uGroundSun: sun,
    uGroundLayers: quality < 0.5 ? 2 : 3,
  };
}

const scanIndex = LAYERS.map((l) => `${SCAN_OF[l]}.`).join(',');
export const groundGLSL = /* glsl */ `
uniform highp sampler2DArray uGroundScans;
uniform float uGroundSize[6];
uniform vec4 uGroundClock;
uniform float uGroundSeed;
uniform vec3 uGroundSun;
uniform int uGroundLayers;
struct GroundIn{
  vec3 rel;        // camera-relative position, m
  vec3 tile;       // planet-anchored position, wrapped at 4096 m (the engine's uTileOrigin + the chunk's offset)
  vec3 up;         // unit radial
  vec3 normal;     // the morphed geometric normal
  float height;    // m over the datum
  float lat;       // latitude, radians
  float footprint; // m a pixel spans here
  vec4 fields;     // crest (-1..1), flow, moisture, plants (0..1)
  float lift;      // m the strata are lifted here (their dip, worked out per chunk in float64); 0 without
};
struct GroundOut{vec3 albedo;vec3 normal;float roughness;float metalness;float ao;float wet;float sun;};
${splatGLSL}${tilingGLSL}${lookGLSL}${cliffBandsGLSL}${groundNoiseGLSL}${thawGLSL}${macroGLSL}${mottleGLSL}
vec4 lgBed(float z){return cbBed(z,fract(uGroundSeed*.6180339)*97.);}
${ledgesGLSL}
const float gsScanOf[6]=float[6](${scanIndex});
// One scan layer, triplanar: colour and height (c), tangent normals carried to the planet frame and roughness (n).
void gsScan(int layer,vec3 tile,vec3 tri,vec3 geo,out vec4 c,out vec4 n){
  float size=uGroundSize[layer],scan=gsScanOf[layer];
  c=vec4(0.);vec3 nn=vec3(0.);float r=0.;
  for(int a=0;a<3;a++){
    if(tri[a]<.01)continue;
    vec2 uv=(a==0?tile.yz:a==1?tile.zx:tile.xy)/size;
    float seed=uGroundSeed+float(a)*17.;
    vec4 col=gsHexSample(uGroundScans,uv,2.*scan,seed,3,false);
    vec4 nor=gsHexSample(uGroundScans,uv,2.*scan+1.,seed,3,true);
    // the plane's tangent normal into the planet frame (a whiteout blend on the surface's own normal)
    vec3 t=a==0?vec3(0.,nor.x,nor.y):a==1?vec3(nor.y,0.,nor.x):vec3(nor.x,nor.y,0.);
    c+=tri[a]*col;nn+=tri[a]*t;r+=tri[a]*nor.z;
  }
  n=vec4(nn,r);
}
GroundOut groundSurface(GroundIn g){
  vec3 geo=normalize(g.normal);
  float c=clamp(dot(geo,g.up),.02,1.),steep=sqrt(1.-c*c)/c;
  float crest=g.fields.x,flow=g.fields.y,moisture=g.fields.z,plants=g.fields.w;
  // a smooth ground-anchored noise (thaw.js), so the snow's patches and the splat's edges are never square
  float spreadN,noise=twNoiseAt(g.tile,g.footprint,spreadN);
  float sunward=dot(normalize(geo-g.up*dot(geo,g.up)+1e-6),normalize(uGroundSun-g.up*dot(uGroundSun,g.up)+1e-6))*min(1.,steep*3.);
  float w[6];
  gsSplat(steep,crest,flow,moisture,g.height,g.lat,sunward,uGroundClock.z,noise,plants,w);
  // the flats (macro.js): bare patches give a share of the cover to the sediment's bare earth
  float bare;mcMacro(g.tile,.5,moisture,g.footprint,bare);w[3]+=w[4]*bare;w[4]*=1.-bare;
  // the three heaviest layers
  int k0=0,k1=1,k2=2;
  for(int i=0;i<6;i++)if(w[i]>w[k0])k0=i;
  k1=k0==0?1:0;for(int i=0;i<6;i++)if(i!=k0&&w[i]>w[k1])k1=i;
  k2=-1;if(uGroundLayers>2)for(int i=0;i<6;i++)if(i!=k0&&i!=k1&&w[i]>.02&&(k2<0||w[i]>w[k2]))k2=i;
  // the strata's relief (ledges.js): the eye's ray into it near, the sun and sky past its ledges at any range
  LedgeOut L=lgLedges(g.rel,geo,g.up,g.height+g.lift,normalize(uGroundSun),g.footprint,w[0]*smoothstep(.6,.9,sqrt(1.-c*c)),uGroundLayers>2?24:12);
  vec3 tile=g.tile+L.offset;
  vec3 tri=gsTriplanar(geo);
  vec4 c0,n0,c1=vec4(0.),n1=vec4(0.),c2=vec4(0.),n2=vec4(0.);
  gsScan(k0,tile,tri,geo,c0,n0);
  if(w[k1]>.02)gsScan(k1,tile,tri,geo,c1,n1);
  if(k2>=0)gsScan(k2,tile,tri,geo,c2,n2);
  // join by height: the higher surface shows within a band
  float a0=gsJoinTop(w[k0],c0.a),a1=gsJoinTop(w[k1]>.02?w[k1]:0.,c1.a),a2=gsJoinTop(k2>=0?w[k2]:0.,c2.a);
  float top=max(a0,max(a1,a2))-${'0.2'};
  vec3 j=max(vec3(a0,a1,a2)-top,0.);j/=j.x+j.y+j.z;
  // the thaw on the snow's share (thaw.js): a thinning pack opens round the stones of the layer under it and on
  // its sun-facing bumps first, in place of the joined share; the other layers take back what it gives up
  int ks=k0==5?0:k1==5?1:k2==5?2:-1;
  if(ks>=0){
    float s=j[ks];
    int ku=ks==0?(j.y>=j.z?1:2):ks==1?(j.x>=j.z?0:2):(j.x>=j.y?0:1);
    vec4 cu=ku==0?c0:ku==1?c1:c2,nu=ku==0?n0:ku==1?n1:n2;
    vec3 toSun=normalize(uGroundSun-g.up*dot(uGroundSun,g.up)+1e-6);
    float s2=twThaw(s,g.tile,cu.a,clamp(3.*dot(nu.xyz,toSun),-1.,1.),g.footprint);
    j*=(1.-s2)/max(1.-s,1e-4);j[ks]=s2;
  }
  vec3 albedo=pow(j.x*c0.rgb+j.y*c1.rgb+j.z*c2.rgb,vec3(2.2));
  float rough=j.x*n0.w+j.y*n1.w+j.z*n2.w,height=j.x*c0.a+j.y*c1.a+j.z*c2.a;
  float porosity=j.x*gsPorosity[k0]+j.y*gsPorosity[k1]+(k2>=0?j.z*gsPorosity[k2]:0.);
  float sheen=j.x*gsSheen[k0]+j.y*gsSheen[k1]+(k2>=0?j.z*gsSheen[k2]:0.);
  vec3 bump=j.x*n0.xyz+j.y*n1.xyz+j.z*n2.xyz;
  // strata on bare bedrock
  float rock=(k0==0?j.x:0.)+(k1==0?j.y:0.)+(k2==0?j.z:0.),lean;
  float band=cbBands(g.height+dot(L.offset,g.up),g.lift,g.footprint,vec2(0.),uGroundSeed,lean);
  // a hard bed is a warmer sandstone, a soft one a cooler shale; its shade is the relief's own (L), not painted
  vec3 hue=band>1.?mix(vec3(1.),vec3(1.06,1.,.9),band-1.):mix(vec3(1.),vec3(.92,.97,1.05),1.-band);
  albedo*=mix(vec3(1.),band*hue,rock);
  // the flats' tone, their clumps and the darks between them, on the cover's share (macro.js)
  float cover=(k0==4?j.x:0.)+(k1==4?j.y:0.)+(k2==4?j.z:0.),bare2;
  vec4 mc=mcMacro(g.tile,height,moisture,g.footprint,bare2);
  vec3 straw=dot(albedo,vec3(.2126,.7152,.0722))*vec3(1.81,1.35,.78);
  albedo=mix(albedo,mix(albedo,straw,.6*mc.y)*mc.x*mc.z,cover);
  // crevices and ridges, then the water: in the hollows first, pools in the low parts of the scans
  vec3 cav=gsCavity(crest,uGroundClock.x);
  albedo*=cav.x;
  // pools stand in the lowest parts of the scanned surface, the water's level rising with the clock's puddle
  // share, and only on near-level ground and out of the crests
  float level=.32*uGroundClock.y;
  float pool=step(.001,uGroundClock.y)*smoothstep(level+.04,level-.04,height)*(1.-smoothstep(.06,.18,steep))*(1.-smoothstep(0.,.4,crest))*(1.-w[5]);
  // the water mottled by the scan's height: high spots dry first, glints where the grain is smooth (wetmottle.js)
  vec2 wm=wmMottle(cav.z*(1.-w[5]),g.tile,height,steep,1.-rough,g.footprint);
  gsWet(albedo,rough,wm.x,pool,porosity,sheen*wm.y/max(wm.x,1e-3));
  GroundOut o;
  o.albedo=albedo;
  o.normal=normalize(L.normal+bump*(1.-pool)*(1.-smoothstep(.02,.3,g.footprint)*.6));
  o.roughness=clamp(rough,.03,1.);
  o.metalness=0.;
  // the scans' own cavities, faded where a pixel spans more than a stone
  o.ao=mix(1.,mc.w,cover)*L.sky*cav.y*mix(1.,.55+.45*height,1.-smoothstep(.02,.2,g.footprint));
  o.wet=max(wm.x,pool);
  o.sun=L.sun; // the sun the strata's ledges let through: multiplies the engine's own sun shadow
  return o;
}
`;
