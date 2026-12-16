// Fog on the ground (fog.js): when a place has it, how far one sees through
// it, and the layer's share of a step of the march.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations} from '../elevate.js'
import {FOG,fogAmount,fogPerKm,fogDepth,fogVisibility,fogMean,fogProfile,fogOf,fogUniform,fogGLSL,fogEdge,fogDiffuse} from '../fog.js'
import {createAirTexture} from '../air.js'

test('Fog forms in damp, still air that has cooled, and burns off with the day',()=>{
  const dawn={humidity:.9,wind:1,temp:8,sun:.02}
  assert.ok(fogAmount(dawn)>.95,'a damp, still dawn: '+fogAmount(dawn))
  assert.equal(fogAmount({...dawn,humidity:.4}),0,'dry air has none')
  assert.equal(fogAmount({...dawn,wind:8}),0,'a wind mixes it away')
  assert.ok(Math.abs(fogAmount({...dawn,sun:.7})-FOG.stays)<1e-9,'by midday a saturated place keeps a mist')
  // deep cold makes ice fog in air half as damp
  assert.ok(fogAmount({humidity:.5,wind:1,temp:-30,sun:.02})>.55)
  assert.equal(fogAmount({humidity:.5,wind:1,temp:5,sun:.02}),0)
  // never falls as the air dampens or stills, never rises as the sun climbs
  for(let x=0;x<1;x+=.05){
    assert.ok(fogAmount({...dawn,humidity:x+.05})>=fogAmount({...dawn,humidity:x}))
    assert.ok(fogAmount({...dawn,wind:10*x+.5})<=fogAmount({...dawn,wind:10*x}))
    assert.ok(fogAmount({...dawn,sun:x+.05})<=fogAmount({...dawn,sun:x}))
    const a=fogAmount({humidity:x,wind:3*x,temp:20-60*x,sun:x-.3})
    assert.ok(a>=0&&a<=1)
  }
})

test('Fog hides by a measured extinction: mist to a dense fog, tens to 200 m deep',()=>{
  assert.equal(fogPerKm(.04),0)
  assert.equal(fogVisibility(0),Infinity)
  // mist is 1 to 5 km of visibility, fog under 1 km, a dense fog about 200 m
  assert.ok(fogVisibility(.2)>1&&fogVisibility(.2)<5,'a light amount is mist: '+fogVisibility(.2))
  assert.ok(fogVisibility(.6)<1,'most of the way is fog: '+fogVisibility(.6))
  assert.ok(Math.abs(fogVisibility(1)-.1956)<.001,'the densest: '+fogVisibility(1))
  for(let a=FOG.least;a<1;a+=.05)assert.ok(fogPerKm(a+.05)>fogPerKm(a))
  assert.equal(fogDepth(0),40);assert.equal(fogDepth(1),200)
})

test('A step of the march takes its exact share of the layer, however thin the layer is beside the step',()=>{
  // the mean of the profile between two heights, against a fine sum
  const sum=(a,b)=>{let s=0;const n=20000;for(let i=0;i<n;i++)s+=fogProfile(a+(b-a)*(i+.5)/n);return s/n}
  for(const [a,b] of [[0,1],[-2,3],[3,-2],[.2,40],[-5,-1],[0,0],[2,2],[-1e-5,1e-5],[60,-.5]])
    assert.ok(Math.abs(fogMean(a,b)-sum(a,b))<1e-4,`${a} to ${b}: ${fogMean(a,b)} against ${sum(a,b)}`)
  // a step from far above the layer to its base holds the whole layer: depth x the base's extinction
  assert.ok(Math.abs(fogMean(0,500)*500-1)<1e-9)
  // within [0, 1], and no more than the denser end
  for(let a=-3;a<8;a+=.37)for(let b=-3;b<8;b+=.41){const m=fogMean(a,b);assert.ok(m>=0&&m<=1+1e-12&&m<=fogProfile(Math.min(a,b))+1e-12)}
})

test('Astra fills the fog from a world\'s own climate, and a host\'s forecast is taken over it',()=>{
  const wet={k:1,air:.015,r:6400},climate={humidity:.9,wind:1,temp:6}
  assert.ok(fogOf(wet,climate,.02).perKm>15)
  assert.equal(fogOf({k:2,air:.015},climate,.02).perKm,0,'a world without water has none')
  assert.equal(fogOf({k:1,air:0},climate,.02).perKm,0,'nor one without air')
  assert.equal(fogOf(wet,climate,.02,0).perKm,0,'nor a place seen from far above')
  const into={set:(...a)=>a}
  // day .52 is a sun just on the horizon; an 8 km scale height, ground 1.2 km up
  const own=fogUniform({day:.52},wet,climate,1,8,1.2,into)
  assert.ok(own[0]>100&&Math.abs(own[1]-.15)<1e-12&&own[2]>=40&&own[2]<=200&&own[3]<fogEdge(.9))
  const told=fogUniform({day:.52,fog:{perKm:2,depth:80,cover:.5}},wet,climate,1,8,1.2,into)
  assert.deepEqual(told,[16,.15,100,fogEdge(.5)])
  assert.equal(fogUniform({day:.52,clouds:false},wet,climate,1,8,1.2,into)[0],0,'a clear sky asked for has no fog')
})

// air.js's airNoise red, as the shader reads it (linear in each slice, linear between slices).
function airNoiseRed(){
  let data
  createAirTexture({DataTexture:function(d){data=d},RGBAFormat:0})
  const W=1024,H=512,at=(i,j)=>data[4*(((j%H)+H)%H*W+((i%W)+W)%W)]/255
  const tex=(x,y)=>{x-=.5;y-=.5;const a=Math.floor(x),b=Math.floor(y),fx=x-a,fy=y-b
    return (1-fy)*((1-fx)*at(a,b)+fx*at(a+1,b))+fy*((1-fx)*at(a,b+1)+fx*at(a+1,b+1))}
  const slice=(u,v,z)=>tex(u+(z%15)*66+.5,v+Math.floor(z/15)*66+.5)
  return (x,y,z)=>{x=(x-Math.floor(x))*64;y=(y-Math.floor(y))*64;z=(z-Math.floor(z))*64;const k=Math.floor(z)
    return slice(x,y,k)*(1-(z-k))+slice(x,y,(k+1)%64)*(z-k)-.5}
}

test('Cover is the share of the ground under a bank: the edge is measured from the noise the banks are drawn from',()=>{
  const noise=airNoiseRed()
  let s=11;const rnd=()=>((s=Math.imul(s^(s>>>15),0x2c1b3c6d)+0x9e3779b9>>>0)/4294967296)
  const n=60000,big=new Float64Array(n),wisp=new Float64Array(n)
  for(let i=0;i<n;i++){big[i]=noise(rnd(),rnd(),rnd());wisp[i]=noise(rnd(),rnd(),rnd())}
  // the table is the noise's own quantiles
  const sorted=Float64Array.from(big).sort()
  FOG.lumps.forEach((q,k)=>{if(k>0&&k<10)assert.ok(Math.abs(sorted[Math.floor(k/10*(n-1))]-q)<.012,`quantile ${k/10}: ${sorted[Math.floor(k/10*(n-1))]} against ${q}`)})
  assert.ok(sorted[0]>=FOG.lumps[0]&&sorted[n-1]<=FOG.lumps[10],'the noise lies within the table')
  // the bank as the shader draws it, wisps full
  const bank=(i,edge)=>{const x=big[i]+2*FOG.wisp*wisp[i],t=Math.min(1,Math.max(0,(x-edge+FOG.soft)/(2*FOG.soft)));return t*t*(3-2*t)}
  for(const cover of [0,.1,.25,.5,.75,.9,1]){
    const edge=fogEdge(cover)
    let mean=0,least=1,most=0
    for(let i=0;i<n;i++){const b=bank(i,edge);mean+=b;least=Math.min(least,b);most=Math.max(most,b)}
    mean/=n
    assert.ok(Math.abs(mean-cover)<.04,`cover ${cover}: ${mean} of the ground under a bank`)
    if(cover===1)assert.equal(least,1,'all of it: no gap')
    if(cover===0)assert.equal(most,0,'none of it')
  }
  for(let c=0;c<1;c+=.02)assert.ok(fogEdge(c+.02)<fogEdge(c),'more cover, a lower edge')
})

test('The light a fog scatters more than once: a two-stream that holds every flux it is given',()=>{
  // fluxes up and down at depth t, from the sums: S = up + down, and the net flux N held
  const flux=(T,t,mu,A,sunQ,skyD)=>{
    const [Sq,Sd]=fogDiffuse(T,t,mu,A),S=sunQ*Sq+skyD*Sd
    const s=1-FOG.g*FOG.g,m=Math.max(mu,FOG.lowSun),ts=Math.min(s*t,s*T)
    const [Uq,Ud]=fogDiffuse(T,0,mu,A).map((x,k)=>x-(k?1:0)),U=sunQ*Uq+skyD*Ud
    const N=skyD-U+sunQ*m*(1-Math.exp(-ts/m))
    return {S,N,up:(S-N)/2,down:(S+N)/2,U,direct:sunQ*m*Math.exp(-ts/m)}
  }
  for(const mu of [.05,.3,.7,1])for(const T of [0,.3,3,30,300]){
    // a white ground gives back all of it: the fog absorbs nothing
    const white=flux(T,T,mu,1,1,1)
    assert.ok(Math.abs(white.U-(1+Math.max(mu,FOG.lowSun)))<1e-9,`white ground, depth ${T}, sun ${mu}: ${white.U}`)
    // and the sky's light inside is the sky's own, as under the open sky over snow
    assert.ok(Math.abs(fogDiffuse(T,T/2,mu,1)[1]-2)<1e-9)
    for(const A of [0,.17,.5,.8,1])for(const f of [0,.25,.5,1]){
      const at=flux(T,f*T,mu,A,1,.3)
      assert.ok(at.up>=-1e-9&&at.down>=-1e-9,`fluxes never negative: ${JSON.stringify(at)}`)
      // the ground's boundary: it sends up albedo x all that reaches it
      if(f===1)assert.ok(Math.abs(at.up-A*(at.down+at.direct))<1e-9,`ground at depth ${T}, albedo ${A}`)
    }
  }
  // no fog: only the ground's light and the sky's, as a thin mist sees them
  const [q0,d0]=fogDiffuse(0,0,.5,.17)
  assert.ok(Math.abs(q0-.17*.5)<1e-12&&Math.abs(d0-1.17)<1e-12)
  // a thick layer over black ground lets through 1 / (1 + gamma T'), the classic thick-cloud transmission
  const g=FOG.g,s=1-g*g,gam=.75*(1-g/(1+g))
  for(const T of [20,80,300]){
    const bottom=flux(T,T,1,0,0,1)
    assert.ok(Math.abs(bottom.down/(1/(1+gam*s*T))-1)<1e-9,`sky through ${T}: ${bottom.down}`)
  }
  // a whiter ground brightens the fog everywhere in it
  for(const T of [1,10,100])for(let A=0;A<.85;A+=.1){
    const a=fogDiffuse(T,T/3,.5,A),b=fogDiffuse(T,T/3,.5,A+.1)
    assert.ok(b[0]>a[0]&&b[1]>a[1])
  }
})

test('The shader holds the same lines',async()=>{
  assert.ok(fogGLSL.includes('uniform vec4 uFog;')&&fogGLSL.includes('(fogWhole(b)-fogWhole(a))/(b-a)'))
  assert.ok(fogGLSL.includes(`smoothstep(${FOG.reach[0]}.,${FOG.reach[1]}.,`))
  assert.ok(fogGLSL.includes('smoothstep(uFog.w-')&&fogGLSL.includes('vec2 fogDiffuse(float total,float depth,float mu,float albedo)'))
  try{
    setElevations(['air','clouds'])
    const {airGLSL}=await import('../air.js?fog')
    assert.ok(airGLSL.includes('float dF=uFog.x*bank*fogMean(za,zb);'))
    assert.ok(airGLSL.includes('vec2 many=fogDiffuse(total,over,mu,albedo);'))
    // the ground under fog is shaded by it
    assert.ok(airGLSL.includes('tau+=uFog.x*fogBank(p,2.)*(z<0.?1.-z:exp(-z))/uFog.z*slant;'))
  }finally{setElevations([])}
  const off=(await import('../air.js')).airGLSL
  assert.ok(!off.includes('uFog'),'nothing of it with the switch off')
})
