// Ground cover: which material lies where, decided per pixel.
//
// The baseline draws one scan pair for the whole frame, chosen from the
// climate under the camera. With the 'cover' elevation on, every pixel of the
// near ground runs a rule table of slope boxes and altitude bands and blends
// up to two of six scanned materials held in one texture array (one sampler):
// rock on steep faces, scree at the angle of repose, soil and litter under
// trees and in wet hollows, grass on flats, snow by temperature, height and
// aspect, sand and gravel by water. Biomes come from the same moisture and
// warmth fields that colour the far ground, so a biome edge is an irregular
// line on the ground and does not move when the camera does.
//
// The table and its stochastic edge adapt the biome splat rules of
// SuperTerrain+ (Stephen Haoqian Xu, MIT): altitude rules and gradient rules give
// one region per sample, and the regions of several jittered samples are
// averaged. Here the jitter is applied to the rule's inputs by ground-anchored
// noise instead of to 25 texture taps, and the layers are joined by their
// scanned heights so stones stand through grass and snow fills hollows first.
//
// The same table is compiled to GLSL and to JavaScript, so plants and rocks
// can ask the CPU what the shader will draw at a point.
import {elevated} from './elevate.js'

export const COVER_LAYERS=['rock','scree','soil','grass','snow','sand']
const L=Object.fromEntries(COVER_LAYERS.map((n,i)=>[n,i]))
// Ground size of one tile in metres (as published with each scan) and the
// relief, in metres, that the 8-bit height channel spans (set by eye against
// each scan's subject: a rock face, fist stones, litter, turf, crust, sand).
export const COVER_SIZE=[2.7,3,2,2,2,3.94]
export const COVER_DEPTH=[.19,.085,.04,.045,.05,.03]
export const COVER_BIOMES=['forest','steppe','arid','tundra','polar','barren','ice']
// Each row: the layer it gives and the box of field values it applies in.
// Rows are tried in order and the first whose box holds the sample wins; the
// last row of a biome has no box. Fields:
//  s      slope of the ground at the metre scale, rise over run
//  z      height above the datum as a fraction of the world's relief
//  shore  metres above the nearest water line (sea, lake or river)
//  wet    0..1 standing moisture: banks, hollows on wet land, soaking rain
//  wood   0..1 tree cover the climate supports here
const INF=1e9
const box=(layer,o={})=>({layer:L[layer],s:o.s||[0,INF],z:o.z||[-INF,INF],shore:o.shore||[-INF,INF],wet:o.wet||[-INF,INF],wood:o.wood||[-INF,INF]})
export const COVER_RULES={
 forest:[box('rock',{s:[.85,INF]}),box('scree',{s:[.58,.85]}),box('sand',{shore:[-INF,1.5],s:[0,.3]}),
  box('soil',{wet:[.62,INF]}),box('scree',{z:[.52,INF]}),box('soil',{wood:[.64,INF]}),box('soil',{s:[.5,.58]}),box('grass')],
 steppe:[box('rock',{s:[.85,INF]}),box('scree',{s:[.56,.85]}),box('sand',{shore:[-INF,1.5],s:[0,.3]}),
  box('soil',{wet:[.7,INF]}),box('scree',{z:[.5,INF]}),box('soil',{s:[.49,.56]}),box('grass')],
 arid:[box('rock',{s:[.8,INF]}),box('scree',{s:[.47,.8]}),box('soil',{wet:[.78,INF]}),
  box('scree',{z:[.45,INF]}),box('scree',{s:[.27,.33]}),box('sand')],
 tundra:[box('rock',{s:[.8,INF]}),box('scree',{s:[.5,.8]}),box('sand',{shore:[-INF,1.2],s:[0,.3]}),
  box('soil',{wet:[.6,INF]}),box('scree',{z:[.5,INF]}),box('scree',{s:[.34,.5]}),box('grass')],
 polar:[box('rock',{s:[.92,INF]}),box('scree',{s:[.74,.92]}),box('snow')],
 barren:[box('rock',{s:[.75,INF]}),box('scree',{s:[.4,.75]}),box('sand')],
 ice:[box('rock',{s:[.92,INF]}),box('snow')]
}
// Biome of a sample on a world with a water cycle, from long-term moisture
// and warmth (the fields the far ground is coloured by). Other worlds have
// one table: bare rock and dust, or ice.
const BIOME_TEXT='w<0.?4:w<.14?3:m<.27?2:m<.5?1:0'
const num=x=>{const t=String(+x.toFixed(4));return /[.e]/.test(t)?t:t+'.'}
function condition(row){
 const parts=[]
 for(const f of ['s','z','shore','wet','wood']){
  const [lo,hi]=row[f]
  if(lo>-INF&&!(f==='s'&&lo<=0))parts.push(f+'>='+num(lo))
  if(hi<INF)parts.push(f+'<'+num(hi))
 }
 return parts.join('&&')
}
// One body of text, valid as GLSL and as JavaScript.
const ruleBody=COVER_BIOMES.map((name,b)=>` if(biome==${b}){\n`+COVER_RULES[name].map(row=>{
 const c=condition(row)
 return c?`  if(${c})return ${row.layer};\n`:`  return ${row.layer};\n`
}).join('')+' }\n').join('')+' return 0;\n'
export const coverRule=new Function('biome','s','z','shore','wet','wood',ruleBody)
export const coverBiome=new Function('kind','m','w',`if(kind!==1)return kind===6?6:5;return ${BIOME_TEXT.replace(/(\d)\.(?!\d)/g,'$1')}`)
// What the table gives at a point, with the same jittered samples as the
// shader when two noise values in -1..1 are supplied. Returns layer weights.
export function coverWeights(kind,f,taps=9,n0=0,n1=0,n2=0,rule=coverRule){
 const W=new Float32Array(COVER_LAYERS.length)
 for(let k=0;k<taps;k++){
  const a=2.399963*k,t=(k+.5)/taps-.5
  const e1=.5*n0+.3*(n1*Math.cos(a)+n2*Math.sin(a))+.3*t
  const e2=.3*n0+.45*(n2*Math.cos(a)-n1*Math.sin(a))-.3*t
  const cold=.07*(f.aspect||0)*Math.min(1,f.s*3)+.02*(f.hollow||0)
  const ice=f.ice??coverFrost(f.warmth)
  const biome=kind===1&&ice+(8*cold+.25*e2)*coverNear(ice)>.5?4:coverBiome(kind,f.moisture+.06*e1,Math.max(0,f.warmth-cold+.035*e2))
  W[rule(biome,f.s+.11*e2,f.z+.02*e1,f.shore+.7*e1,f.wet+.22*e2,f.wood+.25*e1)]+=1/taps
 }
 return W
}
// Where the far ground lies under snow: trLand's own ice, from warmth alone
// when the CPU has nothing better. Snow in the layers follows it, so the
// near ground never shows snow the far ground and the regional climate do not.
export function coverFrost(warmth){
 const x=Math.max(0,Math.min(1,(warmth+.067)/.134))
 return 1-x*x*(3-2*x)
}
// Aspect and jitter move the snow line only where frost already reaches.
const coverNear=ice=>{const x=Math.max(0,Math.min(1,ice/.15));return x*x*(3-2*x)}
// A world's own ground. Astra's six layers are roles the shader knows by
// place (rock and scree are stone, grass is turf, snow fills hollows, soil
// holds water, sand lies by water and on dry flats); a world may put its own
// scanned material in any role and say by its own rule table where each
// lies. With none given a world draws the default six by COVER_RULES.
//
//   coverMaterials({
//    layers:[{as:'sand',maps:'/astra/named/tatooine/dune',size:4,depth:.06,own:1},...],
//    rules:[{layer:'rock',slope:[.45,INF]},{layer:'scree',slope:[.25,.45]},{layer:'sand'}]})
//
// as    the role it takes (one of COVER_LAYERS); a layer's id may be used in rules in its place
// maps  the pair <maps>.webp (colour, with the scanned height in alpha) and <maps>_n.webp (normal x, y
//       and roughness), the shape of Astra's own six, as scripts/astra-cover-pack.mjs writes them from a PBR set
// size  metres across one tile; depth, the metres of relief its height spans
// own   0..1, how far the layer keeps its scan's own colour, where Astra would tint it to the
//       world's mineral and climate (1 for a sourced material that is the world's look)
// A rule's boxes are slope (rise over run), z (height as a share of the world's relief; `height` in
// metres with the block's `relief` in metres), shore (metres above water), wet and wood (0..1), and
// biome (one of COVER_BIOMES). The first row that holds wins; the last row must hold everywhere.
export const COVER_ROWS=16
const RULE_FIELDS={slope:'s',s:'s',z:'z',shore:'shore',wet:'wet',wood:'wood'}
export function coverMaterials(spec){
 if(!spec)return null
 const role=Object.create(null),layers=COVER_LAYERS.map(()=>null)
 for(const layer of spec.layers||[]){
  const as=layer.as??layer.id,i=L[as]
  if(i===undefined)throw new Error(`cover: a layer takes one of Astra's roles (${COVER_LAYERS.join(', ')}), not "${as}"`)
  if(layers[i])throw new Error(`cover: two layers take the role "${as}"`)
  if(!layer.maps)throw new Error(`cover: the layer "${layer.id??as}" names no maps`)
  const size=layer.size??layer.scale??COVER_SIZE[i],depth=layer.depth??COVER_DEPTH[i],own=layer.own??1
  if(!(size>0)||!(depth>0)||!(own>=0&&own<=1))throw new Error(`cover: the layer "${layer.id??as}" wants size and depth over 0 and own from 0 to 1`)
  layers[i]={maps:String(layer.maps),size,depth,own}
  role[as]=i
  if(layer.id!=null)role[layer.id]=i
 }
 const rows=[]
 for(const rule of spec.rules||[]){
  const layer=role[rule.layer]??L[rule.layer]
  if(layer===undefined)throw new Error(`cover: a rule names the layer "${rule.layer}", which is neither one of the world's nor a role`)
  const row=box(COVER_LAYERS[layer]);row.biome=-1
  for(const [key,value] of Object.entries(rule)){
   if(key==='layer')continue
   if(key==='biome'){row.biome=COVER_BIOMES.indexOf(value);if(row.biome<0)throw new Error(`cover: no biome "${value}"`);continue}
   if(key==='height'){
    if(!(spec.relief>0))throw new Error('cover: a rule by height in metres needs the block\'s relief in metres')
    row.z=[value[0]/spec.relief,value[1]/spec.relief];continue
   }
   const field=RULE_FIELDS[key]
   if(!field)throw new Error(`cover: a rule cannot read "${key}" (it reads ${Object.keys(RULE_FIELDS).join(', ')}, height and biome)`)
   if(!Array.isArray(value)||!(value[0]<value[1]))throw new Error(`cover: the rule's ${key} wants [low, high]`)
   row[field]=[Math.max(-INF,value[0]),Math.min(INF,value[1])]
  }
  rows.push(row)
 }
 if(rows.length>COVER_ROWS)throw new Error(`cover: ${rows.length} rules, and a world may have ${COVER_ROWS}`)
 if(rows.length){
  const last=rows[rows.length-1]
  if(last.biome>=0||condition(last))throw new Error('cover: the last rule must hold everywhere (a layer and nothing else)')
 }
 return {layers,rows,
  size:layers.map((l,i)=>l?l.size:COVER_SIZE[i]),depth:layers.map((l,i)=>l?l.depth:COVER_DEPTH[i]),own:layers.map(l=>l?l.own:0),
  key:JSON.stringify([layers,rows])}
}
// A kind's own ground. A world with no water cycle had one table of Astra's six (rock, scree and sand, or
// rock and snow), so an ice world was one snow scan from pole to pole and a dry world one sand. Each such
// kind has layers and rules of its own here, in the shape a world brings its own in (coverMaterials), and a
// world that brings none draws its kind's (render.js). The six roles keep their slots, so the layers cost
// no more memory. Scans: src/astra/CREDITS.md, "Ground cover".
//
// The rules of these kinds read two fields a world without water has no use for (coverBare below): `wet`
// is how bare the ground is and `wood` how broken.
//  ice (6)      blocks of ice on steep ground and where the shell is broken, bare blue ice where the far
//               ground shows its blue cores and on wind-scoured rises, firn round it, snow in the lee
//  dry (2)      cracked mud on basin floors and in hollows, stony pavement on open ground, sand between
//  airless (0)  regolith with stones in it, under the rock and scree of its slopes
const INF_=1e9
export const COVER_KINDS={
 6:{layers:[
   {as:'rock',maps:'/astra/cover/ice_rubble',size:2.6,depth:.16,own:.35},
   {as:'scree',maps:'/astra/cover/ice_rubble',size:2,depth:.12,own:.35},
   {as:'soil',maps:'/astra/cover/ice_bare',size:3.2,depth:.02,own:.22},
   {as:'grass',maps:'/astra/cover/ice_firn',size:2,depth:.04,own:.15},
   {as:'snow',maps:'/astra/cover/cover_snow',size:2,depth:.05,own:.5}],
  rules:[{layer:'rock',slope:[.92,INF_]},{layer:'scree',slope:[.55,.92]},{layer:'scree',wood:[.5,INF_]},
   {layer:'soil',wet:[.58,INF_]},{layer:'grass',wet:[.26,.58]},{layer:'snow'}]},
 2:{layers:[
   {as:'soil',maps:'/astra/cover/dry_mud',size:1.5,depth:.03,own:.25},
   {as:'grass',maps:'/astra/cover/dry_pavement',size:4,depth:.06,own:.2}],
  rules:[{layer:'rock',slope:[.75,INF_]},{layer:'scree',slope:[.4,.75]},{layer:'soil',wet:[.62,INF_],slope:[0,.14]},
   {layer:'grass',wet:[0,.3]},{layer:'sand'}]},
 0:{layers:[
   {as:'sand',maps:'/astra/cover/bare_regolith',size:1.5,depth:.05,own:0}],
  rules:[{layer:'rock',slope:[.75,INF_]},{layer:'scree',slope:[.4,.75]},{layer:'sand'}]}
}
// How bare and how broken the ground of a world without water is at a point: [wet, wood] for the rule
// table, from what the far ground already shows there, so the near ground is that ground seen close.
//  blue    how blue the far ground is against its own brightness, (b - r) / luminance: an ice world's
//          cores of clear ice against its white frost
//  ice     trLand's ice, .97 less its cracks and stains
//  drift   the near patch's wind field, about -1.3..1.3, some twelve metres across
//  hollow  0..1, how far the point lies in a hollow of the patch
//  z       height as a share of the world's relief
// One body of text, valid as GLSL and as JavaScript (with clamp and smoothstep handed in).
const bareBody=` float bare,broken;
 if(kind==6.){
  bare=clamp(.34+.5*smoothstep(.12,.4,blue)+.36*drift-.5*hollow,0.,1.);
  broken=clamp((.97-ice)*1.7,0.,1.);
 }else{
  bare=clamp(.5*(1.-smoothstep(.03,.16,z))+.42*smoothstep(.1,.85,-drift)+.5*hollow,0.,1.);
  broken=0.;
 }
`
export const coverBare=new Function('kind','blue','ice','drift','hollow','z','clamp','smoothstep',
 bareBody.replace(/float /g,'let ').replace(/(\d)\.(?!\d)/g,'$1')+' return [bare,broken]')
export const coverBareOf=(kind,f)=>coverBare(kind,f.blue||0,f.ice??1,f.drift||0,f.hollow||0,f.z||0,
 (x,a,b)=>Math.min(b,Math.max(a,x)),(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)})
// A world's rows as the shader reads them, three vec4 a row:
// (layer, s low, s high, z low) (z high, shore low, shore high, wet low) (wet high, wood low, wood high, biome or -1).
export function coverRows(materials){
 const out=new Float32Array(12*COVER_ROWS)
 const rows=materials?materials.rows:[]
 rows.forEach((r,i)=>out.set([r.layer,r.s[0],r.s[1],r.z[0],r.z[1],r.shore[0],r.shore[1],r.wet[0],r.wet[1],r.wood[0],r.wood[1],r.biome],12*i))
 return out
}
// The same walk of the rows on the CPU. Float32 as the shader's, so a sample on an edge falls the same way.
export function coverWorldRule(materials){
 if(!materials||!materials.rows.length)return coverRule
 const t=coverRows(materials),n=materials.rows.length,f=Math.fround
 return (biome,s,z,shore,wet,wood)=>{
  s=f(s);z=f(z);shore=f(shore);wet=f(wet);wood=f(wood)
  for(let i=0;i<n;i++){
   const k=12*i
   if((t[k+11]<0||t[k+11]===biome)&&s>=t[k+1]&&s<t[k+2]&&z>=t[k+3]&&z<t[k+4]&&shore>=t[k+5]&&shore<t[k+6]&&wet>=t[k+7]&&wet<t[k+8]&&wood>=t[k+9]&&wood<t[k+10])return t[k]
  }
  return t[12*(n-1)]
 }
}
// Whether rooted plants can stand at a point: none on rock, loose scree,
// snow or the wash of a shore, fewer on bare sand.
export function coverGrowth(W){return W[L.grass]+.85*W[L.soil]+.12*W[L.sand]}

// Level of detail: the picture is the same at every level; a level changes
// the size of the layers, how many jittered samples soften an edge, and how
// many steps find the displaced surface near the eye.
export function coverLevel(quality){
 return {size:quality<.5?1024:2048,taps:quality<.44?1:quality<.7?4:9,steps:quality>.93?3:quality>.6?2:1}
}
export const coverMemory=size=>Math.round(2*COVER_LAYERS.length*size*size*4*4/3/1048576)

const f6=a=>'float[6]('+a.map(num).join(',')+')'
export const coverGLSL=/* glsl */`
uniform highp sampler2DArray uCover;
// x: jittered samples, y: displacement steps, z: texels across a tile, w: show regions.
uniform vec4 uCoverInfo;
// Each layer's tile in metres, the relief its height spans, and how far it
// keeps its scan's own colour: Astra's six (COVER_SIZE, COVER_DEPTH, 0), or
// the world's own materials (coverMaterials).
uniform float cvSize[6];
uniform float cvDepth[6];
uniform float cvOwn[6];
// A world's own rule table: x rows (0: Astra's table below), three vec4 a row (coverRows).
uniform vec4 uCoverWorld;
uniform vec4 uCoverRows[${3*COVER_ROWS}];
// How much of this pixel the far-grass colour may tint: all of it beyond
// the layers, only the grass layer within them.
float cvTurf=1.;
// Height of the scanned surface at this pixel, 0..1: seasonal powder
// settles in its hollows first.
float cvLift=.5;
// How much of the sun reaches this pixel past the displaced surface's own relief, 0..1.
float cvSun=1.;
int cvRule(int biome,float s,float z,float shore,float wet,float wood){
 int rows=int(uCoverWorld.x);
 if(rows>0){
  for(int i=0;i<${COVER_ROWS};i++){
   if(i>=rows)break;
   vec4 a=uCoverRows[3*i],b=uCoverRows[3*i+1],c=uCoverRows[3*i+2];
   if((c.w<0.||int(c.w)==biome)&&s>=a.y&&s<a.z&&z>=a.w&&z<b.x&&shore>=b.y&&shore<b.z&&wet>=b.w&&wet<c.x&&wood>=c.y&&wood<c.z)return int(a.x);
  }
  return int(uCoverRows[3*(rows-1)].x);
 }
${ruleBody}}
int cvBiome(float m,float w){return ${BIOME_TEXT};}
vec2 cvBare(float kind,float blue,float ice,float drift,float hollow,float z){
${bareBody} return vec2(bare,broken);
}
// One layer through Astra's triangular lattice of turned scan patches. With
// relief false only the height is read (three taps).
void cvSample(int layer,vec2 m,float px,bool relief,out vec3 col,out vec3 mean,out float height,out vec2 grad,out float gloss){
  float size=cvSize[layer],la=float(2*layer);
  vec2 tile=m/size;
  vec2 g=mat2(1.,0.,-.57735027,1.15470054)*tile*.82;
  vec2 f=fract(g);
  bool low=f.x+f.y<1.;
  vec3 w=low?vec3(1.-f.x-f.y,f):vec3(f.x+f.y-1.,1.-f.x,1.-f.y);
  w=w*w*(3.-2.*w);
  w/=max(1e-6,w.x+w.y+w.z);
  ivec2 base=ivec2(floor(g));
  vec4 centre=textureLod(uCover,vec3(.5,.5,la),12.);
  float lod=clamp(log2(max(1.,px/size*uCoverInfo.z))-.21,0.,12.);
  vec4 sum=vec4(0.);grad=vec2(0.);gloss=0.;
  for(int j=0;j<3;j++){
    if(w[j]<.001)continue;
    ivec2 offset=j==0?ivec2(0):j==1?ivec2(1,0):ivec2(0,1);
    ivec2 at=base+(low?offset:ivec2(1)-offset);
    vec4 seed=texelFetch(uTerrainNoise,(at*ivec2(47,61)+ivec2(int(mod(uSeed,509.))+53*layer))&ivec2(511),0);
    float theta=seed.r*6.2831853;
    float c=cos(theta),s=sin(theta);
    mat2 turn=mat2(c,s,-s,c);
    float k=.79+.46*seed.g;
    vec3 st=vec3(turn*(tile*k)+seed.ba*13.4,la);
    sum+=w[j]*(textureLod(uCover,st,lod+log2(k))-centre);
    if(relief){
      vec3 surface=textureLod(uCover,st+vec3(0.,0.,1.),lod+log2(k)).rgb;
      grad+=w[j]*((surface.xy*2.-1.)*turn);
      gloss+=w[j]*surface.z;
    }
  }
  float correction=inversesqrt(max(.33,dot(w,w)));
  vec4 r=clamp(centre+sum*mix(1.,correction,.88),.01,1.);
  col=pow(r.rgb,vec3(2.2));mean=pow(centre.rgb,vec3(2.2));
  height=r.a;grad*=correction;
}
// The colour a layer takes on this world. Worlds with a water cycle show
// the scans' own colour drawn towards the regional soil and leaf colour; on
// every other world a scan gives relief and tone to the world's own mineral.
vec3 cvTint(int layer,vec3 col,vec3 mean,vec3 land,vec3 rockTone,vec3 sandTone,float moss,float lush){
  vec3 tone=clamp(col/max(mean,vec3(.018)),.17,2.6);
  vec3 tint;
  if(layer==0)tint=rockTone*mix(tone,vec3(dot(tone,vec3(.24,.69,.07))),.45);
  else if(layer==1)tint=mix(mix(col,rockTone*1.6*tone,.45),sandTone*tone,clamp(uDesert*1.4,0.,1.)*.8);
  else if(layer==2)tint=col*mix(vec3(.79,.64,.53),vec3(.57,.91,.59),moss*lush*.7)*.8;
  else if(layer==3)tint=mix(mix(vec3(.2,.17,.068),vec3(.085,.16,.04),lush),land*1.3,.55)*pow(tone,vec3(1.35));
  else if(layer==4)tint=vec3(.78,.849,.948)*mix(vec3(1.),tone,.55);
  else tint=mix(col*2.1,sandTone*mix(vec3(1.),tone,.7),mix(.6,1.,clamp(uDesert*1.4,0.,1.)));
  // A world's own material is its own colour.
  return mix(tint,col,cvOwn[layer]);
}
void coverShade(vec2 uv,float metres,float pixel,float dist,vec3 n,vec3 rd,vec3 sunDir,float z,float fine,float drift,
                inout float stone,float contact,float water,float ice,float bank,
                inout vec3 albedo,inout vec3 macro,inout float rough,inout float finish,inout float scan,inout float puddle){
  float px=pixel*uRadius*1000.;
  cvSun=1.;
  scan=trActive*(1.-water)*(1.-smoothstep(.09,.52,px));
  if(scan<=.002)return;
  vec2 m=uv*metres;
  // Slope of the ground at the metre scale: the regional grade plus the
  // patch without its stones, which are material, not slope.
  float e=1.2,c0=trPatch(uv,500.).x;
  vec3 grade=vec3(trPatch(uv+vec2(e,0.),500.).x-c0,trPatch(uv+vec2(0.,e),500.).x-c0,0.)/e;
  vec3 axis=abs(trUp);
  if(axis.x>axis.y&&axis.x>axis.z)grade=grade.zyx;
  else if(axis.y>axis.z)grade=grade.xzy;
  grade=trLocalSlope+(grade-trUp*dot(grade,trUp))*trActive;
  float s=length(grade);
  vec3 pole=vec3(0.,n.y<0.?-1.:1.,0.);
  pole-=n*dot(pole,n);
  float aspect=clamp(-dot(grade,pole)*inversesqrt(max(1e-8,dot(pole,pole))),-1.,1.);
  float hollow=clamp((1.-contact)*2.2,0.,1.);
  float H=trRelief();
  float shore=(bank<.24?bank*.041:trShore*.25)*H*uRadius*1000.;
  float moisture=.5,warmth=.5,ochre=.5;
  if(uKind==1.){
    if(uMapped>.5){
      float green=smoothstep(-.027,.055,albedo.g-albedo.r)*smoothstep(.016,.114,albedo.g-albedo.b);
      moisture=.2+.55*green;warmth=.3-.6*ice;
    }else{
      // The climate fields of the far ground, at this pixel.
      float seed=fract(uSeed*(35./2048.))*13.;
      vec3 off=seed*vec3(1.,-1.,2.);
      float geology=trN(n*27.+off)*.53+trN(n*83.+off)*.26+trN(n*201.+off)*.17;
      float polar=abs(n.y);
      float warm=uClimate>0.?smoothstep(182.,327.,uClimate):.5;
      warmth=warm+.24-.89*polar*polar-.94*z+.094*geology+.18*trN(6.1*n+off);
      float saltWind=trN(n*5.6+off);
      float lee=trN(n*15.7+off+saltWind*.91);
      float shelf=trShore+.13+4.*trTide()/H;
      moisture=.5+.47*saltWind+.22*geology+.153*fine+.08*lee-.17*cos((polar-.46)*12.)
        -.28*max(0.,warmth-.5)+.082*(1.-smoothstep(.13,.36,shelf));
      ochre=smoothstep(-.21,.34,geology+.16*fine+.34*lee);
    }
  }
  // The near ground lies in the region under the camera: where that region
  // is desert, the table reads it as dry whatever the far field says.
  moisture=mix(moisture,min(moisture,.08),clamp(uDesert*1.4,0.,1.));
  float lush=smoothstep(.31,.68,moisture)*smoothstep(.027,.32,warmth);
  float wood=smoothstep(.19,.58,moisture)*smoothstep(.025,.247,warmth)*(1.-smoothstep(.218,.495,z))*smoothstep(.003,.016,z);
  float damp=uKind==1.?smoothstep(.3,.62,moisture):0.;
  float wet=uKind==1.?max(max(1.-smoothstep(.5,3.2,shore),hollow*damp),uSoak.x):0.;
${elevated('plants')?`  // Elevation 'plants': a grassland region is sward wall to wall; only banks
  // and real soaking leave bare soil in it.
  wet=max(wet*(1.-.6*uHerbs),max(1.-smoothstep(.5,3.2,shore),uSoak.x));
`:''}  // A world without water: how bare and how broken its ground is, from what the far ground shows here.
  if(uKind!=1.){
    vec2 bare=cvBare(uKind,(albedo.b-albedo.r)/max(.05,dot(albedo,vec3(.2126,.7152,.0722))),ice,drift,hollow,z);
    wet=bare.x;wood=bare.y;
  }
  // Jittered samples of the rule table. The noise is anchored to the ground
  // at three scales, so an edge is a fixed irregular line with clumps.
  float n0=trField(uv/23.+7.),n1=trField(uv/2.7+3.),n2=trField(uv*2.9);
  float W[6]=float[6](0.,0.,0.,0.,0.,0.);
  int taps=int(uCoverInfo.x);
  float cold=.07*aspect*min(1.,s*3.)+.02*hollow;
  for(int k=0;k<taps;k++){
    float a=2.399963*float(k),t=(float(k)+.5)/float(taps)-.5;
    float e1=.5*n0+.3*(n1*cos(a)+n2*sin(a))+.3*t;
    float e2=.3*n0+.45*(n2*cos(a)-n1*sin(a))-.3*t;
    int biome=uKind==1.?(ice+(8.*cold+.25*e2)*smoothstep(0.,.15,ice)>.5?4:cvBiome(moisture+.06*e1,max(0.,warmth-cold+.035*e2))):uKind==6.?6:5;
    W[cvRule(biome,s+.11*e2,z+.02*e1,shore+.7*e1,wet+.22*e2,wood+.25*e1)]+=1./float(taps);
  }
  // Ledges and boulders of the patch are rock whatever lies around them.
  float block=smoothstep(.45,.8,stone)*(1.-W[4]);
  for(int i=1;i<6;i++)W[i]*=1.-block;
  W[0]+=block*(1.-W[0]);
  int first=0,second=1;
  for(int i=1;i<6;i++)if(W[i]>W[first])first=i;
  second=first==0?1:0;
  for(int i=0;i<6;i++)if(i!=first&&W[i]>W[second])second=i;
  // Displace the dominant layer along the view ray near the eye.
  vec2 at=m;
  float near=1.-smoothstep(.004,.016,px);
  vec3 colA,meanA,colB,meanB;vec2 gradA,gradB=vec2(0.);float hA,hB=.5,glossA,glossB=.8;
  if(near>.01){
    vec2 slide=trOffset(-rd)/max(.55,dot(-rd,trUp))*(cvDepth[first]*near);
    int steps=int(uCoverInfo.y);
    for(int i=0;i<steps;i++){
      cvSample(first,at,px,false,colA,meanA,hA,gradA,glossA);
      at=mix(at,m+slide*(hA-.62),.72);
    }
  }
  cvSample(first,at,px,true,colA,meanA,hA,gradA,glossA);
  // The displaced surface shades itself: from the point found, a few steps toward the sun over the
  // layer's own heights, and a height that stands over the ray is in the sun's way, softly, more so the
  // farther off it stands. A lower level takes fewer steps (two on Low), never none.
  float sunUp=dot(sunDir,trUp);
  if(near>.01&&sunUp>.02){
    vec2 run=trOffset(sunDir)/max(.12,sunUp)*cvDepth[first];
    int reach=int(uCoverInfo.y)+1;
    float shade=0.,h2,g2;vec3 c2,m2;vec2 s2;
    for(int i=1;i<=reach;i++){
      float t=float(i)/float(reach);
      float rise=(1.-hA)*t*t;
      cvSample(first,at+run*rise,px,false,c2,m2,h2,s2,g2);
      shade=max(shade,(h2-hA-rise)/(.05+.5*rise));
    }
    cvSun=1.-near*clamp(shade,0.,1.);
  }
  float wa=1.;
  if(W[second]>.035){
    cvSample(second,at,px,true,colB,meanB,hB,gradB,glossB);
    // Join by height: the higher surface shows, within a band that widens
    // as a pixel comes to cover more ground than a stone.
    float ta=hA*cvDepth[first]+.14*W[first],tb=hB*cvDepth[second]+.14*W[second];
    float top=max(ta,tb)-(.018+.2*px);
    float ba=max(ta-top,0.),bb=max(tb-top,0.);
    wa=ba/max(1e-5,ba+bb);
  }
  float moss=smoothstep(-.51,.45,drift+.17*fine);
  vec3 rockTone=uKind==1.?mix(vec3(.068,.06,.052),vec3(.237,.194,.142),ochre)*2.1:albedo;
  vec3 sandTone=mix(mix(mix(vec3(.55,.398,.214),vec3(.347,.2,.1),ochre),vec3(.267,.221,.133),lush),vec3(.54,.298,.119),clamp(uDesert*1.4,0.,1.));
  vec3 tA=clamp(colA/max(meanA,vec3(.018)),.17,2.6);
  vec3 tone=tA;vec2 slope=gradA;
  float height=hA*cvDepth[first],gloss=glossA,snow=first==4?wa:0.,soil=first==2?wa:0.;
  vec3 col=cvTint(first,colA,meanA,albedo,rockTone,sandTone,moss,lush);
  if(wa<1.){
    vec3 tB=clamp(colB/max(meanB,vec3(.018)),.17,2.6);
    col=mix(cvTint(second,colB,meanB,albedo,rockTone,sandTone,moss,lush),col,wa);
    tone=mix(tB,tA,wa);slope=mix(gradB,gradA,wa);gloss=mix(glossB,glossA,wa);
    height=mix(hB*cvDepth[second],height,wa);
    snow+=second==4?1.-wa:0.;soil+=second==2?1.-wa:0.;
  }
${elevated('plants')?`  // Elevation 'plants': past the last blades a sward is shading, not
  // geometry: soft clumps of height and colour, a sheen where the wind lays
  // the blades over, from the same grass weight that plants the blades, faded
  // in over the range where the blades thin out so there is no ring.
  float grassW=wa*float(first==3)+(1.-wa)*float(second==3);
  float far=grassW*smoothstep(12.,28.,dist*uRadius*1000.);
  if(far>.001){
    vec2 g=m/1.9;
    float clump=.62*trField(g)+.38*trField(g*2.7+5.1);
    float patchy=trField(m/23.+1.7);
    vec2 wind=normalize(vec2(.83,.56));
    float gust=sin(dot(m,wind)*.55-uTime*1.6+2.6*trField(m/11.))*.5+.5;
    vec3 sward=mix(vec3(.105,.15,.045),vec3(.2,.17,.075),smoothstep(-.5,.6,patchy+.25*clump))*(.82+.36*clump);
    sward*=1.+.3*gust*gust;
    col=mix(col,mix(col,sward,.7),far);
    vec2 tilt=vec2(trField(g+vec2(.37,0.))-trField(g-vec2(.37,0.)),trField(g+vec2(0.,.37))-trField(g-vec2(0.,.37)));
    slope=mix(slope,slope*.4+.3*tilt+.12*gust*wind,far);
    gloss=mix(gloss,.55+.3*gust,far);
  }
`:''}  // An ice world's snow and ice are crystals: a few facets in each hand's breadth lie turned from the
  // surface and smooth, and throw the sun back when the eye meets their angle. Drawn where a facet is
  // a pixel or more; past that they are the scan's own roughness.
  if(uKind==6.){
    float facets=1.-smoothstep(.006,.03,px);
    if(facets>.01){
      vec4 facet=texelFetch(uTerrainNoise,ivec2(floor(at*58.))&511,0);
      float lit=facets*smoothstep(.9,.93,facet.r);
      slope+=lit*(facet.gb-.5)*1.5;
      gloss=mix(gloss,.1,lit);
    }
  }
  vec3 relief=vec3(slope,0.);
  if(axis.x>axis.y&&axis.x>axis.z)relief=relief.zyx;
  else if(axis.y>axis.z)relief=relief.xzy;
  finish=gloss;
  // Hollows of the relief see less sky than its tops.
  float lift=wa*hA+(1.-wa)*hB;
  cvLift=mix(.5,lift,scan);
  col*=mix(1.,.36+.92*lift,.85*(1.-smoothstep(.02,.2,px)));
  if(uKind==1.){
    // Water darkens soil and stands in the low parts of its relief first.
    float soak=clamp(wet*(1.-snow),0.,1.);
    col*=1.-.42*soak*(1.-.5*W[0]);
    float pool=soil*smoothstep(.62,.95,wet)*(1.-smoothstep(.0,.014,height-.012));
    float cover=scan*(1.-.75*ice*(1.-snow));
    albedo=mix(albedo,col,cover);
    macro-=cover*1.05*(relief-n*dot(n,relief))*(1.-.9*pool);
    rough*=1.-.66*cover*(1.-W[0]-.6*W[1]);
    finish=mix(finish,.3,.6*soak);
    puddle=max(puddle,scan*pool);
    albedo=mix(albedo,vec3(.018,.042,.033),scan*pool*.8);
  }else{
    float rocky=W[0]+.5*W[1];
    // (a kind's or a world's own layers are its ground, relief and tone: Astra's six on ice were held to half)
    float mine=wa*cvOwn[first]+(1.-wa)*cvOwn[second];
    float cover=scan*mix(.51,.94,rocky)*(1.-.53*uDesert)*(1.-.5*ice*float(uCoverWorld.x<.5));
    float repave=smoothstep(-.6,.56,drift+.8*fine);
    vec3 dry=mix(vec3(.92,.88,.79),vec3(.83,.85,.88),repave);
    albedo*=mix(vec3(1.),dry*mix(tone,vec3(dot(tone,vec3(.24,.69,.07))),.67),cover);
    // A world's own material shows as itself here too, where a dry world's
    // scans otherwise give only relief and tone to its mineral.
    albedo=mix(albedo,col,scan*mine);
    macro-=cover*.83*(relief-n*dot(n,relief));
    rough*=1.-.64*cover;
  }
  // Astra's special grounds keep their marks on top of the layers.
  if(uHabitat.x>.5){
    float crack=trBrine(m*1.12+.13*drift+.032*trField(uv*6.));
    float seam=1.-smoothstep(.007,.052,crack);
    vec3 crust=vec3(.77,.727,.64)*(.93+.11*drift+.057*fine-.46*seam);
    albedo=mix(albedo,crust*mix(vec3(1.),tone,.12),scan);
    finish=mix(.73,.38,seam);
  }
  if(uHabitat.y>.5){
    float marsh=scan*(1.-W[0])*smoothstep(.06,.42,.42*trField(uv*.44)-drift*.56-.24*fine);
    puddle=max(puddle,marsh);
    albedo=mix(albedo,vec3(.018,.042,.033),marsh);
    macro*=1.-.94*marsh;
    rough*=1.-.86*marsh;
  }
  if(uHabitat.z>.5){
    float ore=smoothstep(.29,.59,drift+.27*fine+.24*trField(uv*3.4));
    albedo=mix(albedo,vec3(.184,.067,.044)*tone,ore*.78*scan);
    finish*=1.-.32*ore;
  }
  if(uHabitat.w>.5){
    float spores=smoothstep(.31,.82,drift+.44*trField(uv*4.71));
    trEmission+=vec3(.003,.147,.106)*spores*scan*smoothstep(.59,.92,trField(uv*101.));
  }
  cvTurf=1.-scan*(1.-(wa*float(first==3)+(1.-wa)*float(second==3)));
  // Rock and scree are stone to everything drawn after: snow, turf, gloss.
  stone=max(stone,scan*(wa*float(first<2)*(first==0?1.:.7)+(1.-wa)*float(second<2)*(second==0?1.:.7)));
  if(uCoverInfo.w>.5){
    vec3 key[6]=vec3[6](vec3(1.,0.,0.),vec3(1.,.5,0.),vec3(.1,.25,1.),vec3(0.,1.,0.),vec3(0.,1.,1.),vec3(1.,0.,1.));
    vec3 id=key[wa>=.5?first:second];
    albedo=vec3(0.);trEmission=id*.4;
  }
}
`
// The one statement that replaces the baseline's scan block in trShadeSolid.
export const coverCall=`coverShade(uv,uRadius*1000./trCell,pixel,dist,n,rd,sunDir,h/H,grain.w,drift,rock,contact,water,ice,bank,albedo,macro,rough,finish,scan,puddle);castLight*=cvSun;`

// The six scans as one array texture: layer 2i is colour with height in
// alpha, layer 2i+1 is normal XY with roughness in blue. Images are decoded
// without premultiplication and uploaded layer by layer.
export function createCover(T,renderer,assets,quality=1,materials=null){
 const gl=renderer.getContext(),{size}=coverLevel(quality),depth=2*COVER_LAYERS.length
 const texture=new T.DataArrayTexture(null,size,size,depth)
 const levels=Math.floor(Math.log2(size))+1
 const handle=gl.createTexture()
 const bind=()=>{renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY,handle)}
 bind()
 gl.texStorage3D(gl.TEXTURE_2D_ARRAY,levels,gl.RGBA8,size,size,depth)
 const plain=()=>{
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);gl.pixelStorei(gl.UNPACK_ALIGNMENT,4)
 }
 plain()
 // Until a scan arrives its layer is flat mid-grey at mid-height.
 const flat=new Uint8Array(4*4*4).fill(128)
 for(let i=0;i<depth;i++)gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,levels-3>=0?levels-3:0,0,0,i,Math.min(4,size),Math.min(4,size),1,gl.RGBA,gl.UNSIGNED_BYTE,flat)
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.REPEAT)
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.REPEAT)
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_BASE_LEVEL,Math.max(0,levels-3))
 const aniso=renderer.extensions.get('EXT_texture_filter_anisotropic')
 if(aniso)gl.texParameterf(gl.TEXTURE_2D_ARRAY,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,renderer.capabilities.getMaxAnisotropy()))
 // Hand the finished object to three.js: version 0 means it never uploads.
 const slot=renderer.properties.get(texture)
 slot.__webglTexture=handle;slot.__webglInit=true
 async function layer(key,index){
  // a world's own map is a path of its own (<maps>.webp, <maps>_n.webp); Astra's are the host's by name
  const blob=await (await fetch(key.includes('/')?key+'.webp':assets[key])).blob()
  const image=await createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none',resizeWidth:size,resizeHeight:size,resizeQuality:'high'})
  bind()
  plain()
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,index,size,size,1,gl.RGBA,gl.UNSIGNED_BYTE,image)
  image.close()
 }
 const ready=(async()=>{
  for(let i=0;i<COVER_LAYERS.length;i++){
   const own=materials&&materials.layers[i]
   await layer(own?own.maps:'cover_'+COVER_LAYERS[i],2*i)
   await layer(own?own.maps+'_n':'cover_'+COVER_LAYERS[i]+'_n',2*i+1)
   // Yield between layers so the page keeps painting while scans decode.
   await new Promise(resolve=>setTimeout(resolve,0))
  }
  bind()
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_BASE_LEVEL,0)
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
  renderer.state.unbindTexture()
 })()
 return {texture,ready,size,megabytes:coverMemory(size),key:materials?materials.key:''}
}
export const coverOn=()=>elevated('cover')

// The CPU's reading of the same fields, for plants and rocks. `pixels` is
// the terrain noise tile (512 x 512 RGBA) that the shader samples.
export function coverSampler(pixels){
 const cubic=x=>x*x*(3-2*x),fract=x=>x-Math.floor(x),mix=(a,b,t)=>a+(b-a)*t
 const smooth=(a,b,x)=>cubic(Math.max(0,Math.min(1,(x-a)/(b-a))))
 const at=(x,y,c)=>pixels[((x&511)+(y&511)*512)*4+c]/255
 const read=(x,y,c)=>{
  const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j
  return mix(mix(at(i,j,c),at(i+1,j,c),a),mix(at(i,j+1,c),at(i+1,j+1,c),a),b)
 }
 // trN and trField of the shader.
 const noise=(x,y,z)=>{
  const iz=Math.floor(z),u=Math.floor(x)+iz*37+cubic(fract(x)),v=Math.floor(y)+iz*17+cubic(fract(y))
  return 2*mix(read(u,v,0),read(u,v,1),cubic(fract(z)))-1
 }
 const field=(x,y)=>{
  const i=Math.floor(x),j=Math.floor(y),a=cubic(x-i),b=cubic(y-j)
  return 2*mix(mix(at(i,j,0),at(i+1,j,0),a),mix(at(i,j+1,0),at(i+1,j+1,0),a),b)-1
 }
 // Long-term moisture and warmth at a direction n on world o, z = h/H.
 function climate(o,n,z){
  if(o.k!==1||o.map)return {moisture:.5,warmth:.5}
  const seed=fract(o.seed*(35/2048))*13,polar=Math.abs(n.y)
  const N=(f,d=0)=>noise(n.x*f+seed+d,n.y*f-seed+d,n.z*f+2*seed+d)
  const geology=N(27)*.53+N(83)*.26+N(201)*.17
  const kelvin=o.eq||o.temp||0,warm=kelvin>0?smooth(182,327,kelvin):.5
  const warmth=warm+.24-.89*polar*polar-.94*z+.094*geology+.18*N(6.1)
  const saltWind=N(5.6),lee=N(15.7,saltWind*.91)
  const moisture=.5+.47*saltWind+.22*geology+.08*lee-.17*Math.cos((polar-.46)*12)-.28*Math.max(0,warmth-.5)
  return {moisture,warmth}
 }
 const wood=(c,z)=>smooth(.19,.58,c.moisture)*smooth(.025,.247,c.warmth)*(1-smooth(.218,.495,z))*smooth(.003,.016,z)
 // The three ground-anchored noises that jitter the rule, at chart (u,v).
 const jitter=(u,v)=>[field(u/23+7,v/23+7),field(u/2.7+3,v/2.7+3),field(u*2.9,v*2.9)]
 return {climate,wood,jitter,noise,field}
}
