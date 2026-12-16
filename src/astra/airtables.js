// The air's two small tables, built per planet on the CPU: no page, no GPU,
// no three.js. A host (the viewer, a test, the site's authored worlds) makes
// a model with airModel(), builds with buildAirTables() and either reads the
// result in JavaScript or packs it for one RGBA16F texture with
// packAirTables() and reads it in a shader with airTableGLSL.
//
//  T(r, mu)     256 x 64  transmittance from radius r along zenith cosine mu
//                         to the top of the air.
//  Psi(r, mus)   32 x 32  light scattered twice or more, per unit of
//                         scattering, for a sun at zenith cosine mus.
//  E(mus)        64       sky light on level ground, divided by pi.
//
// Psi follows Sebastien Hillaire, "A Scalable and Production Ready Sky and
// Atmosphere Rendering Technique" (EGSR 2020), section 5.5, equations 5 to
// 10: the second order is integrated over the sphere with an isotropic phase
// and the planet's shadow, then multiplied by 1/(1-f) for the orders above
// it. Written from the paper.
//
// The table mapping for T, the layered absorber and the sun-disc terminator
// are adapted from Eric Bruneton's Precomputed Atmospheric Scattering
// (functions.glsl: GetTransmittanceTextureUvFromRMu, GetLayerDensity,
// GetTransmittanceToSun):
//   Copyright (c) 2017 Eric Bruneton. All rights reserved.
//   Redistribution and use in source and binary forms, with or without
//   modification, are permitted provided that the following conditions are
//   met: 1. Redistributions of source code must retain the above copyright
//   notice, this list of conditions and the following disclaimer.
//   2. Redistributions in binary form must reproduce the above copyright
//   notice, this list of conditions and the following disclaimer in the
//   documentation and/or other materials provided with the distribution.
//   3. Neither the name of the copyright holders nor the names of its
//   contributors may be used to endorse or promote products derived from
//   this software without specific prior written permission.
//   THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS
//   IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO,
//   THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
//   PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR
//   CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
//   EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
//   PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
//   PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF
//   LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
//   NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
//   SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
//
// Units are Astra's: the planet's radius is 1, heights are counted in gas
// scale heights, optical depths are per scale height, and light is relative
// to a white level surface under the sun at the zenith with no air (the
// sun's irradiance is pi).
import {aerosolColumn,aerosolSpectrum} from './aerosol.js'
const {sqrt,exp,min,max,abs,floor,PI}=Math
export const AIR_T_W=256,AIR_T_H=64,AIR_MS=32,AIR_E=64
// Atlas rows: T on rows 0-63, Psi on rows 64-95 (columns 0-31), E on rows
// 64-65 (columns 40-103). A host may append rows of its own below.
export const AIR_ROWS=96
export const AIR_PSI_SCALE=1024
export const AIR_AEROSOL=6.25
// A grade over all scattered light where the air is blue: with it the noon
// sky stays within 5% of Astra's baseline, whose blue is the owner's look.
export const AIR_GRADE=[.82,1,1.22]
const clamp01=x=>min(1,max(0,x))
const smooth=(a,b,x)=>{const t=clamp01((x-a)/(b-a));return t*t*(3-2*t)}

// The air of one world. ray: molecular scattering per scale height (Astra's
// uRay). mie: aerosol optical depth of the column, in green light; mieTint:
// a channel's share of it (aerosol.js's spectrum). absorb: a pigment that
// only absorbs, mixed like the gas. ozone: the column of an absorber layer
// shaped as a tent, centred `ozoneAt` scale heights up, `ozoneWidth` wide on
// each side.
// The ground the many-times-scattered light bounces off: the world's surface
// without its clouds. A planet's mean with its clouds (0.3) is far brighter
// than what lies under clear air: open water returns about 0.06, land about
// 0.18, ice about 0.6. Path-traced (tests/air-reference.mjs, Pelara's air,
// from 60 km looking 26 degrees below level, the sun at 0.9) the air's own
// light is 0.061, 0.117, 0.223 over a ground of 0.3 and 0.036, 0.076, 0.161
// over one of 0.1: a third of the veil over land seen from above is the
// ground's light, and a table that takes 0.3 lays a cloud deck's brightness
// under every clear sky.
export function surfaceAlbedo(o){
  if(o.albedo!=null)return o.albedo
  if(o.k!==1||o.ocean==null)return .3
  const sea=clamp01(o.ocean),ice=clamp01(o.ice||0)
  return (1-ice)*(.06*sea+.18*(1-sea))+.6*ice
}
export function airModel(o,isEarth=false){
  const air=o.air||0,ray=o.ray||[0,0,0]
  const H=isEarth?8/o.r:max(air*.10,1e-6)
  const haze=o.world?.haze??(o.map==='mars'?.51:.15)
  // the measured column (aerosol.js): 0.12 on an Earth-like world
  const mie=aerosolColumn(haze,ray[1])
  const ozone=o.ozone||(isEarth?[.00975,.0282,.0013]:[0,0,0])
  const star=o.star||o.primary?.star
  return {H,top:1+air,ray:[...ray],mie,mieTint:[...aerosolSpectrum],absorb:[...(o.absorb||[0,0,0])],ozone:[...ozone],ozoneAt:3.125,ozoneWidth:1.875,
    albedo:isEarth?o.albedo??.3:surfaceAlbedo(o),sunSize:max(.004,o.sunSize||0)}
}
export function airModelKey(m){return [m.H,m.top,m.ray,m.mie,m.mieTint,m.absorb,m.ozone,m.albedo,Math.round(m.sunSize*200)].join()}

// Mappings between table coordinates in [0,1] and their quantities.
function psiX(mus){const s=mus+.1;return s>=0?.5+.5*sqrt(min(1,s/1.1)):.5-.5*sqrt(min(1,-s/.5))}
function psiMus(x){const a=2*x-1;return a>=0?a*a*1.1-.1:-a*a*.5-.1}

export function buildAirTables(model,{samples=96,directions=8,steps=20}={}){
  const {H,top,ray,mie,absorb,ozone,ozoneAt,ozoneWidth,albedo,sunSize}=model,tint=model.mieTint||[1,1,1]
  const span=sqrt(top*top-1)
  // Scattering and extinction per radius of path at height h (scale heights).
  const coeff=(h,out)=>{
    const g=exp(-h),a=mie*AIR_AEROSOL*exp(-AIR_AEROSOL*h),t=max(0,1-abs(h-ozoneAt)/ozoneWidth)/ozoneWidth
    for(let k=0;k<3;k++){
      const s=(ray[k]*g+a*tint[k])/H
      out[k]=s;out[k+3]=s+(absorb[k]*g+ozone[k]*t)/H
    }
    return out
  }
  const T=new Float32Array(AIR_T_W*AIR_T_H*3),c=new Float64Array(6)
  for(let j=0;j<AIR_T_H;j++){
    const rho=span*j/(AIR_T_H-1),r=sqrt(rho*rho+1)
    const dMin=top-r,dMax=rho+span
    for(let i=0;i<AIR_T_W;i++){
      const d=dMin+(dMax-dMin)*i/(AIR_T_W-1)
      // The ray leaves radius r with zenith cosine mu and travels d to the top.
      const mu=d===0?1:max(-1,min(1,(span*span-rho*rho-d*d)/(2*r*d)))
      let x=0,y=0,z=0
      // Simpson's rule along the ray.
      for(let s=0;s<=samples;s++){
        const t=d*s/samples,q=sqrt(max(1,t*t+2*r*mu*t+r*r))
        coeff((q-1)/H,c)
        const w=s===0||s===samples?1:s&1?4:2
        x+=w*c[3];y+=w*c[4];z+=w*c[5]
      }
      const f=d/(3*samples),at=3*(j*AIR_T_W+i)
      T[at]=exp(-x*f);T[at+1]=exp(-y*f);T[at+2]=exp(-z*f)
    }
  }
  function transmittance(r,mu,out=[0,0,0]){
    r=min(top,max(1,r))
    const rho=sqrt(max(0,r*r-1)),disc=r*r*(mu*mu-1)+top*top
    const d=max(0,-r*mu+sqrt(max(0,disc))),dMin=top-r,dMax=rho+span
    const x=clamp01((d-dMin)/max(1e-12,dMax-dMin))*(AIR_T_W-1),y=clamp01(rho/span)*(AIR_T_H-1)
    const i=min(AIR_T_W-2,floor(x)),j=min(AIR_T_H-2,floor(y)),u=x-i,v=y-j
    const a=3*(j*AIR_T_W+i),b=a+3*AIR_T_W
    for(let k=0;k<3;k++)out[k]=(1-v)*((1-u)*T[a+k]+u*T[a+3+k])+v*((1-u)*T[b+k]+u*T[b+3+k])
    return out
  }
  // The sun as seen from radius r: the column to the top, and the share of
  // the disc above the planet's edge.
  function sunLight(r,mus,out=[0,0,0]){
    r=max(1,r)
    const sinH=1/r,cosH=-sqrt(max(0,1-sinH*sinH))
    const seen=smooth(-sinH*sunSize,sinH*sunSize,mus-cosH)
    if(seen<=0){out[0]=out[1]=out[2]=0;return out}
    if(r>=top){
      // Above the air: the grazing ray enters and leaves it.
      const p=r*sqrt(max(0,1-mus*mus))
      if(mus>=0||p>=top){out[0]=out[1]=out[2]=seen;return out}
      // The table's row for the top holds the whole chord through the air.
      transmittance(top,-sqrt(max(0,1-p*p/(top*top))),out)
      for(let k=0;k<3;k++)out[k]*=seen
      return out
    }
    transmittance(r,max(mus,cosH),out)
    for(let k=0;k<3;k++)out[k]*=seen
    return out
  }
  const dirs=[]
  for(let i=0;i<directions;i++)for(let j=0;j<directions;j++){
    const ct=1-2*(i+.5)/directions,st=sqrt(1-ct*ct),ph=2*PI*(j+.5)/directions
    dirs.push([st*Math.cos(ph),ct,st*Math.sin(ph)])
  }
  const psi=new Float32Array(AIR_MS*AIR_MS*3),sun=[0,0,0]
  for(let j=0;j<AIR_MS;j++){
    const rho=span*(j+.02)/(AIR_MS-.96),r=min(top-1e-7,sqrt(rho*rho+1))
    for(let i=0;i<AIR_MS;i++){
      const ms=psiMus(i/(AIR_MS-1)),sx=sqrt(max(0,1-ms*ms))
      const L=[0,0,0],f=[0,0,0]
      for(const d of dirs){
        // From (0, r, 0) along d: to the ground if it is met, else to the top.
        const b=r*d[1],under=b*b-r*r+1,ground=b<0&&under>0
        const far=ground?-b-sqrt(under):-b+sqrt(max(0,b*b-r*r+top*top))
        let tr=1,tg=1,tb=1
        for(let s=0;s<steps;s++){
          // Quadratic spacing: the dense air is near the ground in both cases.
          const a0=ground?1-(1-s/steps)**2:(s/steps)**2,a1=ground?1-(1-(s+1)/steps)**2:((s+1)/steps)**2
          const t=far*(a0+a1)/2,dt=far*(a1-a0)
          const qx=d[0]*t,qy=r+d[1]*t,qz=d[2]*t,q=sqrt(qx*qx+qy*qy+qz*qz)
          coeff(max(0,(q-1)/H),c)
          sunLight(q,(qx*sx+qy*ms)/q,sun)
          const ar=exp(-c[3]*dt),ag=exp(-c[4]*dt),ab=exp(-c[5]*dt)
          const wr=tr*(1-ar)/max(c[3],1e-12)*c[0],wg=tg*(1-ag)/max(c[4],1e-12)*c[1],wb=tb*(1-ab)/max(c[5],1e-12)*c[2]
          L[0]+=wr*sun[0]/(4*PI);L[1]+=wg*sun[1]/(4*PI);L[2]+=wb*sun[2]/(4*PI)
          f[0]+=wr;f[1]+=wg;f[2]+=wb
          tr*=ar;tg*=ag;tb*=ab
        }
        if(ground){
          const qx=d[0]*far,qy=r+d[1]*far,nl=max(0,qx*sx+qy*ms)
          sunLight(1,qx*sx+qy*ms,sun)
          L[0]+=tr*albedo/PI*nl*sun[0];L[1]+=tg*albedo/PI*nl*sun[1];L[2]+=tb*albedo/PI*nl*sun[2]
        }
      }
      const at=3*(j*AIR_MS+i),n=dirs.length
      // In Astra's units the sun's irradiance is pi.
      for(let k=0;k<3;k++)psi[at+k]=PI*(L[k]/n)/max(1e-6,1-f[k]/n)
    }
  }
  function psiAt(r,mus,out=[0,0,0]){
    const rho=sqrt(max(0,min(top,r)**2-1))
    const x=clamp01(psiX(mus))*(AIR_MS-1),y=clamp01((rho/span*(AIR_MS-.96)-.02)/(AIR_MS-1))*(AIR_MS-1)
    const i=min(AIR_MS-2,floor(x)),j=min(AIR_MS-2,floor(y)),u=x-i,v=y-j
    const a=3*(j*AIR_MS+i),b=a+3*AIR_MS
    for(let k=0;k<3;k++)out[k]=(1-v)*((1-u)*psi[a+k]+u*psi[a+3+k])+v*((1-u)*psi[b+k]+u*psi[b+3+k])
    return out
  }
  const hg=(cs,g)=>{const d=1+g*g-2*g*cs;return .25*(1-g*g)/(d*sqrt(d))}
  // Clear-air radiance from p along d for a sun in the x-y plane at zenith
  // cosine mus over p: the picture's own source term, for the tables' use
  // and as the reference the shader is checked against.
  function radiance(p,d,sunDir,{steps:n=48,far=Infinity,mieNow=mie}={}){
    const r0=sqrt(p[0]*p[0]+p[1]*p[1]+p[2]*p[2]),b=p[0]*d[0]+p[1]*d[1]+p[2]*d[2]
    const dTop=b*b-r0*r0+top*top
    if(dTop<=0)return {L:[0,0,0],T:[1,1,1]}
    const under=b*b-r0*r0+1,ground=b<0&&under>0
    const t0=max(0,-b-sqrt(dTop)),t1=min(far,ground?-b-sqrt(under):-b+sqrt(dTop))
    const cs=d[0]*sunDir[0]+d[1]*sunDir[1]+d[2]*sunDir[2]
    const pR=.1875*(1+cs*cs),pM=1.02*hg(cs,.84)
    const L=[0,0,0],tr=[1,1,1],ps=[0,0,0],extra=mieNow-mie
    if(t1<=t0)return {L,T:tr,ground}
    for(let s=0;s<n;s++){
      const t=t0+(t1-t0)*(s+.5)/n,dt=(t1-t0)/n
      const qx=p[0]+d[0]*t,qy=p[1]+d[1]*t,qz=p[2]+d[2]*t,q=sqrt(qx*qx+qy*qy+qz*qz),h=max(0,(q-1)/H)
      const mus=(qx*sunDir[0]+qy*sunDir[1]+qz*sunDir[2])/q
      coeff(h,c);sunLight(q,mus,sun);psiAt(q,mus,ps)
      const g=exp(-h),a=mie*AIR_AEROSOL*exp(-AIR_AEROSOL*h),more=extra*AIR_AEROSOL*exp(-AIR_AEROSOL*h)/H
      for(let k=0;k<3;k++){
        const e=c[k+3]+more,att=exp(-e*dt)
        const src=sun[k]*(pR*ray[k]*g+pM*(a*tint[k]+more*H))/H+ps[k]*(ray[k]*g+a*tint[k]+more*H)/H
        L[k]+=tr[k]*(1-att)*src/max(e,1e-12);tr[k]*=att
      }
    }
    return {L,T:tr,ground,t:t1}
  }
  // Sky light on level ground, divided by pi, over the sun's zenith cosine.
  const E=new Float32Array(AIR_E*3)
  for(let i=0;i<AIR_E;i++){
    const ms=psiMus(i/(AIR_E-1)),sx=sqrt(max(0,1-ms*ms)),acc=[0,0,0],nz=6,na=12
    for(let a=0;a<nz;a++)for(let b=0;b<na;b++){
      const ct=(a+.5)/nz,st=sqrt(1-ct*ct),ph=2*PI*(b+.5)/na
      const R=radiance([0,1+1e-7,0],[st*Math.cos(ph),ct,st*Math.sin(ph)],[sx,ms,0],{steps:24})
      for(let k=0;k<3;k++)acc[k]+=R.L[k]*ct*2/(nz*na)
    }
    E[3*i]=acc[0];E[3*i+1]=acc[1];E[3*i+2]=acc[2]
  }
  function skyLight(mus,out=[0,0,0]){
    const x=clamp01(psiX(mus))*(AIR_E-1),i=min(AIR_E-2,floor(x)),u=x-i
    for(let k=0;k<3;k++)out[k]=(1-u)*E[3*i+k]+u*E[3*i+3+k]
    return out
  }
  return {model,T,psi,E,transmittance,sunLight,psiAt,skyLight,radiance}
}

// IEEE half floats, for an RGBA16F upload where float targets are missing.
const f32=new Float32Array(1),u32=new Uint32Array(f32.buffer)
export function toHalf(value){
  f32[0]=value
  const x=u32[0],sign=(x>>>16)&0x8000,mant=x&0x7fffff,e=(x>>>23)&0xff
  if(e===255)return sign|0x7c00|(mant?0x200:0)
  const h=e-112
  if(h>=31)return sign|0x7bff
  if(h<=0){
    if(h<-10)return sign
    const m=(mant|0x800000)>>>(1-h)
    return sign|((m+0x1000)>>>13)
  }
  return (sign|(h<<10)|(mant>>>13))+((mant>>>12)&1)
}
// The atlas: width x (AIR_ROWS + extraRows) texels of RGBA half floats.
export function packAirTables(tables,width=AIR_T_W,extraRows=0,into=null){
  const data=into||new Uint16Array(width*(AIR_ROWS+extraRows)*4),one=toHalf(1)
  const put=(x,y,r,g,b)=>{const at=4*(y*width+x);data[at]=toHalf(r);data[at+1]=toHalf(g);data[at+2]=toHalf(b);data[at+3]=one}
  const {T,psi,E}=tables
  for(let j=0;j<AIR_T_H;j++)for(let i=0;i<AIR_T_W;i++){const a=3*(j*AIR_T_W+i);put(i,j,T[a],T[a+1],T[a+2])}
  for(let j=0;j<AIR_MS;j++)for(let i=0;i<AIR_MS;i++){
    const a=3*(j*AIR_MS+i);put(i,AIR_T_H+j,psi[a]*AIR_PSI_SCALE,psi[a+1]*AIR_PSI_SCALE,psi[a+2]*AIR_PSI_SCALE)
  }
  for(let j=0;j<2;j++)for(let i=0;i<AIR_E;i++)put(40+i,AIR_T_H+j,E[3*i]*AIR_PSI_SCALE,E[3*i+1]*AIR_PSI_SCALE,E[3*i+2]*AIR_PSI_SCALE)
  return data
}

// The shader's reads of the atlas. Needs uAirTable, uAir, uSunSize and airH().
export const airTableGLSL=/* glsl */`
uniform sampler2D uAirTable;
vec3 airTableT(float r,float mu){
  float top=1.+uAir,span=sqrt(top*top-1.);
  r=clamp(r,1.,top);
  float rho=sqrt(max(0.,r*r-1.));
  float d=max(0.,-r*mu+sqrt(max(0.,r*r*(mu*mu-1.)+top*top)));
  float dMin=top-r,dMax=rho+span;
  vec2 at=vec2(.5+255.*clamp((d-dMin)/max(1.e-9,dMax-dMin),0.,1.),.5+63.*clamp(rho/span,0.,1.));
  return textureLod(uAirTable,at/vec2(textureSize(uAirTable,0)),0.).rgb;
}
float airPsiX(float mus){
  float s=mus+.1;
  return s>=0.?.5+.5*sqrt(min(1.,s/1.1)):.5-.5*sqrt(min(1.,-s/.5));
}
// Light scattered more than once, per unit of scattering.
vec3 airPsi(float r,float mus){
  float top=1.+uAir,span=sqrt(top*top-1.);
  float rho=sqrt(max(0.,min(r,top)*min(r,top)-1.));
  vec2 at=vec2(.5+31.*airPsiX(mus),64.5+clamp(rho/span*31.04-.02,0.,31.));
  return textureLod(uAirTable,at/vec2(textureSize(uAirTable,0)),0.).rgb*${(1/AIR_PSI_SCALE).toFixed(10)};
}
// Sky light on level ground, divided by pi.
vec3 airSkyLight(float mus){
  vec2 at=vec2(40.5+63.*airPsiX(mus),65.);
  return textureLod(uAirTable,at/vec2(textureSize(uAirTable,0)),0.).rgb*${(1/AIR_PSI_SCALE).toFixed(10)};
}
// The sun from inside the air: its column and the share of its disc above
// the planet's edge.
vec3 airTableSun(float r,float mus){
  r=max(1.,r);
  float sinH=1./r,cosH=-sqrt(max(0.,1.-sinH*sinH)),size=max(.004,uSunSize);
  float seen=smoothstep(-sinH*size,sinH*size,mus-cosH);
  if(seen<=0.)return vec3(0.);
  return seen*airTableT(r,max(mus,cosH));
}
`
