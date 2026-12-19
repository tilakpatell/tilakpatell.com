// Elevation 'clouds': the air and cloud march in its own target.
//
// The planet program draws the scene before the air into a half-float target
// with log2 of the ground distance in alpha. Then, each frame:
//  1. march: a target a quarter the size each way marches the air for one
//     pixel of every 4 x 4 block, a different one each frame for 16 frames;
//  2. resolve: at full size, that pixel takes its fresh march, the others
//     take last frame's result carried to where they are now, held inside
//     the range of the fresh marches around them, or failing that a
//     depth-aware blend of those; a pixel with neither (a sharp ground edge
//     just uncovered) marches the clear air itself;
//  3. final: scene x what the air lets through + what it scatters, then the
//     film curve, to wherever the frame was going, with the scene's depth.
// The history clip is clip_aabb from playdeadgames/temporal
// (Assets/Shaders/TemporalReprojection.shader, Copyright (c) 2015 Playdead,
// MIT; the ancestor OpenSpace's temporal_aa_fs.glsl names), its fast form:
// the past is pulled toward the centre of this frame's range until inside.
import {elevated} from './elevate.js'
import {airGLSL} from './air.js'
import {pre,vert,mainFrag} from './shader.js'
import {airVolumeGLSL,volumeSize,AIR_VOLUME} from './airvolume.js'

// The planet program's own declarations, so the air's text compiles alone.
const head=mainFrag.slice(pre.length,mainFrag.indexOf(airGLSL))
const two=pre.replace('out vec4 frag;','layout(location=0) out vec4 frag;\nlayout(location=1) out vec4 frag2;')
const shared=`
uniform sampler2D uCloudScene;
uniform vec2 uCloudFull,uCloudJitter;
vec3 rayAt(vec2 uv){return normalize(uView*vec3((uv*2.-1.-vec2(uShift,0.))*uScale,1.));}
// What the air adds along the ray to distance t, and what it lets through.
void marchAir(vec2 uv,float depth,out vec3 glow,out vec3 through){
 glow=vec3(0.);through=vec3(1.);
 if(depth>=39.||uAir<=0.)return;
 vec3 rd=rayAt(uv),ro=uEye;
 float tHit=depth>26.?1.e8:exp2(depth);
 glow=applyAir(vec3(0.),ro,rd,uLight,tHit);
 through=airThrough;
 // The thin glow outside the planet's edge.
 float b=-dot(rd,ro);
 vec3 tangent=ro+b*rd;
 float d=length(tangent);
 if(uKind!=7.&&b>0.&&tHit>1.e7){
  float k=exp(-max(0.,d-1.)/(uAir*1.09));
  glow+=k*.031*normalize(uRay)*${elevated('air')?`dot(airTableSun(max(1.,d),dot(normalize(tangent),uLight)),vec3(.3333))`:`smoothstep(-.18,.82,dot(normalize(tangent),uLight))`};
 }
}
`
const marchFrag=two+head+airGLSL+shared+`
void main(){
 ivec2 pixel=ivec2(floor(gl_FragCoord.xy)*4.+uCloudJitter);
 pixel=min(pixel,ivec2(uCloudFull)-1);
 float depth=texelFetch(uCloudScene,pixel,0).a;
 vec3 glow,through;
 marchAir((vec2(pixel)+.5)/uCloudFull,depth,glow,through);
 frag=vec4(glow,depth);
 frag2=vec4(through,1.);
}`
const resolveFrag=two+head+airGLSL+shared+`
uniform sampler2D uCloudLow,uCloudLowT,uCloudPast,uCloudPastT;
uniform mat3 uCloudView;
uniform vec3 uCloudEye;
uniform vec3 uCloudLens;
uniform float uCloudKeep;
const float OWN=.75;
vec3 clipRange(vec3 lo,vec3 hi,vec3 q){
 vec3 c=.5*(hi+lo),e=.5*(hi-lo)+1.e-7,v=q-c;
 vec3 a=abs(v/e);
 float m=max(a.x,max(a.y,a.z));
 return m>1.?c+v/m:q;
}
void main(){
 ivec2 pixel=ivec2(gl_FragCoord.xy);
 float depth=texelFetch(uCloudScene,pixel,0).a;
 if(depth>=39.||uAir<=0.){frag=vec4(0.,0.,0.,depth);frag2=vec4(1.);return;}
 // The four marches around this pixel, each standing at 4 i + jitter.
 vec2 at=(gl_FragCoord.xy-.5-uCloudJitter)*.25;
 ivec2 corner=ivec2(floor(at)),last=textureSize(uCloudLow,0)-1;
 vec2 f=at-floor(at);
 vec3 glow=vec3(0.),through=vec3(0.),low=vec3(1.e9),high=vec3(0.),lowT=vec3(1.),highT=vec3(0.);
 float weight=0.;
 bool ranged=false;
 for(int j=0;j<2;++j)for(int i=0;i<2;++i){
  ivec2 cell=clamp(corner+ivec2(i,j),ivec2(0),last);
  vec4 g=texelFetch(uCloudLow,cell,0);
  vec3 t=texelFetch(uCloudLowT,cell,0).rgb;
  // Alike in depth: within about 9% of the distance, or both sky.
  float like=exp(-abs(g.a-depth)*8.);
  float w=(i==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y)*like+1.e-5*like;
  glow+=w*g.rgb;through+=w*t;weight+=w;
  if(like>.3){ranged=true;low=min(low,g.rgb);high=max(high,g.rgb);lowT=min(lowT,t);highT=max(highT,t);}
 }
 bool matched=weight>1.e-4;
 if(matched){glow/=weight;through/=weight;}
 // Last frame's result at the place this point was seen from then.
 vec3 rd=rayAt(st);
 vec3 from=depth>26.?rd:uEye+rd*exp2(depth)-uCloudEye;
 vec3 q=from*uCloudView;
 vec2 was=(q.xy/max(q.z,1.e-9)/uCloudLens.xy+vec2(uCloudLens.z,0.)+1.)*.5;
 bool kept=false;
 if(uCloudKeep>0.&&q.z>0.&&all(greaterThan(was,vec2(0.)))&&all(lessThan(was,vec2(1.)))){
  vec4 past=texture(uCloudPast,was);
  if(abs(past.a-depth)<.3||(past.a>26.&&depth>26.)){
   vec3 pastT=texture(uCloudPastT,was).rgb;
   if(ranged){
    // Hold the past inside the range of this frame's marches, a little wide
    // so a still view is not pulled about by their noise.
    vec3 room=.25*(high-low)+.02*high,roomT=.25*(highT-lowT)+.01;
    past.rgb=clipRange(low-room,high+room,past.rgb);pastT=clipRange(lowT-roomT,highT+roomT,pastT);
    glow=mix(glow,past.rgb,uCloudKeep);through=mix(through,pastT,uCloudKeep);
   }else{
    // No march alike in depth: the past, carried, is the better guess.
    glow=matched?mix(glow,past.rgb,uCloudKeep):past.rgb;through=matched?mix(through,pastT,uCloudKeep):pastT;
   }
   kept=true;
  }
 }
 // The pixel marched this frame is exact along its own ray, but one march
 // is one jittered sample of the cloud: it takes a quarter of the pixel
 // (it took half, and a thin cloud showed each frame's marches as dots).
 ivec2 mine=pixel-ivec2(uCloudJitter);
 if((mine.x&3)==0&&(mine.y&3)==0&&all(lessThanEqual(mine/4,last))){
  vec4 g=texelFetch(uCloudLow,mine/4,0);
  vec3 t=texelFetch(uCloudLowT,mine/4,0).rgb;
  if(kept){glow=mix(g.rgb,glow,OWN*uCloudKeep);through=mix(t,through,OWN*uCloudKeep);}
  else{glow=g.rgb;through=t;}
 }else if(!ranged&&!kept){
  // A ground edge no march stands on and no past covers: the clear air.
  airClear=true;
  marchAir(st,depth,glow,through);
 }
 frag=vec4(glow,depth);
 frag2=vec4(through,1.);
}`
// The aerial-perspective volume (airvolume.js): each texel the march from the
// eye to its cell's distance along its cell's ray, steady (no jitter), for the
// things a host draws after the film.
const volumeFrag=two+head+airGLSL+shared+airVolumeGLSL+`
void main(){
 vec2 uv;float metres;
 airCell(ivec2(gl_FragCoord.xy),uv,metres,airSteadyShare);
 vec3 glow,through;
 airSteady=true;
 marchAir(uv,log2(metres/(uRadius*1000.)),glow,through);
 frag=vec4(glow,1.);
 frag2=vec4(through,1.);
}`
const finalFrag=`precision highp float;
in vec2 st;
out vec4 frag;
uniform sampler2D uCloudScene,uCloudDepth,uCloudNow,uCloudNowT;
uniform mat3 uView;
uniform vec2 uScale;
uniform vec3 uEye;
uniform float uShift,uExposure,uFlash;
uniform vec4 uBolt;
// The planet program's film curve, applied channel by channel, desaturates a
// bright colour toward white at its shoulder: a gold cloud at low sun came out
// cream. Here most of it follows the brightest channel instead (the others keep
// their ratio to it), as film and a camera's tone curve keep a highlight's hue;
// a little of the channel-wise curve stays, so the sun still burns to white.
vec3 aces(vec3 a){return a*(2.51*a+.03)/(a*(2.43*a+.59)+.14);}
vec3 film(vec3 a){
 a=max(vec3(0.),a*uExposure);
 float m=max(a.r,max(a.g,a.b));
 vec3 kept=m>1.e-6?a*(aces(vec3(m)).r/m):vec3(0.);
 return pow(clamp(mix(aces(a),kept,.6),0.,1.),vec3(.46));
}
void main(){
 ivec2 pixel=ivec2(gl_FragCoord.xy);
 vec3 col=texelFetch(uCloudScene,pixel,0).rgb*texelFetch(uCloudNowT,pixel,0).rgb+texelFetch(uCloudNow,pixel,0).rgb;
 if(uFlash>0.){
  vec3 rd=normalize(uView*vec3((st*2.-1.-vec2(uShift,0.))*uScale,1.));
  float flashReach=smoothstep(-.24,.56,dot(rd,normalize(uEye)));
  // Where a stroke stands in the march (bolt.js) its cloud is lit there;
  // the frame keeps a quarter of the wash, for the ground's flash light.
  col+=uFlash*(vec3(.095,.14,.245)*flashReach+col*vec3(.48,.63,.95)*(uBolt.w>0.?.25:1.));
 }
 float vignette=smoothstep(.28,1.4,length(st*2.-1.));
 // A sky's slow gradient crosses fewer than 256 levels in places (dusk, a
 // thin air): half a level of noise either way before the eight bits take it.
 float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 frag=vec4(film(col)*mix(1.,.83,vignette)+grain/255.,1.);
 gl_FragDepth=texelFetch(uCloudDepth,pixel,0).r;
}`
export const cloudFrags={get march(){return marchFrag},get resolve(){return resolveFrag},get final(){return finalFrag},get volume(){return volumeFrag}}
// The 4 x 4 order: each step lands far from the last few. It is the ordered
// dither's: the pixel at (x, y) of a block is marched on frame k of sixteen,
// k its threshold in the 4 x 4 Bayer matrix.
export const ORDER=[0,10,2,8,5,15,7,13,1,11,3,9,4,14,6,12]
// The share of a step added to every marched pixel's jitter on a frame. A
// pixel is marched once in sixteen frames, always on the same one of the
// sixteen, so what a pixel's jitter is turns on what this gives that frame:
//  - across a block, in one round of sixteen, the sixteen pixels take the
//    sixteen sixteenths (SHARE, by frame), laid out so that no row, column,
//    diagonal or 2 x 2 square of pixels, round the block's edges too, holds
//    together (found by search; the ordered dither's own layout pairs its
//    columns);
//  - from one round to the next every pixel moves on by the golden ratio, so
//    a pixel's own samples cover the step evenly in a few visits.
// Until 2026-12-16 this was frame x 0.618: a pixel's jitter then moved 0.11
// of a step a visit (16 x 0.618 = 9.89), and the rows of a block held
// together, rows 0 and 3 half a step from rows 1 and 2, for seconds. A thin
// cloud seen along the horizon, where one step is longer than the cloud is
// deep, drew as stripes four pixels apart.
const GOLDEN=.6180339887498949
const SHARE=[11,3,5,13,7,15,1,9,0,8,6,14,2,10,12,4]
export const airJitter=frame=>(SHARE[frame&15]/16+(frame>>4)*GOLDEN)%1

// air: true fills the aerial-perspective volume each frame (a host reads it: `air`).
export function createCloudPass(T,u,quad,cam,{air=false}={}){
 const U=value=>({value})
 const half={type:T.HalfFloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false}
 const sceneRT=new T.WebGLRenderTarget(1,1,{...half,depthBuffer:true,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
 const lowRT=new T.WebGLRenderTarget(1,1,{...half,count:2,depthBuffer:false})
 const smooth={...half,minFilter:T.LinearFilter,magFilter:T.LinearFilter,count:2,depthBuffer:false}
 let past=new T.WebGLRenderTarget(1,1,smooth),now=new T.WebGLRenderTarget(1,1,smooth)
 const own={uCloudScene:U(sceneRT.texture),uCloudDepth:U(sceneRT.depthTexture),uCloudFull:U(new T.Vector2()),uCloudJitter:U(new T.Vector2()),
  uCloudLow:U(lowRT.textures[0]),uCloudLowT:U(lowRT.textures[1]),uCloudPast:U(null),uCloudPastT:U(null),uCloudNow:U(null),uCloudNowT:U(null),
  uView:U(new T.Matrix3()),uCloudView:U(new T.Matrix3()),uCloudEye:U(new T.Vector3()),uCloudLens:U(new T.Vector3()),uCloudKeep:U(0)}
 const volumeRT=air?new T.WebGLRenderTarget(...volumeSize(),{...smooth,depthBuffer:false}):null
 function pass(fragmentShader,depth){
  const scene=new T.Scene(),uniforms={...u,...own}
  const mesh=new T.Mesh(quad,new T.RawShaderMaterial({glslVersion:T.GLSL3,uniforms,vertexShader:vert,fragmentShader,depthTest:depth,depthWrite:depth,depthFunc:T.AlwaysDepth}))
  mesh.frustumCulled=false;scene.add(mesh)
  return {scene,uniforms}
 }
 const march=pass(marchFrag,false),resolve=pass(resolveFrag,false),final=pass(finalFrag,true),volume=air?pass(volumeFrag,false):null
 const lastView=new T.Matrix3(),lastEye=new T.Vector3(),lastLens=new T.Vector3()
 let frame=0,world=null,width=0,height=0
 // Draw `scene` (the planet program) and the air over it into the target the
 // frame was headed for. view: the planet-frame view matrix of this frame.
 function render(gl,v,scene,view){
  const target=gl.getRenderTarget(),w=gl.domElement.width,h=gl.domElement.height
  const fresh=w!==width||h!==height||world!==v.obj
  if(w!==width||h!==height){
   width=w;height=h
   sceneRT.setSize(w,h);lowRT.setSize(Math.ceil(w/4),Math.ceil(h/4));past.setSize(w,h);now.setSize(w,h)
   own.uCloudDepth.value=sceneRT.depthTexture
  }
  world=v.obj
  gl.setRenderTarget(sceneRT);gl.clear();gl.render(scene,cam)
  const step=ORDER[frame&15]
  own.uCloudFull.value.set(w,h);own.uCloudJitter.value.set(step&3,step>>2)
  u.uAirFrame.value=airJitter(frame&16383)
  own.uView.value.copy(view)
  gl.setRenderTarget(lowRT);gl.render(march.scene,cam)
  own.uCloudPast.value=past.textures[0];own.uCloudPastT.value=past.textures[1]
  own.uCloudView.value.copy(lastView);own.uCloudEye.value.copy(lastEye);own.uCloudLens.value.copy(lastLens)
  // A new world or size starts again from the blend of the marches.
  own.uCloudKeep.value=fresh?0:.97
  gl.setRenderTarget(now);gl.render(resolve.scene,cam)
  if(volume){gl.setRenderTarget(volumeRT);gl.render(volume.scene,cam)}
  own.uCloudNow.value=now.textures[0];own.uCloudNowT.value=now.textures[1]
  gl.setRenderTarget(target);gl.render(final.scene,cam)
  lastView.copy(view);lastEye.copy(v.eye);lastLens.set(v.scale.x,v.scale.y,v.shift)
  const swap=past;past=now;now=swap
  frame++
 }
 function compile(gl){return Promise.all([march,resolve,final,volume].filter(Boolean).map(p=>gl.compileAsync(p.scene,cam)))}
 // The volume for a host's materials (airvolume.js's airReadGLSL): the glow
 // in Astra's light before its film, and what comes through; its layout (the
 // grid, the first slice in metres and the log of the last over it); Astra's
 // exposure, to scale the glow to the host's own.
 const G=AIR_VOLUME
 const volumeOut=volumeRT?{glow:volumeRT.textures[0],through:volumeRT.textures[1],grid:[G.cols,G.rows,G.slices,G.across],range:[G.near,Math.log(G.far/G.near)],get exposure(){return u.uExposure.value}}:null
 // (depth: the planet program's depth, the ground alone, for a host's own pass: render.js's v.groundDepth)
 return {render,compile,depth:()=>sceneRT.depthTexture,get air(){return volumeOut}}
}
