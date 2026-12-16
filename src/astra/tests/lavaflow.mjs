// The `lava` elevation: flows traced on the ground, their physics, the
// raster the renderer reads, the CPU answer the site reads, and the colour
// of hot rock.
import test from 'node:test'
import assert from 'node:assert/strict'
import {lookup} from '../expedition.js'
import {terrainHeight} from '../terrain.js'
import {volcanoesNear,nearestVolcano} from '../volcano.js'
import {traceFlow,ventFlows,lavaFrame,lavaRaster,lavaAt,lavaEnvironment,LAVA_FAMILIES,CRUST,crustSurfaceT,crustThickness,crustAge,LAVA_FINE,lavaFinePack} from '../lavaflow.js'

const vey=lookup('u1:mw:0:0')
const dir=(lon,lat)=>{const a=lon*Math.PI/180,b=lat*Math.PI/180;return {x:Math.cos(a)*Math.cos(b),y:Math.sin(b),z:Math.sin(a)*Math.cos(b)}}
const ground=(o,p)=>terrainHeight(p,o.k,o.seed,o.r,!!o.map,o.eq||o.temp)*o.r*1000
const shield=volcanoesNear(vey,dir(-101.09,0),60).find(v=>v.id.endsWith('@0:89'))

test('Vents near a point are the planet\'s own volcanoes, nearest first',()=>{
 const list=volcanoesNear(vey,dir(150,0),700)
 assert.ok(list.length>10)
 assert.equal(list[0].id,nearestVolcano(vey,dir(150,0)).id)
 for(let i=1;i<list.length;i++)assert.ok(list[i].distanceKm>=list[i-1].distanceKm)
 assert.deepEqual(volcanoesNear(lookup('s3'),dir(0,0),500),[])
})

test('A flow runs downhill on the real ground: its surface never rises downstream',()=>{
 const f=traceFlow(vey,shield,0)
 assert.ok(f.nodes.length>100,'a long flow')
 for(let i=1;i<f.nodes.length;i++)assert.ok(f.nodes[i].surface<=f.nodes[i-1].surface+1e-9)
 // It ends below the surface it left with (which, for a vent in a trench,
 // is the level of the pool it first had to fill).
 const last=ground(vey,f.nodes.at(-1).p)
 assert.ok(last<=f.nodes[0].surface+1e-9,'ends below its source surface')
 // Where the channel is not pooled, the lava stands on the ground it was
 // traced on (within one routing cell of smoothing).
 for(const q of f.nodes.filter(q=>!q.pool))assert.ok(Math.abs(ground(vey,q.p)-q.surface)<40)
})

test('Hollows fill to their spill point and the flow runs on',()=>{
 const f=traceFlow(vey,shield,0)
 assert.ok(f.ponds.length>0)
 const pool=f.ponds[0]
 assert.ok(pool.cells.length>10)
 for(const [i,j] of pool.cells.slice(0,200)){
  const p={x:pool.origin.x+(i*pool.e.x+j*pool.n.x)*pool.cell/(vey.r*1000),y:pool.origin.y+(i*pool.e.y+j*pool.n.y)*pool.cell/(vey.r*1000),z:pool.origin.z+(i*pool.e.z+j*pool.n.z)*pool.cell/(vey.r*1000)}
  assert.ok(ground(vey,p)<pool.level+1e-6,'flooded ground lies below the pool\'s level')
 }
})

test('Thin basalt runs; thick andesite creeps and piles up (Jeffreys)',()=>{
 // The same vent and ground, with basalt and with andesite.
 const basalt=shield,andesite={...shield,family:4,id:shield.id+':andesite'}
 const a=traceFlow(vey,basalt,0),b=traceFlow(vey,andesite,0)
 const mean=(f,k)=>f.nodes.reduce((s,q)=>s+q[k],0)/f.nodes.length
 assert.ok(mean(a,'u')>20*mean(b,'u'),'basalt faster')
 assert.ok(mean(b,'d')>mean(a,'d'),'andesite thicker')
 assert.ok(a.nodes.at(-1).s>2*b.nodes.at(-1).s,'basalt runs farther')
 // Jeffreys: u = rho g sin(theta) d^2 / (3 eta) at the vent.
 const q=a.nodes[0],env=lavaEnvironment(vey),eta=LAVA_FAMILIES[basalt.family].eta0
 const u=2450*env.g*q.slope*q.d*q.d/(3*eta)
 assert.ok(Math.abs(u-q.u)/q.u<1e-6)
})

test('On a cooler world a flow cools downstream; on a world hotter than its melt it cannot',()=>{
 const cool={...vey,temp:1120,eq:1120,id:'cool-vey'}
 const f=traceFlow(cool,shield,0),hot=traceFlow(vey,shield,0)
 assert.ok(f.nodes.at(-1).T<f.nodes[0].T-2,'cools: '+f.nodes[0].T+' to '+f.nodes.at(-1).T)
 for(let i=1;i<f.nodes.length;i++)assert.ok(f.nodes[i].T<=f.nodes[i-1].T+1e-9)
 const drop=t=>t.nodes[0].T-t.nodes.at(-1).T
 assert.ok(drop(f)>drop(hot),'a hotter world cools its lava less')
})

test('Slow fluid lava on gentle ground roofs itself into a tube that keeps it hot',()=>{
 // On ground at Earth's temperature, where tubes matter.
 const cool={...vey,temp:288,eq:288,id:'earthlike-vey-tube'}
 const f=traceFlow(cool,shield,0),tubes=f.nodes.filter(q=>q.tube)
 assert.ok(tubes.length>50,'the shield flow has a tube: '+tubes.length)
 // Only where the crust has closed, on gentle ground, at a walking pace...
 // (a roof that runs on under a pool it passes is not a new roof)
 f.nodes.forEach((q,i)=>{
  const before=f.nodes[i-1]
  if(q.tube&&before&&!before.tube&&!before.pool)assert.ok(q.crust>.9&&q.slope<.07&&q.u<2.5,JSON.stringify({crust:q.crust,slope:q.slope,u:q.u}))
 })
 // ...and skylights only in a tube, about one cell in twelve.
 for(const q of f.nodes)if(q.skylight)assert.ok(q.tube)
 const sky=f.nodes.filter(q=>q.skylight).length/tubes.length
 assert.ok(sky>.03&&sky<.2,'skylights: '+sky)
 // Viscous andesite never tubes.
 assert.equal(traceFlow(cool,{...shield,family:4,id:shield.id+':a'},0).nodes.filter(q=>q.tube).length,0)
 // Under its roof the melt loses heat per kilometre several times slower
 // than in the open channel upstream (Keszthelyi 1995: about 1 K/km).
 const rate=list=>{let dT=0,ds=0;for(let i=1;i<f.nodes.length;i++)if(list(f.nodes[i])&&list(f.nodes[i-1])){dT+=f.nodes[i-1].T-f.nodes[i].T;ds+=f.nodes[i].s-f.nodes[i-1].s}return dT/ds*1000}
 const inTube=rate(q=>q.tube),open=rate(q=>!q.tube&&!q.pool)
 assert.ok(inTube<1.5,'tube: '+inTube+' K/km')
 assert.ok(open>3*inTube,'open '+open+' K/km, tube '+inTube)
 // lavaAt says when the ground underfoot is a roof.
 // (on Vey itself: a world that cool has no lava to ask about)
 const roofed=ventFlows(vey,shield)[0].nodes.find(q=>q.tube&&!q.skylight&&!q.pool&&q.w>20)
 assert.equal(lavaAt(vey,roofed.p).roofed,true)
})

test('The same flows whoever asks and wherever they stand',()=>{
 const a=traceFlow(vey,shield,1),b=traceFlow(vey,{...shield},1)
 assert.deepEqual(a.nodes.map(q=>q.T),b.nodes.map(q=>q.T))
 const F1=lavaFrame(vey,dir(-101.05,-.3)),F2=lavaFrame(vey,dir(-101.0501,-.3001))
 assert.equal(F1.key,F2.key,'the window snaps to a lattice')
})

test('The raster and lavaAt agree: what burns is what is drawn',()=>{
 const F=lavaFrame(vey,dir(-101.05357,-.31653)),r=lavaRaster(vey,F),N=F.N
 let checked=0,agree=0
 for(let id=0;id<N*N&&checked<60;id+=97){
  const edge=Math.abs(r.A[id*4])-r.A[id*4+1]
  if(Math.abs(edge)<F.size/N*1.5||edge>2000)continue
  const x=id%N,y=Math.floor(id/N)
  const u=((x+.5)/N-.5)*F.size/F.R,v=((y+.5)/N-.5)*F.size/F.R
  const p={x:F.c.x+u*F.X.x+v*F.Y.x,y:F.c.y+u*F.X.y+v*F.Y.y,z:F.c.z+u*F.X.z+v*F.Y.z}
  const here=lavaAt(vey,p)
  checked++
  if(here.inside===edge<0)agree++
 }
 assert.ok(checked>20)
 assert.ok(agree>=checked-1,agree+' of '+checked)
 // Inside the active channel lavaAt reports the core temperature.
 const f=ventFlows(vey,shield)[0],q=f.nodes.find(q=>!q.pool&&q.w>10)
 const at=lavaAt(vey,q.p)
 assert.equal(at.inside,true)
 assert.ok(at.T>1300&&at.T<1500)
 assert.equal(lavaAt(lookup('s3'),dir(0,0)),null)
})

test('Filtered between texels, the raster draws no lava where there is none',()=>{
 // The shader blends four texels; its rule (lavashade.js): the channel's
 // edge is the larger of |A.x| - A.y and B.w less three quarters of a texel.
 const F=lavaFrame(vey,dir(-101.05357,-.31653)),r=lavaRaster(vey,F),N=F.N,texel=F.size/N
 const at=(L,x,y,c)=>(L[(y*N+x)*4+c]+L[(y*N+x+1)*4+c]+L[((y+1)*N+x)*4+c]+L[((y+1)*N+x+1)*4+c])/4
 let lit=0,wrong=0
 for(let y=0;y<N-1;y++)for(let x=0;x<N-1;x++){
  if(Math.max(Math.abs(at(r.A,x,y,0))-at(r.A,x,y,1),at(r.B,x,y,3)-.75*texel)>=0)continue
  lit++
  const u=((x+1)/N-.5)*F.size/F.R,v=((y+1)/N-.5)*F.size/F.R
  if(lavaAt(vey,{x:F.c.x+u*F.X.x+v*F.Y.x,y:F.c.y+u*F.X.y+v*F.Y.y,z:F.c.z+u*F.X.z+v*F.Y.z}).edge>2*texel)wrong++
 }
 assert.ok(lit>300,'lava drawn: '+lit)
 assert.equal(wrong,0,wrong+' of '+lit+' drawn more than two texels from any lava')
})

test('A crust cools on top as it thickens: glowing for minutes, dark within the hour',()=>{
 // Hon et al. 1994: 0.0779 sqrt(hours) m thick; about 300 C on top at an hour.
 assert.ok(Math.abs(crustThickness(3600)-CRUST.MIN-.0779)<1e-9)
 const hour=crustSurfaceT(1420,3600,3)
 assert.ok(hour>540&&hour<720,'an hour: '+hour+' K')
 const minute=crustSurfaceT(1420,60,3)
 assert.ok(minute>850&&minute<1050,'a minute: '+minute+' K (a dull red glow)')
 let last=1420
 for(const t of [0,1,10,60,600,3600,36000,360000]){
  const T=crustSurfaceT(1420,t,300)
  assert.ok(T<=last+1e-9&&T>=300&&T<=1420)
  last=T
 }
 // A world hot enough keeps even an old crust glowing.
 assert.ok(crustSurfaceT(1420,36000,1300)>1300)
 // The crust is older downstream and at the stagnant margins.
 assert.ok(crustAge(.9,3)>crustAge(.4,3))
 assert.ok(crustAge(.9,3,1)>5*crustAge(.9,3,0))
 assert.ok(crustAge(.9,.5)>crustAge(.9,3),'slow surfaces are older')
 // The shader's solve (lavashade.js lavaCrustT: 14 halvings, the same
 // law) agrees with this one within two kelvin.
 const glsl=(Tc,sec,Te)=>{
  const H=CRUST.MIN+CRUST.GROW*Math.sqrt(Math.max(0,sec)/3600)
  let lo=Te,hi=Tc
  for(let i=0;i<14;i++){const Ts=.5*(lo+hi),t2=Ts*Ts*1e-3,e2=Te*Te*1e-3;if(CRUST.K*(Tc-Ts)/H>5.387e-2*(t2*t2-e2*e2))lo=Ts;else hi=Ts}
  return .5*(lo+hi)
 }
 for(const t of [5,60,3600,36000])assert.ok(Math.abs(glsl(1420,t,250)-crustSurfaceT(1420,t,250))<2)
})

test('Round a walker the fine raster puts the channel where the trace does, to a few metres',()=>{
 const f=ventFlows(vey,shield)[0],q=f.nodes.find((q,i)=>i>40&&!q.pool&&!q.tube&&q.w>15)
 const F=lavaFrame(vey,q.p,LAVA_FINE.size),r=lavaRaster(vey,F),N=F.N,texel=F.size/N
 assert.ok(texel<5,'texel '+texel+' m')
 const P=lavaFinePack(r,N)
 const at=(x,y,c)=>(P[(y*N+x)*4+c]+P[(y*N+x+1)*4+c]+P[((y+1)*N+x)*4+c]+P[((y+1)*N+x+1)*4+c])/4
 let lit=0,wrong=0,missed=0
 for(let y=0;y<N-1;y+=2)for(let x=0;x<N-1;x+=2){
  const drawn=Math.max(Math.abs(at(x,y,0))-at(x,y,1),at(x,y,2)-.75*texel)<0
  const u=((x+1)/N-.5)*F.size/F.R,v=((y+1)/N-.5)*F.size/F.R
  const e=lavaAt(vey,{x:F.c.x+u*F.X.x+v*F.Y.x,y:F.c.y+u*F.X.y+v*F.Y.y,z:F.c.z+u*F.X.z+v*F.Y.z}).edge
  if(drawn){lit++;if(e>2*texel)wrong++}
  else if(e<-2*texel)missed++
 }
 assert.ok(lit>100,'drawn: '+lit)
 assert.equal(wrong,0,wrong+' drawn away from lava')
 assert.ok(missed<lit*.02,missed+' of '+lit+' missed inside lava')
})

// The shader's fit to Planck's law through the CIE observer.
const g=(x,m,s1,s2)=>{const t=(x-m)*(x<m?s1:s2);return Math.exp(-.5*t*t)}
const yBar=l=>.821*g(l,568.8,.0213,.0247)+.286*g(l,530.9,.0613,.0322)
const planck=(l,T)=>{const m=l*1e-9,h=6.62607015e-34,c=299792458,k=1.380649e-23;return 2*h*c*c/m**5/Math.expm1(h*c/(m*k*T))}
const luminance=T=>{let Y=0;for(let l=380;l<=780;l++)Y+=planck(l,T)*1e-9*yBar(l);return 683*Y}
test('Hot rock\'s colour and brightness follow Planck\'s law',()=>{
 const sunlitWhite=40700 // cd/m2: 128 klx over pi
 const fit=T=>.0602*Math.exp(23900*(1/1400-1/T))
 for(const T of [900,1000,1100,1200,1300,1400,1500,1600,1800,2000]){
  const real=luminance(T)/sunlitWhite
  assert.ok(Math.abs(fit(T)/real-1)<.12,T+' K: fit '+fit(T)+' against '+real)
 }
 // From 1400 K to 900 K the glow falls by four orders of magnitude.
 assert.ok(fit(1400)/fit(900)>1e4)
})
