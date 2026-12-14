import sharp from 'sharp'
import {writeFile} from 'node:fs/promises'
// node scripts/astra-erosion.mjs — rebuild the 12.288 km repeat tile.
// Derived from Astra's hydraulic and thermal erosion simulation.
// Reproducible toroidal terrain. Grid spacing is 3 m. Elevation and droplet
// gradient are both expressed in grid intervals during the erosion pass.
const W=4096,M=W-1,N=W*W
const {floor,sqrt,abs,max,min}=Math
let state=1437371
function rand(){
 state=(Math.imul(state,1664525)+1013904223)>>>0
 return state/4294967296
}
const grid=()=>new Float32Array(N),h=grid(),sed=grid(),flow=grid(),wear=grid()
const seed=Float32Array.from({length:512*512},()=>2*rand()-1)
function noise(x,y,P,octave=0){
 let i=floor(x),j=floor(y)
 x-=i;y-=j
 x*=x*(3-2*x);y*=y*(3-2*y)
 const a=i&(P-1),b=(i+1)&(P-1),c=(((j&(P-1))+octave*43)&511)<<9,d=((((j+1)&(P-1))+octave*43)&511)<<9
 return (1-y)*((1-x)*seed[c+a]+x*seed[c+b])+y*((1-x)*seed[d+a]+x*seed[d+b])
}
function uplift(){
 for(let j=0;j<W;j++)for(let i=0;i<W;i++){
  const u=i/W,v=j/W
  const x=u+.035*noise(4*u,4*v,4,9)+.012*noise(16*u,16*v,16,8)+.0021*noise(64*u,64*v,64,10)
  const y=v+.042*noise(4*u,4*v,4,8)+.011*noise(16*u,16*v,16,9)+.0023*noise(64*u,64*v,64,11)
  const base=noise(4*x,4*y,4,1)
  let z=32*base,amp=66
  for(let k=0;k<=7;k++){
   const p=4<<k,d=noise((x+y)*p,(x-y)*p,p,3+k)
   const ridge=1-abs(d)
   z+=amp*(ridge*ridge-.44)
   amp*=.58*(.79+.24*ridge)
  }
  // Twice as many grid intervals per metre as the original 2K field.
  h[j*W+i]=2*z+.24*(rand()-.5)
 }
}
function hydraulic(count){
 for(let n=0;n<count;n++){
  let x=rand()*W,y=rand()*W,dx=0,dy=0,silt=0,w=1,speed=1
  for(let life=0;life<58;life++){
   const i=floor(x),j=floor(y),u=x-i,v=y-j,p=(j&M)*W,l=((j+1)&M)*W
   const a=p+(i&M),b=p+((i+1)&M),c=l+(i&M),d=l+((i+1)&M)
   const ha=h[a],hb=h[b],hc=h[c],hd=h[d]
   const gradientX=(hb-ha)*(1-v)+(hd-hc)*v
   const gradientY=(hc-ha)*(1-u)+(hd-hb)*u
   const z=ha+(hb-ha)*u+gradientY*v
   dx=.32*dx-.68*gradientX;dy=.32*dy-.68*gradientY
   const len=sqrt(dx*dx+dy*dy)
   if(len<1e-7)break
   x+=dx/=len;y+=dy/=len
   const I=floor(x),J=floor(y),U=x-I,V=y-J,P=(J&M)*W,L=((J+1)&M)*W,A=I&M,B=(I+1)&M
   const next=(h[P+A]*(1-U)+h[P+B]*U)*(1-V)+(h[L+A]*(1-U)+h[L+B]*U)*V
   const drop=z-next,capacity=max(.012,drop)*speed*w*2.7
   const q=((j+(v>.5))&M)*W+((i+(u>.5))&M)
   flow[q]+=w
   if(drop<0||silt>capacity){
    const amount=drop<0?min(silt,-drop):.31*(silt-capacity)
    h[a]+=amount*(1-u)*(1-v);h[b]+=amount*u*(1-v)
    h[c]+=amount*(1-u)*v;h[d]+=amount*u*v
    silt-=amount;sed[q]+=amount
    if(drop<-.012&&silt<.001)break
   }else{
    const amount=min(drop,(capacity-silt)*.29)
    const m=q&~M,prev=(m-W)&(N-1),next=(m+W)&(N-1),X=q&M,R=(q+1)&M,S=(q-1)&M
    const du=amount/16
    h[q]-=4*du;h[m+R]-=2*du;h[m+S]-=2*du
    h[prev+X]-=2*du;h[next+X]-=2*du
    h[prev+R]-=du;h[prev+S]-=du;h[next+R]-=du;h[next+S]-=du
    wear[q]+=amount;silt+=amount
   }
   speed=sqrt(max(.04,speed*speed+drop*3.8))
   w*=.962
   if(life===57){h[q]+=silt;sed[q]+=silt}
  }
 }
}
// Relax only slopes above the local talus angle, with equal and opposite
// transfers. All transport and filter passes wrap across the tile boundary.
function thermal(n){
 const transfer=grid()
 for(let pass=0;pass<n;pass++){
  for(let i=0;i<N;i++){
   const a=(i&~M)+((i+1)&M),b=(i+W)&(N-1)
   const x=h[i]-h[a],y=h[i]-h[b]
   const sx=.17*(max(0,x-.68)+min(0,x+.68)),sy=.17*(max(0,y-.68)+min(0,y+.68))
   transfer[i]-=sx+sy;transfer[a]+=sx;transfer[b]+=sy
  }
  for(let i=0;i<N;i++){h[i]+=transfer[i];sed[i]+=max(0,transfer[i]);transfer[i]=0}
 }
}
const tmp=grid()
function smooth(a,r){
 const scale=1/(1+2*r)
 for(let i=0;i<N;i+=W){
  let sum=0
  for(let j=-r;j<=r;j++)sum+=a[i+(j&M)]
  for(let j=0;j<W;j++){
   tmp[i+j]=sum*scale
   sum+=a[i+((j+r+1)&M)]-a[i+((j-r)&M)]
  }
 }
 for(let i=0;i<W;i++){
  let sum=0
  for(let j=-r;j<=r;j++)sum+=tmp[(j&M)*W+i]
  for(let j=0;j<W;j++){
   a[j*W+i]=sum*scale
   sum+=tmp[((j+r+1)&M)*W+i]-tmp[((j-r)&M)*W+i]
  }
 }
}
console.time('uplift');uplift();console.timeEnd('uplift')
console.time('erosion')
// Preserve droplet density as the number of cells quadruples.
hydraulic(2320000);thermal(4);hydraulic(3360000);thermal(6)
console.timeEnd('erosion')
const long=h.slice()
smooth(long,248);smooth(long,248);smooth(long,248)
smooth(flow,1);smooth(wear,1);smooth(sed,2)
const data=Buffer.allocUnsafe(N*3)
const byte=x=>max(0,min(255,Math.round(x*255)))
for(let i=0;i<N;i++){
 const sx=(h[(i&~M)+((i+1)&M)]-h[(i&~M)+((i-1)&M)])*.5
 const sy=(h[(i+W)&(N-1)]-h[(i-W)&(N-1)])*.5
 const slope=sqrt(sx*sx+sy*sy)
 const wet=max(0,min(1,(Math.log1p(flow[i])-1.96)*.83))
 const silt=min(1,sed[i]*1.16/(1+wear[i]))
 const bare=slope*.98+.099*wear[i]-.21*silt
 data[i*3]=byte(.5+(h[i]-long[i])/208)
 data[i*3+1]=byte(bare)
 data[i*3+2]=byte(.5+.5*wet-.5*silt*(1-wet))
}
// R = signed height, G = exposed rock, B = drainage above half and
// sediment below. Keep all 8 height bits. If needed, reduce mask precision
// before lossless encoding to stay under 25 MiB without chroma subsampling.
const raw={width:W,height:W,channels:3}
const target=new URL('../public/astra/relief.webp',import.meta.url)
for (const bits of [8,7,6]) {
  if (bits < 8) {
    const mask=256-(1<<(8-bits))
    for(let i=0;i<data.length;i+=3) {
      data[i+1]&=mask
      data[i+2]&=mask
    }
  }
  const webp=await sharp(data,{raw}).webp({lossless:true,effort:4}).toBuffer()
  console.log(W, 'square, mask bits', bits, 'bytes', webp.length)
  if(webp.length < 25*1024*1024) {
    await writeFile(target,webp)
    break
  }
  if(bits===6)throw Error('Relief exceeds 25 MiB')
}
