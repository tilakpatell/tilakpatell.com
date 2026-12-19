import {earthSample,earthGLSL} from './earthrelief.js'
import {lakesGLSL} from './lakes.js'
import {marshHeight,marshAt,marshGLSL} from './marsh.js'
import {backwaterGLSL} from './backwater.js'
import {mountainRange,rangeGLSL} from './ranges.js'
import {lavaGLSL,lavaCoordinatesGLSL} from './lava.js'
import {glacierGLSL} from './glacier.js'
import {canopyFarGLSL} from './canopyfar.js'
import {groundlightGLSL} from './groundlight.js'
import {waveGLSL,waterGLSL} from './ocean.js'
import {erosionGLSL} from './erosion.js'
import {volcanoGLSL,volcanoHeight,volcanoReach} from './volcano.js'
import {photometryGLSL} from './photometry.js'
import {elevated} from './elevate.js'
import {plateSet,plateAt,plateBelt,plateVigor,plateGLSL,PLATE_MAX} from './plates.js'
import {coverGLSL,coverCall} from './cover.js'
import {reliefGLSL,reliefPhase,reliefAt,reliefCharacter,RELIEF_OCTAVES,RELIEF_BOUND} from './relief.js'
import {lavaCharacter,lavaSeaNoise,lavaVentHoldGLSL} from './lavafields.js'
import {worldSand} from './dunes.js'
import {formsOf,formUniforms,basinsAt} from './landforms.js'
import {BASE_FALL_REACH,BASE_FALL_REFRESH} from './coldforms.js'
import {STRATA_BEDS,STRATA_CANYONS} from './strata.js'
import {curveOf,crestOf,rockShare,groundFieldsGLSL} from './groundfields.js'
import {buildDrainage,drainageCut,drainageGLSL,DRAIN_W,DRAIN_H} from './drainage.js'
import {createStreams,streamsGLSL,LEVELS as STREAM_LEVELS} from './streams.js'
// Planet-local units. The CPU and GPU sample the same continuous height field.
// RG stores adjacent slices of 3D noise. B is impact relief and A is stone.
const SIZE = 512, MASK = SIZE - 1
let terrainPixels

function cubic(x) { return x*x*(3-2*x) }
function smooth(a,b,x) { return cubic(Math.max(0,Math.min(1,(x-a)/(b-a)))) }
function fract(x) { return x - Math.floor(x) }
function mix(a,b,t) { return a+(b-a)*t }
function index(x,y) { return ((x&MASK) + (y&MASK)*SIZE)*4 }
function read(x,y,c) {
  const i=Math.floor(x), j=Math.floor(y), a=x-i, b=y-j, d=terrainPixels
  return mix(mix(d[index(i,j)+c],d[index(i+1,j)+c],a),
             mix(d[index(i,j+1)+c],d[index(i+1,j+1)+c],a),b)/255
}

// A tile of eroded relief fits in the existing mineral channel. Water
// particles follow the continuous bilinear gradient, carrying sediment
// across tile boundaries. A single bake supplies navigation and rendering.
function watershed(data,rand) {
  const field=new Float32Array(SIZE*SIZE)
  const id=(x,y)=>((y&MASK)<<9)+(x&MASK)
  const warp=(x,y,s,z)=>{const a=x/s,b=y/s,p=Math.floor(a),q=Math.floor(b),m=SIZE/s-1
    const h=(i,j)=>data[index((i&m)+z,(j&m)+z)]/127.5-1
    return mix(mix(h(p,q),h(p+1,q),cubic(a-p)),mix(h(p,q+1),h(p+1,q+1),cubic(a-p)),cubic(b-q))
  }
  for(let y=0;y<SIZE;y++) for(let x=0;x<SIZE;x++) {
    // Deform and rotate the periodic lattice to keep escarpments from
    // following the texture axes. All periods divide the tile exactly.
    const a=x+12*warp(x,y,64,14)+5*warp(x,y,32,2)
    const b=y+12*warp(y,x,64,6)+5*warp(y,x,32,39)
    let h=.52, amp=.42
    for(let size=64;size>=1;size>>=1) {
      const k=SIZE/size-1,u=a/size,v=b/size
      const m=Math.floor(u),n=Math.floor(v),s=cubic(u-m),t=cubic(v-n)
      const p=(m&k),q=((m+1)&k),r=(n&k),w=((n+1)&k)
      const raw=mix(mix(data[index(p,r)],data[index(q,r)],s),
                    mix(data[index(p,w)],data[index(q,w)],s),t)/127.5-1
      h+=amp*(.39-Math.abs(raw)+.32*raw)
      amp*=.55
    }
    field[id(x,y)]=h
  }
  for(let i=0;i<28000;i++) {
    let x=SIZE*rand(),y=SIZE*rand(),vx=0,vy=0,flow=1,load=0
    for(let j=0;j<26;j++) {
      let u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v
      const i0=id(u,v),i1=id(u+1,v),i2=id(u,v+1),i3=id(u+1,v+1)
      const nw=field[i0],ne=field[i1],sw=field[i2],se=field[i3]
      const dx=mix(ne-nw,se-sw,b),dy=mix(sw-nw,se-ne,a)
      vx=.009*vx-dx
      vy=.009*vy-dy
      const len=Math.sqrt(vx*vx+vy*vy)
      if(len<1e-7)break
      vx/=len;vy/=len
      const px=x+vx,py=y+vy,m=Math.floor(px),n=Math.floor(py)
      const next=mix(mix(field[id(m,n)],field[id(m+1,n)],px-m),
                     mix(field[id(m,n+1)],field[id(m+1,n+1)],px-m),py-n)
      const drop=mix(mix(nw,ne,a),mix(sw,se,a),b)-next
      const capacity=Math.max(.001,drop)*flow*3.4
      const carry=drop<=0?-Math.min(load,-drop):Math.min(.008,drop*.42,(capacity-load)*(capacity>load?.16:.51))
      field[i0]-=(1-a)*(1-b)*carry
      field[i1]-=a*(1-b)*carry
      field[i2]-=(1-a)*b*carry
      field[i3]-=a*b*carry
      x+=vx;y+=vy;load+=carry;flow*=.944
      if(drop<-.008) break
    }
  }
  for(let i=0;i<field.length;i++) {
    const x=i&MASK,y=i>>9
    const neighbor=field[id(x+1,y)]+field[id(x-1,y)]+field[id(x,y-1)]+field[id(x,y+1)]
    const value=field[i]*.416+.144*neighbor+.008*data[4*i+3]/255
    data[i*4+3]=Math.max(0,Math.min(255,Math.round(255*value)))
  }
}


function bake() {
  if(terrainPixels) return terrainPixels
  const data = terrainPixels = new Uint8Array(SIZE*SIZE*4)
  let state=118009
  function random() {
    state = (Math.imul(1664525,state)+1013904223)>>>0
    return state / 4294967296
  }
  for(let i=0;i<data.length;i+=4) data[i]=random()*256
  for(let y=0;y<SIZE;y++) for(let x=0;x<SIZE;x++){
    const i=index(x,y)
    data[i+1]=data[index(x+37,y+17)]
    // A periodic fractal, with occasional sharp mineral boundaries.
    let h=0, amp=.34
    for(let s=64;s>=1;s>>=1) {
      const u=x/s, v=y/s, a=u|0, b=v|0, m=SIZE/s-1
      const j=(a+1)&m, k=(b+1)&m
      const f=cubic(u-a), g=cubic(v-b)
      const val=mix(mix(data[index(a,b)],data[index(j,b)],f),
                    mix(data[index(a,k)],data[index(j,k)],f),g)/255
      h+=amp*(val-.5 + .34*(.25-Math.abs(val-.5)))
      amp*=.84
    }
    data[i+3]=Math.min(255,Math.max(0,Math.round((.5+h)*255)))
    data[i+2]=128
  }
  // Impacts overprint older ejecta. Radius, erosion, central uplift and rim
  // irregularity vary independently. Wrap each deposit across the tile seam.
  for(let j=0;j<970;j++) {
    const r=1.5+54*Math.pow(1+j*.16,-.83), x=random()*SIZE, y=random()*SIZE
    const age=.42+.58*random(), depth=age*Math.pow(r/54,.68)
    const rim=.115+.105*(1-age), peak=r>16 ? .29*random() : 0
    const r2=1.7*r, phase=random()*6.283
    for(let v=Math.floor(y-r2);v<y+r2;v++) for(let u=Math.floor(x-r2);u<x+r2;u++){
      const i=index(u,v), a=Math.atan2(v-y,u-x)
      const t=Math.hypot(v-y,u-x)/r*(1+.029*Math.sin(a*5+phase)+.016*Math.cos(a*9-phase)+.05*(data[i+3]/255-.5))
      if(t>1.7) continue
      const bowl=-(1-smooth(.16,1.03,t)), crest=(t-1)/rim
      const profile=bowl+.32*Math.exp(-crest*crest)+peak*Math.exp(-t*t*29)
      const old=(data[i+2]-128)*(1-.54*age*(1-smooth(.9,1.4,t)))
      data[i+2]=Math.max(0,Math.min(255,Math.round(128+old+depth*profile*120)))
    }
  }
  watershed(data,random)
  return data
}

export function createTerrainTexture(THREE) {
  const tex=new THREE.DataTexture(bake(),SIZE,SIZE,THREE.RGBAFormat)
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping
  tex.generateMipmaps=true
  tex.minFilter=THREE.LinearMipmapLinearFilter
  tex.magFilter=THREE.LinearFilter
  tex.needsUpdate=true
  return tex
}

function noise(x,y,z) {
  const iz=Math.floor(z), u=Math.floor(x)+iz*37+cubic(fract(x)), v=Math.floor(y)+iz*17+cubic(fract(y))
  return 2*mix(read(u,v,0),read(u,v,1),cubic(fract(z)))-1
}

function crater(x,y,z,scale,seed,c=2) {
  const a=x**6,b=y**6,g=z**6
  const u=(x*scale+seed)*SIZE-.5,v=(y*scale+seed)*SIZE-.5,w=(z*scale+seed)*SIZE-.5
  return (a*read(v,w,c)+b*read(w,u,c)+g*read(u,v,c))/(a+b+g)-128/255
}
// The ground's value noise at a unit direction for a world's seed, as terrainHeight reads it (N(f) at
// frequency f): what the shading's trN reads from the same texture. lavafields.js's tests ask it.
export function terrainNoise(direction,seed){
  bake()
  const l=Math.hypot(direction.x,direction.y,direction.z),x=direction.x/l,y=direction.y/l,z=direction.z/l,s=fract(seed*(35/2048))*13
  return f=>noise(x*f+s,y*f-s,z*f+2*s)
}
// The measured Earth surface is shared with the planet renderer.
// footprint: metres one sample stands for (a map's texel, a coarse leaf's step). Relief under two of them
// fades out, as it does under a pixel in the shader; 0 asks for the ground itself.
export function terrainHeight(direction,kind,seed,radiusKm,mapped,climate=0,tide=0,dry=false,regional=false,footprint=0) {
  if(kind===3 || kind===4 || kind===5 || kind===7) return 0
  bake()
  const l=Math.hypot(direction.x,direction.y,direction.z)
  const x=direction.x/l,y=direction.y/l,z=direction.z/l
  const s=fract(seed*(35/2048))*13
  const N=f=>noise(x*f+s,y*f-s,z*f+2*s)
  const level=tide/(radiusKm*1000)
  const H=Math.min(.024,(kind===1?8.5:kind===2?10:6)/radiusKm)
  let h=0,belt=null,strike=0,side=1
  groundBank=4
  if(kind===1 && mapped) {
    return Math.max(level,earthSample(x,y,z)/(radiusKm*1000))
  } else {
    let shelf=0
    if(kind===1){
      const a=x+.050*N(8.7), b=y+.051*N(5.2), c=z+.039*N(11.9)
      const F=(i,j,k,f)=>noise(i*f+s,j*f-s,k*f+2*s)
      shelf=N(3.1)+.46*F(a,b,c,7.4)+.23*F(c,a,b,16.2)+.121*F(b,c,a,41.9)
        +.065*F(a,b,c,116)+.031*F(b,c,a,234)+.014*F(c,a,b,562)
      if(Math.abs(shelf-.13)<.07)shelf+=(1-smooth(.025,.07,Math.abs(shelf-.13)))*
        (.0021*N(1729)+.00087*N(4931)+.00036*N(11403)+.000142*N(27713))
    }
    // Plates: see plates.js. The belt is read once and shapes the coast,
    // the height of the land and the run of its ranges.
    if(elevated('plates')){
      const p=plateAt(x,y,z,plateSet(seed,radiusKm,kind))
      strike=p.d/H;side=p.side
      belt=plateBelt(p,strike,N(11),N(21),kind===1?2.4:5)
    }
    if(kind===1) {
      if(belt)shelf+=.8*belt.arc*smooth(-.1,.5,N(38))+.22*belt.lift
      if(shelf<.13) return Math.max(level,H*.25*(shelf-.13))
      h=Math.min(.78,(shelf-.13)*(.25+.73*Math.max(0,1-3*Math.abs(N(6.3)))))
      if(belt){
        // Old interiors stand lower than the belts: the land away from a
        // closing boundary keeps 40% of its height, as cratons do.
        const land=smooth(0,.035,h)
        h=h*(.4+.6*belt.lift)+land*(.17*belt.lift-.17*belt.rift+.06*belt.shoulder)
        // A graben floor stays above the sea: no canal across a continent.
        h=Math.max(h,.004*land)
      }
    } else {
      shelf=N(3.1)+.46*N(7.4)+.23*N(16.2)+.11*N(41.9)+.047*N(116)
      h=.21*shelf+.08*N(63)
      if(kind===0 || kind===6 || kind===2) {
        const mult=kind===0?1:kind===6?.39:.23
        // Elevation 'landforms': craters by a law (landforms.js's basinsAt) in place of the two atlases, whose
        // 8-bit steps are a facet a texel: creases a kilometre apart on the far ground and 160 m apart near.
        if((elevated('landforms')&&elevated('relief')))h+=basinsAt(x,y,z,formsOf(kind,seed,radiusKm,climate),radiusKm)/(H*radiusKm*1000)
        else h+=mult*(1.3*crater(x,y,z,.011/H,s)+.24*crater(x,y,z,.073/H,s))
      }
      if(belt)h+=plateVigor(kind)*(.26*belt.lift-.34*belt.rift+.05*belt.shoulder)
    }
  }
  const rugged=kind===1?smooth(0,.18,h):(.26+.74*smooth(-.08,.22,h))
  const ridge=.45-Math.abs(N(.24/H)+.33*N(.61/H))
  if(kind===1&&h>.105) {
    const freq=2**Math.floor(Math.log2(Math.max(1,radiusKm*.04)))
    const carved=crater(x,y,z,freq,s,3)
    const folded=.36-Math.abs(N(.85/H)+.36*N(2.7/H))
    h+=smooth(.105,.47,h)*(.242*ridge+.162*folded+.174*carved)
  }
  h+=rugged*(.109*ridge+.018*N(1.63/H)+.0042*N(6.31/H)+.0011*N(24.6/H))
  if(!mapped&&!regional&&h>.092){
    const amount=kind===1?smooth(.092,.365,h):smooth(.092,.34,h)*(kind===2?.78:kind===6?.51:.23)
    h=belt?mountainRange(x/H,y/H,z/H,H,h,s,amount,noise,smooth,side*strike,belt.lift):mountainRange(x/H,y/H,z/H,H,h,s,amount,noise,smooth)
  }
  if(kind===1&&!mapped&&!regional)h=marshHeight(x,y,z,h,seed,radiusKm)
  if(kind===1&&!mapped&&!dry){
    const water=river(x,y,z,seed,radiusKm,H,h)
    if(water){h=water.h;groundBank=water.edge}
  }
  if(kind===1&&!mapped&&!regional&&!building&&h>0&&elevated('drainage')){
    // Drainage (drainage.js): the valleys of the world's river network.
    const m=radiusKm*1000,cut=drainageCut(drainageTable(seed,radiusKm),x,y,z,h*H*m,m,tide,smooth(.105,.47,h))
    h-=cut.depth/(H*m);groundBank=Math.min(groundBank,cut.bank)
  }
  if(kind===1&&!mapped&&!regional&&!building&&!streaming&&h>0&&elevated('streams')&&elevated('drainage')){
    // Streams (streams.js): the valleys of the levels below the network,
    // cut before relief, which fades on their floors by the bank. They need
    // the network: their coarsest rivers end on its floors, where they would
    // otherwise be followed to the sea.
    const m=radiusKm*1000,cut=streamsOf(seed,radiusKm).cut(x,y,z,h*H*m,undefined,footprint)
    h-=cut.depth/(H*m);groundBank=Math.min(groundBank,cut.bank)
  }
  if(kind===2 && climate>1100)h+=volcanoHeight(x,y,z,seed,climate,noise,crater,H,h)
  const base=H*Math.max(kind===1?level/H:-1,Math.min(1.1,h))
  if(plain||building||streaming||regional||mapped||!elevated('relief')||kind===2&&climate>1100&&!elevated('lavafields'))return base
  const forms=formsOf(kind,seed,radiusKm,climate)
  // Elevation 'landforms' on ice: the base ground's slope, which the relief on ice barely has, for its glaciers.
  const baseFall=forms&&forms.ice>0?baseSlope(x,y,z,kind,seed,radiusKm,mapped,climate,tide,dry,regional):null
  return base+reliefGround(x,y,z,kind,s,radiusKm,H,base,level,worldSand(kind,seed,radiusKm,climate),footprint,forms,climate,seed,baseFall).h/(radiusKm*1000)
}
// The base ground's slope at a unit direction, along the ground in the world's frame, metres a metre: a
// centred difference over BASE_FALL_REACH each way on two axes (four base heights).
function baseSlope(x,y,z,kind,seed,radiusKm,mapped,climate,tide,dry,regional){
  const m=radiusKm*1000,k=BASE_FALL_REACH/m
  let ex=y*.48-z*.82,ey=z*.31-x*.48,ez=x*.82-y*.31
  const el=Math.hypot(ex,ey,ez);ex/=el;ey/=el;ez/=el
  const nx=y*ez-z*ey,ny=z*ex-x*ez,nz=x*ey-y*ex
  plain++
  try{
    const at=(a,b,c)=>terrainHeight({x:x+a*k,y:y+b*k,z:z+c*k},kind,seed,radiusKm,mapped,climate,tide,dry,regional)*m
    const ge=(at(ex,ey,ez)-at(-ex,-ey,-ez))/(2*BASE_FALL_REACH),gn=(at(nx,ny,nz)-at(-nx,-ny,-nz))/(2*BASE_FALL_REACH)
    return [ex*ge+nx*gn,ey*ge+ny*gn,ez*ge+nz*gn]
  }finally{plain--}
}
// Elevation 'streams' (streams.js): the levels of drainage below the
// network's. Their nodes stand on the ground as the network left it, without
// relief and without themselves.
let streaming=0
const streamSets=new Map()
function streamsOf(seed,radiusKm){
  const key=groundKey(seed,radiusKm)+(elevated('drainage')?'/drainage':'')
  let set=streamSets.get(key)
  if(!set){
    const m=radiusKm*1000
    // Each node also reads the bank the ground left (the network's, with drainage on): a stream on
    // a river's floor ends there, and its profile rises from that river's water.
    // A node's ask is nested in an outer ask's cut: the bank it leaves is kept for the node (`asked`) and the
    // outer ask's own put back, so a place reads the same whether its nodes were built by it or before it.
    let asked=4
    set=createStreams((x,y,z)=>{const outer=groundBank;streaming++;try{const h=terrainHeight({x,y,z},1,seed,radiusKm,false,0,0,true)*m;asked=groundBank;return h}finally{streaming--;groundBank=outer}},seed,m,{bank:()=>asked})
    if(streamSets.size>=DRAIN_HELD)streamSets.delete(streamSets.keys().next().value)
    streamSets.set(key,set)
  }
  return set
}
// The streams round the eye as the shader reads them (streams.js's window):
// one table of W x 2W a level, levels stacked, for the world in view. A level
// is rebuilt when the eye has drifted an eighth of its window from the
// window's centre, into a scratch table a few milliseconds a frame, and
// copied in only when whole, so the shader never reads half a window. Until
// a level's first window is whole its W is 0 and the shader cuts none of it.
export const STREAM_W=128
const STREAM_SLICE=3
let streamView=null
export function streamWindow(T,o,eye){
  if(!elevated('streams')||!elevated('drainage')||!o||o.k!==1||o.map)return null
  const key=groundKey(o.seed,o.r)+'/drainage',W=STREAM_W,L=STREAM_LEVELS.length
  if(streamView?.key!==key){
    streamView?.tex.dispose()
    const data=new Float32Array(W*2*W*L*4)
    const tex=new T.DataTexture(data,W,2*W*L,T.RGBAFormat,T.FloatType)
    tex.minFilter=tex.magFilter=T.NearestFilter;tex.generateMipmaps=false;tex.needsUpdate=true
    streamView={key,data,scratch:new Float32Array(data.length),tex,frames:new Array(L).fill(null),job:null,
      cell:[...Array(L)].map(()=>new T.Vector4()),c:[...Array(L)].map(()=>new T.Vector3()),e1:[...Array(L)].map(()=>new T.Vector3()),e2:[...Array(L)].map(()=>new T.Vector3())}
  }
  const v=streamView,set=streamsOf(o.seed,o.r),l=Math.hypot(eye.x,eye.y,eye.z),dir=[eye.x/l,eye.y/l,eye.z/l]
  if(!v.job)for(let k=0;k<L;k++){
    const f=v.frames[k],c=set.cellAt(k,dir)
    if(f&&f.f===c.f&&Math.abs(c.i-(f.i+W/2))<W/8&&Math.abs(c.j-(f.j+W/2))<W/8)continue
    v.job={k,gen:set.windowLevel(k,dir,W,v.scratch)};break
  }
  const start=performance.now()
  while(v.job&&performance.now()-start<STREAM_SLICE){
    const r=v.job.gen.next()
    if(!r.done)continue
    const k=v.job.k,rows=W*2*W*4
    v.data.set(v.scratch.subarray(k*rows,(k+1)*rows),k*rows)
    v.frames[k]=r.value;v.tex.needsUpdate=true;v.job=null
    const f=r.value
    v.cell[k].set(f.f,f.i,f.j,W);v.c[k].set(...f.centre);v.e1[k].set(...f.e1);v.e2[k].set(...f.e2)
  }
  return {uStreams:v.tex,uStreamCell:v.cell,uStreamC:v.c,uStreamE1:v.e1,uStreamE2:v.e2}
}
// Relief detail (relief.js) at a point of the base ground. plain>0 asks
// terrainHeight for the base alone: the near patch takes its tangent plane
// from the base and adds the detail point by point.
let plain=0,groundBank=4
// While a river network is built its ground is sampled without drainage
// or relief: the network stands on the world's ground, not on itself.
let building=0
export const DRAIN_HELD=2
const networks=new Map()
// How many river networks are held (a test's window on whether an ask built one).
export const drainageHeld=()=>networks.size
// The ground a river network stands on: terrainHeight without the network's valleys or the streams below it,
// as the network's own build reads it (dry: no rivers' water either). Drainage cuts land down to the sea's level
// and never below, so an ask whether a place is land or sea reads this, and builds no network to answer.
export function baseGround(direction,kind,seed,radiusKm,mapped,climate=0){
  const outer=groundBank
  building++
  try{return terrainHeight(direction,kind,seed,radiusKm,mapped,climate,0,true)}
  finally{building--;groundBank=outer}
}
// A table is the network of one ground: the world's seed and size, and the
// plates switch, which moves that ground. Relief and drainage do not: the
// build reads the ground without them.
const groundKey=(seed,radiusKm)=>seed+'/'+radiusKm+(elevated('plates')?'/plates':'')
function drainageTable(seed,radiusKm) {
  const key=groundKey(seed,radiusKm)
  let data=networks.get(key)
  if(data)return data
  // (the build asks the ground inside an outer ask: that ask's bank is put back after it)
  const outer=groundBank
  building++
  try{data=buildDrainage((x,y,z)=>terrainHeight({x,y,z},1,seed,radiusKm,false,0,0,true)*radiusKm*1000,seed,0)}
  finally{building--;groundBank=outer}
  // A table is 24 MiB (6 x 512 x 512 nodes, four floats each): two are held,
  // the world in view and the one before it.
  if(networks.size>=DRAIN_HELD)networks.delete(networks.keys().next().value)
  networks.set(key,data)
  return data
}
// The network as the shader reads it, in the uDEM unit (only Earth's grid
// uses that unit, and Earth has no network).
const drainageTextures=new Map()
export function drainageSampler(T,o) {
  if(!elevated('drainage')||!o||o.k!==1||o.map)return null
  const key=groundKey(o.seed,o.r)
  let tex=drainageTextures.get(key)
  if(!tex){
    tex=new T.DataTexture(drainageTable(o.seed,o.r),DRAIN_W,DRAIN_H,T.RGBAFormat,T.FloatType)
    tex.minFilter=tex.magFilter=T.NearestFilter;tex.generateMipmaps=false;tex.needsUpdate=true
    if(drainageTextures.size>=DRAIN_HELD){drainageTextures.values().next().value.dispose();drainageTextures.delete(drainageTextures.keys().next().value)}
    drainageTextures.set(key,tex)
  }
  return tex
}
const lattice=(i,j)=>terrainPixels[index(i,j)]/255
const phase64=new Float64Array(RELIEF_OCTAVES*3)
function reliefGround(x,y,z,kind,s,radiusKm,H,base,level,sand=0,footprint=0,forms=null,climate=0,seed=0,baseFall=null) {
  const zr=base/H,m=radiusKm*1000
  const mountain=kind===1?smooth(.105,.47,zr):smooth(.092,.34,zr),region=noise(x*9+s,y*9-s,z*9+2*s)
  // Elevation 'lavafields': a molten world's ground (lavafields.js), held flat at its seas and on its volcanoes.
  const N=f=>noise(x*f+s,y*f-s,z*f+2*s)
  const character=kind===2&&climate>1100?lavaCharacter(zr,mountain,region,climate,volcanoReach(x,y,z,seed,radiusKm),lavaSeaNoise(N(5.43),.53*N(27)+.26*N(83)+.17*N(201))):reliefCharacter(kind,zr-(kind===1?level/H:0),mountain,region)
  character.amp*=smooth(.072,1.68,groundBank)
  // Elevation 'dunes': the world's share of sand sea (dunes.js), which relief.js lays on its flat provinces.
  character.sand=sand
  // Elevation 'landforms': what the world's ground carries (landforms.js).
  character.forms=forms
  // and on ice, the base ground's slope for its glaciers (terrainHeight's baseSlope)
  if(baseFall)character.baseFall=baseFall
  return {h:reliefAt(reliefPhase(x*m,y*m,z*m,phase64),lattice,character,[x,y,z],footprint),character}
}
function baseHeight(n,o,tide) {
  plain++
  try{return terrainHeight(n,o.k,o.seed,o.r,!!o.map,o.eq||o.temp||0,tide)}finally{plain--}
}

// Match the tangent chart used by the ray tracer. The world-space scatter
// pass asks for a point's visible height in metres, relative to the ground
// below the viewer. Overhangs, trees and rocks can share a stable datum.
function patchField(x,y) {
  return read(Math.floor(x)+cubic(fract(x)),Math.floor(y)+cubic(fract(y)),0)*2-1
}
function patchBlock(x,y,density) {
  const i=Math.floor(x),j=Math.floor(y)
  const a=terrainPixels[index(i,j)]/255,b=terrainPixels[index(i,j)+1]/255
  const c=terrainPixels[index(i+87,j+153)]/255,d=terrainPixels[index(i+87,j+153)+1]/255
  const r=.237*smooth(1-density,1,c)
  if(r<=0)return 0
  let u=fract(x)-.5-(a-.5)*.42,v=fract(y)-.5-(b-.5)*.42
  v+=u*(d-.5)*.86
  u*=1+.76*b
  let edge=Math.max(Math.abs(u*.82+v*.29),Math.abs(v*1.12-u*.24),Math.abs(u*.68-v*.68))
  edge=mix(edge,Math.sqrt(u*u+v*v),.25+.36*b)
  if(edge>=r*1.25)return 0
  const fracture=patchField(x*11.6,y*11.6)+.48*patchField(x*28.3,y*28.3)
  edge+=r*.127*fracture
  const rim=Math.max(0,r-edge),cap=r*(.22+.78*d-.12*fracture)+(u*(a-.5)+v*(b-.5))*.76
  const wear=Math.sqrt(rim*(r+edge))*(.38+.53*a)
  return Math.max(0,Math.min(cap,mix(rim*1.84,wear,.28+.58*b)))
}
// A short overlap makes both the value and slope periodic across chart
// boundaries. Blend only near joins, retaining all interior detail.
function patchHeight(x,y,d,peak,sand,desert) {
  x=fract(x/8192)*8192;y=fract(y/8192)*8192
  const wx=smooth(8096,8192,x),wy=smooth(8096,8192,y)
  const row=v=>{const z=patchAt(x,v,d,peak,sand,desert)
    return wx?mix(z,patchAt(x-8192,v,d,peak,sand,desert),wx):z}
  const h=row(y)
  return wy?mix(h,row(y-8192),wy):h
}
function patchAt(x,y,d,peak,sand,desert) {
  const u=.8*x-.6*y,v=.6*x+.8*y
  const broad=patchField(u/112+12,v/112+12),ridge=patchField(x/37+32,y/37+32)
  const drift=patchField(u/11.7,v/11.7)+.34*patchField(x/5.32,y/5.32)
  const wind=Math.sin(x*.095+y*.187+drift*.73+ridge*.6)
  // With relief on, the world-anchored octaves (relief.js) carry the swells
  // at every distance; the patch keeps its stones, dunes and sand ripples.
  const swells=!elevated('relief')
  let height=swells?(broad*5.8+ridge*2.4+drift*.43)*(1+2.4*peak):0
  if(desert>.01){
    const phase=x*.105+y*.041+.76*Math.sin(v*.052)+1.24*broad+.31*ridge
    const lee=Math.sin(phase+.56*Math.sin(phase-.75))
    const dune=lee*(3.04+1.07*broad)+.71*Math.sin(.87*phase+y*.166+.81*ridge)
    height=mix(height,height*.55+dune,desert)
  }
  height+=sand*(wind*.65+wind*wind*.21)-(swells?Math.abs(ridge+.22*drift)*(.65+4.1*peak):0)
  if(d<490) {
    const talus=Math.max(.075,Math.min(.65,.29+.27*ridge+.25*drift-.13*sand))
    const wobble=patchField(x/1.6,y/1.6)
    const exposure=smooth(-.63,.56,broad*.48+ridge+.55*drift)
    const fault=patchBlock(u/8.3+4.2+.048*wobble+.47*ridge,v/8.3+4.2+.083*drift+.29*broad,talus)
    height+=fault*(1.3+2.45*exposure)*(1-.83*desert)+.104*wobble
    if(d<92) {
      const cut=patchField(u/.34,v/.34),blend=1-smooth(41,92,d)
      height+=blend*((.42+.75*exposure)*(1-.72*desert)*patchBlock(x/1.71+5+.081*wobble+.39*drift,y/1.71+5+.048*cut-.24*ridge,talus+.17)+.027*cut)
      if(d<24)height+=.17*(1-.86*desert)*(1-smooth(12,24,d))*patchBlock(u/.41+.12*cut,v/.41+.5*wobble,talus+.04)
    }
  }
  return height
}
const patchCache=new WeakMap()
export function terrainPatch(v) {
  if(patchCache.has(v))return patchCache.get(v)
  const o=v.obj,up=v.eye.clone().normalize(),radius=o.r*1000
  const H=Math.min(.024,(o.k===1?8.5:o.k===2?10:6)/o.r)
  const sample=n=>baseHeight(n,o,v.tide||0)
  const ground=sample(up),eps=H*(v.hotEdge?.(0,0,0)<260?.0012:o.id==='s3'?.0028:.032)
  const tx=up.clone().cross(Math.abs(up.y)>.8?{x:1,y:0,z:0}:{x:0,y:1,z:0}).normalize()
  const ty=up.clone().cross(tx)
  const grade=t=>(sample(up.clone().addScaledVector(t,eps))-sample(up.clone().addScaledVector(t,-eps)))/(.000000001+2*eps)
  const marsh=v.marsh??marshAt(o,up)
  const dryWeight=1-(marsh?.weight||0)
  const slope=tx.clone().multiplyScalar(grade(tx)).addScaledVector(ty,grade(ty)).multiplyScalar(dryWeight)
  const cell=2**Math.floor(Math.log2(Math.max(1,radius))),scale=cell/radius
  const ax=Math.abs(up.x),ay=Math.abs(up.y),az=Math.abs(up.z)
  const i=ax>ay&&ax>az?'z':'x',j=i==='x'&&ay>az?'z':'y'
  // The tangent chart follows the datum, never the camera's altitude.
  // Compute the tile in doubles before sending the residual to the GPU.
  const origin=k=>fract(up[k]*(1+ground)*cell/8192)*8192+fract(o.seed*.135)*84
  const u=origin(i),w=origin(j)
  const peak=smooth(.13,.53,ground/H),desert=v.climate?.desert||0,sand=o.k===2?.66:desert
  const hotEdge=up.clone().set(9999,0,0)
  if(v.hotEdge){
    const chart=(u,vv)=>{
      const p=up.clone().set(0,0,0),k=i==='z'?'x':j==='z'?'y':'z'
      p[i]=u/scale;p[j]=vv/scale;p[k]=-p.dot(up)/up[k]
      return v.hotEdge(p.x,p.y,p.z)
    }
    hotEdge.set(chart(0,0),(chart(1,0)-chart(-1,0))*.5,(chart(0,1)-chart(0,-1))*.5)
  }
  const base=patchHeight(u,w,0,peak,sand,desert)*smooth(-4,8,hotEdge.x)
  const limit=(v.ventKm?.005*v.ventKm/o.r:o.id==='s3'&&ground*o.r>3.7?.028/o.r:H*.04)*cell
  // Relinquish the sub-metre residual as the dominant face changes.
  // The continuous spherical terrain and its tangent slope remain.
  const dominant=Math.max(ax,ay,az)
  const second=ax+ay+az-dominant-Math.min(ax,ay,az)
  const edge=smooth(0,150,(dominant-second)*radius)
  const fade=dryWeight*edge*(1-smooth(H*.013,H*.025,v.clearance))
  // Relief detail at a point less its value under the eye, unfaded: the
  // same ground the shader draws at that point.
  const reliefH=u=>reliefGround(u.x,u.y,u.z,o.k,fract(o.seed*(35/2048))*13,o.r,H,baseHeight(u,o,v.tide||0),(v.tide||0)/radius,worldSand(o.k,o.seed,o.r,o.eq||o.temp||0),0,formsOf(o.k,o.seed,o.r,o.eq||o.temp||0),o.eq||o.temp||0,o.seed).h
  const reliefOn=elevated('relief')&&!o.map&&!(o.k===2&&(o.eq||o.temp||0)>1100&&!elevated('lavafields'))
  const here=reliefOn?reliefH(up):0
  const relief=reliefOn?(x,y,z)=>reliefH(up.clone().multiplyScalar(radius).add({x,y,z}).normalize())-here:null
  // Elevation 'true-ground': the world's own base ground at an offset, in
  // metres over the ground under the eye, the same at every eye position and
  // height, in place of a plane through the eye's foot (which moved hills by
  // 10 to 21 m as they were passed: docs/superpowers/evidence/terrain-from-the-air/).
  // A height is asked along the vertical through the offset: read once under
  // the offset, then again where that height puts the ground (on a steep wall
  // the second read moves it by up to a quarter of a metre).
  const trueGround=elevated('true-ground')
  const rise=(x,y,z)=>{
    const d2=x*x+y*y+z*z
    if(d2<1e-12)return 0
    const foot=up.clone().multiplyScalar(radius*(1+ground)).add({x,y,z})
    const first=(sample(foot.clone().normalize())-ground)*radius
    return (sample(foot.addScaledVector(up,first-.5*d2/radius).normalize())-ground)*radius
  }
  function height(x,y,z) {
    const d2=x*x+y*y+z*z,h=trueGround?rise(x,y,z):x*slope.x+y*slope.y+z*slope.z
    const d=Math.sqrt(d2+(h-radius*v.clearance)**2)*scale
    const weight=fade*(1-smooth(limit*.48,limit,d))
    const du=(i==='x'?x:z)*scale,dv=(j==='y'?y:z)*scale
    const local=weight>0?patchHeight(u+du,w+dv,d,peak,sand,desert)*smooth(-4,8,hotEdge.x+du*hotEdge.y+dv*hotEdge.z)-base:0
    return h-.5*d2/radius+weight*local/scale+(relief?relief(x,y,z):0)
  }
  const patch={hotEdge,up,slope,height,ground,peak,scale,u,v:w,i,j,fade,edge}
  patchCache.set(v,patch)
  return patch
}


// A map pixel for Earth is provided as 8-bit sRGB from an unflipped
// thumbnail. On generated worlds use the very same climate fields as land.
export function forestCover(v,rgb) {
  const o=v.obj
  if(!o||o.k!==1)return 0
  const n=v.eye.clone().normalize(),lat=Math.abs(n.y)
  const h=terrainHeight(n,o.k,o.seed,o.r,!!o.map),z=h/Math.min(.024,8.5/o.r)
  if(z>.52||lat>.94)return 0
  const treeline=1-smooth(.218,.495,z)
  if(o.map){
    if(!rgb)return 0
    const [r,g,b]=rgb
    const green=smooth(-7,14,g-r)*smooth(4,29,g-b)
    const fertile=1-smooth(137,178,r)
    return green*fertile*treeline*(1-smooth(.89,.94,lat))
  }
  if(h<=0)return 0
  const bank=inlandWater(v)?.edge??1
  if(bank<.008)return 0
  const seed=fract(o.seed*(35/2048))*13
  const N=(f,d=0)=>noise(n.x*f+seed+d,n.y*f-seed+d,n.z*f+2*seed+d)
  const geology=N(27)*.53+N(83)*.26+N(201)*.17
  const climate=o.eq||o.temp||0
  const warm=climate>0?smooth(182,327,climate):.5
  const warmth=warm+.24-.89*lat*lat-.94*z+.094*geology+.18*N(6.1)
  const saltWind=N(5.6),lee=N(15.7,saltWind*.91)
  const rain=.5+.47*saltWind+.22*geology+.08*lee
  const moisture=rain-.17*Math.cos((lat-.46)*12)-.28*Math.max(0,warmth-.5)
  return smooth(.008,.037,bank)*smooth(.19,.58,moisture)*smooth(.025,.247,warmth)*treeline*smooth(.003,.016,z)
}

const noRiver={uBasins:new Float32Array(24),uDownstream:new Float32Array(24)}
// Select uplands and downhill spillways on the unmodified terrain once
// per generated world. The six catchments use the same tangent projections
// in the fragment shader and navigation. Water levels are in relief units.
const catchments=new Map()
function basins(seed,radius) {
  const key=seed+'/'+radius
  if(catchments.has(key))return catchments.get(key)
  const H=Math.min(.024,8.5/radius)
  const uBasins=new Float32Array(24),uDownstream=new Float32Array(24)
  // Select drainage from regional relief so an uplifted spur cannot relocate a watershed.
  const sample=(x,y,z)=>terrainHeight({x,y,z},1,seed,radius,false,0,0,true,true)/H
  const data={uBasins,uDownstream}
  if(catchments.size>=32)catchments.delete(catchments.keys().next().value)
  catchments.set(key,data)
  let count=0
  for(let i=0;i<1350&&count<6;i++) {
    // Pelara's first cirque lies on a chosen sunlit mountain flank.
    const first=i===0&&seed===614
    const a=first?-44*Math.PI/180:6.283185307*fract(seed*.357+i*.618033989)
    const b=first?-13.5*Math.PI/180:1.71*(fract(seed*.731+i*.754877666)-.5)
    const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b)
    const x=ca*cb,y=sb,z=sa*cb
    const h=sample(x,y,z)
    if(h<.186||h>.57)continue
    let near=false
    for(let k=0;k<count*4;k+=4)if(x*uBasins[k]+y*uBasins[k+1]+z*uBasins[k+2]>.98)near=true
    if(near)continue
    let best=0,outlet
    for(let k=0;k<16;k++) {
      const az=k*Math.PI/8,dir=Math.sin(az),ns=Math.cos(az)
      const dx=-sa*dir-ca*sb*ns,dy=cb*ns,dz=ca*dir-sa*sb*ns
      const at=t=>sample(x+dx*H*t,y+dy*H*t,z+dz*H*t)
      const end=at(14),mid=at(7),d=h-end
      if(d<.028||mid<.018)continue
      const merit=d-.86*Math.abs(mid-(h+end)*.5)
      if(merit>best){best=merit;outlet=[dx,dy,dz,end]}
    }
    if(!outlet)continue
    const level=Math.max(.066,h-.107),bottom=Math.max(.002,Math.min(level-.04,outlet[3]-.043))
    uBasins.set([x,y,z,level],count*4)
    uDownstream.set([outlet[0],outlet[1],outlet[2],bottom],count*4)
    count++
  }
  return data
}
const noPlates={uPlateSite:new Float32Array(PLATE_MAX*4),uPlateSpin:new Float32Array(PLATE_MAX*3),uPlateCount:0}
export function plateUniforms(o) {
  if(!elevated('plates')||!o||o.map||![0,1,2,6].includes(o.k))return noPlates
  const set=plateSet(o.seed,o.r,o.k)
  return {uPlateSite:set.site,uPlateSpin:set.spin,uPlateCount:set.count}
}
const reliefStill={uReliefPhase:new Float32Array(RELIEF_OCTAVES*3),uReliefCharacter:[0,0,1],uReliefGround:0,uReliefPixel:.001,uReliefSand:0,...formUniforms(null)}
// The point of the datum under the eye: each octave's lattice position
// there in doubles, and the detail's character and height there.
export function reliefUniforms(v) {
  const o=v?.obj
  if(!elevated('relief')||!o||!v.eye||o.map||![0,1,2,6].includes(o.k)||o.k===2&&(o.eq||o.temp||0)>1100&&!elevated('lavafields'))return reliefStill
  const l=Math.hypot(v.eye.x,v.eye.y,v.eye.z),x=v.eye.x/l,y=v.eye.y/l,z=v.eye.z/l,m=o.r*1000
  const H=Math.min(.024,(o.k===1?8.5:o.k===2?10:6)/o.r),level=(v.tide||0)/m
  const base=baseHeight({x,y,z},o,v.tide||0)
  const sand=worldSand(o.k,o.seed,o.r,o.eq||o.temp||0)
  const forms=formsOf(o.k,o.seed,o.r,o.eq||o.temp||0)
  const here=reliefGround(x,y,z,o.k,fract(o.seed*(35/2048))*13,o.r,H,base,level,sand,0,forms,o.eq||o.temp||0,o.seed)
  const c=here.character
  return {uReliefPhase:reliefPhase(x*m,y*m,z*m),uReliefCharacter:[c.amp,c.crease,c.fine],uReliefGround:here.h,uReliefPixel:2*(v.scale?.y||.4)/(v.h||1080),uReliefSand:sand,...formUniforms(forms)}
}
// The slope of the relief detail at a planet-local direction, metres per
// metre along the ground, as a vector tangent to it: the CPU twin of
// trReliefSlope (the same three sums, the same reach). Zero with relief off.
export function reliefSlope(direction,o,tide=0,footprint=0) {
  if(!elevated('relief')||!o||o.map||![0,1,2,6].includes(o.k)||o.k===2&&(o.eq||o.temp||0)>1100&&!elevated('lavafields'))return {x:0,y:0,z:0}
  const l=Math.hypot(direction.x,direction.y,direction.z),x=direction.x/l,y=direction.y/l,z=direction.z/l,m=o.r*1000
  const H=Math.min(.024,(o.k===1?8.5:o.k===2?10:6)/o.r)
  const {character}=reliefGround(x,y,z,o.k,fract(o.seed*(35/2048))*13,o.r,H,baseHeight({x,y,z},o,tide),tide/m,worldSand(o.k,o.seed,o.r,o.eq||o.temp||0),0,formsOf(o.k,o.seed,o.r,o.eq||o.temp||0),o.eq||o.temp||0,o.seed)
  let ex=y*.48-z*.82,ey=z*.31-x*.48,ez=x*.82-y*.31
  const el=Math.hypot(ex,ey,ez);ex/=el;ey/=el;ez/=el
  const nx=y*ez-z*ey,ny=z*ex-x*ez,nz=x*ey-y*ex,reach=Math.max(.12,.75*footprint),up=[x,y,z]
  const at=(dx,dy,dz)=>reliefAt(reliefPhase(x*m+dx,y*m+dy,z*m+dz,phase64),lattice,character,up,footprint)
  const c=at(0,0,0),a=(at(ex*reach,ey*reach,ez*reach)-c)/reach,b=(at(nx*reach,ny*reach,nz*reach)-c)/reach
  return {x:ex*a+nx*b,y:ey*a+ny*b,z:ez*a+nz*b}
}
// What the ground's shape says at a planet-local direction (groundfields.js): the detail's slope as
// reliefSlope gives it, how steep that is, its crest (+1 a sharp crest, -1 a sharp hollow), the share of
// bare rock that follows, and where the point stands on the world's landforms (landforms.js's marks).
// The CPU twin of the shader's trReliefCurve: five sums a reach apart. Null with relief off.
const curve=[0,0,0]
export function reliefFields(direction,o,tide=0,footprint=0) {
  if(!elevated('relief')||!o||o.map||![0,1,2,6].includes(o.k)||o.k===2&&(o.eq||o.temp||0)>1100&&!elevated('lavafields'))return null
  const l=Math.hypot(direction.x,direction.y,direction.z),x=direction.x/l,y=direction.y/l,z=direction.z/l,m=o.r*1000
  const H=Math.min(.024,(o.k===1?8.5:o.k===2?10:6)/o.r)
  const {character}=reliefGround(x,y,z,o.k,fract(o.seed*(35/2048))*13,o.r,H,baseHeight({x,y,z},o,tide),tide/m,worldSand(o.k,o.seed,o.r,o.eq||o.temp||0),0,formsOf(o.k,o.seed,o.r,o.eq||o.temp||0),o.eq||o.temp||0,o.seed)
  let ex=y*.48-z*.82,ey=z*.31-x*.48,ez=x*.82-y*.31
  const el=Math.hypot(ex,ey,ez);ex/=el;ey/=el;ez/=el
  const nx=y*ez-z*ey,ny=z*ex-x*ez,nz=x*ey-y*ex,reach=Math.max(.12,.75*footprint),up=[x,y,z],marks={}
  const at=(dx,dy,dz,into=null)=>reliefAt(reliefPhase(x*m+dx,y*m+dy,z*m+dz,phase64),lattice,character,up,footprint,0,into)
  const centre=at(0,0,0,marks)
  curveOf(centre,at(ex*reach,ey*reach,ez*reach),at(-ex*reach,-ey*reach,-ez*reach),at(nx*reach,ny*reach,nz*reach),at(-nx*reach,-ny*reach,-nz*reach),reach,curve)
  const steep=Math.hypot(curve[0],curve[1]),crest=crestOf(curve[2],reach)
  return {slope:{x:ex*curve[0]+nx*curve[1],y:ey*curve[0]+ny*curve[1],z:ez*curve[0]+nz*curve[1]},steep,crest,rock:rockShare(steep,crest),marks,reach}
}
export function drainage(o) {
  return o.k===1&&!o.map?basins(o.seed,o.r):noRiver
}
function river(x,y,z,seed,radius,H,land) {
  if(land<=0)return null
  const {uBasins:r,uDownstream:s}=basins(seed,radius)
  for(let i=0;i<24;i+=4) {
    const a=r[i],b=r[i+1],c=r[i+2],level=r[i+3]
    if(!level||x*a+y*b+z*c<1-167*H*H)continue
    const dx=s[i],dy=s[i+1],dz=s[i+2]
    const u=(x*dx+y*dy+z*dz)/H
    const v=(x*(b*dz-c*dy)+y*(c*dx-a*dz)+z*(a*dy-b*dx))/H
    const phi=fract(seed*.0625)*6+i*.877
    const bend=.27*Math.sin(1.31*u+phi)+.133*Math.sin(3.16*u+.64*phi)+.047*Math.sin(6.94*u)
    const gr=read((u*.106+phi)*512-.5,(v*.106+phi)*512-.5,3)-.55
    const w=v-bend-.078*gr-.019*Math.sin(12*u+phi)
    const lake=Math.sqrt(u*u*.23+w*w)-.467-.299*gr
    const pool=Math.hypot((u-14)*.66,w)-.341-.167*gr
    const channel=Math.abs(w)-.041-.013*Math.sin(u*2.75+phi)-.044*gr
    const edge=Math.min(lake,pool,Math.max(channel,-u,u-14))
    if(edge>=1.68)continue
    const water=mix(level,s[i+3],smooth(1.21,13.18,u))
    const bank=Math.max(0,edge)
    const grade=.035+.18*smooth(.04,.73,bank)+.064*gr+.022*Math.sin(u*1.63+phi)
    const slope=bank*Math.max(.016,grade)
    return {edge,water,h:mix(water+slope,land,smooth(.072,1.68,bank))}
  }
  return null
}
export function inlandWater(v) {
  const o=v.obj
  if(o.k!==1||o.map)return null
  const n=v.eye.clone().normalize()
  return river(n.x,n.y,n.z,o.seed,o.r,Math.min(.024,8.5/o.r),1)
}


// A number as GLSL reads it: always with a point.
const f=v=>{const t=String(v);return /[.e]/.test(t)?t:t+'.'}
export const terrainGLSL = /* glsl */ `
vec3 trEmission=vec3(0.);
float trFire=0.;
uniform vec4 uVentChart;
uniform vec3 uVentX,uVentY,uHotEdge;
uniform highp sampler2D uTerrainNoise, uDEM, uRelief;
uniform vec3 uTerrainLo,uLocalSlope,uTideAxis;
uniform float uTide;
float trTide(){return uTide/(1000.*uRadius);}
uniform vec4 uBasins[6],uDownstream[6];
uniform float uClearance;
uniform int uTalusTaps;
uniform vec2 uUnderfoot;
uniform vec3 uPatchOrigin;
vec3 trCamera=vec3(0.);
vec3 trLocalSlope=vec3(0.);
vec3 trUp=vec3(0.);
vec2 trPatchOrigin=vec2(0.);
float trCell=1., trSea=0., trSand=0., trPeak=0., trBase=0., trActive=0.${elevated('true-ground')?`, trGround=0., trH=1.`:``};
float trLimit=1.,trLocalFade=0.;
${waveGLSL}

${elevated('exact-taps')?`// Elevation 'exact-taps': the noise the ground's height reads is interpolated here, in full
// precision, never by the GPU's filter, which cuts each weight to 8 bits on most parts: two
// machines drew two grounds, up to 114 m apart, and neither was the CPU's (tests/height-gpu.mjs).
// uv in the texture's units, as textureLod takes it.
vec4 trTexel(vec2 uv){
  vec2 p=uv*512.-.5,i=floor(p),f=p-i;
  ivec2 a=ivec2(i);
  return mix(mix(texelFetch(uTerrainNoise,a&511,0),texelFetch(uTerrainNoise,(a+ivec2(1,0))&511,0),f.x),
             mix(texelFetch(uTerrainNoise,(a+ivec2(0,1))&511,0),texelFetch(uTerrainNoise,(a+1)&511,0),f.x),f.y);
}
float trN(vec3 p) {
  vec3 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  ivec2 t=ivec2(i.xy)+ivec2(37,17)*int(mod(i.z,512.));
  vec2 rg=mix(mix(texelFetch(uTerrainNoise,t&511,0).rg,texelFetch(uTerrainNoise,(t+ivec2(1,0))&511,0).rg,f.x),
              mix(texelFetch(uTerrainNoise,(t+ivec2(0,1))&511,0).rg,texelFetch(uTerrainNoise,(t+1)&511,0).rg,f.x),f.y);
  return mix(rg.x,rg.y,f.z)*2.-1.;
}`:`float trN(vec3 p) {
  vec3 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  vec2 uv=(i.xy+vec2(37.,17.)*mod(i.z,512.)+f.xy+.5)/512.;
  vec2 rg=textureLod(uTerrainNoise,uv,0.).rg;
  return mix(rg.x,rg.y,f.z)*2.-1.;
}`}
vec3 trWeights(vec3 n) {
  vec3 a=n*n;
  a=a*a*a;
  return a/(a.x+a.y+a.z);
}
${erosionGLSL}
${rangeGLSL}
${elevated('plates')?plateGLSL:``}${elevated('relief')?reliefGLSL:``}${elevated('landforms')&&elevated('relief')?groundFieldsGLSL:``}${elevated('drainage')?drainageGLSL:``}${elevated('streams')&&elevated('drainage')?streamsGLSL+`
// Metres one height sample stands for, for streams: the march, the shading
// and each ridge tap set it before they ask trHeight (streams.js's foot).
float trStreamFoot=0.;
`:``}${marshGLSL}
vec2 trTri(vec3 w,vec3 uv,float lod) {
  return textureLod(uTerrainNoise,uv.yz,lod).ba*w.x
       + textureLod(uTerrainNoise,uv.zx,lod).ba*w.y
       + textureLod(uTerrainNoise,uv.xy,lod).ba*w.z;
}${elevated('exact-taps')?`
// (the height's own reads of the impact and carving atlases, level 0, interpolated exactly)
vec2 trTriH(vec3 w,vec3 uv) {
  return trTexel(uv.yz).ba*w.x+trTexel(uv.zx).ba*w.y+trTexel(uv.xy).ba*w.z;
}`:``}
${earthGLSL}
float trRelief() {
  float km=uKind==1.?8.5:uKind==2.?10.:6.;
  return min(.024,km/max(1.,uRadius));
}
// Hardware bilinear interpolation can truncate a weight to eight
// fractional bits. On a planetary octave that becomes kilometre-long
// right-angled ledges. Interpolate the lattice in full shader precision.
float contour(vec3 p){
  ivec3 ij=ivec3(floor(p));
  ivec2 t=ij.xy+ivec2(37,17)*ij.z;
  vec3 f=fract(p); f=f*f*(3.-2.*f);
  vec2 a=texelFetch(uTerrainNoise,t&511,0).rg;
  vec2 b=texelFetch(uTerrainNoise,(t+ivec2(1,0))&511,0).rg;
  vec2 c=texelFetch(uTerrainNoise,(t+ivec2(0,1))&511,0).rg;
  vec2 d=texelFetch(uTerrainNoise,(t+ivec2(1))&511,0).rg;
  vec2 v=mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
  return mix(v.x,v.y,f.z)*2.-1.;
}
uniform vec2 uContours[7];
uniform int uOctaves;
float trShelf(vec3 p,vec3 off,float kind) {
  // Erode the edges of continental shelves at increasing spatial frequencies.
  // Rotate the axes between octaves to break up rectangular shorelines.
  float value=0.;
  if (kind==1.) {
    vec3 q=p+vec3(.050,.051,.039)*vec3(contour(p*8.7+off),contour(p*5.2+off),contour(p*11.9+off));
    for(int j=0;j<uOctaves;j++){
      vec2 octave=uContours[j];
      vec3 sampleP=j==0?p:j==2||j==6?q.zxy:j==3||j==5?q.yzx:q;
      value+=octave.y*contour(sampleP*octave.x+off);
    }
    if(abs(value-.13)<.07)value+=(1.-smoothstep(.025,.07,abs(value-.13)))*
       (.0021*trN(p*1729.+off)+.00087*trN(p*4931.+off)+.00036*trN(p*11403.+off)+.000142*trN(p*27713.+off));
  } else {
    value=trN(p*3.1+off)+.46*trN(p*7.4+off)+.23*trN(p*16.2+off)
        +.11*trN(p*41.9+off)+.047*trN(p*116.+off);
  }
  return value;
}
float trBaseLand=0.;
${volcanoGLSL}
vec4 trReach=vec4(0.);
float trBank=4.,trShore=.22,trCarving=0.;
${elevated('drainage')?`// The network's reach whose bank trBank is: metres to its centre line and
// its width (drainage.js). Zero width: the bank is the watershed's.
vec2 trChannel=vec2(0.);
`:``}float trWatershed(vec3 n,float H,float land) {
  for(int i=0;i<uBasinCount;i++) {
    vec4 source=uBasins[i];
    if(source.w<=0.)break;
    if(dot(n,source.xyz)<1.-167.*H*H)continue;
    vec4 outlet=uDownstream[i];
    float u=dot(n,outlet.xyz)/H;
    float v=dot(n,cross(source.xyz,outlet.xyz))/H;
    float phi=fract(uSeed*.0625)*6.+float(i)*3.508;
    float bend=.27*sin(1.31*u+phi)+.133*sin(3.16*u+.64*phi)+.047*sin(6.94*u);
    float grit=${elevated('exact-taps')?`trTexel(vec2(u,v)*.106+phi).a`:`textureLod(uTerrainNoise,vec2(u,v)*.106+phi,0.).a`}-.55;
    float w=v-bend-.078*grit-.019*sin(12.*u+phi);
    float lake=sqrt(u*u*.23+w*w)-.467-.299*grit;
    float pool=length(vec2((u-14.)*.66,w))-.341-.167*grit;
    float channel=abs(w)-.041-.013*sin(u*2.75+phi)-.044*grit;
    float edge=min(min(lake,pool),max(channel,max(-u,u-14.)));
    if(edge>=1.68)continue;
    trBank=edge;trReach=vec4(u,v,phi,source.w-outlet.w);
    float water=mix(source.w,outlet.w,smoothstep(1.21,13.18,u));
    float bank=max(0.,edge);
    float grade=.035+.18*smoothstep(.04,.73,bank)+.064*grit+.022*sin(u*1.63+phi);
    float slope=bank*max(.016,grade);
    return mix(water+slope,land,smoothstep(.072,1.68,bank));
  }
  return land;
}


float trHeight(vec3 n,float H) {
  trBank=4.;trCarving=0.;trReach=vec4(0.);
${elevated('drainage')?`  trChannel=vec2(0.);
`:``}  float seed=fract(uSeed*(35./2048.))*13.;
  vec3 off=seed*vec3(1.,-1.,2.);
  float h=0.,ventActive=0.;
${elevated('plates')?`  vec4 plate=vec4(0.),belt=vec4(0.);
`:``}  bool volcanic=uKind==2.&&uClimate>1100.;
  vec4 vent=volcanic?vcVent(n,ventActive):vec4(0.);
${elevated('lavafields')?lavaVentHoldGLSL:``}  // Each vent completely replaces the old surface in its interior.
  // Avoid evaluating the deep geology again on every ray step there.
  if(vent.z>0.&&length(vent.xy)<vcRun(vent.w)+.004) {
    h=0.;
  }else if(uKind==1. && uMapped>.5) {
    h=max(trTide(),earthGrid(n).x/(1000.*uRadius))/H;
  } else {
    float shelf=trShelf(n,off,uKind);
${elevated('plates')?`    plate=trPlate(n,H);
    belt=trPlateBelt(plate,contour(n*11.+off),contour(n*21.+off),uKind==1.?2.4:5.);
    if(uKind==1.)shelf+=.8*belt.y*smoothstep(-.1,.5,contour(n*38.+off))+.22*belt.x;
`:``}    if(uKind==1.) {
      h=shelf<.13?.25*(shelf-.13):clamp((shelf-.13)*(.25+.73*max(0.,1.-3.*abs(trN(n*6.3+off)))),0.,.78);
${elevated('plates')?`      if(shelf>=.13){
        float land=smoothstep(0.,.035,h);
        h=h*(.4+.6*belt.x)+land*(.17*belt.x-.17*belt.z+.06*belt.w);
        h=max(h,.004*land);
      }
`:``}    } else {
      vec3 w=trWeights(n);
${(elevated('landforms')&&elevated('relief'))?`      float impact=0.;
`:elevated('exact-taps')?`      float impact=1.3*(trTriH(w,n*(.011/H)+seed).x-128./255.)
                 +.24*(trTriH(w,n*(.073/H)+seed).x-128./255.);
`:`      float impact=1.3*(trTri(w,n*(.011/H)+seed,0.).x-128./255.)
                 +.24*(trTri(w,n*(.073/H)+seed,0.).x-128./255.);
`}      h=.21*shelf+.08*trN(n*63.+off)+impact*(uKind==0.?1.:uKind==6.?.39:.23);
${(elevated('landforms')&&elevated('relief'))?`      if(uKind!=1.)h+=trBasins(n,uRadius)/(H*uRadius*1000.);
`:``}${elevated('plates')?`      h+=(uKind==2.?.75:uKind==6.?.4:.15)*(.26*belt.x-.34*belt.z+.05*belt.w);
`:``}    }
  }
  float rugged=uKind==1.?(uMapped>.5?0.:smoothstep(0.,.18,h)):(.26+.74*smoothstep(-.08,.22,h));
  if(rugged>0.) {
    vec3 q=n/H;
    float ridge=.45-abs(trN(q*.24+off)+.33*trN(q*.61+off));
    if (uKind==1.&&h>.105) {
      float freq=exp2(floor(log2(max(1.,uRadius*.04))));
      float carved=${elevated('exact-taps')?`trTriH(trWeights(n),n*freq+seed)`:`trTri(trWeights(n),n*freq+seed,0.)`}.y-128./255.;
      float folded=.36-abs(trN(q*.85+off)+.36*trN(q*2.7+off));
      trCarving=H*smoothstep(.105,.47,h)*.174*carved;
      h+=smoothstep(.105,.47,h)*(.242*ridge+.162*folded+.174*carved);
    }
    h+=rugged*(.109*ridge+.018*trN(q*1.63+off)+.0042*trN(q*6.31+off)+.0011*trN(q*24.6+off));
  }
  if(uMapped<.5&&h>.092){
    float amount=uKind==1.?smoothstep(.092,.365,h):smoothstep(.092,.34,h)*(uKind==2.?.78:uKind==6.?.51:.23);
    h=mountainRange(n.x/H,n.y/H,n.z/H,H,h,seed,amount${elevated('plates')?`,plate.x*plate.z,belt.x`:``});
  }
  if(uKind==1. && uMapped<.5 && h>0.) h=trWatershed(n,H,marshHeight(n,h));
${elevated('drainage')?`  if(uKind==1.&&uMapped<.5&&h>0.){
    // Drainage (drainage.js): the valleys of the world's river network.
    float metres=uRadius*1000.;
    vec4 cut=trDrainage(n,h*H*metres,metres,trTide()*metres,smoothstep(.105,.47,h));
    h-=cut.x/(H*metres);
    if(cut.y<trBank){trBank=cut.y;trChannel=cut.zw;}
  }
`:``}${elevated('streams')&&elevated('drainage')?`  if(uKind==1.&&uMapped<.5&&h>0.){
    // Streams (streams.js): the levels of drainage below the network,
    // each skipped where its spacing is under two of trStreamFoot.
    float metres=uRadius*1000.;
    vec4 cut=trStreams(n,h*H*metres,metres,trStreamFoot);
    h-=cut.x/(H*metres);
    if(cut.y<trBank){trBank=cut.y;trChannel=cut.zw;}
  }
`:``}  if(vent.z>0.) { trBaseLand=h; h+=volcanoDisplacement(vent); }
  return H*clamp(h,uKind==1.?trTide()/H:-1.,1.1);
}

// Geometric detail below the DEM's sample spacing. One chart unit is
// between 1 and 2 metres, with a power-of-two conversion so the high and
// low components of the camera retain their relative phase during flight.
vec2 trPlane(vec3 p) {
  vec3 a=abs(trUp);
  return a.x>a.y && a.x>a.z?p.zy:a.y>a.z?p.xz:p.xy;
}
vec2 trOffset(vec3 p) {
  return trPlane(p-trUp*dot(p,trUp));
}
float trField(vec2 p) {
  // Explicit interpolation prevents sampler precision steps turning into
  // parallel grooves when taking millimetre-scale height differences.
  ivec2 i=ivec2(floor(p));
  vec2 f=fract(p);f=f*f*(3.-2.*f);
  float a=texelFetch(uTerrainNoise,i&511,0).r;
  float b=texelFetch(uTerrainNoise,(i+ivec2(1,0))&511,0).r;
  float c=texelFetch(uTerrainNoise,(i+ivec2(0,1))&511,0).r;
  float d=texelFetch(uTerrainNoise,(i+1)&511,0).r;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y)*2.-1.;
}
// Irregular rock fragments. Intersecting cleavage planes make sloped
// faces with chipped edges, rather than spheres repeated on the surface.
float trBlock(vec2 p,float density) {
  vec2 i=floor(p);
  vec2 ab=textureLod(uTerrainNoise,(i+.5)/512.,0.).rg;
  vec2 cd=textureLod(uTerrainNoise,(i+vec2(87.5,153.5))/512.,0.).rg;
  vec2 q=fract(p)-.5-(ab-.5)*.42;
  q.y+=q.x*(cd.y-.5)*.86;
  q.x*=1.+.76*ab.y;
  float r=.237*smoothstep(1.-density,1.,cd.x);
  float edge=max(max(abs(q.x*.82+q.y*.29),abs(q.y*1.12-q.x*.24)),
                 abs(q.x*.68-q.y*.68));
  edge=mix(edge,length(q),.25+.36*ab.y);
  float height=0.;
  if(edge<r*1.25) {
    float fracture=trField(p*11.6)+.48*trField(p*28.3);
    edge+=r*.127*fracture;
    float rim=max(0.,r-edge);
    float cap=r*(.22+.78*cd.y-.12*fracture)+dot(q,ab-.5)*.76;
    float weathered=sqrt(rim*(r+edge))*(.38+.53*ab.x);
    height=max(0.,min(cap,mix(rim*1.84,weathered,.28+.58*ab.y)));
  }
  return height;
}
vec3 trPatchAt(vec2 p,float range) {
  vec3 samplePatch=vec3(0.);
  if(trSea>.99) {
    float metres=1000.*uRadius/trCell;
    float z=seaHeight((p-trPatchOrigin)*metres,range*metres);
    samplePatch=vec3(z/metres,0.,0.);
  } else {
    vec2 q=mat2(.8,.6,-.6,.8)*p;
    float broad=trField(q/112.+12.);
    float ridge=trField(p/37.+32.);
    float drift=trField(q/11.7)+.34*trField(p/5.32);
    float wind=sin(p.x*.095+p.y*.187+drift*.73+ridge*.6);
    // Crest lines cut across the wider weathered slopes. Limit the added
    // relief to a few metres on plains, reserving tall slopes for highlands.
    float height=${elevated('relief')?`0.`:`(broad*5.8+ridge*2.4+drift*.43)*(1.+2.4*trPeak)`};
    if(uDesert>.01){
      // Long shallow windward flanks steepen into leeward slip faces.
      // Broken ridges cross on two wind axes and flatten on gravel plains.
      float s=dot(p,vec2(.105,.041))+.76*sin(q.y*.052)+1.24*broad+.31*ridge;
      float lee=sin(s+.56*sin(s-.75));
      float dune=lee*(3.04+1.07*broad)+.71*sin(.87*s+p.y*.166+.81*ridge);
      height=mix(height,height*.55+dune,uDesert);
    }
    height+=trSand*(wind*.65+wind*wind*.21);
${elevated('cover')?`    if(uKind==6.){
      // Sastrugi: snow the wind has cut into ridges a few metres long and a hand or two high, sharp to
      // windward, their line wandering as the wind does; they lie where the drift is deep and are gone
      // where the ice is scoured bare (the same drift the cover's layers read: cover.js's coverBare).
      float turn=fract(uSeed*.137)*6.2831853;
      vec2 along=vec2(cos(turn),sin(turn));
      // (the line wanders by an offset across the wind: turning the axes themselves would shear
      // the whole patch, whose coordinates run to thousands)
      vec2 s=vec2(dot(p,along),dot(p,vec2(-along.y,along.x))+2.6*broad+1.2*ridge);
      float cut=trField(vec2(s.x*.21,s.y*.47)+3.7+.8*drift)+.45*trField(vec2(s.x*.52,s.y*1.3)+11.3);
      float crest=1.-min(1.,abs(cut)*1.25);
      float deep=1.-smoothstep(-.5,.6,drift);
      height+=(.17*crest*crest-.05)*deep+.012*trField(vec2(s.x*1.1,s.y*3.4));
    }
`:``}${elevated('relief')?``:`    height-=abs(ridge+.22*drift)*(.65+4.1*trPeak);
`}    float stone=0.;
    if(range<490.) {
      float talus=clamp(.29+.27*ridge+.25*drift-.13*trSand,.075,.65);
      float perturb=trField(p/1.6);
      float exposure=smoothstep(-.63,.56,broad*.48+ridge+.55*drift);
      // Select one of three talus scales per iteration. Keeping a single
      // call site avoids expanding the full chipped-stone shader at each LOD.
      float cut=range<92.?trField(q/.34):0.;
      float detail=1.-smoothstep(41.,92.,range);
      float ledge=0.;
      for(int j=0;j<uTalusTaps;j++){
        if(j==1&&range>=92.||j==2&&range>=24.)break;
        vec2 site=j==0?q/8.3+4.2+vec2(.048*perturb+.47*ridge,.083*drift+.29*broad):
          j==1?p/1.71+5.+vec2(.081*perturb+.39*drift,.048*cut-.24*ridge):
          q/.41+vec2(.12*cut,.5*perturb);
        float block=trBlock(site,talus+(j==0?0.:j==1?.17:.04));
        if(j==0){
          ledge=block;stone=ledge*(1.3+2.45*exposure);
          height+=stone*(1.-.83*uDesert)+.104*perturb;
        }else if(j==1){
          stone=detail*(1.-.72*uDesert)*block;
          height+=stone*(.42+.75*exposure)+detail*.027*cut;
          stone+=ledge;
        }else{
          float gravel=block*(1.-smoothstep(12.,24.,range));
          height+=gravel*.17*(1.-.86*uDesert);
          stone+=gravel;
        }
      }
    }
    samplePatch=vec3(height,smoothstep(.008,.068,stone),drift);
  }
  return samplePatch;
}

${lavaCoordinatesGLSL}
vec3 trPatch(vec2 world,float range) {
  vec2 base=mod(world,8192.);
  vec2 blend=smoothstep(vec2(8096.),vec2(8192.),base);
  int count=trSea>.99?1:blend.y>0.?4:blend.x>0.?2:1;
  vec3 sum=vec3(0.);
  for(int i=0;i<count;i++) {
    vec2 side=vec2(ivec2(i&1,i>>1));
    vec2 w=mix(1.-blend,blend,side);
    float weight=trSea>.99?1.:w.x*w.y;
    if(weight>0.)sum+=weight*trPatchAt(trSea>.99?world:base-side*8192.,range);
  }
  if(uHotEdge.x<740.){
    vec2 d=mod(world-trPatchOrigin+4096.,8192.)-4096.;
    float s=smoothstep(-4.,8.,uHotEdge.x+dot(d,uHotEdge.yz));
    vec3 a=abs(trUp),delta=vec3(d,0.);
    if(a.x>a.y&&a.x>a.z)delta=vec3(-dot(d,trUp.zy)/trUp.x,d.y,d.x);
    else if(a.y>a.z)delta=vec3(d.x,-dot(d,trUp.xz)/trUp.y,d.y);
    else delta.z=-dot(d,trUp.xy)/trUp.z;
    vec2 coord=uVentChart.xy*(uVentChart.z*1000.)+vec2(dot(delta,uVentX),dot(delta,uVentY))*uRadius*1000./trCell;
    if(s<1.){
      vec2 pos=lavaFlow(coord,uVentChart.w,uVentChart.z*1000.);
      vec2 uv=lavaSkin(pos);
      float lod=clamp(log2(max(1.,range*.48)),1.6,8.);
      vec3 skin=textureLod(uGroveShadow,uv,lod).rgb;
      float swell=trField(pos*.19)+.41*trField(pos*.63);
      float crust=.42*(skin.r-.48)+.26*swell;
      sum.xy=mix(vec2(crust*trCell/(uRadius*1000.),0.),sum.xy,s);
    }
  }
  return sum;
}
float trPatchWeight(float range) {
  return trLocalFade*(1.-smoothstep(trLimit*.48,trLimit,range));
}

// Ray trace the nearest surface in local units. Vertical differences are
// relative to the terrain immediately under the camera. This preserves the
// requested clearance even on a rocky outcrop.
float trCloseHit(vec3 rd,float limit,float b) {
  vec2 stepUV=trOffset(rd);
  float incline=b-dot(rd,trLocalSlope);
  float altitude=uClearance*trCell;
  float bend=.5*(1.-b*b)/trCell;
  if(trLocalFade<=0.${elevated('true-ground')?`&&trSea>.99`:``}${elevated('relief')?`&&uReliefCharacter.x<=0.`:``}){
${elevated('true-ground')?`    // At sea the ground is the water's level: a sphere, met in closed form.
    incline=b;
`:``}    float discriminant=incline*incline-4.*bend*altitude;
    if(incline>=0.||discriminant<=0.)return limit;
    return min(limit,2.*altitude/(-incline+sqrt(discriminant)));
  }
  float t=0.,prev=0.,clearance=altitude,closest=limit,error=.0008;
  int budget=int(73.+45.*uQuality);
  // First sample anchors the patch. Ray steps and secant refinement
  // evaluate the same displacement function at different abscissas.
  float hi=0.,dh=0.;
  int refinement=0;
  for(int i=0;i<budget+6;i++) {
    float field=trPatch(trPatchOrigin+t*stepUV,t).x;
    if(i==0)trBase=field;
${elevated('true-ground')?`    // The world's own ground at the ray point, measured from the ground under
    // the eye (trGround), never a plane through the eye's foot: a hill stays
    // where it is as the eye passes or climbs (docs/superpowers/evidence/
    // terrain-from-the-air/). trLocalSlope steers the step alone.
    float rise=trSea>.99?0.:(trHeight(normalize(trCamera+rd*(t/trCell)),trH)-trGround)*trCell;
    float d=altitude+t*(b+t*bend)-rise-(field-trBase)*trPatchWeight(t);`:`    float d=altitude+t*(incline+t*bend)-(field-trBase)*trPatchWeight(t);`}
${elevated('relief')?`    if(uReliefCharacter.x>0.){
      // World-anchored relief, unfaded: metres from the datum under the eye.
      float unit=uRadius*1000./trCell;
      vec3 rel=(rd-trUp*dot(rd,trUp))*(t*unit);
      d-=(trReliefDetail(rel,trUp,uReliefCharacter,t*unit*uReliefPixel,.25*t*unit*.00024)-uReliefGround)/unit;
    }
`:``}    if(d<=0.||refinement>0){
      if(d>0.){prev=t;clearance=d;}else{hi=t;dh=d;}
      float fraction=clearance/max(1.e-9,clearance-dh);
      if(refinement++>=int(2.+uQuality*2.))return mix(prev,hi,fraction);
      t=mix(prev,hi,clamp(fraction,.12,.88));
      continue;
    }
    if(d<max(.00012,t*.00017))return t;
    if(t>0. && d/t<error){error=d/t;closest=t;}
    prev=t;clearance=d;
    float speed=max(${elevated('relief')?`.36`:`.25`},.32-incline+trPeak*.19)${elevated('true-ground')?`+.12`:``};
    float stride=d/speed;
    if(d<.45)stride=min(stride,d*1.09);
    stride=max(stride,.0008+t*.00055);
    float maxStep=max(.36+t*.067,(altitude-trBase*.2)*.66);
    t+=min(maxStep,stride*(1.+.029*max(0.,float(i-43))));
    if(t>=limit||incline>.85||i>=budget)break;
    if(incline>.185+.21*trPeak && d>3.2 && t>5.)break;
  }
  return closest;
}

${elevated('relief')?`// Metres from the datum point under the eye to the datum point under a ray
// point at distance t. The altitude difference comes from the rationalized
// increment, never from subtracting two radii.
vec3 trReliefOffset(vec3 rd,float t,float H){
  float r=length(trCamera),b=dot(trCamera,rd)/r;
  float pr=length(trCamera+rd*t);
  float dh=t*(2.*b*r+t)/(r+pr);
  float start=uClearance>=0.&&r<1.+2.*H?uUnderfoot.x+max(uClearance,1.e-10):r-1.;
  return (rd*t-(trCamera/r)*dh)*(uRadius*1000./(1.+start+dh));
}
`:``}// Use the exact clearance and a rationalized radial increment near the
// surface. Directly subtracting two radii here would erase metre-scale hits.
float tangentRadius(float H) {
 // The small crater rim can be tens of metres away. Resolve its real relief
 // before a tangent plane can mask the opposite wall.
 if(uEarth>.5&&uUnderfoot.x*uRadius>3.7)return .028/uRadius;
 return uVentChart.z>0.?.005*uVentChart.z/uRadius:H*.04;
}
float intersectTerrain(vec3 ro,vec3 rd,float tSphere) {
  trCamera=ro;
  trLocalSlope=vec3(0.);
  trActive=0.;
  float r=length(ro), b=dot(ro,rd);
  bool gaseous=uKind==3. || uKind==4. || uKind==5. || uKind==7.;
  if(gaseous) {
    if(uClearance>=0. && uClearance<.001) {
      float c=uClearance*(2.+uClearance), d=b*b-c;
      if(b>=0. || d<0.) return 1.e8;
      return c/(-b+sqrt(d));
    }
    return tSphere;
  }
  float H=trRelief();
#ifdef ASTRA_ORBIT
  return tSphere;
#else
${elevated('true-ground')?`  // Elevation 'true-ground': the dive does not grow the world. The relief is
  // whole wherever its height spans half a pixel at the planet's edge, and
  // fades only while it is under one (between a quarter and half a pixel),
  // where nobody can see it go: never scaled with the eye's distance.
  float limbPixel=max(1.e-9,sqrt(max(0.,r*r-1.))*uPx);
  float reliefSpan=1.11*H/limbPixel;
  if(reliefSpan<.25) return tSphere;
  float reliefScale=smoothstep(.25,.5,reliefSpan);`:`  if(r>1.48) return tSphere;
  float reliefScale=1.-smoothstep(1.18,1.48,r);`}
  float top=1.11*H*reliefScale;
  float disc=b*b-(r-1.-top)*(r+1.+top);
  if(disc<0. || (r>1.+top && b>=0.)) return 1.e8;
  float t=max(0.,-b-sqrt(disc));
  float end=-b+sqrt(disc);
  bool orbit=r>1.15&&tSphere<1.e7&&-dot(normalize(ro+rd*tSphere),rd)>.22;
  if(orbit)t=tSphere;
  float start=r-1., tangentMix=0.;${elevated('true-ground')?`
  bool anchored=false;`:``}
  if(uClearance>=0. && r<1.+2.*H) {
    vec3 pole=normalize(ro);
    float ground=uUnderfoot.x;
    start=ground+max(uClearance,1.e-10);
    t=0.;${elevated('true-ground')?`
    // The base ground under the eye as the shader computes it: every height
    // near the eye is measured from it, so the CPU's twin and the GPU's cannot
    // disagree at the foot.
    anchored=true;
    trH=H;
    trGround=trHeight(pole,H);`:``}
    if(uClearance<H*.065) {
      // Resolve the nearby tangent plane once per ray. At this scale the
      // atlas and any 8-bit filtered elevation samples are too coarse for
      // differencing height at the sub-metre ray points themselves.
      trLocalSlope=uLocalSlope;
      tangentMix=1.-smoothstep(H*.025,H*.065,uClearance);
      if(uClearance<H*.025) {
        trUp=pole;
        trCell=exp2(floor(log2(max(1.,uRadius*1000.))));
        trPatchOrigin=uPatchOrigin.xy;
        trSea=0.; trSand=uKind==2.?.66:uDesert;
        if(uKind==1.) {
          if(uMapped>.5) {
            vec3 rgb=textureLod(uMap,globeUV(pole),0.).rgb;
            trSea=earthGrid(pole).x<=trTide()*uRadius*1000.?1.:0.;
            trSand=max(uDesert,smoothstep(.045,.21,rgb.r-rgb.b)*smoothstep(.42,.74,rgb.r));
          } else trSea=uUnderfoot.y>.5?2.:(ground<=trTide()+1.e-9?1.:0.);
        }
        trPeak=smoothstep(.13,.53,ground/H);
        trLocalFade=trSea>.99?1.-smoothstep(H*.013,H*.025,uClearance):uPatchOrigin.z;
        float limit=tangentRadius(H)*trCell;
        trLimit=limit;
        float hit=trCloseHit(rd,limit,b/r);
        if(hit<limit) {
          trActive=trPatchWeight(hit);
          return max(1.e-10,hit/trCell);
        }
        t=limit/trCell;
      }
    }
  }
  float lastT=t, lastD=1., nearest=1.e8, tangentError=.0011;
${elevated('relief')?`  bool reliefOn=uMapped<.5&&!(uKind==2.&&uClimate>1100.${elevated('lavafields')?`&&false`:``});
  vec3 reliefFar=vec3(0.,0.,1.),reliefSeed=fract(uSeed*(35./2048.))*13.*vec3(1.,-1.,2.);
`:``}${(elevated('landforms')&&elevated('relief'))?`  // Elevation 'landforms' on ice: the base ground's slope for its glaciers, taken at the ray's first step
  // inside the relief's bound and again every BASE_FALL_REFRESH along it (terrainHeight's baseSlope on the
  // CPU, at the point itself).
  bool baseFallOn=uLandform.y>0.;
  float baseFallT=-1.e9;
  trBaseFall=vec3(0.);
`:``}  // Close to tangency, a few metres of elevation can hide a distant range.
  // Concentrate extra samples there, leaving the nadir and empty sky cheap.
  float grazing=(1.-smoothstep(.04,.42,abs(b)))*(1.-smoothstep(.024,.18,r-1.));
  int steps=int(25.+uQuality*21.+grazing*(29.+66.*uQuality));
  bool inVent=uVentChart.z>0.&&r<1.+H;
  if(inVent)steps+=67;
  if(uEarth>.5&&uUnderfoot.x*uRadius>3.7)steps+=48;
  int refine=0;
  float highT=0.,highD=0.;
  for(int i=0;i<=steps;i++) {
    vec3 point=ro+rd*t;
    float pr=length(point);
    float dh=t*(2.*b+t)/(r+pr);
    float local=tangentMix*(1.-smoothstep(tangentRadius(H),tangentRadius(H)*4.4,t));
    float d=uClearance+dh-t*dot(rd,trLocalSlope);
    if(local<1.${elevated('true-ground')?`||anchored`:``}){
${elevated('streams')&&elevated('drainage')?`      // Streams only lower the ground (their fill stays under a few metres),
      // so far above it the plain height bounds it and streams are skipped;
      // near it they are cut at this step's footprint.
      trStreamFoot=lastD*uRadius*1000.>60.?1e9:t*uRadius*1000.*uPx;
`:``}      float offset=trHeight(point/pr,H)*reliefScale;
      if(orbit)return tSphere-offset/max(.13,-dot(point/pr,rd));
${elevated('true-ground')?`      // Near the ground: the world's ground measured from the ground under the
      // eye at every distance, the rule of the close march, never the eye's
      // tangent plane.
      d=anchored?uClearance+dh-(offset-trGround*reliefScale):start+dh-offset;`:`      d=mix(start+dh-offset,d,local);`}
${elevated('relief')?`      reliefFar=trReliefCharacter(uKind,(offset-(uKind==1.?trTide():0.))/H,uKind==1.?smoothstep(.105,.47,offset/H):smoothstep(.092,.34,offset/H),contour(point/pr*9.+reliefSeed));
      reliefFar.x*=smoothstep(.072,1.68,trBank);
`:``}    }
${elevated('relief')?`    if(reliefOn){
      // The detail stands on the base ground. Far above it only its
      // envelope is subtracted, which keeps the step safe and cheap.
      float metres=uRadius*1000.;
      vec3 character=mix(reliefFar,uReliefCharacter,local);
      float bound=${RELIEF_BOUND.toFixed(1)}*character.x${elevated('dunes')?`+trDuneBound()`:``}${(elevated('landforms')&&elevated('relief'))?`+trFormBound()`:``};
      if(d*metres>2.*bound)d-=bound/metres;
      else{
        vec3 rel=(rd*t-(ro/r)*dh)*(metres/(1.+start+dh));${(elevated('landforms')&&elevated('relief'))?`
        if(baseFallOn&&(t-baseFallT)*metres>${BASE_FALL_REFRESH.toFixed(1)}){
          baseFallT=t;
          vec3 n=point/pr,e=normalize(cross(n,vec3(.31,.82,.48))),q=cross(n,e);
          float k=${BASE_FALL_REACH.toFixed(1)}/metres;
          trBaseFall=(e*(trHeight(normalize(n+e*k),H)-trHeight(normalize(n-e*k),H))+q*(trHeight(normalize(n+q*k),H)-trHeight(normalize(n-q*k),H)))*(metres/${(2*BASE_FALL_REACH).toFixed(1)});
        }`:``}
        float detail=trReliefDetail(rel,point/pr,character,t*metres*uReliefPixel,.25*t*.00024*metres);
        d-=(detail-${elevated('true-ground')?`(anchored?uReliefGround:0.)`:`local*uReliefGround`})*reliefScale/metres;
      }
    }
`:``}    if(refine>0){
      if(d>0.){lastT=t;lastD=d;}else{highT=t;highD=d;}
      if(--refine>0&&highT-lastT>max(1.e-9,t*.00032)){
        t=mix(lastT,highT,clamp(lastD/max(lastD-highD,1.e-12),.21,.79));continue;
      }
      return max(1.e-10,mix(lastT,highT,lastD/max(lastD-highD,1.e-12)));
    }
    if(d<0.) {
      float root=mix(lastT,t,lastD/max(lastD-d,1.e-12));
      if(${elevated('true-ground')?`(local==0.||anchored)`:`local==0.`}&&uQuality>.48&&-d>max(2.e-9,t*.00006)){
        highT=t;highD=d;t=inVent?mix(lastT,t,.5):root;refine=inVent?5:2;continue;
      }
      return max(1.e-10,root);
    }
    if(d<max(1.e-10,t*.00024)) return max(t,1.e-10);
    if(d<t*tangentError) { nearest=t; tangentError=d/t; }
    float slope=(b+t)/pr;
    if(((slope>.62 && uEarth<.5) || t>end) && d>0.) break;
    lastT=t; lastD=d;
    float speed=max(.084,abs(slope-local*dot(rd,trLocalSlope))+.066);
    if(uKind==2. && uClimate>1100.)speed=max(speed,.62*(1.-smoothstep(6.,17.,float(i)))-slope);
    float boost=1.+mix(.074,.025,grazing)*max(0.,float(i-8));
    float reach=min(d/speed*boost,max(d*2.7,t*mix(.52,.29,grazing)));
    // Resolve the arc all the way to the relief envelope. At grazing
    // incidence the far bound can be hundreds of kilometres away.
    float remaining=max(1.,float(steps-i));
    float minStep=min(H*.155,(end-t)/remaining)*smoothstep(10.,36.,float(i))*grazing;
    // Resolve real 30 m ridges where the regional surface is active.
    if(uEarth>.5&&uUnderfoot.x*uRadius>3.7){
      float high=smoothstep(.021,.093,t);
      float bounded=max(5.5/(uRadius*1000.),.443*d);
      float extend=smoothstep(39.,min(118.,float(steps)),float(i))*smoothstep(.0003,.009,t);
      reach=min(reach,bounded+t*(mix(.00145,.29,high)+.024*extend));
      minStep=min(minStep,bounded*.18+t*.00078);
    }
    if(inVent&&t<uVentChart.z*2.36/uRadius){
      float unit=uVentChart.z/uRadius;
      vec2 q=uVentChart.xy+vec2(dot(rd,uVentX),dot(rd,uVentY))*(t/unit);
      float shore=vcShore(q,uVentChart.w);
      float wall=vcWall(uVentChart.w);
      float safe=max(.0019,max(.083*wall,.305*abs(shore-.77*wall)));
      float stepMax=unit*max(safe,.062*d/unit);
      reach=min(reach,stepMax);
      minStep=min(minStep,stepMax*.4);
    }
    t+=max(reach,minStep);
    if(i>=steps) break;
  }
  return nearest;
#endif
}

vec3 trMap(vec3 n,float footprint) {
  vec2 uv=globeUV(n);
  vec2 size=vec2(textureSize(uMap,0));
  float area=size.x*size.y*.05066/max(.025,length(n.xz));
  float lod=log2(max(1.,sqrt(area)*footprint));
  vec3 c=textureLod(uMap,uv,lod).rgb;
  return c*c*(.82+.18*c);
}

// Differential rotation plus a localized anticyclone for procedural giants.
// The atlas already contains the large vortices on the Solar System giants.
vec3 trGas(vec3 n,vec3 mapped,float pixel,float parentSeed,float parentMapped,float parentClimate,vec3 parentColor,float parentKind) {
  float seed=fract(parentSeed*.071);
  float phi=asin(clamp(n.y,-1.,1.));
  float flowRate=parentMapped>.5||parentSeed!=uSeed?1.:uCirrus.y;
    float pace=parentMapped>.5?1.:(.67+.42*fract(seed*17.))*(.75+.25*flowRate);
  float bands=phi*58.*pace+seed*50.;
  float shear=.3*sin(bands)+.12*sin(2.23*bands)+.05*sin(bands*3.17);
  float theta=atan(n.z,n.x)+.06*shear+uTime*.00016*shear*flowRate;
  theta+=.068*shear*sin(.000064*uSkyTime*flowRate);
  float storm=0.;
  if(parentMapped<.5) {
    // Several interacting pressure cells deform both the pigment bands
    // and the fine-scale turbulence that would otherwise slide over them.
    for(int i=0;i<uLoops.x;i++) {
      float j=float(i);
      float longi=6.283*fract(seed+j*.382);
      float lat=(fract(seed*16.+j*.653)-.5)*1.79;
      float d=theta-longi;
      vec2 q=vec2(atan(sin(d),cos(d))*cos(lat),(phi-lat)*1.63);
      float r2=dot(q,q)*(i==0?21.:45.+11.*j);
      if(r2>5.)continue;
      float angle=(lat>0.?1.:-1.)*(5.85+.95*sin(seed*9.+j))*exp(-r2);
      float c=cos(angle),s=sin(angle);
      vec2 turn=mat2(c,s,-s,c)*q-q;
      theta+=turn.x/cos(lat); phi+=turn.y/1.63;
      storm+=exp(-2.1*r2)*(i==0?1.:-.71);
    }
  }
  vec3 p=vec3(cos(theta)*cos(phi),phi*3.8,sin(theta)*cos(phi));
  p+=.043*vec3(trN(14.*p),trN(9.*p+5.),trN(11.*p+11.));
  float curl=trN(p*4.7+seed)+.53*trN(p*11.+seed*2.);
  if(parentMapped<.5) {
    p.y=pace*p.y+.061*curl;
    p.xz+=vec2(.118,.087)*sin(12.5*p.y+2.*curl);
  }
  float wisps=trN(p*33.)*.52+trN(p*84.)*.28+trN(p*221.)*.16*(1.-smoothstep(.002,.008,pixel));
  float jets=sin(20.*p.y+wisps*.61)+.4*sin(39.3*p.y)+.32*sin(67.4*p.y);
  vec3 albedo=mapped;
  if(parentMapped<.5) {
    float warm=smoothstep(250.,1400.,parentClimate);
    float haze=smoothstep(-.75,.69,trN(3.*p+seed)+wisps*.6);
    vec3 cream=mix(parentColor,vec3(.87,.83,.74),.72);
    vec3 ochre=mix(parentColor*vec3(.89,.54,.4),vec3(.235,.081,.038),warm*.66);
    float tint=smoothstep(-1.24,1.8,jets+.76*wisps+.57*sin(phi*21.+seed)+.88*(haze-.5)+.32*curl);
    albedo=mix(ochre,cream,tint);
    float stormBand=clamp(.82+.27*jets+.47*wisps,.31,1.);
    albedo=mix(albedo,vec3(.49,.123,.058),max(0.,storm)*stormBand);
    if(parentKind==4.) {
      float cloud=smoothstep(.64,1.92,jets+.91*wisps)*smoothstep(.19,.88,haze);
      albedo=mix(parentColor*(.61+.45*haze),cream,.097+.078*jets+.51*cloud);
      albedo*=1.-.61*max(0.,storm)*stormBand;
    }
    albedo=mix(albedo,cream*1.19,max(0.,-storm)*stormBand);
    if(parentKind==5.) albedo=parentColor*(1.+.34*wisps+.12*curl+.056*jets);
    if(parentSeed==uSeed){
      // Relatively clear hot envelopes have fewer reflective bands.
      // Cloud-free regions expose the broad underlying circulation.
      float clearBand=smoothstep(310.,490.,parentClimate)*(1.-smoothstep(1140.,1350.,parentClimate));
      if(parentKind==3.||parentKind==4.){
        float broad=.5+.24*cos(5.*phi+seed*13.+curl*.69)+.13*wisps+.29*storm;
        vec3 flow=parentColor*(.33+.54*broad+.048*jets);
        float pupil=smoothstep(.52,.96,dot(uLight,n));
        flow*=1.-.46*smoothstep(700.,930.,parentClimate)*pupil;
        albedo=mix(albedo,flow,.91*clearBand);
      }
      float veil=.52*uCirrus.x;
      albedo=mix(albedo,parentColor*(1.+.16*curl+.13*wisps),veil);
      if(parentKind==4.)albedo*=mix(vec3(.86,1.,1.1),vec3(1.14,1.04,.98),uCirrus.x);
    }
  }
  float activity=(parentKind==4.?.44:1.);
  float closeUp=1.-smoothstep(.00007,.0018,pixel);
  albedo*=1.+activity*(.023*jets+.118*wisps);
  if(closeUp>0.) {
    float swirl=trN(740.*p)*.55+trN(1723.*p)*.31+trN(4900.*p)*.14;
    albedo*=1.+activity*.28*closeUp*swirl;
  }
  return albedo;
}

// Use binary frequency steps so the split camera origin retains its full
// fractional phase at every scale. Each octave gradually enters its mip tail.
vec3 trMineral(vec2 uv,float lod,float rock) {
  vec2 e=vec2(exp2(lod)/512.,0.);
  vec2 a=textureLod(uTerrainNoise,uv,lod).ba;
  vec2 b=textureLod(uTerrainNoise,uv+e.xy,lod).ba;
  vec2 c=textureLod(uTerrainNoise,uv+e.yx,lod).ba;
  vec2 mixH=vec2(rock,1.);
  return vec3(dot(mixH,b-a),dot(mixH,c-a),a.y-.5+.55*rock*(a.x-128./255.));
}
float trExposure=0.;
// Sample a triangular lattice of transformed scan patches. Every vertex
// owns its own angle and offset, shared by the adjacent triangles. Normal
// XY is transformed back into the common tangent frame before blending.
uniform vec4 uHabitat;
uniform float uSoil,uHerbs;
void trScan(vec2 tile,float footprint,out vec3 tint,out vec2 grad,out float finish){
  vec2 g=mat2(1.,0.,-.57735027,1.15470054)*tile*.82;
  vec2 f=fract(g);
  bool low=f.x+f.y<1.;
  vec3 w=low?vec3(1.-f.x-f.y,f):vec3(f.x+f.y-1.,1.-f.x,1.-f.y);
  w=w*w*(3.-2.*w);
  w/=max(1e-6,w.x+w.y+w.z);
  ivec2 base=ivec2(floor(g));
  vec3 mean=textureLod(uForestFloor,vec2(.5),12.).rgb;
  vec3 col=vec3(0.);grad=vec2(0.);finish=0.;
  float lod=clamp(log2(max(1.,footprint))-.21,0.,12.);
  for(int j=0;j<3;j++){
   if(w[j]<.001)continue;
   ivec2 offset=j==0?ivec2(0):j==1?ivec2(1,0):ivec2(0,1);
   ivec2 at=base+(low?offset:ivec2(1)-offset);
   vec4 seed=texelFetch(uTerrainNoise,(at*ivec2(47,61)+ivec2(int(mod(uSeed,509.))))&ivec2(511),0);
   float theta=seed.r*6.2831853;
   float c=cos(theta),s=sin(theta);
   mat2 turn=mat2(c,s,-s,c);
   float k=.79+.46*seed.g;
   vec2 st=turn*(tile*k)+seed.ba*13.4;
   vec3 paint=textureLod(uForestFloor,st,lod+log2(k)).rgb;
   vec3 surface=textureLod(uForestNormal,st,lod+log2(k)).rgb;
   col+=w[j]*(paint-mean);
   grad+=w[j]*((surface.xy*2.-1.)*turn);
   finish+=w[j]*surface.z;
  }
  float correction=inversesqrt(max(.33,dot(w,w)));
  tint=clamp(mean+col*mix(1.,correction,.88),.01,1.);
  grad*=correction;
}
float trBrine(vec2 p){
  vec2 f=fract(p);
  vec2 best=vec2(5.);
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
   ivec2 k=ivec2(i,j);
   vec2 r=texelFetch(uTerrainNoise,(ivec2(floor(p))+k)&ivec2(511),0).rg;
   vec2 v=vec2(k)+.14+.72*r-f;
   float a=dot(v,v);
   best=vec2(min(a,best.x),min(max(a,best.x),best.y));
  }
  return sqrt(best.y)-sqrt(best.x);
}
vec4 trStone(vec3 n,vec3 weights,vec3 travel,float pixel,float mountain) {
  float freq=exp2(floor(log2(max(1.,uRadius*(uKind==1.?.04:.087)))));
  float color=0.;
  vec3 slope=vec3(0.);
  float lunar=uKind==0.?1.:uKind==6.?.46:.12;
${elevated('landforms')&&elevated('relief')?`  // Elevation 'landforms': the craters are height now (landforms.js); the tiled picture of them is not laid over.
  if(uLandform.x>0.)lunar=0.;
`:``}  // Offset the atlas by a much broader non-periodic 3D field. The same
  // phase is used at every height, independent of resolution or quality.
  vec3 arc=n*freq*.84+fract(uSeed*.073);
  vec3 warp=.36*vec3(trN(arc),trN(arc.yzx+3.1),trN(arc.zxy-7.9));
  for(int i=0;i<uLoops.y;i++) {
    float lod=log2(max(1.,pixel*freq*512.));
    if(lod>=8.) break;
    vec3 uv=fract(trCamera*freq)+(uTerrainLo+travel)*freq;
    // The phase is local to each tile, preserving millimetre detail.
    if(i==0 && uKind==1.)uv=n*freq+fract(uSeed*(35./2048.))*13.;
    uv=fract(uv)+vec3(.13,.38,.57)*float(i)+warp;
    // A low-frequency warp modulates each successive octave. The warp
    // and the material are evaluated in periodic, camera-split coordinates.
    vec3 prev=textureLod(uTerrainNoise,uv.xy+.391,2.3).rgb;
    warp=(prev.yzx-.5)*.093;
    float blend=1.-smoothstep(5.,8.,lod);
    float rock=i<2?2.6*lunar:mix(-.9,-2.15,float(uKind==0.));
    float relief=4.9*exp2(-.54*lod);
    if(i==0 && uKind==1.) {rock=0.; relief=mix(relief,.12*trRelief()*freq*512.*exp2(-lod),mountain);
     relief*=1.-.74*smoothstep(.044,.59,pixel*uRadius);}
    vec3 x=trMineral(uv.yz,lod,rock)*weights.x;
    vec3 y=trMineral(uv.zx,lod,rock)*weights.y;
    vec3 z=trMineral(uv.xy,lod,rock)*weights.z;
    color+=blend*(x.z+y.z+z.z);
    slope+=vec3(y.y+z.x,x.x+z.y,x.y+y.x)*(blend*relief);
    if(i==0)trExposure=length(slope-n*dot(slope,n));
    freq*=16.;
  }
  slope-=n*dot(slope,n);
  return vec4(slope*inversesqrt(1.+.98*dot(slope,slope)),color);
}

// Surface gradient in the ray's tangent plane. Differentials are computed
// from travel vectors so they remain continuous below a float ULP in radius.
vec3 trBump(vec3 n,vec3 dx,vec3 dy,float h) {
  vec3 a=cross(dy,n),b=cross(n,dx);
  float det=dot(dx,a);
  vec3 g=(a*dFdx(h)+b*dFdy(h))*sign(det)/max(abs(det),1.e-24);
  return g*inversesqrt(1.+1.55*dot(g,g));
}

// Simulated terrain uses the exact same continental height field as
// navigation. Smaller correlated fields drive weathering, soil and climate.
vec3 trLand(vec3 n,float h,float H,float fine,float footprint,vec3 mapped,out float water,out float ice) {
  float seed=fract(uSeed*(35./2048.))*13.;
  vec3 off=seed*vec3(1.,-1.,2.);
  float geology=trN(n*27.+off)*.53+trN(n*83.+off)*.26+trN(n*201.+off)*.17;
  float detail=fine+.22*trN(n*641.+off)*(1.-smoothstep(.0007,.0028,footprint))
      +.16*trN(n*1702.+off)*(1.-smoothstep(.00026,.0012,footprint));
  float z=h/H;
  vec3 albedo=mapped;
  water=0.;ice=0.;
  if(uKind==1.) {
    float polar=abs(n.y);
    if(uMapped>.5) {
      vec3 grid=earthGrid(n);
      float clearance=grid.x-trTide()*uRadius*1000.;
      float fw=clamp(footprint*uRadius*40.,.75,54.);
      water=1.-smoothstep(-fw,fw,clearance);
      trShore=clearance/2125.;
      float glacier=grid.y;
      float snowLine=mix(5300.,830.,smoothstep(.41,.974,polar));
      float fresh=smoothstep(snowLine-250.,snowLine+430.,grid.x+245.*detail);
      float near=1.-smoothstep(.14,2.1,footprint*uRadius);
      float stone=near*smoothstep(1240.,3680.,grid.x);
      vec3 veins=mix(vec3(.067,.059,.054),vec3(.29,.27,.26),smoothstep(-.43,.47,.64*detail+geology));
      albedo=mix(albedo,veins,stone);
      ice=max(glacier,max(fresh,(1.-stone)*smoothstep(.42,.7,albedo.b)*smoothstep(.3,.7,albedo.g)));
      ice*=1.-water;
      albedo=mix(albedo,vec3(.644,.738,.836)*(.93+.08*detail),ice*near);
      vec3 shallows=mix(vec3(.012,.151,.163),vec3(.003,.019,.045),smoothstep(.0,88.,-clearance));
      albedo=mix(albedo,mix(albedo*vec3(.42,.44,.39),shallows,near),water);
    } else {
      float shelf=trShelf(n,off,uKind);
${elevated('plates')?`      // The coast the colour reads is the coast the height stands on.
      vec4 plate=trPlate(n,H),belt=trPlateBelt(plate,contour(n*11.+off),contour(n*21.+off),2.4);
      shelf+=.8*belt.y*smoothstep(-.1,.5,contour(n*38.+off))+.22*belt.x;
`:``}      float warm=uClimate>0.?smoothstep(182.,327.,uClimate):.5;
      float warmth=warm+.24-.89*polar*polar-.94*z+.094*geology+.18*trN(6.1*n+off);
      // Prevailing winds move moisture inland. Surface wetness follows
      // shelf distance, a regional rain shadow and the local elevation.
      float season=fract(seed*1.037);
      float saltWind=trN(n*5.6+off);
      float coast=smoothstep(-.19,.137,shelf+.031*geology+.014*detail);
      float wetShore=1.-smoothstep(.13,.36,shelf);
      float lee=trN(n*15.7+off+saltWind*.91);
      float rain=.5+.47*saltWind+.22*geology+.153*detail+.08*lee;
      float moisture=rain-.17*cos((polar-.46)*12.)-.28*max(0.,warmth-.5)+.082*wetShore;
      float arid=(1.-smoothstep(.125,.43,moisture))*(.68+.32*warm);
      float lush=smoothstep(.31,.68,moisture)*smoothstep(.027,.32,warmth);
      float ochre=smoothstep(-.21,.34,geology+.16*detail+.34*lee);
      vec3 savanna=mix(vec3(.074,.139,.059),vec3(.197,.151,.049),warm);
      vec3 forest=mix(vec3(.014,.067,.043),vec3(.054,.112,.027),season);
      vec3 sediment=mix(vec3(.59,.417,.218),vec3(.347,.13,.046),ochre);
      vec3 land=mix(mix(savanna,forest,lush),sediment,arid);
      vec3 rock=mix(vec3(.068,.06,.052),vec3(.237,.194,.142),ochre);
      // Broken scree and high alpine meadows rise above the tree line.
      float barrens=smoothstep(.18,.52,z+.077*geology+.033*detail);
      land=mix(land,rock,barrens);
      float beach=1.-smoothstep(.13,.133+.0017*lee,shelf+.00063*detail);
      land=mix(land,mix(vec3(.55,.398,.214),vec3(.267,.221,.133),lush),beach);
      // Analytic filtering keeps barrier islands from flashing in orbit.
      float shoreWidth=clamp(footprint*4.6,.000003,.048);
      float line=.13+4.*trTide()/H;
      trShore=shelf-line;
      water=1.-smoothstep(line-shoreWidth,line+shoreWidth,shelf);
      land*=1.-.27*(1.-smoothstep(.0,.0016,abs(shelf-line)));
      float shelfEdge=coast*coast;
      float tide=trN(n*66.+off+geology)+.32*trN(n*147.+off);
      float bank=smoothstep(-.32,.57,tide+.27*geology);
      vec3 deep=mix(vec3(.0015,.011,.032),vec3(.005,.028,.061),.18+.58*warm+.19*lee);
      vec3 clear=mix(vec3(.006,.108,.177),vec3(.023,.278,.255),bank);
      vec3 mineral=mix(clear,vec3(.082,.155,.103),.42*wetShore*arid*ochre);
      vec3 sea=mix(deep,mineral,shelfEdge*(.19+.81*shelfEdge));
      albedo=mix(land,sea,water);
      float frost=warmth+.043*detail+.126*water-.026*lee;
${elevated('plates')?`      // A snow line is a climate line: the broad noise of the lowland's
      // warmth (1.6 km either way) gives way to it on high ground.
      // On high ground the line sits where real ones do: near 5 km in the
      // tropics, 4 to 4.5 km at 35 degrees, 1.5 km at 60 (0.11 is 1 km).
      frost+=trSnowShift(n,plate,belt.x,arid,detail)+(.06+.12*polar*polar-.13*trN(6.1*n+off))*smoothstep(.12,.35,z);
`:``}      float snowWidth=.067+min(${elevated('plates')?`.03`:`.096`},footprint*16.);
      ice=1.-smoothstep(-snowWidth,snowWidth,frost);
      albedo=mix(albedo,mix(vec3(.35,.53,.63),vec3(.79,.82,.86),smoothstep(-.31,.11,-frost+geology*.29)),ice);
      water*=1.-ice;
      if(trBank<.24) {
        float width=clamp(.49*footprint/H,.00032,.12);
        float flood=1.-smoothstep(-width,width,trBank);
${elevated('drainage')?`        // A reach of the network: the share of this pixel between its banks.
        // The width above is the watershed's, in its own units of H; a
        // network's bank is in floodplains, so it is asked in metres.
        if(trChannel.y>0.)flood=trChannelCover(trChannel.x,trChannel.y,footprint*uRadius*1000.);
`:``}        float swash=(.5+.5*sin(dot(n,vec3(53.,19.,-39.))*uRadius+uTime*2.3))*.00018;
        float wet=1.-smoothstep(.00004+swash,.0007+swash,trBank);
        float melt=smoothstep(.008,.138,-trBank+.018*detail);
        vec3 pale=mix(vec3(.034,.151,.134),vec3(.005,.036,.062),melt);
        pale*=.96+.25*detail;
        vec3 gravel=mix(vec3(.15,.126,.081),vec3(.288,.212,.142),ochre);
        float chill=1.-smoothstep(-.23,-.068,warmth);
        albedo=mix(albedo,gravel,1.-smoothstep(.002,.049,trBank));albedo*=1.-.43*wet;
        albedo=mix(albedo,mix(pale,vec3(.49,.65,.77),chill),flood);
        water=flood*(1.-chill);
        ice=mix(ice,chill,flood);
      }
    }
  } else if(uKind==0.) {
    if(uMapped<.5) {
      float basin=trN(4.5*n+off)+.46*geology+.25*trN(n*17.+off)+z;
      float debris=trTri(trWeights(n),n*(.009/H)+seed,0.).x-.502;
      float rays=smoothstep(.007,.076,debris+.013*geology);
      float maria=smoothstep(-.28,.15,basin+.24*detail); 
      vec3 basalt=uColor*vec3(.23,.25,.28),dust=uColor*vec3(.79,.85,.88);
      albedo=mix(basalt,dust,maria)*clamp(1.+.36*geology+.47*z+debris*1.7,.31,1.4);
      albedo=mix(albedo,.28+.44*uColor,rays*(.10+.067*detail));
    } else albedo*=mix(.70,.52,smoothstep(1750.,2500.,uRadius));
    albedo*=1.+.12*geology;
  } else if(uKind==2.) {
    if(uMapped<.5) {
      float plate=trN(n*5.43+off);
      float rift=trN(n*11.4+off+.31*geology)+.52*trN(n*23.+off)+.37*geology;
      float broken=rift+.29*plate+.11*detail;
      if(uClimate>1100.) {
        // Black silicate crust, broken plates and hot flooded lowlands.
        // Emission is independent of direct radiance and remains visible
        // through an eclipse, on the limb and on the night hemisphere.
        float heat=smoothstep(1100.,2490.,uClimate);
        float pool=smoothstep(.159,.32,-z+.105*plate+.061*geology+.031*detail+.22*heat);
        float fault=1.-smoothstep(.004,.045+.031*heat,abs(broken));
        float joint=1.-smoothstep(0.,.024,abs(geology+.23*rift+.054*detail));
${elevated('lava')?`        // Cracks glow only where melt lies under them: in the crust of the
        // lowland lava seas and at their shores, not across solid ground.
        float sea=smoothstep(.09,.32,-z+.105*plate+.061*geology+.031*detail+.22*heat);
        float molten=pool*(.42+.58*max(fault,joint));
        molten=max(molten,sea*fault*smoothstep(-.7,.23,.33*rift+plate+.28*geology));`:`        float molten=max(pool,fault*smoothstep(-.7,.23,.33*rift+plate+.28*geology));
        molten=max(molten,.53*joint*smoothstep(-.2,.13,-z));`}
        float fire=clamp(molten*(.95+.27*geology+.14*detail),0.,1.);
${elevated('lava')?`        // Open melt at 1395 K in the share fire of the surface, crust cracks
        // at 1180 K, and the ground's own glow, through the eye's adaptation.
        float adapt=lavaAdapt(n);
        // (the crust between cracks is dark: its glow is in the cracks alone)
        trEmission=adapt*(fire*lavaPlanck(1395.)+.3*(.3+heat)*sea*fault*lavaPlanck(1180.)
          +(1.-fire)*lavaPlanck(lavaGround(n)));`:`        vec3 ember=mix(vec3(1.23,.031,.0012),vec3(3.22,.56,.023),fire*fire*(.66+.34*heat));
        trEmission=fire*ember +vec3(.23,.008,.001)*exp(-8.*abs(broken))*(.3+heat);`}
${elevated('lava')?`        // Basalt: dark grey, 0.07 to 0.14 in linear reflectance, not brown.
        albedo=mix(vec3(.07,.068,.066),vec3(.14,.136,.131),smoothstep(-.25,.4,plate+.8*geology+.19*detail));`:`        albedo=mix(vec3(.022,.017,.016),vec3(.139,.112,.093),smoothstep(-.25,.4,plate+.8*geology+.19*detail));`}
        albedo*=1.-.87*fire;
        trFire=fire;
      } else {
        vec3 basalt=uColor*vec3(.16,.19,.21);
        // Dust pools in depressions. Wind-scoured strata break the
        // broad oxide plains where compression has lifted the plate.
        float strata=sin(21.*z+.96*rift+geology);
        float fan=smoothstep(-.28,.37,plate+.43*geology+.33*rift);
        float dust=smoothstep(-.49,.49,.53*plate+geology-.87*z+.089*detail+.13*strata*fan);
        vec3 regolith=mix(uColor*vec3(.68,.45,.39),uColor*vec3(1.13,1.22,1.21),smoothstep(-.48,.45,rift));
        albedo=mix(basalt,regolith,dust);
        float playa=1.-smoothstep(.012,.078,abs(z+.115+.061*rift));
        albedo=mix(albedo,vec3(.52,.361,.229),.43*playa*fan);
        if(uAir<=0. && uClimate<=0.) {
          // Sulfurous ejecta in volcanic terrain on airless moons.
          float caldera=trTri(trWeights(n),n*(1.63+.096*plate)+seed+.024*geology+.009*detail,0.).x-.502;
          float sulphur=smoothstep(-.49,.28,.71*geology+.38*plate-.81*z);
          vec3 oxides=mix(vec3(.79,.66,.35),vec3(.57,.367,.061),sulphur);
          float ash=smoothstep(.007,.12,-caldera+.031*geology+.026*rift);
          albedo=mix(oxides,albedo,.24+.22*rift);
          albedo=mix(albedo,vec3(.39,.103,.035),.77*ash);
          albedo=mix(albedo,vec3(.05,.022,.012),smoothstep(.172,.31,-caldera+.067*geology));
        }
      }
    } else albedo*=vec3(.79,.97,1.17);
  } else {
    // Intersecting extensional belts and branching tinted cracks, with
    // exposed darker substrate inside the displaced blocks of each plate.
    float broad=trN(5.1*n+off)+.36*trN(13.*n+off)+.28*geology;
    vec3 shift=.002*vec3(geology,trN(49.*n),trN(71.*n))+.0006*detail;
    vec3 q=n+shift;
    // Three independently oriented stress fields terminate as the
    // dominant strain changes. No periodic meridians or latitude seams.
    vec3 s1=normalize(vec3(.64,.58,-.51)),s2=normalize(vec3(.36,-.4,.81));
    vec3 strain=vec3(dot(s1,q),dot(s2,q),dot(cross(s1,s2),q));
    vec3 warp=vec3(trN(q*2.4+off),trN(q*2.1-off),trN(q*4.4+off.zxy));
    vec3 phase=strain*vec3(35.,57.,79.)+warp*vec3(7.,9.,11.)+.52*broad;
    phase+=off+2.7*sin(phase*.219);
    vec3 f=abs(sin(phase));
    f+=.24*smoothstep(vec3(.04),vec3(.32),vec3(broad,-broad,geology-broad));
    float narrow=min(f.x,min(f.y,f.z));
    // Integrate unresolved fractures over the projected footprint.
    // Widening alone would turn every fault into a black stripe at range.
    float width=min(.55,footprint*29.);
    float crack=(1.-smoothstep(.009,.083+width,narrow))*(.083/(.083+width));
    float scar=(1.-smoothstep(.012,.21+width,narrow))*(.21/(.21+width));
${elevated('landforms')&&elevated('relief')?`    // Elevation 'landforms': the shell's cracks and ridges are height (landforms.js) and are coloured where
    // they stand (trIce, below); the painted ones go.
    crack=0.;scar=0.;
`:``}    float stain=smoothstep(-.7,.43,broad+geology*.78+.22*detail);
    ice=clamp(.97-.63*crack-.18*stain,0.,1.);
    vec3 frost=mix(uColor*vec3(.74,.91,1.03),vec3(.84,.88,.91),.61-.5*stain);
    vec3 mineral=mix(vec3(.077,.164,.218),vec3(.27,.087,.03),smoothstep(-.16,.06,uColor.r-uColor.b));
    // Older shear belts cross the shell on a much larger scale. Each
    // stratum contributes a blue translucent core and a pale frost rim.
    vec3 flow=q*3.6+s1*(strain.x*9.+1.7*warp.y);
    float belt=trN(flow+off)+.43*trN(q*7.+s1*(24.*strain.x+2.*warp.y));
    float lens=smoothstep(.12,.79,belt+.2*broad);
    float layer=sin(phase.x*2.2+2.4*warp.z+.38*geology)*.51;
    layer+=.28*sin(phase.x*4.3+2.8*warp.z)+.21*geology;
${elevated('landforms')&&elevated('relief')?`    layer*=.3;
`:``}    vec3 core=mix(vec3(.21,.42,.57),vec3(.69,.83,.9),.5+.46*layer);
    frost=mix(frost,core,lens*.81);
    frost+=vec3(.11)*exp(-abs(belt-.19)*10.)*stain;
    float salt=(.17*scar+.38*crack)*(.16+.84*stain)+.37*stain;
    albedo=mix(frost,mineral,clamp(salt,0.,1.))*(1.+.31*geology+.46*z);
  }
  return clamp(albedo*clamp(1.+.58*detail*(1.-.87*water),.45,1.7),vec3(.0004),vec3(.96));
}

${photometryGLSL}

vec3 trLocalNormal(vec2 uv,float travel,float texel,vec3 sunDir,
                   out float castLight,out float contact,out float rock,out float drift) {
  float spacing=clamp(texel*.93,.0036,.31);
  vec2 gradient=vec2(0.);
  float basin=0.,span=max(.16,spacing*4.),base=0.;
  float rise=dot(sunDir,trUp-trLocalSlope);
  vec2 towards=trOffset(sunDir);
  float ds=max(.015,spacing*2.5), angle=-4.;
  rock=0.;drift=0.;
  for(int i=-1;i<uNormalTaps+uContactTaps;i++){
    vec2 dir=(i&1)==0?vec2(1.,0.):vec2(0.,1.);
    if((i&2)!=0)dir=-dir;
    vec2 offset=i<0?vec2(0.):i<uNormalTaps?dir*(i<4?spacing:span):towards*ds;
    vec3 z=trPatch(uv+offset,travel);
    if(i<0){base=z.x;rock=z.y;drift=z.z;}
    else if(i<4)gradient+=dir*(z.x-base);
    else if(i<uNormalTaps)basin+=z.x-base;
    else{
      angle=max(angle,(z.x-base-.004)/ds);
      ds*=2.04;
      if(ds>140.||angle>rise+.055)break;
    }
  }
  gradient*=.5/spacing;
  if(trSand>.01 && travel<48.) {
    float wind=dot(uv,vec2(15.4,28.6))+2.9*trField(uv*.92)+trField(uv*2.4);
    gradient+=trSand*(1.-rock)*vec2(.031,.069)*cos(wind)*(1.-smoothstep(.005,.09,texel));
  }
  vec3 g=vec3(gradient,0.);
  vec3 a=abs(trUp);
  if(a.x>a.y&&a.x>a.z)g=g.zyx;
  else if(a.y>a.z)g=g.xzy;
  float soft=max(.021,uSunSize);
  castLight=.006+.994*smoothstep(-soft,soft,rise-angle);
  contact=clamp(1.-.62*basin/span,.45,1.);
  return g-trUp*dot(g,trUp);
}

${waterGLSL}
${lakesGLSL}
${groundlightGLSL}
${glacierGLSL}
${lavaGLSL}
${backwaterGLSL}
${elevated('cover')?coverGLSL:''}${elevated('plants')?canopyFarGLSL:''}vec3 trShadeSolid(vec3 p,vec3 rd,vec3 sunDir,float dist,vec3 n,vec3 dx,vec3 dy,
                  float mu,float nv,float pixel,vec3 mapped,vec3 sun,float light) {
  float H=trRelief(),h=0.,ridge=-1.,span=H*.014,bank=4.,carved=0.;
  vec4 reach=vec4(0.);
${elevated('drainage')?`  vec2 channel=vec2(0.);
`:``}#ifdef ASTRA_ORBIT
${elevated('streams')&&elevated('drainage')?`  trStreamFoot=pixel*uRadius*1000.;
`:``}  h=trHeight(n,H);bank=trBank;carved=trCarving;reach=trReach;
#else
  bool shadowTest=dist<.09&&mu>-.055&&mu<.83&&uQuality>.36;
  for(int j=-1;j<uRidgeTaps;j++){
${elevated('streams')&&elevated('drainage')?`    // The pixel's own footprint, then each ridge tap's spacing.
    trStreamFoot=(j<0?pixel:span)*uRadius*1000.;
`:``}    float y=trHeight(j<0?n:normalize(n+sunDir*span),H);
    if(j<0){
      h=y;bank=trBank;carved=trCarving;reach=trReach;
${elevated('drainage')?`      channel=trChannel;
`:``}      if(!shadowTest||uKind==1.&&h<=trTide())break;
    }else{
      ridge=max(ridge,(y-h)/span-.5*span*(1.-mu*mu));
      span*=2.46;
    }
  }
  trBank=bank;
${elevated('drainage')?`  trChannel=channel;
`:``}#endif
  bool inland=bank<.24;
  float mountain=uKind==1.?smoothstep(.105,.47,h/H):0.;
  vec4 grain=trStone(n,trWeights(n),rd*dist,pixel,mountain);
  float water=0.,ice=0.;
  vec3 albedo=trLand(n,h,H,grain.w,pixel,mapped,water,ice);
${elevated('landforms')&&elevated('relief')?`  // Elevation 'landforms': where the point stands on the world's forms (landforms.js's marks), read once
  // for everything below. On ice an open crack and the matrix between chaos rafts are broken ground: the
  // far ground's ice share falls there as it did at a painted crack, so the near layers (cover.js) lay
  // their rubble where the form is.
  vec4 formMarks=vec4(0.);
  if((uLandform.x>0.||uLandform.y>0.)&&uMapped<.5){
    trFormsMarked(trReliefOffset(rd,dist,H),n,0.,pixel*uRadius*1000.,0.,formMarks);
    if(uKind==6.)ice=clamp(ice-.63*formMarks.y-.45*formMarks.z,0.,1.);
  }
`:``}  float resolved=smoothstep(.00018,.0067,pixel*uRadius)*(1.-.94*smoothstep(.44,4.4,pixel*uRadius));
  if(uMapped<.5 && uKind!=1.) {
    // Directional height differences become quantized at ground range.
    // Let the metre-scale chart take over before the gradient destabilizes.
    float relief=smoothstep(.038,.23,pixel/H);
    float strength=mix(.52,.84,1.-smoothstep(.002,.016,H));
    if(uKind==6.) strength*=.36+.46*smoothstep(.16,.46,mu);
    resolved=max(resolved,relief*strength);
  }
  if(uKind==1.)resolved*=.158+.53*smoothstep(.10,.52,nv);
  if(uEarth>.5)resolved=max(resolved,(1.-water)*.83);
  float filteredH=h-carved*smoothstep(.025,.31,pixel*uRadius);
  vec3 macro=trBump(n,dx,dy,filteredH)*resolved;
  if(uEarth>.5&&water<.999)macro=earthSlope(n,pixel*uRadius)*min(1.,resolved*1.18);
  if(uClearance>=0. && uClearance<H*.065) {
    float local=(1.-smoothstep(H*.025,H*.065,uClearance))*(1.-smoothstep(tangentRadius(H),tangentRadius(H)*4.4,dist));
${elevated('true-ground')?`    if(local>0.){
      // The world's own slope at the hit, over two pixels and never under
      // 8 m (the base's finest octave is hundreds of metres): the ground the
      // march draws, not the slope of a plane through the eye's foot.
      vec3 e1=normalize(cross(n,abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),e2=cross(n,e1);
      float s=max(2.*pixel,8./(uRadius*1000.));
      vec3 world=(e1*(trHeight(normalize(n+e1*s),H)-trHeight(normalize(n-e1*s),H))
                 +e2*(trHeight(normalize(n+e2*s),H)-trHeight(normalize(n-e2*s),H)))/(2.*s);
      trBank=bank;trCarving=carved;trReach=reach;
${elevated('drainage')?`      trChannel=channel;
`:``}      macro=mix(macro,world,local);
    }
`:`    macro=mix(macro,trLocalSlope,local);
`}  }
  vec3 micro=grain.xyz*mix(1.,uEarth>.5?.37:.77,mountain);
  float rough=mix(1.,.6,ice);
  float castLight=1.,contact=1.,rock=0.,drift=0.,finish=.8,scan=0.,puddle=0.;
#ifndef ASTRA_ORBIT
  vec4 er=uEarth>.5?vec4(0.):erosionField(n,pixel);
  float ew=(1.-uEarth)*erosionWeight(h/H,dist)*(1.-water)*(1.-.65*ice)*(.99-.87*float(inland));
${elevated('landforms')&&elevated('relief')?`  // Elevation 'landforms': the erosion atlas paints drainage (dark channel lines, stains, silt) with no form
  // under it. It is laid only as far as water ran on the world (landforms.js's rills: none on airless rock
  // and ice, a dry world's by its floods, a wet world's whole), so paint follows a cause.
  ew*=uLandform.w;
`:``}  macro+=trBump(n,dx,dy,er.x)*ew;
  erosionMaterial(er,ew,albedo,rock);
${elevated('relief')?`  // Relief detail (relief.js): the slope of the world-anchored octaves at
  // the hit, from 6 km down to two pixels. Inside the near patch the
  // patch's own relief stands.
  float reliefLow=1.;
  if(uMapped<.5){
    float metres=uRadius*1000.;
    float seedR=fract(uSeed*(35./2048.))*13.;
    float rise=uKind==1.?mountain:smoothstep(.092,.34,h/H);
    vec3 character=trReliefCharacter(uKind,h/H-(uKind==1.?trTide()/H:0.),rise,contour(n*9.+seedR*vec3(1.,-1.,2.)));
    character.x*=smoothstep(.072,1.68,bank)*float(!(uKind==2.&&uClimate>1100.${elevated('lavafields')?`&&false`:``}));
    // The slope of the drawn ground: the same sum, a pixel to each side.
    vec3 g=trReliefSlope(trReliefOffset(rd,dist,H),n,character,pixel*metres);
    macro+=g*inversesqrt(1.+1.55*dot(g,g))*(1.-water)*(1.-.5*ice)*(1.-trActive);
  }
`:``}  if(trActive>.001&&trSea<.5) {
    float travel=dist*trCell;
    vec2 uv=mod(trPatchOrigin+travel*trOffset(rd),8192.);
    vec3 localSlope=trLocalNormal(uv,travel,pixel*trCell,sunDir,castLight,contact,rock,drift);
    macro+=localSlope*trActive;
    castLight=mix(1.,castLight,trActive);
    contact=mix(1.,contact,trActive);
    rough*=mix(1.,mix(.53,1.12,rock)*mix(1.,.64,trSand),trActive);
    if(trSea<.5) {
      if(uDesert>.01){
        float along=dot(uv,vec2(16.5,7.8))+2.37*trField(uv*.8)+.77*drift;
        float grainScale=1.-smoothstep(.016,.18,pixel*trCell);
        float ripple=sin(along+.38*sin(along-.57))*.093*grainScale;
        float grit=.066*trField(uv*81.)*grainScale;
        vec3 duneColor=vec3(.54,.298,.119)*(1.+ripple+grit+.102*drift);
        albedo=mix(albedo,duneColor,trActive*uDesert*(1.-.67*rock)*.87);
        macro+=ripple*trActive*uDesert*normalize(vec3(.73,.38,.65));
      }
      if(uStress>.07){
        float band=abs(trField(uv*.143)+.42*trField(uv*.36)+.089*drift);
        float fracture=1.-smoothstep(.003,.024,band);
        albedo*=1.-fracture*trActive*uStress*.78;
      }
      vec3 strata=vec3(.47,.405,.36);
      if(uKind==0.)strata=vec3(.56,.55,.55);
      if(uKind==6.)strata=vec3(.43,.68,.79);
      vec3 exposed=mix(vec3(1.),vec3(1.22,.97,.74),trSand);
      exposed*=mix(vec3(1.),strata,rock);
      exposed*=clamp(1.+.12*drift+(.46*rock-.14)*grain.w,.63,1.32);
      // Carbonate and iron bands follow the weathered bedding plane.
      // Keep the rock albedo and the dielectric smoothness correlated.
      if(rock>.001 && uQuality>.34) {
        float fp=max(.0001,pixel*trCell);
        float vein=dot(uv,vec2(2.62,4.9))+drift*6.8+trField(uv*1.24)*.59;
        float lamina=sin(vein*3.25+.8*sin(vein)+.29*grain.w);
        float patina=smoothstep(.72,1.,lamina)*(.62+.37*grain.w);
        vec3 layer=mix(vec3(.96),vec3(1.21,1.18,1.14),patina);
        exposed*=mix(vec3(1.),layer,rock*(1.-smoothstep(.012,.11,fp)));
      }
      if(uKind==6.) {
        float frost=smoothstep(-.37,.39,drift+.19*grain.w)*ice;
        albedo=mix(albedo,vec3(.72,.83,.93),trActive*frost*.54);
      }
      albedo*=mix(vec3(1.),exposed,trActive);
${elevated('cover')?coverCall:`      float metres=uRadius*1000./trCell;
      float scale=mix(.316,.5,uSoil);
      float footprint=pixel*uRadius*1000.*4096.*scale;
      scan=trActive*(1.-water)*(1.-.89*ice)*(1.-smoothstep(220.,1150.,footprint));
      if(scan>.002){
        vec3 pigment;vec2 slope;
        trScan(uv*(scale*metres),footprint,pigment,slope,finish);
        vec3 relief=vec3(slope,0.);
        vec3 axis=abs(trUp);
        if(axis.x>axis.y&&axis.x>axis.z)relief=relief.zyx;
        else if(axis.y>axis.z)relief=relief.xzy;
        vec3 linear=pow(pigment,vec3(2.2));
        if(uSoil>.5){
          float density=smoothstep(.012,.43,uForest)*scan*(1.-rock);
          float moss=smoothstep(-.51,.45,drift+.17*grain.w);
          linear*=mix(vec3(.79,.64,.53),vec3(.57,.91,.59),moss);
          albedo=mix(albedo,linear,density);
          macro-=density*.69*(relief-n*dot(n,relief));
          rough*=1.-.68*density;
        }else{
          vec3 avg=pow(textureLod(uForestFloor,vec2(.5),12.).rgb,vec3(2.2));
          vec3 tonality=clamp(linear/max(avg,vec3(.018)),.17,2.6);
          float strataCoverage=scan*mix(.51,.94,rock)*(1.-.53*uDesert);
          float repave=smoothstep(-.6,.56,drift+.8*grain.w);
          vec3 dry=mix(vec3(.92,.88,.79),vec3(.83,.85,.88),repave);
          albedo*=mix(vec3(1.),dry*mix(tonality,vec3(dot(tonality,vec3(.24,.69,.07))),.67),strataCoverage);
          macro-=strataCoverage*.83*(relief-n*dot(n,relief));
          rough*=1.-.64*strataCoverage;
          if(uHabitat.x>.5){
            float crack=trBrine(uv*metres*1.12+.13*drift+.032*trField(uv*6.));
            float seam=1.-smoothstep(.007,.052,crack);
            vec3 crust=vec3(.77,.727,.64)*(.93+.11*drift+.057*grain.w-.46*seam);
            albedo=mix(albedo,crust*mix(vec3(1.),tonality,.12),scan);
            finish=mix(.73,.38,seam);
          }
          if(uHabitat.y>.5){
            puddle=scan*(1.-rock)*smoothstep(.06,.42,.42*trField(uv*.44)-drift*.56-.24*grain.w);
            albedo=mix(albedo,vec3(.018,.042,.033),puddle);
            macro*=1.-.94*puddle;
            rough*=1.-.86*puddle;
          }
          if(uHabitat.z>.5){
            float ore=smoothstep(.29,.59,drift+.27*grain.w+.24*trField(uv*3.4));
            albedo=mix(albedo,vec3(.184,.067,.044)*tonality,ore*.78*scan);
            finish*=1.-.32*ore;
          }
          if(uHabitat.w>.5){
            float spores=smoothstep(.31,.82,drift+.44*trField(uv*4.71));
            trEmission+=vec3(.003,.147,.106)*spores*scan*smoothstep(.59,.92,trField(uv*101.));
          }
        }
      }`}
    }
  }
#endif
  // Wind-scoured rock breaks through compacted snow on steep faces.
  if(mountain>.01 && water<.01) {
    float gradient=trExposure+.76*length(macro);
    float scarp=smoothstep(.17,.54,gradient+.13*grain.w+.043*drift);
    float outcrop=mountain*scarp*(1.-.71*smoothstep(.07,.88,pixel*uRadius))*(.32+.68*smoothstep(.063,.24,nv+trActive));
    if(uEarth>.5){
      // Snow is scoured off valley walls, while ice remains in the mapped beds.
      // Terrain-anchored outcrop bedding across the survey cells.
      vec3 cliff=mod(trCamera*4096.,512.)+(uTerrainLo+rd*dist)*4096.;
      float joint=trN(cliff*30.);
      float joint2=trN(cliff*99.+joint*.52);
      float broken=trN(cliff*304.+joint2*.74)*(1.-smoothstep(.001,.006,pixel*uRadius));
      float body=(1.-smoothstep(.019,.098,pixel*uRadius))*mountain;
      float edge=length(macro)+.052*grain.w+.071*drift+body*(.109*joint+.074*joint2+.067*broken);
      micro+=body*(.112+.2*smoothstep(.21,.64,edge))*(vec3(joint2,broken,joint)-n*dot(n,vec3(joint2,broken,joint)));
      albedo*=1.+body*(.084*joint+.073*broken);
      float steep=smoothstep(.41,.91,edge);
      outcrop=steep*mountain*(1.-.93*earthGrid(n).y);
    }
    float stoneMask=outcrop*(.58+.42*ice);
${elevated('cover')?'    stoneMask*=1.-scan;\n':''}    float fault=trN(n*(.65/H)+uSeed*.52);
    float bedding=h/H+.047*fault+.0037*drift+.0085*grain.w;
    float stratum=.45+.26*sin(bedding*211.)+.19*sin(bedding*567.+.67*fault);
    stratum=mix(stratum,.45,smoothstep(.025,.144,pixel*uRadius));
    vec3 schist=mix(vec3(.041,.043,.046),vec3(.193,.168,.142),clamp(.23+.53*stratum+.87*grain.w+.12*fault,0.,1.));
    albedo=mix(albedo,schist,stoneMask);
    ice*=1.-outcrop;
    rock=max(rock,outcrop);
    rough=mix(rough,1.,outcrop);
  }
  // Regional snow survives on sheltered faces. Exposed ledges and wet
  // soil have independent roughness and albedo responses.
  if(uKind==1.&&water<.98) {
    float snow=uRegion.x;
    float wet=uRegion.z;
    float catchment=1.-smoothstep(.28,.95,length(macro)+rock*.29);
    float cover=smoothstep(.13,.88,snow*(.35+.57*catchment+.19*drift)+.14*grain.w)*(1.-water)*(1.-.83*rock)*(1.-.65*mountain);
${elevated('cover')?'    cover=clamp(cover+scan*(.5-cvLift)*1.6*min(cover,1.-cover)*2.,0.,1.);\n':''}    vec3 powder=vec3(.78,.849,.948)*(.98+.14*grain.w+.033*drift);
    albedo=mix(albedo,albedo*vec3(.59,.81,.61),.62*uRegion.y);
    albedo*=1.-.35*wet;
    albedo=mix(albedo,powder,cover);
    ice=max(ice,cover*.83);
    rough=mix(rough*(1.-.49*wet),.33,cover);
  }
#ifndef ASTRA_ORBIT
  // Ice-wedge polygons on gentle, persistently cold terrain. Meltwater
  // collects in troughs, while the raised peat margins dry first. This is a
  // visual model of the active layer, not a surveyed permafrost inventory.
  if(uKind==1.&&uIceZone.w>.001&&water<.99&&dist*uRadius<1.9){
    float coldPlain=uIceZone.w*(1.-smoothstep(-5.,1.,uIceZone.z));
    float exposure=1.-smoothstep(.19,.8,length(macro)+rock*.34);
    vec2 chart=trPatchOrigin+dist*trCell*trOffset(rd);
    float cover=coldPlain*exposure*(1.-water)*(1.-smoothstep(.32,1.85,dist*uRadius))*uPatchOrigin.z;
    if(cover>.003){
      vec2 cells=chart*.125;
      vec2 warp=vec2(trField(cells*.25),trField(cells.yx*.5+7.));
      float part=trBrine(cells+.132*warp+.027*trField(cells*5.));
      float trough=1.-smoothstep(.014,.108,part);
      float lip=smoothstep(.028,.13,part)*(1.-smoothstep(.14,.32,part));
      float thaw=smoothstep(-4.,5.,uIceZone.y);
      float peat=.7*trField(cells*1.7)+.29*trField(chart*1.31)+.23*grain.w;
      float pond=thaw*max(trough,smoothstep(.35,.59,part-.16*peat)*smoothstep(.05,.49,warp.x));
      vec3 moss=mix(vec3(.071,.083,.031),vec3(.327,.156,.046),smoothstep(-.48,.42,peat));
      moss*=.69+.5*lip+.33*peat;
      vec3 crust=mix(moss,vec3(.594,.721,.819)*(.87+.18*peat),
         smoothstep(.12,.77,uRegion.x+.44*trough-.37*lip+.34*peat));
      crust=mix(crust,mix(vec3(.195,.424,.5),vec3(.018,.067,.074),thaw),max(.73*trough,pond));
      albedo=mix(albedo,crust,.86*cover);
      float relief=(lip*.124-trough*.177)*(1.-pond);
      macro+=trBump(n,dx*uRadius*1000.,dy*uRadius*1000.,relief)*cover*.62;
      puddle=max(puddle,cover*pond);rough*=1.-cover*pond*.81;
    }
  }
  // Let the local wave spectrum run up the beach. Water drains sooner
  // than the saturated mineral band. Banks stay reflective after a crest.
  float strand=inland?bank*.041*H*uRadius*1000.:trShore*.25*H*uRadius*1000.;
  float energy=inland?.29:clamp(.25+uSeaState.y*.46,.31,2.65);
  float surfFoam=0.;
  if(uKind==1.&&ice<.88&&abs(strand)<energy*3.2&&dist*uRadius<.64&&uPatchOrigin.z>0.){
    vec2 m=trOffset(rd)*dist*(uRadius*1000.);
    float run=seaHeight(m,dist*uRadius*1000.);
    float edge=clamp(run,-energy,.95*energy)+.042*sin(uTime*1.84+trField((trPatchOrigin+m)*.38)*1.9);
    float mask=(1.-smoothstep(.09,.63,dist*uRadius))*uPatchOrigin.z*(1.-ice);
    float soak=mask*(1.-smoothstep(.15*energy,energy*2.06,strand-edge*.18))*(1.-water);
    float wash=mask*(1.-smoothstep(-.076,.053,strand-edge));
    float detritus=trField((trPatchOrigin+m)*.87)+.37*trField((trPatchOrigin+m)*6.17);
    surfFoam=wash*(1.-smoothstep(.018,.091+.17*energy,abs(strand-edge)))*smoothstep(-.62,.63,detritus);
    water=mix(water,wash,mask*(1.-smoothstep(.79*energy,1.18*energy,abs(strand))));
    albedo*=1.-.48*soak;puddle=max(puddle,soak*.87);rough*=1.-soak*.64;
  }
#endif
  glacierMaterial(n,rd,dist,pixel,h/H,water,rock,ice,albedo,macro,micro,rough,puddle);
${elevated('landforms')&&elevated('relief')?`  if(uStrata>0.&&uMapped<.5){
    // A bed's cliff shows its layers: bands that run level along the wall, red beds and pale ones.
    vec2 beds;
    trStrata(trReliefOffset(rd,dist,H),n,beds);
    float band=.5+.5*sin(beds.y*140.+2.*sin(beds.y*37.));
    albedo=mix(albedo,albedo*mix(vec3(.62,.42,.33),vec3(1.12,1.,.86),band),.75*beds.x*(1.-water));
    rock=max(rock,.9*beds.x);
    // A mesa's top is its hard bed, darkened by its varnish; a canyon's floor is pale with its wash.
    float bench=smoothstep(${f(STRATA_BEDS[STRATA_CANYONS][0])},${f(STRATA_BEDS[STRATA_BEDS.length-1][0])},beds.y)-.5*(1.-smoothstep(${f(STRATA_BEDS[0][0])},${f(STRATA_BEDS[STRATA_CANYONS-1][0])},beds.y));
    albedo*=mix(vec3(1.),bench>0.?vec3(.8,.68,.6):vec3(1.12,1.08,1.),abs(bench)*.7*(1.-beds.x)*(1.-water));
  }
`:``}${elevated('landforms')&&elevated('relief')?`  if((uLandform.x>0.||uLandform.y>0.)&&uMapped<.5){
    // Paint follows form (landforms.js): colour is taken where the forms stand.
    vec4 marks=formMarks;
    // A young crater's walls and ejecta are freshly dug: brighter than the weathered ground round them.
    albedo*=1.+.38*marks.w*(1.-water);
    if(uKind==6.){
      // An open crack shows the dark ice under the frost, a ridge's crest keeps the brightest, and the
      // matrix between chaos rafts is the darker, salt-stained ice that welled up.
      albedo=mix(albedo,vec3(.4,.34,.3),.4*marks.z);
      albedo=mix(albedo,vec3(.06,.19,.27),.85*marks.y);
      albedo=mix(albedo,vec3(.86,.9,.94),.45*marks.x);
      rough=mix(rough,.3,.5*marks.y);
    }
  }
`:``}  lavaMaterial(n,rd,dist,pixel,albedo,macro,micro,rock,rough);
  // Match the colour of the grass beyond the last clumps to the
  // local soil, with sun-dried stands and greener sheltered hollows.
  if(uHerbs>.0&&uKind==1.&&water<.9){
    vec3 loc=n*(uRadius*9.7);
    float straw=trN(loc*.33)+.46*trN(loc)+.35*trN(loc*3.8);
    float pasture=uHerbs*(1.-smoothstep(1.1,4.3,dist*uRadius))*smoothstep(.002,.031,dist*uRadius);
    pasture*=(1.-water)*(1.-ice)*(1.-rock*.77)*(1.-smoothstep(.31,.73,length(macro)));
${elevated('cover')?'    pasture*=cvTurf;\n':''}    vec3 field=mix(vec3(.05,.086,.024),vec3(.253,.183,.069),smoothstep(-.72,.46,straw+.22*grain.w));
    albedo=mix(albedo,field,pasture*.79);
  }
  // Distant woodland is a canopy layer, lit by its crown normals. It
  // overlaps the instanced trees and dissolves into the regional climate.
  float km=dist*uRadius;
  float woods=smoothstep(.095,.49,uForest)*(1.-water)*(1.-ice)*(1.-mountain);
  woods*=smoothstep(.23,.92,km)*(1.-smoothstep(6.,24.,km));
  if(woods>.001&&uKind==1.){
    vec3 coord=n*(uRadius*8.);
    float clearing=trN(coord)+.48*trN(coord.zxy*3.65);
${elevated('plants')?`    // Elevation 'plants': the stand's crowns (canopyfar.js) in place of noise.
    float trees=woods*(.41+.59*smoothstep(-.58,-.07,clearing+.12*grain.w));
    vec3 green=mix(vec3(.011,.029,.008),vec3(.088,.142,.047),clamp(.5+.34*clearing,0.,1.));
    green=mix(green,vec3(.49,.53,.61),.52*uRegion.x);
    // a clearing in a stand is meadow, not bare soil
    albedo=mix(albedo,mix(vec3(.062,.082,.032),vec3(.11,.1,.05),smoothstep(-.4,.4,grain.w)),woods*(1.-trees));
    canopyFar(rd,dist,n,sunDir,pixel,trees,green,albedo,macro);
    micro*=1.-.77*woods;
`:`    float crowns=(trN(coord*17.)+.49*trN(coord.yzx*31.))*(1.-smoothstep(.002,.013,pixel*uRadius));
    float trees=woods*(.41+.59*smoothstep(-.58,-.07,clearing+.29*crowns+.12*grain.w));
    vec3 green=mix(vec3(.011,.029,.008),vec3(.088,.142,.047),clamp(.45+.5*crowns+.34*clearing,0.,1.));
    green=mix(green,vec3(.49,.53,.61),.52*uRegion.x);
    albedo=mix(albedo,green,trees);
    micro*=1.-.77*woods;
    macro+=trees*.14*vec3(crowns,clearing,crowns*clearing);
`}  }
  vec3 normal=normalize(n-(macro+micro*rough)*(1.-water));
  float shadow=cloudShadow(p,sunDir)*(1.-.76*uRegion.z);
  if(dist<.09 && mu>-.055 && mu<.83 && water<.1 && uQuality>.36) {
    float soft=max(.021,uSunSize+.004+pixel*24.)+.016*mountain;
    float shade=smoothstep(-soft,soft,mu-ridge+.009);
    shadow*=mix(.018+.982*shade,1.,max(smoothstep(.035,.09,dist),smoothstep(.69,.83,mu)));
  }
  float disk=max(.004,uSunSize),rim=disk+sqrt(max(0.,2.*h));
  float horizon=smoothstep(-rim,rim,mu);
  float occlusion=clamp(1.+.42*grain.w-.3*length(macro),.46,1.)*contact;
  // Scattered skylight inherits the spectral optical depths of this world.
  // A thin dusty sky and a dense blue one produce different shadow colours.
  vec3 skyDiffuse=vec3(.006);
  if(uAir>0.) {
    skyDiffuse=.023+.39*(1.-exp(-uRay*2.76));${elevated('air')?`
    // Elevation 'air': the hour's level and colour from the planet's table,
    // against Astra's own level with the sun overhead.
    skyDiffuse*=airSkyLight(mu)/max(airSkyLight(1.),vec3(1.e-6));`:``}
    skyDiffuse*=.77+.23*shadow;
  }
  float NoL=max(0.,dot(normal,sunDir));
  vec3 bounce=albedo*.057*max(0.,mu)*sun*shadow;
  vec3 ambient=skyDiffuse*${elevated('air')?`(uAir>0.?1.:(.18+.82*sqrt(max(0.,mu)))*light)`:`(.18+.82*sqrt(max(0.,mu)))*light`}+bounce;
  vec3 indirect=ambient*occlusion;
  vec3 direct=sun*shadow*horizon*castLight;
  // Dielectric microsurfaces, expressed in perceptual roughness before
  // squaring to GGX alpha. Exposed faces are smoother than loose debris.
  float soil=uKind==0.?.94:uKind==2.?.83:.78;
  float perceptual=mix(mix(soil,.59,rock),.48,ice);
  perceptual=clamp(perceptual-.16*grain.w+.041*drift+.13*trSand,.31,.98);
  perceptual=mix(perceptual,clamp(finish,${elevated('cover')?`.1`:`.38`},.94),.62*scan*(1.-uSoil));
  perceptual=mix(perceptual,.18,clamp(.29*uRegion.z+puddle,0.,.96));
  perceptual=mix(perceptual,.245,lavaGloss);
  float alpha=perceptual*perceptual;
  float f0=mix(mix(.027,.046,rock),.019,ice);
  float diffuse=trDiffuse(normal,-rd,sunDir,alpha,f0);
  if(uKind==0.) {
    // Porous regolith has a Lommel-Seeliger component and brightens
    // near opposition as particles hide their own shadows.
    float phase=max(0.,1.-dot(-rd,sunDir));
    float opposition=.18/(1.+32.*phase);
    diffuse=mix(diffuse,NoL*(1.32+opposition)/max(.32,nv+NoL),.38);
  }
  float rockSpec=trSpec(normal,-rd,sunDir,alpha,f0);
  if(uKind==0.)rockSpec*=.28;
  vec3 color=albedo*(direct*diffuse+indirect+.00024)+direct*rockSpec;
  color=groundLight(color,n,normal,rd,sunDir,dist,pixel,albedo,direct,ambient,occlusion,perceptual,f0,rock,ice,water,puddle);
  if(water>.001){
    vec3 ocean=oceanColor(n,rd,sunDir,dist,pixel,nv,mu,light,albedo,sun,direct,ambient,inland,bank,trShore);
    if(inland&&reach.w>0.)ocean=lakeWater(ocean,reach,bank,ice,pixel,nv,mu,direct,ambient,rd*dist);
#ifndef ASTRA_ORBIT
    ocean=mix(ocean,(ambient+direct*max(.0,mu))*vec3(.79,.88,.92),surfFoam*.72);
#endif
    color=mix(color,ocean,water);
  }
  if(uKind==1.&&uMapped<.5&&uSeed==614.)color=backwater(color,n,rd,dist,pixel,sunDir,direct,ambient,light,flooded(n,rd,dist));
  return color;
}

vec3 shadeSurface(vec3 p,vec3 rd,vec3 sunDir,float dist) {
  vec3 n=normalize(p);
  vec3 dx=dFdx(rd)*dist,dy=dFdy(rd)*dist;
  float mu=dot(n,sunDir),nv=max(.06,-dot(n,rd));
  dx+=rd*dot(dx,n)/nv;
  dy+=rd*dot(dy,n)/nv;
  float pixel=max(1.e-12,sqrt(length(dx)*length(dy)));
  vec3 mapped=uMapped>.5?trMap(n,pixel):uColor;
  bool gas=uKind==3. || uKind==4. || uKind==5.;
  vec3 sun=airSun(p,sunDir);
  float light=smoothstep(-.085,.09,mu);
  vec3 result=vec3(0.);
  if(gas) {
    vec3 albedo=trGas(n,mapped,pixel,uSeed,uMapped,uClimate,uColor,uKind);
    float cloudScattering=.74*max(0.,mu)+.26*sqrt(max(0.,mu));
    result=albedo*(sun*cloudScattering+vec3(.018,.021,.028)*light+.00058);
  } else {
    result=trShadeSolid(p,rd,sunDir,dist,n,dx,dy,mu,nv,pixel,mapped,sun,light);
  }
  return result;
}
`;
