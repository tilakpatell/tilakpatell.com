// Real height and glacier grids. Both the camera and ray traversal sample
// pixel centres, with north at the top of each source. R/G contain metres
// plus a constant bias. Interpolate the pair before reconstructing metres.
import * as T from 'three'
const D=180/Math.PI,B=12288
let globalDEM=null,himalaya=null
const clamp=v=>Math.max(0,Math.min(1,v))
function mix(a,b,t){return a+(b-a)*t}
export function highlandWeight(x,y){
 const t=clamp((2046-Math.max(Math.abs(x-2048),Math.abs(y-2048)))/256)
 return t*t*(3-2*t)
}
export function elevation(gr,x,y,mask=false){
 const {data,w,h}=gr
 y=Math.max(0,Math.min(h-1,y))
 const i=Math.floor(x),a=(i+w)%w,b=(a+1)%w,j=Math.floor(y)
 const v=w*j,k=w*Math.min(j+1,h-1)
 const get=i=>mask?data[4*i+2]/255:data[4*i]*256+data[4*i+1]-B
 const f=x-i
 return mix(mix(get(v+a),get(v+b),f),mix(get(k+a),get(k+b),f),y-j)
}
export function earthSample(x,y,z,mask=false){
 if(!globalDEM)return 0
 const lon=Math.atan2(z,x)*D,lat=Math.asin(Math.max(-1,Math.min(1,y)))*D
 let a=elevation(globalDEM,(lon/360+.5)*globalDEM.w-.5,(.5-lat/180)*globalDEM.h-.5,mask)
 if(himalaya&&Math.abs(lat-28)<.63&&Math.abs(lon-86.925)<.60){
  const x=2048+(lon-86.925)*3600,y=2048+(27.988055555556-lat)*3600
  const w=highlandWeight(x,y)
  if(w>0)a=mix(a,elevation(himalaya,x,y,mask),w)
 }
 return a
}
export function glacierCover(n){
 return earthSample(n.x,n.y,n.z,true)
}
function texture(field){
 const tex=new T.DataTexture(field.data,field.w,field.h,T.RGBAFormat)
 tex.wrapS=T.RepeatWrapping
 tex.minFilter=tex.magFilter=T.LinearFilter
 tex.needsUpdate=true
 return tex
}
function pack(grid,index,height,ice){
 const v=height+B
 grid[index]=v>>8;grid[index+1]=v&255;grid[index+2]=ice;grid[index+3]=255
}
async function decode(url){
 // Decode base64 in blocks, avoiding a second data URL copy inside fetch.
 if(url.startsWith('data:')){
  const bits=[],head=url.indexOf(',')+1
  for(let i=head;i<url.length;i+=262144){
   const piece=url.slice(i,i+262144)
   if(Uint8Array.fromBase64)bits.push(Uint8Array.fromBase64(piece))
   else{
    const raw=atob(piece),b=new Uint8Array(raw.length)
    for(let j=0;j<b.length;j++)b[j]=raw.charCodeAt(j)
    bits.push(b)
   }
  }
  return new Blob(bits).stream()
 }
 const obj=await fetch(url)
 if(!obj.ok)throw Error('Missing elevation grid')
 return obj.body
}
function surface(w){
 const c=document.createElement('canvas');c.width=w;c.height=64
 return c.getContext('2d',{willReadFrequently:true})
}
export async function loadEarth(assets,maxSide){
 const scale=maxSide>=16384?1:maxSide>=8192?2:4
 const W=16384,H=8192,w=W/scale,h=H/scale
 const loader=new T.ImageLoader()
 const [mask,stream]=await Promise.all([loader.loadAsync(assets.glaciers),decode(assets.earthdem)])
 const ctx=surface(w),data=new Uint8Array(w*h*4)
 const reader=stream.pipeThrough(new DecompressionStream('gzip')).getReader()
 const block=new Uint8Array(2*W*64),shorts=new Int16Array(block.buffer)
 let row=0,at=0
 for(;;){
  const {done,value}=await reader.read()
  if(done)break
  let pos=0
  while(pos<value.length){
   const n=Math.min(value.length-pos,block.length-at)
   block.set(value.subarray(pos,pos+n),at);at+=n;pos+=n
   if(at<block.length)continue
   ctx.drawImage(mask,0,row,W,64,0,0,w,64/scale)
   const snow=ctx.getImageData(0,0,w,64/scale).data
   for(let y=0;y<64;y+=scale){
    let hgt=0,j=(row+y)*w/scale*4,m=y*w/scale*4
    for(let x=0;x<W;x++){
     hgt+=shorts[y*W+x]
     if(x%scale===0){pack(data,j,hgt*8,snow[m]);j+=4;m+=4}
    }
   }
   row+=64;at=0
  }
 }
 if(row!==H||at)throw Error('Invalid global grid dimensions')
 globalDEM={w,h,data}
 const size=4096,region=new Uint8Array(size*size*4)
 const [m,photo]=await Promise.all([loader.loadAsync(assets.khumbu),loader.loadAsync(assets.everest)])
 const local=surface(size)
 for(let y=0;y<size;y+=64){
  const read=im=>{local.drawImage(im,0,y,size,64,0,0,size,64);return local.getImageData(0,0,size,64).data}
  const rgb=read(photo),snow=read(m)
  for(let i=0;i<rgb.length;i+=4)pack(region,4*size*y+i,rgb[i]*256+rgb[i+1],snow[i])
 }
 himalaya={w:size,h:size,data:region}
 return {global:texture(globalDEM),regional:texture(himalaya)}
}

// Use a small angular offset from a fixed meridian for the regional inset.
// This avoids driver-specific inverse-trigonometric error at 30 m scale.
const lon0=86.925/D,lat0=27.988055555556/D
export const earthGLSL=/* glsl */`
float nearArc(float a){return a*(1.-a*a/3.);}
vec2 everestPixel(vec3 n){
 vec2 axis=vec2(${Math.cos(lon0)},${Math.sin(lon0)});
 float delta=nearArc(dot(n.xz,vec2(-axis.y,axis.x))/dot(n.xz,axis));
 vec2 ns=vec2(length(n.xz),n.y);
 float dy=dot(ns,vec2(-${Math.sin(lat0)},${Math.cos(lat0)}));
 return vec2(2048.)+vec2(delta,-dy*(1.+dy*dy/6.))*206264.806247;
}
// Derive the grade directly on the survey's sample grid. Finite differences
// between adjacent screen pixels are unstable at metre-scale footprints.
vec3 earthSlope(vec3 n,float px){
 vec3 east=vec3(-n.z,0.,n.x)/max(.000001,length(n.xz)),north=cross(east,n);
 vec2 uv=globeUV(n);uv.y=1.-uv.y;
 vec2 dim=vec2(textureSize(uDEM,0));
 vec2 d=1./dim;
 vec2 weights=vec2(65280.,255.);
 float gx=dot(textureLod(uDEM,uv+vec2(d.x,0.),0.).rg-textureLod(uDEM,uv-vec2(d.x,0.),0.).rg,weights);
 float gy=dot(textureLod(uDEM,uv-vec2(0.,d.y),0.).rg-textureLod(uDEM,uv+vec2(0.,d.y),0.).rg,weights);
 vec2 grade=vec2(gx/max(.04,length(n.xz)),gy)*dim.x/(12566.370614*uRadius);
 if(n.z>.82&&abs(n.x-.0474)<.011&&abs(n.y-.4693)<.011){
  vec2 q=everestPixel(n),e=abs(q-2048.);
  float t=1.-smoothstep(1790.,2046.,max(e.x,e.y));
  if(t>0.){
   vec2 st=(q+.5)/4096.;
   float k=clamp(px*21.,.70,12.),stepSize=k/4096.;
   float sx=dot(textureLod(uRelief,st+vec2(stepSize,0.),0.).rg-textureLod(uRelief,st-vec2(stepSize,0.),0.).rg,weights);
   float sy=dot(textureLod(uRelief,st-vec2(0.,stepSize),0.).rg-textureLod(uRelief,st+vec2(0.,stepSize),0.).rg,weights);
   grade=mix(grade,vec2(sx,sy)/(k*vec2(54.56,61.78)),t);
  }
 }
 return (east*grade.x+north*grade.y)*inversesqrt(1.+.18*dot(grade,grade));
}
vec3 earthGrid(vec3 n){
 vec2 uv=globeUV(n);uv.y=1.-uv.y;
 vec3 raw=textureLod(uDEM,uv,0.).rgb;
 float blend=0.;
 if(n.z>.82&&abs(n.x-.0474)<.011&&abs(n.y-.4693)<.011){
  vec2 q=everestPixel(n);
  vec2 e=abs(q-2048.);
  blend=1.-smoothstep(1790.,2046.,max(e.x,e.y));
  if(blend>.0)raw=mix(raw,textureLod(uRelief,(q+.5)/4096.,0.).rgb,blend);
 }
 return vec3(dot(raw.rg,vec2(65280.,255.))-12288.,raw.b,blend);
}
`
