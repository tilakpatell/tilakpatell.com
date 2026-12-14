import * as T from 'three'
import {galactic, milky, PC, LY, hash, clamp} from './catalog.js'

// Positions for the disk and its dust are in galaxy radii. Neighbouring
// stars instead use 40 parsec cells, keeping sub-cell baselines intact
// even where adding a kilometre to a galaxy position would round away.
const V=T.Vector3,Q=T.Vector4,cache=new WeakMap()
export function galaxyProfile(g){
 if(cache.has(g))return cache.get(g)
 const type=String(g.hub||'Sbc')
 let state=2166136261
 for(const c of g.seed+'/'+type)state=Math.imul(16777619,state^c.charCodeAt(0))
 const next=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
 const a=next(),b=next(),phase=2*Math.PI*next()
 const t=type.trim().replace(/^\([^(]+?\)/,'').replace(/\([^)]*\)/g,'')
 const elliptical=/^E|ellipt/i.test(t),lenticular=/^S[AB]*0|lenticular/i.test(t)
 const barred=/^SA?B/.test(t)||/barred/i.test(t),irregular=/^I|^Sm|^SBm|irr/i.test(t)
 const pitch=((/^S[AB]*a/.test(t)?2.84:/^S[AB]*[cd]/.test(t)?1.7:irregular?.42:2.07)+.73*next())*(next()>.5?1:-1)
 const arms=next()>.77&&!barred?3:2
 const flatten=elliptical?1/(1-.1*Number(t.match(/^E([0-7])/i)?.[1]||2)):lenticular?3.9:0
 const p={disk:new Q(phase,pitch,arms,flatten),offset:new Q(a*91,b*67,hash(g.id),+irregular),
  rotation:g.id==='mw'?galactic.clone().transpose():new T.Matrix3()}
 cache.set(g,p)
 return p
}
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
export function skyField(v){
 const o=v.obj
 const g=o.hostGalaxy||o.galaxy||milky
 const profile=galaxyProfile(g)
 const origin=v.cameraSystem&&!o.nebula?(o.star||o).pos.clone().sub(g.pos).add(v.cameraSystem):v.pos.clone().sub(g.pos)
 const p=origin.clone().multiplyScalar(1/g.r).applyMatrix3(profile.rotation)
 const pc=origin.multiplyScalar(1/PC)
 // Use the photographic survey from the Solar neighbourhood. The
 // extinction lanes cease to represent a real view as we leave it.
 const dist=v.pos.length()/LY
 const modeled=g.id==='mw'?smooth(16,840,dist):1
 const farSky=!!o.qso&&!o.hostGalaxy
 const r=p.length(),outside=smooth(.84,1.5,r)
 const glow=(o.gal&&!o.nebula)||farSky?0:1-outside
 const cells=new V(),local=new V()
 for(const k of ['x','y','z']){
  const n=Math.floor(pc[k]/40)
  cells[k]=n;local[k]=pc[k]-n*40
 }
 const diskRadius=Math.hypot(p.x,p.y)
 const thickness=profile.disk.w>0?.48:.071
 const home=(o.star||o).cell
 let hidden=0
 if(home){
  const [x,y,z,i]=home,dx=x-cells.x+2,dy=y-cells.y+2,dz=z-cells.z+2
  if([dx,dy,dz].every(n=>n>=0&&n<5))hidden=1+i+384*(dx+dy*5+dz*25)
 }
 const population=clamp(.42+1.58*Math.exp(-1.67*diskRadius-Math.abs(p.z)/thickness),.4,2)
 return {uSpace:profile.rotation,uDiscEye:new Q(p.x,p.y,p.z,modeled),uSpiral:profile.disk,uCloudKey:profile.offset,
  uSector:cells,uPc:local,uResidents:new Q(modeled*glow,population,profile.offset.z,hidden),
  uFade:farSky?.24:o.gal&&!o.nebula?0:Math.max(1-modeled,glow),surveyGain:(1-smooth(165,1160,dist))*(g.id==='mw'?1:0)}
}

export function starNeighbours(sky,u){
 const geom=new T.BufferGeometry()
 geom.setAttribute('position',new T.BufferAttribute(new Float32Array(125*384*3),3))
 const material=new T.RawShaderMaterial({uniforms:u,glslVersion:T.GLSL3,transparent:true,
   depthWrite:false,depthTest:false,blending:T.AdditiveBlending,
   vertexShader:`
   precision highp float;
   precision highp int;
   uniform vec3 uSector,uPc;
   uniform vec4 uResidents;
   uniform mat3 uInv;
   uniform vec2 uScale;
   uniform float uShift,uPixel,uPower;
   out vec3 colour;
   out float bloom;
   uvec4 hash4(uvec4 x){
     x=(x^(x>>16u))*0x7feb352du;
     x=(x^(x>>15u))*0x846ca68bu;
     return x^(x>>16u);
   }
   void main(){
     int index=gl_VertexID/384;
     ivec3 di=ivec3(index%5,(index/5)%5,index/25)-2;
     uvec3 cell=uvec3(ivec3(uSector)+di);
     uint seed=(cell.x*873856193u)^(cell.y*19349663u)^(cell.z*83492791u)^(uint(uResidents.z)*97471127u)^uint(gl_VertexID%384);
     vec4 base=vec4(hash4(seed+uvec4(71,523,1261,2803)))*(1./4294967295.);
     vec4 optics=vec4(hash4(seed+uvec4(3329,4112,7049,8629)))*(1./4294967295.);
     vec3 rel=(vec3(di)+base.xyz)*40.-uPc;
     float d=max(.0001,length(rel));
     vec3 dir=uInv*rel/d;
     gl_Position=vec4(dir.xy/uScale+vec2(uShift*dir.z,0.),0.,dir.z);
     float t=base.w;
     float absolute=1.6+6.7*pow(t,.83);
     if(t<.063)absolute=-2.8+4.4*sqrt(t/.063);
     float apparent=absolute+5.*log2(max(.0001,d*.1))*.30103;
     float flux=exp2(clamp((5.1-apparent)*.904,-11.,7.));
     float life=1.-smoothstep(59.,79.,d);
     float energy=min(2.25,flux)*life*uPower*.55*uResidents.x*uResidents.y;
     float heat=t<.036&&optics.x<.53?.12:clamp(.81-t*.7+.34*(optics.y-.5),0.,1.);
     vec3 rgb=mix(vec3(1.,.61,.34),vec3(1.,.96,.88),smoothstep(.01,.55,heat));
     rgb=mix(rgb,vec3(.58,.76,1.),smoothstep(.55,.97,heat));
     colour=rgb*energy;
     bloom=clamp(flux*.2,0.,1.);
     gl_PointSize=max(1.4,uPixel*(4.15+min(15.,2.98*pow(flux,.414))));
     if(dir.z<=0.||energy<.018||gl_VertexID+1==int(uResidents.w)){gl_Position=vec4(3.,3.,3.,1.);gl_PointSize=1.;}
   }`,
   fragmentShader:`
   precision highp float;
   in vec3 colour;
   in float bloom;
   out vec4 frag;
   void main(){
     vec2 q=(gl_PointCoord-.5)*2.;
     float r=dot(q,q);
     float light=exp(-r*(13.+26.*bloom))+(.086+.082*bloom)*exp(-r*5.8);
     frag=vec4(colour*light,1.);
   }`})
 const mesh=new T.Points(geom,material)
 mesh.frustumCulled=false
 sky.add(mesh)
 return mesh
}
