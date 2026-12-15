// Elevation 'air' on the page: one RGBA16F texture holding the planet's
// scattering tables (airtables.js) and, below them, the ring strip the
// tables' sampler unit used to read, one row for each level of detail.
import {earth} from './catalog.js'
import {airModel,airModelKey,buildAirTables,packAirTables,toHalf,AIR_ROWS,AIR_T_W} from './airtables.js'
const RING_ROWS=11
const lum=c=>.2126*c[0]+.7152*c[1]+.0722*c[2]
// Each row is what a trilinear read of the ring image at v = .5 returns.
function ringRows(image,width,data){
  const w=image.width,h=image.height
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0)
  let level=Float32Array.from(ctx.getImageData(0,0,w,h).data,x=>x/255),lw=w,lh=h
  for(let l=0;l<RING_ROWS;l++){
    // The strip at v = .5: the mean of the two middle rows, or the middle row.
    const a=(lh-1)>>1,b=lh>>1,row=new Float32Array(lw*4)
    for(let i=0;i<lw*4;i++)row[i]=.5*(level[a*lw*4+i]+level[b*lw*4+i])
    for(let x=0;x<width;x++){
      const f=Math.min(lw-1,Math.max(0,(x+.5)/width*lw-.5)),i=Math.min(lw-2,Math.floor(f)),t=lw>1?f-i:0
      const at=4*((AIR_ROWS+l)*width+x)
      for(let k=0;k<4;k++)data[at+k]=toHalf(lw>1?(1-t)*row[4*i+k]+t*row[4*i+4+k]:row[k])
    }
    const nw=Math.max(1,lw>>1),nh=Math.max(1,lh>>1),next=new Float32Array(nw*nh*4)
    for(let y=0;y<nh;y++)for(let x=0;x<nw;x++)for(let k=0;k<4;k++){
      const x0=Math.min(lw-1,2*x),x1=Math.min(lw-1,2*x+1),y0=Math.min(lh-1,2*y),y1=Math.min(lh-1,2*y+1)
      next[4*(y*nw+x)+k]=.25*(level[4*(y0*lw+x0)+k]+level[4*(y0*lw+x1)+k]+level[4*(y1*lw+x0)+k]+level[4*(y1*lw+x1)+k])
    }
    level=next;lw=nw;lh=nh
  }
}
export function createAirAtlas(T,maxSize){
  let width=AIR_T_W,data=new Uint16Array(width*(AIR_ROWS+RING_ROWS)*4),texture=null,ringed=false
  const built=new Map()
  let current='',tables=null,gain=1,last=0,world=null
  function make(){
    texture?.dispose()
    texture=new T.DataTexture(data,width,AIR_ROWS+RING_ROWS,T.RGBAFormat,T.HalfFloatType)
    texture.magFilter=texture.minFilter=T.LinearFilter
    texture.wrapS=texture.wrapT=T.ClampToEdgeWrapping
    texture.generateMipmaps=false;texture.needsUpdate=true
  }
  make()
  let model=null
  // Called once a frame before anything is lit: L is the sun's direction in
  // the planet's frame. Leaves the tables and the exposure gain on the view.
  function begin(v,L,sunSize,ringImage){
    const o=v.obj
    if(!ringed&&ringImage?.width){
      width=Math.min(maxSize,Math.max(AIR_T_W,ringImage.width))
      data=new Uint16Array(width*(AIR_ROWS+RING_ROWS)*4)
      ringRows(ringImage,width,data)
      ringed=true;current='';make()
    }
    model=airModel(o,o===earth)
    model.sunSize=Math.max(.004,Math.round((sunSize||0)*200)/200)
    if(o.air>0){
      const key=airModelKey(model)
      if(key!==current){
        if(!built.has(key)){
          if(built.size>11)built.delete(built.keys().next().value)
          built.set(key,buildAirTables(model))
        }
        tables=built.get(key);current=key
        packAirTables(tables,width,RING_ROWS,data)
        texture.needsUpdate=true
      }
    }
    // Twilight exposure: the camera opens as the sky dims, as a photograph of
    // dusk does. The sky target (stars, galaxy, companions) keeps its level.
    let want=1
    if(o.air>0&&tables){
      const mus=v.eye.clone().normalize().dot(L)
      const height=(v.eye.length()-1)/tables.model.H
      const inside=1-Math.min(1,Math.max(0,(height-1.5)/3))
      const night=Math.min(1,Math.max(0,(mus+.28)/.14))
      const open=(lum(tables.skyLight(1))/Math.max(1e-9,lum(tables.skyLight(mus))))**.85
      want=Math.exp(Math.log(Math.min(128,Math.max(1,open)))*inside*night*night*(3-2*night))
    }
    const now=performance.now(),dt=(now-last)/1000
    // Follow within a second or so; a new world or a still frame is immediate.
    gain=world!==o||dt>.5||dt<=0?want:gain*(want/gain)**(1-Math.exp(-dt/.8))
    last=now;world=o
    v.airGain=gain;v.airTables=o.air>0?tables:null
  }
  // The frame's uniforms, over those the renderer has already chosen.
  function uniforms(v,vars){
    const air=v.obj.air>0
    return {uAirTable:texture,uAirAbs:air?model.absorb:[0,0,0],uAirOzone:air?model.ozone:[0,0,0],
      uAirBase:new T.Vector2(model.mie,1/gain),uExposure:vars.uExposure*gain}
  }
  return {begin,uniforms,get texture(){return texture}}
}
